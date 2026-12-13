"""
Developer Profile Router — additive module.

SAFETY CONTRACT (must never be violated):
- Writes ONLY to `user_profiles` and `profile_projects` tables.
- NEVER updates, overwrites or deletes rows in `projects` / `deployments`.
- Editing a linked showcase entry updates profile showcase information only.
- Deleting a linked showcase entry only hides it from the profile.
- Existing API contracts, deployment IDs, configurations and GitHub
  integrations are left untouched.
"""
import hashlib
import json
import os
import re
import secrets
from datetime import datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import (
    AvailableProject,
    AvatarResponse,
    DeploymentORM,
    EmailVerifyRequest,
    ProfileData,
    ProfileOverviewResponse,
    ProfileProjectCreate,
    ProfileProjectORM,
    ProfileProjectResponse,
    ProfileProjectUpdate,
    ProfileStats,
    ProfileUpdate,
    ProfileUpdateResponse,
    ProjectORM,
    UserProfileORM,
)

router = APIRouter(tags=["profile"])

PROFILE_ID = "default"

DEFAULT_AVATAR = (
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb"
    "?w=400&auto=format&fit=crop&q=80"
)

AVATAR_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
MAX_AVATAR_BYTES = 2 * 1024 * 1024  # 2 MB

ALLOWED_PROJECT_STATUSES = {
    "DEPLOYED",
    "FAILED",
    "IN_PROGRESS",
    "NOT_DEPLOYED",
    "EXTERNAL",
}
IN_PROGRESS_STATUSES = {"QUEUED", "BUILDING", "DEPLOYING", "HEALTH_CHECK"}

_AVATAR_FILE_RE = re.compile(r"^[A-Za-z0-9_\-]+\.(jpg|jpeg|png|webp|gif)$")
_USERNAME_RE = re.compile(r"^[A-Za-z0-9_.\-]{3,30}$")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ================= Helpers =================

def _uid() -> str:
    return secrets.token_hex(4)


def _loads(raw: Optional[str], default):
    if not raw:
        return default
    try:
        value = json.loads(raw)
        return value if isinstance(value, type(default)) else default
    except (ValueError, TypeError):
        return default


def _valid_url(value: str) -> bool:
    return value == "" or value.startswith("http://") or value.startswith("https://")


