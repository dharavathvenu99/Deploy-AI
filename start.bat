@echo off
REM DeployAI - Start both frontend and backend servers
REM This script starts the backend API on port 8001 and frontend dev server on port 5173

echo Starting DeployAI...

REM Start Backend API in a new window (uses repo-local venv if present)
REM --reload-dir app: watch only the source package. Watching the whole backend/
REM folder makes the reloader restart on every write to uploads/ (deployments),
REM which drops in-flight requests with ERR_CONNECTION_RESET.
start "DeployAI Backend" cmd /k "cd /d %~dp0backend && if exist ..\.venv-backend\Scripts\python.exe (..\.venv-backend\Scripts\python.exe -m uvicorn app.main:app --port 8001 --host 127.0.0.1 --reload --reload-dir app) else (python -m uvicorn app.main:app --port 8001 --host 127.0.0.1 --reload --reload-dir app)"

REM Wait a moment for backend to start
timeout /t 3 /nobreak >nul

REM Start Frontend dev server in a new window
start "DeployAI Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo DeployAI servers starting...
echo Backend API:  http://127.0.0.1:8001
echo Frontend:     http://localhost:5173
echo.
echo Press any key to close this window (servers will continue running in separate windows)
pause