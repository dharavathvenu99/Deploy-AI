import React, { useEffect } from 'react';
import { X, BookOpen, Rocket, User, FolderGit2, ShieldCheck, ExternalLink, Terminal } from 'lucide-react';
import { API_BASE } from '../services/api';

interface HelpDocsModalProps {
  onClose: () => void;
}

const apiDocsUrl = `${API_BASE.replace(/\/api$/, '')}/api/docs`;

const sections = [
  {
    icon: Rocket,
    title: 'Deploy in 3 steps',
    steps: [
      'Open Deploy and upload a ZIP or connect a GitHub repository.',
      'Review the AI analysis, then pick a provider with the best compatibility score.',
      'Approve the tier and watch the live terminal until your URL is ready.',
    ],
  },
  {
    icon: User,
    title: 'Your Developer Profile',
    steps: [
      'Profile → Edit Profile to update your name, title, bio, links and avatar.',
      'Add, rename or remove Technical Skills — changes save instantly.',
      'About Me holds your education, interests and career objectives.',
    ],
  },
  {
    icon: FolderGit2,
    title: 'My Projects',
    steps: [
      'Your real projects appear automatically with their live deployment status.',
      'Add Project lets you restore a removed project or showcase an external one.',
      'Edit and Delete only change your profile showcase — original project and deployment records are never touched.',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Data & safety',
    steps: [
      'Statistics are computed from your actual projects and deployments.',
      'Average rating stays hidden until genuine rating data exists.',
      'Only your own profile can be modified — no account secrets are ever exposed.',
    ],
  },
];

export const HelpDocsModal: React.FC<HelpDocsModalProps> = ({ onClose }) => {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
    >
      <div
        className="relative w-full max-w-xl max-h-[90vh] glass-card-elevated rounded-2xl p-6 overflow-y-auto animate-scale-in border-primary/10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-all duration-200"
          aria-label="Close help"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-5 pr-10">
          <div className="w-12 h-12 rounded-xl bg-primary-bg flex items-center justify-center text-primary shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h3 id="help-title" className="text-lg font-bold text-text-primary">
              Help &amp; Docs
            </h3>
            <p className="text-xs text-text-secondary">
              Quick guidance for DeployAI workflows
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <section key={section.title} className="p-4 rounded-xl bg-surface border border-border">
                <h4 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-2">
                  <Icon className="w-4 h-4 text-primary" />
                  {section.title}
                </h4>
                <ul className="space-y-1.5">
                  {section.steps.map((step) => (
                    <li
                      key={step}
                      className="text-xs text-text-secondary flex items-start gap-2 leading-relaxed"
                    >
                      <span className="w-1 h-1 rounded-full bg-primary mt-1.5 shrink-0" />
                      {step}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          <a
            href={apiDocsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-4 rounded-xl bg-primary-bg border border-primary/20 text-primary hover:border-primary/40 transition-all group"
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <Terminal className="w-4 h-4" />
              Interactive API reference
            </span>
            <ExternalLink className="w-4 h-4 opacity-70 group-hover:opacity-100" />
          </a>
        </div>

        <div className="flex justify-end mt-5">
          <button onClick={onClose} className="btn btn-ghost btn-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