def _get_profile(db: Session) -> UserProfileORM:
    """Fetch the single profile row, seeding it on first access."""
    profile = db.query(UserProfileORM).filter(UserProfileORM.id == PROFILE_ID).first()
    if profile:
        return profile

    profile = UserProfileORM(
        id=PROFILE_ID,
        full_name="iQOO Mobile Developer",
        username="iqoo-builder",
        email="developer@iqoo-phone.internal",
        email_verified=True,
        title="Full-Stack Developer & Deployment Engineer",
        bio=(
            "Full-stack developer focused on shipping reliable web apps with "
            "one-click deployments. I build with React and FastAPI and care about "
            "clean pipelines, observable releases and fast feedback loops."
        ),
        location="",
        github_url="",
        linkedin_url="",
        avatar_url=DEFAULT_AVATAR,
        skills_json=json.dumps(
            ["React", "TypeScript", "Python", "FastAPI", "Docker", "CI/CD"]
        ),
        education=(
            "B.Tech in Computer Science — constantly learning through shipped "
            "projects and open-source contributions."
        ),
        interests=(
            "Developer tooling, cloud infrastructure, AI-assisted workflows and "
            "mobile-first UI design."
        ),
        objectives=(
            "Grow into a platform engineering role where I can design deployment "
            "systems that make shipping safe, fast and accessible for every developer."
        ),
        hidden_projects_json="[]",
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def _techs_for(project: ProjectORM) -> List[str]:
    techs: List[str] = []
    for value in (project.language, project.framework):
        if value and value.lower() not in ("unknown", "none") and value not in techs:
            techs.append(value)
    return techs


def _sync_showcase(db: Session, profile: UserProfileORM) -> None:
    """Link every real project into the profile showcase (read-only on `projects`).

    Projects the user deleted from their profile are tracked in
    `hidden_projects_json` and never re-linked.
    """
    hidden = set(_loads(profile.hidden_projects_json, []))
    existing = {
        row.linked_project_id
        for row in db.query(ProfileProjectORM)
        .filter(ProfileProjectORM.linked_project_id.isnot(None))
        .all()
    }
    changed = False
    for project in db.query(ProjectORM).all():
        if project.id in hidden or project.id in existing:
            continue
        db.add(
            ProfileProjectORM(
                id=_uid(),
                linked_project_id=project.id,
                name=project.name or "Untitled project",
                description=project.description or "",
                icon="",
                technologies_json=json.dumps(_techs_for(project)),
                github_url=project.github_url or "",
                live_url="",
                status="NOT_DEPLOYED",
            )
        )
        changed = True
    if changed:
        db.commit()


def _derive_status(deployment_status: str) -> str:
    if deployment_status == "SUCCESS":
        return "DEPLOYED"
    if deployment_status == "FAILED":
        return "FAILED"
    if deployment_status in IN_PROGRESS_STATUSES:
        return "IN_PROGRESS"
    return deployment_status or "NOT_DEPLOYED"


def _profile_data(profile: UserProfileORM) -> ProfileData:
    return ProfileData(
        full_name=profile.full_name or "",
        username=profile.username or "",
        email=profile.email or "",
        email_verified=bool(profile.email_verified),
        title=profile.title or "",
        bio=profile.bio or "",
        location=profile.location or "",
        github_url=profile.github_url or "",
        linkedin_url=profile.linkedin_url or "",
        avatar_url=profile.avatar_url or DEFAULT_AVATAR,
        skills=_loads(profile.skills_json, []),
        education=profile.education or "",
        interests=profile.interests or "",
        objectives=profile.objectives or "",
    )


def _build_stats(db: Session) -> ProfileStats:
    total_projects = (
        db.query(func.count(ProfileProjectORM.id)).scalar() or 0
    )
    total_deployments = (
        db.query(func.count(DeploymentORM.id)).scalar() or 0
    )
    status_rows = (
        db.query(DeploymentORM.status, func.count(DeploymentORM.id))
        .group_by(DeploymentORM.status)
        .all()
    )
    counts = {status: count for status, count in status_rows}
    terminal = counts.get("SUCCESS", 0) + counts.get("FAILED", 0)
    success_rate = (
        round(100.0 * counts.get("SUCCESS", 0) / terminal, 1) if terminal else None
    )
    # No rating records exist anywhere in this platform, so no value is ever
    # fabricated — the frontend renders "—" until genuine data exists.
    average_rating: Optional[float] = None
    return ProfileStats(
        total_projects=total_projects,
        total_deployments=total_deployments,
        success_rate=success_rate,
        average_rating=average_rating,
    )


def _project_response(
    db: Session, row: ProfileProjectORM, latest_deployments=None, projects=None
) -> ProfileProjectResponse:
    """Build a showcase response. Deployment status/URL for linked entries is
    derived live from real deployment records — never written back."""
    status = row.status or "NOT_DEPLOYED"
    live_url = row.live_url or ""
    framework: Optional[str] = None
    language: Optional[str] = None

    if row.linked_project_id:
        if latest_deployments is None:
            latest_deployments = _latest_deployments(db)
        if projects is None:
            projects = {
                p.id: p
                for p in db.query(ProjectORM)
                .filter(ProjectORM.id == row.linked_project_id)
                .all()
            }
        deployment = latest_deployments.get(row.linked_project_id)
        if deployment:
            status = _derive_status(deployment.status)
            if deployment.status == "SUCCESS" and deployment.live_url:
                live_url = deployment.live_url
        else:
            status = "NOT_DEPLOYED"
        source_project = projects.get(row.linked_project_id)
        if source_project:
            framework = source_project.framework
            language = source_project.language

    return ProfileProjectResponse(
        id=row.id,
        source="linked" if row.linked_project_id else "manual",
        linked_project_id=row.linked_project_id,
        name=row.name or "",
        description=row.description or "",
        icon=row.icon or "",
        technologies=_loads(row.technologies_json, []),
        github_url=row.github_url or "",
        live_url=live_url,
        status=status,
        framework=framework,
        language=language,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _latest_deployments(db: Session) -> dict:
    latest = {}
    rows = (
        db.query(DeploymentORM)
        .order_by(DeploymentORM.created_at.desc(), DeploymentORM.id.desc())
        .all()
    )
    for deployment in rows:
        if deployment.project_id not in latest:
            latest[deployment.project_id] = deployment
    return latest


def _build_projects(db: Session, profile: UserProfileORM) -> List[ProfileProjectResponse]:
    rows = (
        db.query(ProfileProjectORM)
        .order_by(ProfileProjectORM.created_at.desc(), ProfileProjectORM.id.desc())
        .all()
    )
    if not rows:
        return []
    latest = _latest_deployments(db)
    linked_ids = [r.linked_project_id for r in rows if r.linked_project_id]
    projects = {}
    if linked_ids:
        projects = {
            p.id: p for p in db.query(ProjectORM).filter(ProjectORM.id.in_(linked_ids)).all()
        }
    return [_project_response(db, row, latest, projects) for row in rows]


# ================= Endpoints =================

@router.get("/profile/overview", response_model=ProfileOverviewResponse)
def get_profile_overview(db: Session = Depends(get_db)):
    profile = _get_profile(db)
    _sync_showcase(db, profile)
    db.refresh(profile)
    showcase = _build_projects(db, profile)
    linked_ids = {p.linked_project_id for p in showcase if p.linked_project_id}
    available = [
        AvailableProject(
            id=project.id,
            name=project.name or "Untitled project",
            framework=project.framework or "Unknown",
            language=project.language or "Unknown",
        )
        for project in db.query(ProjectORM).all()
        if project.id not in linked_ids
    ]
    return ProfileOverviewResponse(
        profile=_profile_data(profile),
        stats=_build_stats(db),
        projects=showcase,
        available_projects=available,
    )


@router.put("/profile", response_model=ProfileUpdateResponse)
def update_profile(req: ProfileUpdate, db: Session = Depends(get_db)):
    profile = _get_profile(db)
    data = req.model_dump(exclude_unset=True)

    if "full_name" in data and data["full_name"] is not None:
        value = data["full_name"].strip()
        if not value or len(value) > 100:
            raise HTTPException(400, "Full name must be 1-100 characters")
        profile.full_name = value

    if "username" in data and data["username"] is not None:
        value = data["username"].strip()
        if not _USERNAME_RE.match(value):
            raise HTTPException(
                400, "Username must be 3-30 characters (letters, numbers, . _ -)"
            )
        profile.username = value

    if "title" in data and data["title"] is not None:
        profile.title = data["title"].strip()[:120]

    if "bio" in data and data["bio"] is not None:
        if len(data["bio"]) > 1000:
            raise HTTPException(400, "Biography must be 1000 characters or fewer")
        profile.bio = data["bio"].strip()

    if "location" in data and data["location"] is not None:
        profile.location = data["location"].strip()[:120]

    if "github_url" in data and data["github_url"] is not None:
        value = data["github_url"].strip()
        if not _valid_url(value):
            raise HTTPException(400, "GitHub URL must start with http:// or https://")
        profile.github_url = value

    if "linkedin_url" in data and data["linkedin_url"] is not None:
        value = data["linkedin_url"].strip()
        if not _valid_url(value):
            raise HTTPException(400, "LinkedIn URL must start with http:// or https://")
        profile.linkedin_url = value

    if "education" in data and data["education"] is not None:
        if len(data["education"]) > 500:
            raise HTTPException(400, "Education must be 500 characters or fewer")
        profile.education = data["education"].strip()

    if "interests" in data and data["interests"] is not None:
        if len(data["interests"]) > 500:
            raise HTTPException(400, "Interests must be 500 characters or fewer")
        profile.interests = data["interests"].strip()

    if "objectives" in data and data["objectives"] is not None:
        if len(data["objectives"]) > 500:
            raise HTTPException(400, "Objectives must be 500 characters or fewer")
        profile.objectives = data["objectives"].strip()

    if "skills" in data and data["skills"] is not None:
        skills = [str(s).strip() for s in data["skills"] if str(s).strip()]
        if len(skills) > 50:
            raise HTTPException(400, "A maximum of 50 skills is allowed")
        for skill in skills:
            if len(skill) > 40:
                raise HTTPException(400, "Each skill must be 40 characters or fewer")
        profile.skills_json = json.dumps(skills)

    email_verification_required = False
    demo_code: Optional[str] = None
    if "email" in data and data["email"] is not None:
        email = data["email"].strip().lower()
        if not _EMAIL_RE.match(email) or len(email) > 254:
            raise HTTPException(400, "Enter a valid email address")
        if email != profile.email:
            # Email changes require verification before being marked verified.
            profile.email = email
            profile.email_verified = False
            code = f"{secrets.randbelow(1000000):06d}"
            profile.email_code_hash = hashlib.sha256(code.encode()).hexdigest()
            profile.email_code_expires = datetime.utcnow() + timedelta(minutes=10)
            email_verification_required = True
            if settings.DEMO_MODE:
                # Demo app: no SMTP configured, surface the code so the UI can
                # offer verification instead of pretending an email was sent.
                demo_code = code

    profile.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(profile)
    return ProfileUpdateResponse(
        profile=_profile_data(profile),
        email_verification_required=email_verification_required,
        demo_code=demo_code,
    )


@router.post("/profile/verify-email")
def verify_email(req: EmailVerifyRequest, db: Session = Depends(get_db)):
    profile = _get_profile(db)
    code = req.code.strip()
    if len(code) != 6 or not code.isdigit():
        raise HTTPException(400, "Enter the 6-digit verification code")
    if not profile.email_code_hash or not profile.email_code_expires:
        raise HTTPException(400, "No verification is pending for this account")
    if datetime.utcnow() > profile.email_code_expires:
        raise HTTPException(400, "Verification code expired — save the email again")
    if hashlib.sha256(code.encode()).hexdigest() != profile.email_code_hash:
        raise HTTPException(400, "Invalid verification code")
    profile.email_verified = True
    profile.email_code_hash = None
    profile.email_code_expires = None
    profile.updated_at = datetime.utcnow()
    db.commit()
    return {"status": "verified", "email": profile.email}


@router.post("/profile/avatar", response_model=AvatarResponse)
async def upload_avatar(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if file.content_type not in AVATAR_TYPES:
        raise HTTPException(400, "Upload a JPEG, PNG, WebP or GIF image")
    data = await file.read()
    if not data:
        raise HTTPException(400, "Uploaded file is empty")
    if len(data) > MAX_AVATAR_BYTES:
        raise HTTPException(400, "Image must be 2 MB or smaller")

    avatars_dir = os.path.join(settings.UPLOAD_DIR, "avatars")
    os.makedirs(avatars_dir, exist_ok=True)
    filename = f"{_uid()}{AVATAR_TYPES[file.content_type]}"
    with open(os.path.join(avatars_dir, filename), "wb") as handle:
        handle.write(data)

    profile = _get_profile(db)
    profile.avatar_url = f"/api/profile/avatar/{filename}"
    profile.updated_at = datetime.utcnow()
    db.commit()
    return AvatarResponse(avatar_url=profile.avatar_url)


@router.get("/profile/avatar/{filename}")
def get_avatar(filename: str):
    if not _AVATAR_FILE_RE.match(filename):
        raise HTTPException(404, "Avatar not found")
    avatars_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, "avatars"))
    path = os.path.abspath(os.path.join(avatars_dir, filename))
    if os.path.commonpath([avatars_dir, path]) != avatars_dir or not os.path.isfile(path):
        raise HTTPException(404, "Avatar not found")
    return FileResponse(path)


@router.post("/profile/projects", response_model=ProfileProjectResponse)
def create_profile_project(req: ProfileProjectCreate, db: Session = Depends(get_db)):
    profile = _get_profile(db)

    if req.mode == "link":
        if not req.linked_project_id:
            raise HTTPException(400, "linked_project_id is required for link mode")
        source = db.get(ProjectORM, req.linked_project_id)  # read-only lookup
        if not source:
            raise HTTPException(404, "Project not found")
        existing = (
            db.query(ProfileProjectORM)
            .filter(ProfileProjectORM.linked_project_id == source.id)
            .first()
        )
        if existing:
            raise HTTPException(409, "This project is already on your profile")
        hidden = set(_loads(profile.hidden_projects_json, []))
        hidden.discard(source.id)
        profile.hidden_projects_json = json.dumps(sorted(hidden))
        profile.updated_at = datetime.utcnow()
        row = ProfileProjectORM(
            id=_uid(),
            linked_project_id=source.id,
            name=source.name or "Untitled project",
            description=source.description or "",
            icon="",
            technologies_json=json.dumps(_techs_for(source)),
            github_url=source.github_url or "",
            live_url="",
            status="NOT_DEPLOYED",
        )
    else:
        name = (req.name or "").strip()
        if not name:
            raise HTTPException(400, "Project name is required")
        if not _valid_url(req.github_url or "") or not _valid_url(req.live_url or ""):
            raise HTTPException(400, "URLs must start with http:// or https://")
        status = (req.status or "EXTERNAL").upper()
        if status not in ALLOWED_PROJECT_STATUSES:
            status = "EXTERNAL"
        technologies = [str(t).strip() for t in (req.technologies or []) if str(t).strip()]
        row = ProfileProjectORM(
            id=_uid(),
            linked_project_id=None,
            name=name[:120],
            description=(req.description or "")[:1000],
            icon=(req.icon or "")[:8],
            technologies_json=json.dumps(technologies[:20]),
            github_url=(req.github_url or "").strip(),
            live_url=(req.live_url or "").strip(),
            status=status,
        )

    db.add(row)
    db.commit()
    db.refresh(row)
    return _project_response(db, row)


@router.put("/profile/projects/{project_id}", response_model=ProfileProjectResponse)
def update_profile_project(
    project_id: str, req: ProfileProjectUpdate, db: Session = Depends(get_db)
):
    row = db.get(ProfileProjectORM, project_id)
    if not row:
        raise HTTPException(404, "Profile project not found")

    data = req.model_dump(exclude_unset=True)

    if "name" in data and data["name"] is not None:
        name = data["name"].strip()
        if not name:
            raise HTTPException(400, "Project name is required")
        row.name = name[:120]

    if "description" in data and data["description"] is not None:
        row.description = data["description"].strip()[:1000]

    if "icon" in data and data["icon"] is not None:
        row.icon = data["icon"].strip()[:8]

    if "technologies" in data and data["technologies"] is not None:
        technologies = [
            str(t).strip() for t in data["technologies"] if str(t).strip()
        ]
        row.technologies_json = json.dumps(technologies[:20])

    if "github_url" in data and data["github_url"] is not None:
        value = data["github_url"].strip()
        if not _valid_url(value):
            raise HTTPException(400, "GitHub URL must start with http:// or https://")
        row.github_url = value

    if "live_url" in data and data["live_url"] is not None:
        value = data["live_url"].strip()
        if not _valid_url(value):
            raise HTTPException(400, "Live URL must start with http:// or https://")
        row.live_url = value

    # Status for linked entries is always derived from real deployment records,
    # so it is only accepted for manual showcase entries.
    if row.linked_project_id is None and "status" in data and data["status"]:
        status = str(data["status"]).upper()
        if status in ALLOWED_PROJECT_STATUSES:
            row.status = status

    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return _project_response(db, row)


@router.delete("/profile/projects/{project_id}")
def delete_profile_project(project_id: str, db: Session = Depends(get_db)):
    row = db.get(ProfileProjectORM, project_id)
    if not row:
        raise HTTPException(404, "Profile project not found")

    hidden_from_profile = False
    if row.linked_project_id:
        # Safety: only hide the entry from the profile showcase.
        # The original project and all deployment records are preserved.
        profile = _get_profile(db)
        hidden = set(_loads(profile.hidden_projects_json, []))
        hidden.add(row.linked_project_id)
        profile.hidden_projects_json = json.dumps(sorted(hidden))
        profile.updated_at = datetime.utcnow()
        hidden_from_profile = True

    db.delete(row)
    db.commit()
    return {"status": "deleted", "hidden_from_profile": hidden_from_profile}
