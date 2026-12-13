"""
Data models for DeployAI (SQLAlchemy ORM + Pydantic schemas)
"""
from datetime import datetime
from typing import Optional, List, Dict
from sqlalchemy import Column, String, Integer, DateTime, Boolean, Text, Float
from pydantic import BaseModel
from .database import Base

# ================= SQLAlchemy ORM Models =================

class ProjectORM(Base):
    __tablename__ = "projects"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, index=True)
    description = Column(String, default="")
    source_type = Column(String, default="zip")  # "zip", "github", "sample"
    github_url = Column(String, nullable=True)
    repo_branch = Column(String, default="main")
    framework = Column(String, default="Unknown")
    language = Column(String, default="Unknown")
    build_command = Column(String, default="")
    start_command = Column(String, default="")
    output_dir = Column(String, default="dist")
    port = Column(Integer, default=3000)
    env_vars_json = Column(Text, default="{}")
    database_type = Column(String, default="None")
    created_at = Column(DateTime, default=datetime.utcnow)


class DeploymentORM(Base):
    __tablename__ = "deployments"

    id = Column(String, primary_key=True, index=True)
    project_id = Column(String, index=True)
    project_name = Column(String)
    framework = Column(String)
    provider = Column(String)  # vercel, render, railway, netlify, fly
    status = Column(String, default="QUEUED")  # QUEUED, BUILDING, DEPLOYING, HEALTH_CHECK, SUCCESS, FAILED
    live_url = Column(String, nullable=True)
    is_demo = Column(Boolean, default=True)
    cost_inr = Column(Float, default=0.0)
    commit_hash = Column(String, default="main@head")
    logs_json = Column(Text, default="[]")
    error_message = Column(Text, nullable=True)
    ai_diagnosis = Column(Text, nullable=True)
    ai_fix_suggestion = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class UserProfileORM(Base):
    """Single-row developer profile (Profile module — never touches projects/deployments)."""
    __tablename__ = "user_profiles"

    id = Column(String, primary_key=True, index=True)
    full_name = Column(String, default="")
    username = Column(String, default="")
    email = Column(String, default="")
    email_verified = Column(Boolean, default=True)
    email_code_hash = Column(String, nullable=True)
    email_code_expires = Column(DateTime, nullable=True)
    title = Column(String, default="")
    bio = Column(Text, default="")
    location = Column(String, default="")
    github_url = Column(String, default="")
    linkedin_url = Column(String, default="")
    avatar_url = Column(String, default="")
    skills_json = Column(Text, default="[]")
    education = Column(Text, default="")
    interests = Column(Text, default="")
    objectives = Column(Text, default="")
    hidden_projects_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class ProfileProjectORM(Base):
    """Profile showcase entry. May link to a real project (linked_project_id) but
    profile operations NEVER write to the projects/deployments tables."""
    __tablename__ = "profile_projects"

    id = Column(String, primary_key=True, index=True)
    linked_project_id = Column(String, nullable=True, unique=True, index=True)
    name = Column(String, default="")
    description = Column(Text, default="")
    icon = Column(String, default="")
    technologies_json = Column(Text, default="[]")
    github_url = Column(String, default="")
    live_url = Column(String, default="")
    status = Column(String, default="NOT_DEPLOYED")  # DEPLOYED, FAILED, IN_PROGRESS, NOT_DEPLOYED, EXTERNAL
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


# ================= Pydantic Schemas =================

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    source_type: str = "zip"
    github_url: Optional[str] = None
    repo_branch: Optional[str] = "main"

class ProjectUpdate(BaseModel):
    build_command: Optional[str] = None
    start_command: Optional[str] = None
    output_dir: Optional[str] = None
    port: Optional[int] = None
    env_vars: Optional[Dict[str, str]] = None

class ProjectResponse(BaseModel):
    id: str
    name: str
    description: str
    source_type: str
    github_url: Optional[str]
    repo_branch: str
    framework: str
    language: str
    build_command: str
    start_command: str
    output_dir: str
    port: int
    env_vars: Dict[str, str] = {}
    database_type: str
    created_at: datetime

    class Config:
        from_attributes = True

class FileNode(BaseModel):
    name: str
    path: str
    type: str  # "file" or "folder"
    size: Optional[int] = 0
    children: Optional[List["FileNode"]] = None

