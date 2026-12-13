import React, { useState } from 'react';
import { X, Loader2, AlertCircle, Check, FolderGit2, Plus, Link2, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { AvailableProject, ProfileProject, ProfileProjectPayload } from '../types';

interface ProjectFormModalProps {
  mode: 'add' | 'edit';
  project?: ProfileProject | null;
  availableProjects?: AvailableProject[];
  onClose: () => void;
  onSaved: () => void;
}

const URL_OK = /^$|^https?:\/\//;

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  mode,
  project,
  availableProjects = [],
  onClose,
  onSaved,
}) => {
  const isEdit = mode === 'edit' && project;
  const isLinked = Boolean(project?.linked_project_id);
  const deploymentManagedLiveUrl = isLinked && project?.status === 'DEPLOYED';

  const [tab, setTab] = useState<'existing' | 'new'>(
    availableProjects.length > 0 ? 'existing' : 'new'
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [icon, setIcon] = useState(project?.icon ?? '');
  const [technologies, setTechnologies] = useState((project?.technologies ?? []).join(', '));
  const [githubUrl, setGithubUrl] = useState(project?.github_url ?? '');
  const [liveUrl, setLiveUrl] = useState(project?.live_url ?? '');
  const [status, setStatus] = useState(project?.status ?? 'EXTERNAL');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLinkExisting = async () => {
    if (!selectedId) {
      setErrorMessage('Select a project to add to your profile');
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    try {
      await api.createProfileProject({ mode: 'link', linked_project_id: selectedId });
      onSaved();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to add project');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage('Project name is required');
      return;
    }
    if (!URL_OK.test(githubUrl.trim()) || !URL_OK.test(liveUrl.trim())) {
      setErrorMessage('URLs must start with http:// or https://');
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    try {
      const techList = technologies
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (isEdit && project) {
        const payload: ProfileProjectPayload = {
          name: name.trim(),
          description: description.trim(),
          icon: icon.trim(),
          technologies: techList,
          github_url: githubUrl.trim(),
          live_url: liveUrl.trim(),
        };
        if (!isLinked) payload.status = status;
        await api.updateProfileProject(project.id, payload);
      } else {
        await api.createProfileProject({
          mode: 'manual',
          name: name.trim(),
          description: description.trim(),
          icon: icon.trim(),
          technologies: techList,
          github_url: githubUrl.trim(),
          live_url: liveUrl.trim(),
          status,
        });
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save project');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass =
    'input w-full text-sm bg-bg-elevated/60 placeholder:text-text-muted focus:border-primary/50';

  const title = isEdit ? 'Edit Project' : 'Add Project';

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-form-title"
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] glass-card-elevated rounded-2xl p-6 overflow-y-auto animate-scale-in border-primary/10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-all duration-200"
          aria-label="Close project form"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-5 pr-10">
          <div className="w-12 h-12 rounded-xl bg-primary-bg flex items-center justify-center text-primary shrink-0">
            <FolderGit2 className="w-6 h-6" />
          </div>
          <div>
            <h3 id="project-form-title" className="text-lg font-bold text-text-primary">
              {title}
            </h3>
            <p className="text-xs text-text-secondary">
              {isEdit
                ? isLinked
                  ? 'Updates your profile showcase only — the original project is never modified'
                  : 'Update your showcase entry'
                : 'Showcase one of your real projects or add a new entry'}
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            className="p-3 rounded-xl bg-error-bg border border-error/30 text-error text-xs flex items-center gap-2 mb-4 animate-slide-down"
            role="alert"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="ml-auto text-error/70 hover:text-error"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Add mode: pick source */}
        {!isEdit && (
          <div className="flex gap-2 mb-4" role="tablist" aria-label="Project source">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'existing'}
              onClick={() => setTab('existing')}
              className={`flex-1 px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 border transition-all ${
                tab === 'existing'
                  ? 'bg-primary-bg text-primary border-primary/20'
                  : 'bg-surface text-text-secondary border-border hover:text-text-primary'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Existing project
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'new'}
              onClick={() => setTab('new')}
              className={`flex-1 px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 border transition-all ${
                tab === 'new'
                  ? 'bg-primary-bg text-primary border-primary/20'
                  : 'bg-surface text-text-secondary border-border hover:text-text-primary'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              New entry
            </button>
          </div>
        )}

        {/* Link an existing real project */}
        {!isEdit && tab === 'existing' && (
          <div className="space-y-3">
            {availableProjects.length === 0 ? (
              <p className="text-text-secondary text-xs p-4 rounded-xl bg-surface border border-border text-center">
                All of your projects are already on your profile. Use{' '}
                <span className="text-text-primary font-medium">New entry</span> to showcase
                an external project.
              </p>
            ) : (
              <>
                <div className="max-h-[280px] overflow-y-auto space-y-2 pr-1">
                  {availableProjects.map((p) => (
                    <label
                      key={p.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        selectedId === p.id
                          ? 'border-primary/40 bg-primary-bg'
                          : 'border-border bg-surface hover:border-border-hover'
                      }`}
                    >
                      <input
                        type="radio"
                        name="link-project"
                        className="accent-[#2f6bff]"
                        checked={selectedId === p.id}
                        onChange={() => setSelectedId(p.id)}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-text-primary truncate">{p.name}</p>
                        <p className="text-[11px] text-text-muted truncate">
                          {p.framework} · {p.language}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleLinkExisting}
                  disabled={isSaving}
                  className="btn btn-primary btn-full inline-flex items-center justify-center gap-2"
                  aria-busy={isSaving}
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  Add to profile
                </button>
              </>
            )}
          </div>
        )}

        {/* Manual entry / edit form */}
        {(isEdit || tab === 'new') && (
          <form onSubmit={handleSaveManual} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="pf-name">
                  Project name <span className="text-error">*</span>
                </label>
                <input
                  id="pf-name"
                  className={inputClass}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="pf-desc">
                  Description
                </label>
                <textarea
                  id="pf-desc"
                  className={`${inputClass} min-h-[70px] resize-y`}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={1000}
                  placeholder="What does this project do?"
                />
              </div>
              <div>
                <label className="label" htmlFor="pf-icon">
                  Icon
                </label>
                <input
                  id="pf-icon"
                  className={inputClass}
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  maxLength={8}
                  placeholder="e.g. 🚀"
                />
              </div>
              <div>
                <label className="label" htmlFor="pf-status">
                  Status
                </label>
                <select
                  id="pf-status"
                  className={inputClass}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  disabled={isLinked}
                  title={isLinked ? 'Status comes from your real deployments' : undefined}
                >
                  <option value="EXTERNAL">External</option>
                  <option value="DEPLOYED">Deployed</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="NOT_DEPLOYED">Not deployed</option>
                  <option value="FAILED">Failed</option>
                </select>
                {isLinked && (
                  <p className="text-[10px] text-text-muted mt-1">
                    Derived from real deployment records
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="pf-tech">
                  Technologies
                </label>
                <input
                  id="pf-tech"
                  className={inputClass}
                  value={technologies}
                  onChange={(e) => setTechnologies(e.target.value)}
                  placeholder="React, TypeScript, Node.js"
                />
                <p className="text-[10px] text-text-muted mt-1">Comma separated</p>
              </div>
              <div>
                <label className="label" htmlFor="pf-github">
                  GitHub repository URL
                </label>
                <input
                  id="pf-github"
                  className={inputClass}
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                />
              </div>
              <div>
                <label className="label" htmlFor="pf-live">
                  Live application URL
                </label>
                <input
                  id="pf-live"
                  className={inputClass}
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  placeholder="https://..."
                  disabled={deploymentManagedLiveUrl}
                />
                {deploymentManagedLiveUrl && (
                  <p className="text-[10px] text-text-muted mt-1">
                    Set automatically by your latest successful deployment
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="btn btn-ghost btn-sm"
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm inline-flex items-center gap-2"
                disabled={isSaving}
                aria-busy={isSaving}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isEdit ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {isEdit ? 'Save Changes' : 'Add Project'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
