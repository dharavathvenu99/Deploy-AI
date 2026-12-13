"""
Runtime host for uploaded backend apps (FastAPI / Flask).

DeployAI Cloud normally publishes static build output. Zip uploads of backend
apps (e.g. the EduAI FastAPI sample) have no static files to publish, so this
module launches their web server as a child process and lets the backend proxy
/live/<site_id>/* requests to it.
"""
from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
from typing import Dict, Optional

import httpx

MANIFEST_NAME = "deployai.runtime.json"

SKIP_DIRS = {
    "node_modules", ".git", "__pycache__", ".venv", "venv", "env",
    "dist", "build", "out", ".next", "tests", "test", "migrations",
}

ENTRY_NAMES = ("main.py", "app.py", "server.py", "application.py", "asgi.py", "wsgi.py")
APP_PATTERN = re.compile(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(FastAPI|Flask)\s*\(", re.MULTILINE)

# Only pass process plumbing to uploaded apps — never the backend's secrets.
SAFE_ENV_KEYS = {
    "PATH", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "PATHEXT",
    "TEMP", "TMP", "HOME", "USERPROFILE", "LANG", "LC_ALL", "PYTHONPATH",
    "VIRTUAL_ENV", "LD_LIBRARY_PATH",
}

_lock = threading.Lock()
_processes: Dict[str, subprocess.Popen] = {}
_ports: Dict[str, int] = {}


def _iter_python_files(project_dir: str):
    for root, dirs, files in os.walk(project_dir):
        depth = root[len(project_dir):].count(os.sep)
        if depth > 2:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
        for name in files:
            if name.endswith(".py"):
                yield os.path.join(root, name)


def detect_python_web_app(project_dir: str) -> Optional[dict]:
    """Find a FastAPI/Flask application object in an uploaded project."""
    if not os.path.isdir(project_dir):
        return None

    best = None
    best_rank = 99
    for path in _iter_python_files(project_dir):
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                source = f.read(200_000)
        except OSError:
            continue

        match = APP_PATTERN.search(source)
        if not match:
            continue

        attr, kind = match.group(1), match.group(2)
        rel = os.path.relpath(path, project_dir)
        module = rel[:-3].replace(os.sep, ".").replace("/", ".")
        name = os.path.basename(path)
        rank = 0 if name in ENTRY_NAMES and os.path.dirname(rel) == "" else (1 if name in ENTRY_NAMES else 2)
        if rank < best_rank:
            best_rank = rank
            best = {
                "kind": "fastapi" if kind == "FastAPI" else "flask",
                "module": module,
                "attr": attr,
            }
    return best


def manifest_path(live_dir: str, site_id: str) -> str:
    return os.path.join(live_dir, site_id, MANIFEST_NAME)


def read_manifest(live_dir: str, site_id: str) -> Optional[dict]:
    try:
        with open(manifest_path(live_dir, site_id), "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def is_runtime_site(live_dir: str, site_id: str) -> bool:
    return read_manifest(live_dir, site_id) is not None


def configure_runtime(site_id: str, live_dir: str, project_dir: str, config: dict,
                      env_vars: Optional[Dict[str, str]] = None) -> None:
    """Persist how to start the app so it can be relaunched after a restart."""
    slot = os.path.join(live_dir, site_id)
    os.makedirs(slot, exist_ok=True)
    data = dict(config)
    data["project_dir"] = os.path.abspath(project_dir)
    data["env"] = {str(k): str(v) for k, v in (env_vars or {}).items() if v not in (None, "")}
    with open(manifest_path(live_dir, site_id), "w", encoding="utf-8") as f:
        json.dump(data, f)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _terminate(proc: subprocess.Popen) -> None:
    try:
        if proc.poll() is not None:
            return
        if os.name == "nt":
            # Windows venv python.exe is a launcher that spawns a child
            # interpreter, so kill the whole process tree.
            subprocess.run(
                ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            return
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
    except Exception:
        pass


def _process_alive(site_id: str) -> bool:
    proc = _processes.get(site_id)
    if proc is not None and proc.poll() is None:
        return True
    _processes.pop(site_id, None)
    _ports.pop(site_id, None)
    return False


def _build_command(site_id: str, config: dict, port: int) -> list:
    module_attr = f"{config['module']}:{config['attr']}"
    if config.get("kind") == "fastapi":
        return [
            sys.executable, "-m", "uvicorn", module_attr,
            "--host", "127.0.0.1", "--port", str(port),
            "--root-path", f"/live/{site_id}", "--log-level", "warning",
        ]
    return [
        sys.executable, "-m", "flask", "--app", module_attr, "run",
        "--host", "127.0.0.1", "--port", str(port),
    ]


def ensure_runtime(site_id: str, live_dir: str) -> Optional[int]:
    """Return the local port for a running site, starting it if needed."""
    # Fast path for ordinary static sites (avoids a file read per asset).
    if not os.path.exists(manifest_path(live_dir, site_id)):
        return None

    with _lock:
        if _process_alive(site_id):
            return _ports.get(site_id)

        config = read_manifest(live_dir, site_id)
        if not config:
            return None

        project_dir = config.get("project_dir")
        if not project_dir or not os.path.isdir(project_dir):
            return None

        port = _find_free_port()
        env = {k: v for k, v in os.environ.items() if k.upper() in SAFE_ENV_KEYS}
        env.update(config.get("env") or {})
        env["PORT"] = str(port)
        env["PYTHONUNBUFFERED"] = "1"

        try:
            proc = subprocess.Popen(
                _build_command(site_id, config, port),
                cwd=project_dir,
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except OSError:
            return None

        deadline = time.time() + 25
        while time.time() < deadline:
            if proc.poll() is not None:
                return None
            try:
                resp = httpx.get(f"http://127.0.0.1:{port}/", timeout=1.0)
                if resp.status_code < 500:
                    _processes[site_id] = proc
                    _ports[site_id] = port
                    return port
            except Exception:
                pass
            time.sleep(0.4)

        _terminate(proc)
        return None


def stop_runtime(site_id: str) -> None:
    with _lock:
        proc = _processes.pop(site_id, None)
        _ports.pop(site_id, None)
    if proc is not None:
        _terminate(proc)