class AnalysisResponse(BaseModel):
    project_id: str
    name: str
    framework: str
    language: str
    package_manager: str
    build_command: str
    start_command: str
    output_dir: str
    port: int
    database_detected: str
    env_variables_detected: List[str]
    dependencies: List[str]
    confidence_score: float
    ai_summary: str
    ai_recommendations: List[str]
    file_tree: List[FileNode]
    total_files: int
    is_ai_powered: bool

class ProviderTier(BaseModel):
    tier_name: str
    cost_usd_month: float
    cost_inr_month: float
    bandwidth_gb: str
    build_minutes: str
    features: List[str]

class ProviderOption(BaseModel):
    id: str  # vercel, netlify, render, railway, fly
    name: str
    logo: str
    category: str  # Frontend CDN, Fullstack Container, Backend PaaS
    compatibility_score: int  # 0-100
    is_recommended: bool
    free_tier_available: bool
    estimated_cost_inr_month: float
    pros: List[str]
    cons: List[str]
    recommended_reason: str
    tiers: List[ProviderTier]
    deploy_badge: str

class DeploymentRequest(BaseModel):
    project_id: str
    provider: str
    tier_name: str = "Free Tier"
    approve_payment: bool = False
    custom_domain: Optional[str] = None
    env_overrides: Optional[Dict[str, str]] = None
    simulate_error: bool = False

class LogEntry(BaseModel):
    timestamp: str
    level: str  # INFO, BUILD, WARN, ERROR, SUCCESS
    message: str
    stage: str

class DeploymentResponse(BaseModel):
    id: str
    project_id: str
    project_name: str
    framework: str
    provider: str
    status: str
    live_url: Optional[str]
    is_demo: bool
    cost_inr: float
    commit_hash: str
    logs: List[LogEntry]
    error_message: Optional[str]
    ai_diagnosis: Optional[str]
    ai_fix_suggestion: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class ErrorDiagnosisRequest(BaseModel):
    deployment_id: str
    error_log: str

class ErrorDiagnosisResponse(BaseModel):
    deployment_id: str
    error_type: str
    root_cause: str
    suggested_fix: str
    fixed_command_or_config: Optional[str]
    confidence: float


# ================= Profile Schemas (Profile module) =================

class ProfileData(BaseModel):
    full_name: str
    username: str
    email: str
    email_verified: bool
    title: str
    bio: str
    location: str
    github_url: str
    linkedin_url: str
    avatar_url: str
    skills: List[str]
    education: str
    interests: str
    objectives: str


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    username: Optional[str] = None
    email: Optional[str] = None
    title: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    github_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    skills: Optional[List[str]] = None
    education: Optional[str] = None
    interests: Optional[str] = None
    objectives: Optional[str] = None


class ProfileUpdateResponse(BaseModel):
    profile: ProfileData
    email_verification_required: bool = False
    demo_code: Optional[str] = None  # returned only when DEMO_MODE is on


class ProfileStats(BaseModel):
    total_projects: int
    total_deployments: int
    success_rate: Optional[float]  # None when no terminal deployments exist
    average_rating: Optional[float]  # None — no genuine rating records exist


class ProfileProjectResponse(BaseModel):
    id: str
    source: str  # "linked" (real project) or "manual" (showcase entry)
    linked_project_id: Optional[str] = None
    name: str
    description: str
    icon: str
    technologies: List[str]
    github_url: str
    live_url: str
    status: str
    framework: Optional[str] = None
    language: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ProfileProjectCreate(BaseModel):
    mode: str = "manual"  # "manual" or "link" (link an existing real project)
    linked_project_id: Optional[str] = None
    name: str = ""
    description: str = ""
    icon: str = ""
    technologies: List[str] = []
    github_url: str = ""
    live_url: str = ""
    status: str = "EXTERNAL"


class ProfileProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    technologies: Optional[List[str]] = None
    github_url: Optional[str] = None
    live_url: Optional[str] = None
    status: Optional[str] = None


class AvailableProject(BaseModel):
    """Real project not currently shown on the profile (e.g. user removed it)."""
    id: str
    name: str
    framework: str
    language: str


class ProfileOverviewResponse(BaseModel):
    profile: ProfileData
    stats: ProfileStats
    projects: List[ProfileProjectResponse]
    available_projects: List[AvailableProject] = []


class EmailVerifyRequest(BaseModel):
    code: str


class AvatarResponse(BaseModel):
    avatar_url: str
