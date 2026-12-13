import React, { useState, useEffect } from 'react';
import { X, Camera, Loader2, AlertCircle, Check, Plus, Mail, ShieldCheck, ShieldAlert, User } from 'lucide-react';
import { api } from '../services/api';
import { ProfileData, ProfileUpdatePayload, ProfileUpdateResult } from '../types';

interface EditProfileModalProps {
  profile: ProfileData;
  onClose: () => void;
  onSaved: (result: ProfileUpdateResult) => void;
  onEmailVerified: (profile: ProfileData) => void;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,30}$/;

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  profile,
  onClose,
  onSaved,
  onEmailVerified,
}) => {
  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);
  const [title, setTitle] = useState(profile.title);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location);
  const [githubUrl, setGithubUrl] = useState(profile.github_url);
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedin_url);
  const [education, setEducation] = useState(profile.education);
  const [interests, setInterests] = useState(profile.interests);
  const [objectives, setObjectives] = useState(profile.objectives);
  const [skills, setSkills] = useState<string[]>([...profile.skills]);
  const [newSkill, setNewSkill] = useState('');

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(profile.avatar_url);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedProfile, setSavedProfile] = useState<ProfileData | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<{ ok: boolean; text: string } | null>(null);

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

  useEffect(() => {
    return () => {
      if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const currentProfile = savedProfile ?? profile;
  const needsVerification = !currentProfile.email_verified;

  const addSkill = () => {
    const value = newSkill.trim();
    if (!value) return;
    if (value.length > 40) {
      setErrorMessage('Each skill must be 40 characters or fewer');
      return;
    }
    if (skills.includes(value)) {
      setNewSkill('');
      return;
    }
    setSkills([...skills, value]);
    setNewSkill('');
    setErrorMessage(null);
  };

  const removeSkill = (skill: string) => {
    setSkills(skills.filter((s) => s !== skill));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Choose an image file (JPEG, PNG, WebP or GIF)');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMessage('Profile picture must be 2 MB or smaller');
      return;
    }
    setErrorMessage(null);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const validate = (): string | null => {
    if (!fullName.trim()) return 'Full name is required';
    if (fullName.trim().length > 100) return 'Full name must be 100 characters or fewer';
    if (!USERNAME_RE.test(username.trim())) {
      return 'Username must be 3-30 characters (letters, numbers, . _ -)';
    }
    if (!EMAIL_RE.test(email.trim().toLowerCase())) return 'Enter a valid email address';
    if (githubUrl.trim() && !/^https?:\/\//.test(githubUrl.trim())) {
      return 'GitHub URL must start with http:// or https://';
    }
    if (linkedinUrl.trim() && !/^https?:\/\//.test(linkedinUrl.trim())) {
      return 'LinkedIn URL must start with http:// or https://';
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    try {
      if (avatarFile) {
        await api.uploadAvatar(avatarFile);
      }
      const payload: ProfileUpdatePayload = {
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim().toLowerCase(),
        title: title.trim(),
        bio: bio.trim(),
        location: location.trim(),
        github_url: githubUrl.trim(),
        linkedin_url: linkedinUrl.trim(),
        skills,
        education: education.trim(),
        interests: interests.trim(),
        objectives: objectives.trim(),
      };
      const result = await api.updateProfile(payload);
      setSavedProfile(result.profile);
      onSaved(result);
      if (!result.email_verification_required) {
        onClose();
      } else {
        setDemoCode(result.demo_code);
        setVerifyCode('');
        setVerifyMessage(null);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerify = async () => {
    const code = verifyCode.trim();
    if (!code) {
      setVerifyMessage({ ok: false, text: 'Enter the 6-digit code' });
      return;
    }
    setIsVerifying(true);
    setVerifyMessage(null);
    try {
      const res = await api.verifyEmail(code);
      onEmailVerified({
        ...currentProfile,
        email: res.email,
        email_verified: true,
      });
      setVerifyMessage({ ok: true, text: 'Email verified successfully' });
      setTimeout(onClose, 900);
    } catch (err: any) {
      setVerifyMessage({ ok: false, text: err.message || 'Verification failed' });
    } finally {
      setIsVerifying(false);
    }
  };

  const inputClass =
    'input w-full text-sm bg-bg-elevated/60 placeholder:text-text-muted focus:border-primary/50';

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] glass-card-elevated rounded-2xl p-6 overflow-y-auto animate-scale-in border-primary/10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-all duration-200"
          aria-label="Close edit profile"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-6 pr-10">
          <div className="w-12 h-12 rounded-xl bg-primary-bg flex items-center justify-center text-primary shrink-0">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h3 id="edit-profile-title" className="text-lg font-bold text-text-primary">
              Edit Profile
            </h3>
            <p className="text-xs text-text-secondary">
              Update how you showcase yourself on DeployAI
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

        <form onSubmit={handleSave} className="space-y-5 text-xs">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={avatarPreview}
                alt="Profile picture preview"
                className="w-20 h-20 rounded-2xl object-cover border border-border"
              />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-success border-2 border-surface flex items-center justify-center">
                <span className="w-2 h-2 rounded-full bg-white" aria-hidden="true" />
              </span>
            </div>
            <div>
              <label className="btn btn-outline btn-sm cursor-pointer inline-flex items-center gap-2">
                <Camera className="w-3.5 h-3.5" />
                Change photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>
              <p className="text-text-muted mt-1.5 text-[11px]">
                JPEG, PNG, WebP or GIF — max 2 MB
              </p>
            </div>
          </div>

          {/* Identity */}
          <div>
            <h4 className="text-sm font-semibold text-text-primary mb-2">Identity</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="ep-fullname">
                  Full name <span className="text-error">*</span>
                </label>
                <input
                  id="ep-fullname"
                  className={inputClass}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="ep-username">
                  Username <span className="text-error">*</span>
                </label>
                <input
                  id="ep-username"
                  className={inputClass}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={30}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="ep-title">
                  Professional title
                </label>
                <input
                  id="ep-title"
                  className={inputClass}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Full-Stack Developer & Deployment Engineer"
                />
              </div>
            </div>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-sm font-semibold text-text-primary mb-2">Contact</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="ep-email">
                  Email address <span className="text-error">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
                  <input
                    id="ep-email"
                    type="email"
                    className={`${inputClass} pl-9 pr-24`}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <span
                    className={`absolute right-2 top-1/2 -translate-y-1/2 text-[10px] px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                      currentProfile.email_verified
                        ? 'bg-success-bg text-success border-success/30'
                        : 'bg-warning-bg text-warning border-warning/30'
                    }`}
                  >
                    {currentProfile.email_verified ? (
                      <>
                        <ShieldCheck className="w-3 h-3" /> Verified
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-3 h-3" /> Pending
                      </>
                    )}
                  </span>
                </div>
                <p className="text-text-muted mt-1 text-[11px]">
                  Changing your email requires verification before it is marked verified.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="ep-location">
                  Location
                </label>
                <input
                  id="ep-location"
                  className={inputClass}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={120}
                  placeholder="City, Country"
                />
              </div>
              <div className="hidden sm:block" />
              <div>
                <label className="label" htmlFor="ep-github">
                  GitHub URL
                </label>
                <input
                  id="ep-github"
                  className={inputClass}
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/username"
                />
              </div>
              <div>
                <label className="label" htmlFor="ep-linkedin">
                  LinkedIn URL
                </label>
                <input
                  id="ep-linkedin"
                  className={inputClass}
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                />
              </div>
            </div>
          </div>

          {/* Email verification */}
          {needsVerification && (
            <div className="p-4 rounded-xl bg-warning-bg border border-warning/30 space-y-3">
              <div className="flex items-center gap-2 text-warning font-semibold text-xs">
                <ShieldAlert className="w-4 h-4" />
                Verification required for {currentProfile.email}
              </div>
              {demoCode && (
                <p className="text-[11px] text-text-secondary">
                  Demo mode is on — your verification code is{' '}
                  <span className="font-mono font-bold text-text-primary">{demoCode}</span>
                </p>
              )}
              <div className="flex items-center gap-2">
                <input
                  className={`${inputClass} max-w-[180px] font-mono tracking-widest`}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="123456"
                  maxLength={6}
                  inputMode="numeric"
                  aria-label="Verification code"
                />
                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={isVerifying}
                  className="btn btn-primary btn-sm inline-flex items-center gap-2"
                  aria-busy={isVerifying}
                >
                  {isVerifying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Verify
                </button>
              </div>
              {verifyMessage && (
                <p
                  className={`text-[11px] ${verifyMessage.ok ? 'text-success' : 'text-error'}`}
                  role="status"
                >
                  {verifyMessage.text}
                </p>
              )}
            </div>
          )}

          {/* Biography */}
          <div>
            <h4 className="text-sm font-semibold text-text-primary mb-2">Biography</h4>
            <label className="label" htmlFor="ep-bio">
              Short developer bio
            </label>
            <textarea
              id="ep-bio"
              className={`${inputClass} min-h-[80px] resize-y`}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={1000}
              placeholder="A short introduction shown on your profile"
            />
          </div>

          {/* Skills */}
          <div>
            <h4 className="text-sm font-semibold text-text-primary mb-2">Technical Skills</h4>
            <div className="flex flex-wrap gap-2 mb-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="badge badge-primary gap-1 pr-1.5"
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() => removeSkill(skill)}
                    className="ml-0.5 w-4 h-4 rounded-full hover:bg-primary/20 flex items-center justify-center"
                    aria-label={`Remove skill ${skill}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
              {skills.length === 0 && (
                <span className="text-text-muted text-[11px]">No skills added yet</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                className={`${inputClass} max-w-[240px]`}
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder="Add a skill"
                maxLength={40}
                aria-label="New skill"
              />
              <button
                type="button"
                onClick={addSkill}
                className="btn btn-outline btn-sm inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* About Me */}
          <div>
            <h4 className="text-sm font-semibold text-text-primary mb-2">About Me</h4>
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="ep-education">
                  Education
                </label>
                <textarea
                  id="ep-education"
                  className={`${inputClass} min-h-[60px] resize-y`}
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  maxLength={500}
                />
              </div>
              <div>
                <label className="label" htmlFor="ep-interests">
                  Professional interests
                </label>
                <textarea
                  id="ep-interests"
                  className={`${inputClass} min-h-[60px] resize-y`}
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  maxLength={500}
                />
              </div>
              <div>
                <label className="label" htmlFor="ep-objectives">
                  Career objectives
                </label>
                <textarea
                  id="ep-objectives"
                  className={`${inputClass} min-h-[60px] resize-y`}
                  value={objectives}
                  onChange={(e) => setObjectives(e.target.value)}
                  maxLength={500}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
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
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
