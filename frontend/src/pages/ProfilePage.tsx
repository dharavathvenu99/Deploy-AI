import React, { useState, useEffect, useCallback } from 'react';
import {
  Pencil,
  Share2,
  Plus,
  ExternalLink,
  FolderGit2,
  Rocket,
  CheckCircle2,
  Star,
  GraduationCap,
  Target,
  Lightbulb,
  Trash2,
  Eye,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  Mail,
  MapPin,
  User,
  Code2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { ProfileOverview, ProfileProject, ProfileUpdateResult } from '../types';
import { GithubIcon } from '../components/GithubIcon';
import { LinkedinIcon } from '../components/LinkedinIcon';
import { EditProfileModal } from '../components/EditProfileModal';
import { ProjectFormModal } from '../components/ProjectFormModal';

interface ProfilePageProps {
  onNavigate?: (view: string) => void;
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  DEPLOYED: {
    label: 'Deployed',
    className: 'bg-success-bg text-success border-success/30',
  },
  FAILED: {
    label: 'Failed',
    className: 'bg-error-bg text-error border-error/30',
  },
  IN_PROGRESS: {
    label: 'Deploying',
    className: 'bg-primary-bg text-primary border-primary/30 animate-pulse',
  },
  NOT_DEPLOYED: {
    label: 'Not deployed',
    className: 'bg-surface text-text-muted border-border',
  },
  EXTERNAL: {
    label: 'External',
    className: 'bg-warning-bg text-warning border-warning/30',
  },
};

const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.NOT_DEPLOYED;
  return (
    <span
      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${style.className}`}
    >
      {style.label}
    </span>
  );
};

export const ProfilePage: React.FC<ProfilePageProps> = ({ onNavigate }) => {
  const [overview, setOverview] = useState<ProfileOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showEdit, setShowEdit] = useState(false);
  const [projectModal, setProjectModal] = useState<{
    mode: 'add' | 'edit';
    project?: ProfileProject;
  } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [isSavingSkill, setIsSavingSkill] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const fetchOverview = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await api.getProfileOverview();
      setOverview(data);
    } catch (err: any) {
      console.error('Error fetching profile:', err);
      setLoadError(err.message || 'Failed to load your profile');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .getProfileOverview()
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch((err) => {
        console.error('Error fetching profile:', err);
        if (!cancelled) setLoadError(err.message || 'Failed to load your profile');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyProfile = (profile: ProfileOverview['profile']) => {
    setOverview((prev) => (prev ? { ...prev, profile } : prev));
  };

  const handleProfileSaved = (result: ProfileUpdateResult) => {
    applyProfile(result.profile);
    showNotice(
      result.email_verification_required
        ? 'Profile saved — verify your new email'
        : 'Profile updated'
    );
  };

  const handleEmailVerified = (profile: ProfileOverview['profile']) => {
    applyProfile(profile);
    showNotice('Email verified successfully');
  };

  const saveSkills = async (nextSkills: string[]) => {
    setIsSavingSkill(true);
    try {
      const result = await api.updateProfile({ skills: nextSkills });
      applyProfile(result.profile);
    } catch (err: any) {
      showNotice(err.message || 'Failed to update skills');
      throw err;
    } finally {
      setIsSavingSkill(false);
    }
  };

  const handleAddSkill = async () => {
    const value = newSkill.trim();
    if (!value || !overview) return;
    if (value.length > 40) {
      showNotice('Skill must be 40 characters or fewer');
      return;
    }
    if (overview.profile.skills.includes(value)) {
      setNewSkill('');
      return;
    }
    try {
      await saveSkills([...overview.profile.skills, value]);
      setNewSkill('');
    } catch {
      /* error already surfaced */
    }
  };

  const handleRemoveSkill = async (skill: string) => {
    if (!overview) return;
    try {
      await saveSkills(overview.profile.skills.filter((s) => s !== skill));
    } catch {
      /* error already surfaced */
    }
  };

  const handleDeleteProject = async (project: ProfileProject) => {
    const confirmed = window.confirm(
      `Remove "${project.name}" from your profile?\n\nThe original project and all deployment records are kept.`
    );
    if (!confirmed) return;
    try {
      const res = await api.deleteProfileProject(project.id);
      showNotice(
        res.hidden_from_profile
          ? 'Project hidden from your profile'
          : 'Project removed from your profile'
      );
      await fetchOverview();
    } catch (err: any) {
      showNotice(err.message || 'Failed to remove project');
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}#profile`;
    try {
      await navigator.clipboard.writeText(url);
      showNotice('Profile link copied to clipboard');
      return;
    } catch {
      /* fall through to legacy copy */
    }
    try {
      const input = document.createElement('textarea');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      showNotice('Profile link copied to clipboard');
    } catch {
      showNotice('Could not copy the link');
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-10">
        <div className="py-16 text-center text-text-secondary text-xs flex flex-col items-center gap-2">
          <Loader2 className="w-5 h-5 text-primary animate-spin" />
          <span>Loading your profile...</span>
        </div>
      </div>
    );
  }

  if (loadError || !overview) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-10">
        <div
          className="max-w-md mx-auto p-5 rounded-xl bg-error-bg border border-error/30 text-error text-sm flex flex-col items-center gap-3 text-center animate-slide-down"
          role="alert"
        >
          <AlertCircle className="w-5 h-5" />
          <span className="text-xs">{loadError || 'Failed to load your profile'}</span>
          <button
            onClick={() => {
              setIsLoading(true);
              fetchOverview();
            }}
            className="btn btn-outline btn-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { profile, stats, projects, available_projects } = overview;
  const visibleProjects = showAll ? projects : projects.slice(0, 6);

  const statCards = [
    {
      key: 'projects',
      label: 'Total Projects',
      value: String(stats.total_projects),
      sub: 'Showcased on your profile',
      icon: FolderGit2,
      iconClass: 'text-primary',
      iconBg: 'bg-primary-bg',
    },
    {
      key: 'deployments',
      label: 'Total Deployments',
      value: String(stats.total_deployments),
      sub: 'All-time deployment runs',
      icon: Rocket,
      iconClass: 'text-violet-400',
      iconBg: 'bg-violet-500/10',
    },
    {
      key: 'success',
      label: 'Deployment Success Rate',
      value: stats.success_rate !== null ? `${stats.success_rate}%` : '—',
      sub:
        stats.success_rate !== null
          ? 'From real deployment records'
          : 'No completed deployments yet',
      icon: CheckCircle2,
      iconClass: 'text-success',
      iconBg: 'bg-success-bg',
    },
    {
      key: 'rating',
      label: 'Average Rating',
      value: stats.average_rating !== null ? stats.average_rating.toFixed(1) : '—',
      sub:
        stats.average_rating !== null
          ? 'From genuine ratings'
          : 'No ratings yet',
      icon: Star,
      iconClass: 'text-warning',
      iconBg: 'bg-warning-bg',
    },
  ];

  const aboutSections = [
    { icon: User, label: 'Introduction', text: profile.bio },
    { icon: GraduationCap, label: 'Education', text: profile.education },
    { icon: Lightbulb, label: 'Professional Interests', text: profile.interests },
    { icon: Target, label: 'Career Objectives', text: profile.objectives },
  ];

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-6 space-y-6 animate-slide-up">
      {/* Page header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-text-primary">
            Developer Profile
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Manage how you showcase your work across DeployAI
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleShare}
            className="btn btn-outline btn-sm inline-flex items-center gap-2"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share Profile
          </button>
          <button
            onClick={() => setShowEdit(true)}
            className="btn btn-primary btn-sm inline-flex items-center gap-2"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Profile
          </button>
        </div>
      </header>

      {/* Profile header card */}
      <section
        className="glass-card rounded-2xl overflow-hidden"
        aria-labelledby="profile-header-heading"
      >
        <div className="h-20 bg-gradient-to-r from-primary/25 via-violet-500/25 to-primary/10" />
        <div className="px-5 pb-5 -mt-10 flex flex-col md:flex-row gap-5 md:items-end">
          {/* Avatar with online status */}
          <div className="relative shrink-0 w-fit">
            <img
              src={profile.avatar_url}
              alt={`${profile.full_name} avatar`}
              className="w-24 h-24 md:w-28 md:h-28 rounded-2xl object-cover border-4 border-surface bg-surface shadow-lg"
            />
            <span
              className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-success border-4 border-surface"
              title="Online"
              aria-label="Online"
            >
              <span className="block w-full h-full rounded-full bg-success animate-pulse" />
            </span>
          </div>

          {/* Identity */}
          <div className="flex-1 min-w-0 md:pt-12">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="profile-header-heading"
                className="font-display font-bold text-xl md:text-2xl text-text-primary truncate"
              >
                {profile.full_name}
              </h2>
              {profile.username && (
                <span className="badge badge-primary">@{profile.username}</span>
              )}
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                  profile.email_verified
                    ? 'bg-success-bg text-success border-success/30'
                    : 'bg-warning-bg text-warning border-warning/30'
                }`}
              >
                {profile.email_verified ? 'Verified' : 'Email pending'}
              </span>
            </div>

            {profile.title && (
              <p className="text-primary text-sm font-medium mt-1">{profile.title}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-text-secondary text-xs mt-2">
              {profile.email && (
                <span className="flex items-center gap-1.5 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span className="truncate">{profile.email}</span>
                </span>
              )}
              {profile.location && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-text-muted" />
                  {profile.location}
                </span>
              )}
            </div>

            {profile.bio && (
              <p className="text-text-secondary text-sm mt-3 max-w-2xl leading-relaxed">
                {profile.bio}
              </p>
            )}

            {/* Social links */}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {profile.github_url ? (
                <a
                  href={profile.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-border text-xs text-text-secondary hover:text-text-primary hover:border-border-hover transition-all"
                >
                  <GithubIcon className="w-3.5 h-3.5" />
                  GitHub
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              ) : (
                <button
                  onClick={() => setShowEdit(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-dashed border-border text-xs text-text-muted hover:text-text-primary transition-all"
                >
                  <GithubIcon className="w-3.5 h-3.5" />
                  Add GitHub
                </button>
              )}
              {profile.linkedin_url ? (
                <a
                  href={profile.linkedin_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-border text-xs text-text-secondary hover:text-text-primary hover:border-border-hover transition-all"
                >
                  <LinkedinIcon className="w-3.5 h-3.5" />
                  LinkedIn
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              ) : (
                <button
                  onClick={() => setShowEdit(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-dashed border-border text-xs text-text-muted hover:text-text-primary transition-all"
                >
                  <LinkedinIcon className="w-3.5 h-3.5" />
                  Add LinkedIn
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Statistics */}
      <section
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        aria-label="Profile statistics"
      >
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.key} className="glass-card p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className={`w-9 h-9 rounded-xl ${card.iconBg} flex items-center justify-center`}>
                  <Icon className={`w-4.5 h-4.5 ${card.iconClass}`} />
                </span>
              </div>
              <p className="font-display font-extrabold text-xl md:text-2xl text-text-primary leading-none">
                {card.value}
              </p>
              <p className="text-xs font-medium text-text-secondary">{card.label}</p>
              <p className="text-[10px] text-text-muted">{card.sub}</p>
            </article>
          );
        })}
      </section>

      {/* About Me + Skills */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* About Me */}
        <div className="lg:col-span-2 glass-card p-5" aria-labelledby="about-heading">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-8 h-8 rounded-lg bg-primary-bg flex items-center justify-center">
              <User className="w-4 h-4 text-primary" />
            </span>
            <h3 id="about-heading" className="text-sm font-bold text-text-primary">
              About Me
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {aboutSections.map((section) => {
              const Icon = section.icon;
              return (
                <div key={section.label} className="flex gap-3">
                  <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-text-secondary" />
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-text-primary">
                      {section.label}
                    </h4>
                    <p className="text-xs text-text-secondary leading-relaxed mt-1">
                      {section.text || 'Not set yet — click Edit Profile to add this.'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Technical Skills */}
        <div className="glass-card p-5" aria-labelledby="skills-heading">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-violet-500/10 flex items-center justify-center">
                <Code2 className="w-4 h-4 text-violet-400" />
              </span>
              <h3 id="skills-heading" className="text-sm font-bold text-text-primary">
                Technical Skills
              </h3>
            </div>
            <span className="text-[10px] text-text-muted font-mono">
              {profile.skills.length}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 mb-3" aria-live="polite">
            {profile.skills.map((skill) => (
              <span
                key={skill}
                className="group inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-primary-bg border border-primary/20 text-primary text-xs font-medium"
              >
                {skill}
                <button
                  onClick={() => handleRemoveSkill(skill)}
                  disabled={isSavingSkill}
                  className="w-4 h-4 rounded-full flex items-center justify-center text-primary/60 hover:text-error hover:bg-error/10 transition-colors"
                  aria-label={`Remove skill ${skill}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
            {profile.skills.length === 0 && (
              <p className="text-xs text-text-muted">No skills added yet.</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              className="input flex-1 min-w-0 text-xs bg-bg-elevated/60 placeholder:text-text-muted"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSkill();
                }
              }}
              placeholder="Add a skill"
              maxLength={40}
              aria-label="New skill"
            />
            <button
              onClick={handleAddSkill}
              disabled={isSavingSkill || !newSkill.trim()}
              className="btn btn-primary btn-sm inline-flex items-center gap-1"
              aria-busy={isSavingSkill}
            >
              {isSavingSkill ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Add
            </button>
          </div>
          <p className="text-[10px] text-text-muted mt-2">
            Changes save instantly to your profile.
          </p>
        </div>
      </section>

      {/* My Projects */}
      <section className="glass-card p-5" aria-labelledby="projects-heading">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-primary-bg flex items-center justify-center">
              <FolderGit2 className="w-4 h-4 text-primary" />
            </span>
            <h3 id="projects-heading" className="text-sm font-bold text-text-primary">
              My Projects
            </h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface border border-border text-text-muted font-mono">
              {projects.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {projects.length > 6 && (
              <button
                onClick={() => setShowAll((v) => !v)}
                className="btn btn-ghost btn-sm inline-flex items-center gap-1"
                aria-expanded={showAll}
              >
                <Eye className="w-3.5 h-3.5" />
                {showAll ? 'Show less' : 'View All Projects'}
                {showAll ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              onClick={() => setProjectModal({ mode: 'add' })}
              className="btn btn-primary btn-sm inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Project
            </button>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center gap-3">
            <FolderGit2 className="w-8 h-8 text-text-muted" />
            <p className="text-sm text-text-secondary">No projects on your profile yet.</p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setProjectModal({ mode: 'add' })}
                className="btn btn-primary btn-sm inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Project
              </button>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('upload')}
                  className="btn btn-outline btn-sm inline-flex items-center gap-1"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  Deploy a project
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleProjects.map((project) => (
              <article
                key={project.id}
                className="flex flex-col p-4 rounded-xl border border-border bg-surface hover:border-border-hover transition-all duration-200"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="w-10 h-10 rounded-lg bg-primary-bg border border-primary/15 flex items-center justify-center text-primary overflow-hidden shrink-0">
                    {project.icon ? (
                      <span className="text-lg leading-none">{project.icon}</span>
                    ) : (
                      <FolderGit2 className="w-5 h-5" />
                    )}
                  </div>
                  <StatusPill status={project.status} />
                </div>

                <h4
                  className="text-sm font-semibold text-text-primary truncate"
                  title={project.name}
                >
                  {project.name}
                </h4>
                <p className="text-xs text-text-secondary mt-1 truncate-2 min-h-[2rem]">
                  {project.description || 'No description provided.'}
                </p>

                {project.technologies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {project.technologies.slice(0, 4).map((tech) => (
                      <span
                        key={tech}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-bg-elevated border border-border text-text-secondary"
                      >
                        {tech}
                      </span>
                    ))}
                    {project.technologies.length > 4 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-elevated border border-border text-text-muted">
                        +{project.technologies.length - 4}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-[11px]">
                  {project.github_url ? (
                    <a
                      href={project.github_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-text-secondary hover:text-primary transition-colors"
                    >
                      <GithubIcon className="w-3.5 h-3.5" />
                      GitHub
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-text-muted/70">
                      <GithubIcon className="w-3.5 h-3.5" />
                      No repo
                    </span>
                  )}
                  {project.live_url ? (
                    <a
                      href={project.live_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-text-secondary hover:text-primary transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Live
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-text-muted/70">
                      <ExternalLink className="w-3.5 h-3.5" />
                      Not live
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1 mt-3 pt-3 border-t border-border/60">
                  <button
                    onClick={() => setProjectModal({ mode: 'edit', project })}
                    className="p-1.5 rounded-lg text-text-muted hover:text-primary hover:bg-primary-bg transition-colors"
                    aria-label={`Edit ${project.name}`}
                    title="Edit project"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteProject(project)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-error hover:bg-error-bg transition-colors"
                    aria-label={`Remove ${project.name} from profile`}
                    title="Remove from profile"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Edit Profile Modal */}
      {showEdit && (
        <EditProfileModal
          profile={profile}
          onClose={() => setShowEdit(false)}
          onSaved={handleProfileSaved}
          onEmailVerified={handleEmailVerified}
        />
      )}

      {/* Add / Edit Project Modal */}
      {projectModal && (
        <ProjectFormModal
          mode={projectModal.mode}
          project={projectModal.project ?? null}
          availableProjects={available_projects}
          onClose={() => setProjectModal(null)}
          onSaved={() => {
            fetchOverview();
          }}
        />
      )}

      {/* Local toast */}
      {notice && (
        <div
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-xl card-elevated border-l-4 border-primary text-sm font-medium text-text-primary shadow-xl animate-slide-up flex items-center gap-2"
          role="status"
        >
          <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
};
