import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  LogOut,
  MailCheck,
  Plus,
  RefreshCw,
  Settings,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  AVATAR_UPDATED_EVENT,
  compressAvatarImage,
  formatAvatarSizeKb,
  loadCustomAvatar,
  loadCustomAvatarMeta,
  removeCustomAvatar,
  saveCustomAvatar,
} from '../utils/avatarUpload';
import {
  ServerCooldownError,
  clearInMemoryAuthToken,
  resyncCurrentAccount,
  sendEmailVerificationCode,
  verifyEmailWithCode,
} from '../services/authClient';
import {
  AppUserProfile,
  PreferredFormat,
  isValidChessComId,
  isValidLichessId,
  sanitizeChessComId,
  sanitizeLichessId,
} from '../services/userProfileService';
import { PlayerAvatar } from './PlayerAvatar';
import { ScrollableDropdown } from './ScrollableDropdown';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: AppUserProfile | null;
  localSolvedCount: number;
  localStreak: number;
  customAvatarUrl?: string | null;
  onProfileSynced: (profile: AppUserProfile) => void;
  onSignedOut: () => void;
  onOpenFullStudy: (username: string) => void;
}

type ProfileTabId = 'profile' | 'security' | 'ratings' | 'preferences' | 'connected';

const PROFILE_TABS: Array<{ id: ProfileTabId; label: string }> = [
  { id: 'profile', label: 'Profile' },
  { id: 'security', label: 'Security' },
  { id: 'ratings', label: 'Metrics' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'connected', label: 'Connected' },
];

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  localSolvedCount,
  localStreak,
  customAvatarUrl: customAvatarUrlProp,
  onProfileSynced,
  onSignedOut,
  onOpenFullStudy,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTabId>('profile');
  const [displayName, setDisplayName] = useState('');
  const [chessComId, setChessComId] = useState('');
  const [lichessId, setLichessId] = useState('');
  const [primaryPlatform, setPrimaryPlatform] = useState<'chesscom' | 'lichess'>('chesscom');
  const [preferredFormat, setPreferredFormat] = useState<PreferredFormat>('rapid');
  const [goal, setGoal] = useState('Improve tactical calculation');
  const [busy, setBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyRequested, setVerifyRequested] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localCustomAvatar, setLocalCustomAvatar] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<{
    kind: 'saved' | 'error';
    text: string;
  } | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  const avatarUserKey = userProfile?.uid || userProfile?.email || 'default';

  useEffect(() => {
    if (!isOpen || !userProfile) return;
    setActiveTab('profile');
    setErrorMsg(null);
    setStatusMsg(null);
    setVerifyCode('');
    setVerifyRequested(false);
    setDisplayName(userProfile.displayName);
    setChessComId(userProfile.chessComUsername || '');
    setLichessId(userProfile.lichessUsername || '');
    setPrimaryPlatform(
      userProfile.primaryPlatform ||
        (userProfile.lichessUsername && !userProfile.chessComUsername ? 'lichess' : 'chesscom')
    );
    setPreferredFormat(userProfile.preferredFormat);
    setGoal(userProfile.goal);
    const savedAvatar = loadCustomAvatar(avatarUserKey);
    const savedMeta = loadCustomAvatarMeta(avatarUserKey);
    setLocalCustomAvatar(savedAvatar);
    setAvatarFeedback(
      savedAvatar && savedMeta
        ? { kind: 'saved', text: `Saved • ${formatAvatarSizeKb(savedMeta.sizeBytes)}` }
        : null
    );
  }, [isOpen, userProfile, avatarUserKey]);

  useEffect(() => {
    if (!isOpen) return;
    const onUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userKey?: string; dataUrl?: string | null; sizeBytes?: number }>).detail;
      if (!detail || (detail.userKey && detail.userKey !== avatarUserKey)) return;
      setLocalCustomAvatar(detail.dataUrl || null);
      if (detail.dataUrl && detail.sizeBytes) {
        setAvatarFeedback({
          kind: 'saved',
          text: `Saved • ${formatAvatarSizeKb(detail.sizeBytes)}`,
        });
      }
    };
    window.addEventListener(AVATAR_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(AVATAR_UPDATED_EVENT, onUpdated);
  }, [isOpen, avatarUserKey]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  if (!isOpen || !userProfile) return null;

  const activeCustomAvatar = customAvatarUrlProp ?? localCustomAvatar;
  const effectiveAvatarSrc = activeCustomAvatar || userProfile.avatarUrl;
  const hasCustomAvatar = Boolean(activeCustomAvatar);

  const triggerAvatarPicker = () => {
    if (avatarBusy) return;
    avatarFileInputRef.current?.click();
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAvatarBusy(true);
    setAvatarFeedback(null);
    try {
      const result = await compressAvatarImage(file);
      const saved = saveCustomAvatar(result.dataUrl, result.sizeBytes, avatarUserKey);
      if (!saved.ok) {
        setAvatarFeedback({
          kind: 'error',
          text: saved.error || 'Could not save photo to browser storage.',
        });
        return;
      }
      setLocalCustomAvatar(result.dataUrl);
      setAvatarFeedback({
        kind: 'saved',
        text: `Saved • ${formatAvatarSizeKb(result.sizeBytes)}`,
      });
    } catch (err) {
      setAvatarFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Please select a valid PNG, JPG, or WebP image.',
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveCustomAvatar = () => {
    removeCustomAvatar(avatarUserKey);
    setLocalCustomAvatar(null);
    setAvatarFeedback({ kind: 'saved', text: 'Photo removed' });
  };

  const handleSaveAndResync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const trimmedId = chessComId.trim();
    const cleanId = sanitizeChessComId(trimmedId);
    if (trimmedId.length > 0 && !isValidChessComId(cleanId)) {
      setErrorMsg('Please enter a valid Chess.com ID (or leave it empty).');
      return;
    }

    const trimmedLichess = lichessId.trim();
    const cleanLichess = sanitizeLichessId(trimmedLichess);
    if (trimmedLichess.length > 0 && !isValidLichessId(cleanLichess)) {
      setErrorMsg('Please enter a valid Lichess ID (or leave it empty).');
      return;
    }

    setBusy(true);
    setStatusMsg(
      cleanId && cleanLichess
        ? 'Syncing Chess.com & Lichess profiles...'
        : cleanLichess
          ? 'Checking Lichess profile & updating your account...'
          : cleanId
            ? 'Checking Chess.com profile & updating your account...'
            : 'Saving your profile settings...'
    );
    try {
      const { user } = await resyncCurrentAccount({
        displayName: displayName.trim() || cleanId || cleanLichess || userProfile.displayName,
        chessComId: cleanId,
        lichessId: cleanLichess,
        primaryPlatform,
        preferredFormat,
        goal: goal.trim(),
        puzzleSolvedCount: Math.max(userProfile.puzzleSolvedCount ?? 0, localSolvedCount),
        puzzleStreak: Math.max(userProfile.puzzleStreak ?? 0, localStreak),
      });
      onProfileSynced(user);
      setStatusMsg(
        cleanId && cleanLichess
          ? 'Profile updated and synced with Chess.com & Lichess.'
          : cleanLichess
            ? 'Profile updated and synced with Lichess.'
            : cleanId
              ? 'Profile updated and synced with Chess.com.'
              : 'Account preferences saved.'
      );
    } catch (err) {
      setStatusMsg(null);
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Sync failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendVerifyEmail = async () => {
    if (verifyBusy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setVerifyBusy(true);
    try {
      const res = await sendEmailVerificationCode();
      setVerifyRequested(true);
      setStatusMsg(res.message);
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Could not send verification email.');
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleVerifyCode = async () => {
    if (verifyBusy) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setVerifyBusy(true);
    try {
      const { user } = await verifyEmailWithCode(verifyCode);
      onProfileSynced(user);
      setVerifyCode('');
      setVerifyRequested(false);
      setStatusMsg('Email address verified!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSignOut = () => {
    clearInMemoryAuthToken();
    onSignedOut();
    onClose();
  };

  const handleUsername = userProfile.chessComUsername
    ? `@${userProfile.chessComUsername}`
    : userProfile.email
    ? `@${userProfile.email.split('@')[0]}`
    : '@player';

  const firstSeenLabel = userProfile.createdAt
    ? new Date(
        typeof userProfile.createdAt === 'object' &&
          userProfile.createdAt !== null &&
          'seconds' in userProfile.createdAt
          ? (userProfile.createdAt as { seconds: number }).seconds * 1000
          : userProfile.createdAt
      ).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Member';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[600px] bg-[#141416] border border-white/[0.1] rounded-[24px] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Edge-to-Edge Panoramic Banner */}
        <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-[#1e2421]">
          <img
            src="/assets/aistudio/image_b8b26804.png"
            alt="Resting in a sunlit meadow beside a wooden chessboard and book"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-[50%_58%] select-none pointer-events-none"
            draggable={false}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-[#141416]/80"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 text-white/90 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Content */}
        <form onSubmit={handleSaveAndResync} className="px-5 sm:px-7 pb-6">
          <input
            ref={avatarFileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarFileChange}
            className="hidden"
            aria-label="Upload profile photo"
          />

          {/* Overlapping Circular Avatar + Manage Account / Sign Out */}
          <div className="flex flex-wrap items-end justify-between gap-3 -mt-11 relative z-10 pb-4">
            <button
              type="button"
              onClick={triggerAvatarPicker}
              disabled={avatarBusy}
              title="Upload profile photo"
              aria-label="Change profile photo"
              className="group relative rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFC] disabled:cursor-wait"
            >
              <PlayerAvatar
                src={effectiveAvatarSrc}
                username={userProfile.chessComUsername || userProfile.displayName}
                alt={userProfile.displayName}
                sizeClass="w-20 h-20 sm:w-[86px] sm:h-[86px]"
                roundedClass="rounded-full"
                borderClass="border-[4px] border-[#141416]"
                fit={hasCustomAvatar ? 'cover' : 'contain'}
                padded={!hasCustomAvatar}
                className="shadow-xl bg-[#222226]"
              />
              <span
                aria-hidden="true"
                className="absolute inset-1 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex flex-col items-center justify-center text-white"
              >
                <Camera className="w-5 h-5" />
                <span className="text-[9px] font-semibold mt-0.5 leading-none">
                  {avatarBusy ? '...' : 'Edit'}
                </span>
              </span>
            </button>

            <div className="flex items-center gap-2 pt-11 sm:pt-0">
              <button
                type="button"
                onClick={() => setActiveTab('preferences')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E1E22] hover:bg-[#27272D] border border-white/[0.1] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-400" />
                <span>Manage account</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E1E22] hover:bg-[#2B1D20] border border-white/[0.1] text-xs font-medium text-slate-200 hover:text-rose-200 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
                <span>Sign out</span>
              </button>
            </div>
          </div>

          {/* Name + Active Badge + Handle */}
          <div className="space-y-1 pb-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-tight">
                {userProfile.displayName}
              </h2>
              {userProfile.chessComTitle ? (
                <span className="px-2 py-0.5 rounded-md bg-[#B33430] text-white text-[11px] font-mono font-bold">
                  {userProfile.chessComTitle}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#1E1E22] border border-white/[0.08] text-slate-300 text-[11px] font-medium">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      userProfile.emailVerified || userProfile.role === 'admin'
                        ? 'bg-emerald-400'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    {userProfile.emailVerified || userProfile.role === 'admin' ? 'Active' : 'Pending'}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[13px] font-medium text-[#8E8E98]">{handleUsername}</p>
          </div>

          {/* Clean Horizontal Segmented Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#1D1D21] border border-white/[0.06] mb-5">
            {PROFILE_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2C2C32] text-white shadow-xs'
                      : 'text-[#8E8E98] hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="max-h-[42vh] overflow-y-auto pr-1 border-t border-white/[0.08] divide-y divide-white/[0.08]">
            {activeTab === 'profile' && (
              <>
                {/* Profile Photo Row */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-start gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6] sm:pt-2">Profile photo</span>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={triggerAvatarPicker}
                        disabled={avatarBusy}
                        title="Click to upload photo"
                        aria-label="Upload profile photo"
                        className="group relative rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFC]"
                      >
                        <PlayerAvatar
                          src={effectiveAvatarSrc}
                          username={userProfile.chessComUsername || userProfile.displayName}
                          alt={userProfile.displayName}
                          sizeClass="w-10 h-10"
                          roundedClass="rounded-full"
                          borderClass="border border-white/[0.14]"
                          fit={hasCustomAvatar ? 'cover' : 'contain'}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={triggerAvatarPicker}
                        disabled={avatarBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242429] hover:bg-[#2F2F36] border border-white/[0.1] text-xs font-medium text-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#A78BFA]" />
                        <span>{avatarBusy ? 'Compressing...' : 'Upload Photo'}</span>
                      </button>

                      {hasCustomAvatar && (
                        <button
                          type="button"
                          onClick={handleRemoveCustomAvatar}
                          disabled={avatarBusy}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {avatarFeedback && (
                      <p
                        className={`text-[11px] font-medium ${
                          avatarFeedback.kind === 'saved'
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {avatarFeedback.text}
                      </p>
                    )}
                    {!avatarFeedback && (
                      <p className="text-[11px] text-[#7A7A86]">
                        PNG, JPG, or WebP · Auto-cropped &amp; saved locally under 100 KB
                      </p>
                    )}
                  </div>
                </div>

                {/* Display Name Row */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <label htmlFor="profile-display-name" className="text-xs font-medium text-[#9A9AA6]">
                    Display name
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your display name"
                    className="w-full max-w-xs px-3 py-1.5 rounded-lg bg-[#1D1D21] border border-white/[0.1] text-xs sm:text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-[#7C5CFC]"
                  />
                </div>

                {/* Email Address Row */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-start gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6] sm:pt-1">Email address</span>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] text-white">
                      <span className="truncate">{userProfile.email || 'No email added'}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#232328] border border-white/[0.08] text-[10px] font-medium text-slate-300">
                        Primary
                      </span>
                      {userProfile.emailVerified && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                          <MailCheck className="w-3.5 h-3.5" />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>
                    {userProfile.email && !userProfile.emailVerified && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleSendVerifyEmail}
                          disabled={verifyBusy || cooldownSec > 0}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            {verifyBusy ? 'Sending code...' : verifyRequested ? 'Resend verification code' : 'Verify email address'}
                          </span>
                        </button>
                        {verifyRequested && (
                          <div className="flex items-center gap-2 max-w-xs">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={verifyCode}
                              onChange={(e) => setVerifyCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                              placeholder="6-digit code"
                              className="flex-1 px-3 py-1.5 rounded-lg bg-[#1D1D21] border border-white/[0.14] text-xs font-mono tracking-widest text-white focus:outline-none focus:border-[#7C5CFC]"
                            />
                            <button
                              type="button"
                              onClick={handleVerifyCode}
                              disabled={verifyBusy || verifyCode.length !== 6}
                              className="px-3 py-1.5 rounded-lg bg-[#7C5CFC] hover:bg-[#6D4DF0] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                            >
                              Confirm
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Chess.com ID Row */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-start gap-3">
                  <label htmlFor="profile-chesscom-id" className="text-xs font-medium text-[#9A9AA6] sm:pt-1.5">
                    Chess.com ID
                  </label>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 max-w-xs">
                      <input
                        id="profile-chesscom-id"
                        type="text"
                        maxLength={64}
                        value={chessComId}
                        onChange={(e) => setChessComId(e.target.value)}
                        placeholder="Enter Chess.com username"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#1D1D21] border border-white/[0.1] text-xs sm:text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-[#7C5CFC]"
                      />
                      <button
                        type="button"
                        onClick={() => setPrimaryPlatform('chesscom')}
                        className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 cursor-pointer transition-colors ${
                          primaryPlatform === 'chesscom'
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                            : 'bg-[#232328] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        {primaryPlatform === 'chesscom' ? 'Primary' : 'Set Primary'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Lichess ID Row */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-start gap-3">
                  <label htmlFor="profile-lichess-id" className="text-xs font-medium text-[#9A9AA6] sm:pt-1.5">
                    Lichess ID
                  </label>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 max-w-xs">
                      <input
                        id="profile-lichess-id"
                        type="text"
                        maxLength={64}
                        value={lichessId}
                        onChange={(e) => setLichessId(e.target.value)}
                        placeholder="Enter Lichess username"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#1D1D21] border border-white/[0.1] text-xs sm:text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-[#7C5CFC]"
                      />
                      <button
                        type="button"
                        onClick={() => setPrimaryPlatform('lichess')}
                        className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 cursor-pointer transition-colors ${
                          primaryPlatform === 'lichess'
                            ? 'bg-violet-500/20 border-violet-400/50 text-violet-300'
                            : 'bg-[#232328] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        {primaryPlatform === 'lichess' ? 'Primary' : 'Set Primary'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Connected Accounts Row */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-start gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Connected accounts</span>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] text-slate-200">
                      <span className="w-4 h-4 rounded-full bg-white text-[#141416] text-[10px] font-black inline-flex items-center justify-center shrink-0">
                        G
                      </span>
                      <span className="font-medium text-white">Google</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-[#9A9AA6] truncate">{userProfile.email || 'Connected'}</span>
                    </div>
                    {userProfile.chessComUsername && (
                      <a
                        href={userProfile.chessComUrl || `https://www.chess.com/member/${userProfile.chessComUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors mr-3"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                        <span>chess.com/member/{userProfile.chessComUsername}</span>
                      </a>
                    )}
                    {userProfile.lichessUsername && (
                      <a
                        href={userProfile.lichessUrl || `https://lichess.org/@/${userProfile.lichessUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-violet-400" />
                        <span>lichess.org/@/{userProfile.lichessUsername}</span>
                      </a>
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'security' && (
              <>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Email status</span>
                  <span className={`text-xs font-semibold ${userProfile.emailVerified ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {userProfile.emailVerified ? 'Verified and active' : 'Verification pending'}
                  </span>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Member since</span>
                  <span className="text-xs sm:text-[13px] text-white">{firstSeenLabel}</span>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Session</span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B1D20] hover:bg-[#3A2428] border border-rose-500/30 text-xs font-medium text-rose-200 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out of this device</span>
                  </button>
                </div>
              </>
            )}

            {activeTab === 'ratings' && (
              <div className="py-4 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: 'Rapid', val: userProfile.ratings?.rapid, best: userProfile.ratings?.bestRapid },
                    { label: 'Blitz', val: userProfile.ratings?.blitz, best: userProfile.ratings?.bestBlitz },
                    { label: 'Bullet', val: userProfile.ratings?.bullet, best: userProfile.ratings?.bestBullet },
                    { label: 'Daily', val: userProfile.ratings?.daily },
                  ].map((r) => (
                    <div
                      key={r.label}
                      className="rounded-xl bg-[#1D1D21] border border-white/[0.08] px-3 py-2.5 text-center"
                    >
                      <div className="text-[11px] text-[#9A9AA6]">{r.label}</div>
                      <div className="text-sm font-semibold text-white mt-0.5 tabular-nums">
                        {r.val ?? '—'}
                      </div>
                      {r.best && <div className="text-[10px] text-slate-500 tabular-nums">Peak {r.best}</div>}
                    </div>
                  ))}
                </div>

                {userProfile.lichessUsername && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-violet-300">
                      Lichess Ratings (@{userProfile.lichessUsername})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { label: 'Rapid', val: userProfile.lichessRatings?.rapid },
                        { label: 'Blitz', val: userProfile.lichessRatings?.blitz },
                        { label: 'Bullet', val: userProfile.lichessRatings?.bullet },
                        { label: 'Classical', val: userProfile.lichessRatings?.classical },
                      ].map((r) => (
                        <div
                          key={r.label}
                          className="rounded-xl bg-[#1D1D21] border border-violet-500/20 px-3 py-2.5 text-center"
                        >
                          <div className="text-[11px] text-[#9A9AA6]">{r.label}</div>
                          <div className="text-sm font-semibold text-white mt-0.5 tabular-nums">
                            {r.val ?? '—'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#1D1D21] border border-white/[0.08] p-3 flex items-center justify-between">
                    <span className="text-xs text-[#9A9AA6]">Puzzles solved</span>
                    <span className="text-sm font-bold text-white tabular-nums">
                      {userProfile.puzzleSolvedCount ?? localSolvedCount}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#1D1D21] border border-white/[0.08] p-3 flex items-center justify-between">
                    <span className="text-xs text-[#9A9AA6]">Active streak</span>
                    <span className="text-sm font-bold text-amber-400 inline-flex items-center gap-1 tabular-nums">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{userProfile.puzzleStreak ?? localStreak}d</span>
                    </span>
                  </div>
                </div>

                {userProfile.studySummary && (
                  <div className="rounded-xl bg-[#1D1D21] border border-white/[0.08] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                        <span>100-Game Snapshot · {userProfile.studySummary.winRate}% Win Rate</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenFullStudy(userProfile.chessComUsername);
                          onClose();
                        }}
                        className="text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer"
                      >
                        Full Study →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] text-slate-300">
                      <div className="truncate">
                        <span className="text-slate-500">White:</span> {userProfile.studySummary.topWhiteOpening}
                      </div>
                      <div className="truncate">
                        <span className="text-slate-500">Black:</span> {userProfile.studySummary.topBlackOpening}
                      </div>
                      <div className="truncate">
                        <span className="text-slate-500">Weakness:</span> {userProfile.studySummary.mostMistakePhase}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'preferences' && (
              <>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Preferred format</span>
                  <div className="max-w-xs">
                    <ScrollableDropdown
                      options={[
                        { value: 'rapid', label: 'Rapid Focus' },
                        { value: 'blitz', label: 'Blitz Focus' },
                        { value: 'bullet', label: 'Bullet Focus' },
                        { value: 'daily', label: 'Daily Focus' },
                      ]}
                      value={preferredFormat}
                      onChange={(val) => setPreferredFormat(val as PreferredFormat)}
                      ariaLabel="Preferred Format"
                      variant="dark"
                    />
                  </div>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <label htmlFor="profile-goal" className="text-xs font-medium text-[#9A9AA6]">
                    Training goal
                  </label>
                  <input
                    id="profile-goal"
                    type="text"
                    maxLength={160}
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="Your rating goal"
                    className="w-full max-w-xs px-3 py-1.5 rounded-lg bg-[#1D1D21] border border-white/[0.1] text-xs sm:text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-[#7C5CFC]"
                  />
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Country</span>
                  <span className="inline-flex items-center gap-2 text-xs sm:text-[13px] text-white">
                    <Globe className="w-4 h-4 text-[#38BDF8]" />
                    <span>{userProfile.chessComCountry || 'International'}</span>
                  </span>
                </div>
              </>
            )}

            {activeTab === 'connected' && (
              <>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Google</span>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-slate-200">
                    <span className="w-4 h-4 rounded-full bg-white text-[#141416] text-[10px] font-black inline-flex items-center justify-center shrink-0">
                      G
                    </span>
                    <span className="truncate">{userProfile.email || 'Connected'}</span>
                  </div>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Chess.com</span>
                  {userProfile.chessComUsername ? (
                    <a
                      href={userProfile.chessComUrl || `https://www.chess.com/member/${userProfile.chessComUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] text-emerald-400 hover:underline"
                    >
                      <span>@{userProfile.chessComUsername}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Connect Chess.com ID</span>
                    </button>
                  )}
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-3">
                  <span className="text-xs font-medium text-[#9A9AA6]">Lichess</span>
                  {userProfile.lichessUsername ? (
                    <a
                      href={userProfile.lichessUrl || `https://lichess.org/@/${userProfile.lichessUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] text-violet-400 hover:underline"
                    >
                      <span>@{userProfile.lichessUsername}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Connect Lichess ID</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Alerts & Bottom Action Footer */}
          <div className="pt-4 space-y-3 border-t border-white/[0.08]">
            {cooldownSec > 0 && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-950/40 border border-rose-500/30 p-2.5 text-xs text-rose-300">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Server cooldown active: wait {cooldownSec}s before retrying sync.</span>
              </div>
            )}
            {statusMsg && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-950/40 border border-emerald-500/30 p-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="rounded-lg bg-rose-950/40 border border-rose-500/30 p-2.5 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#232328] hover:bg-[#2C2C32] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || cooldownSec > 0}
                className="px-4 py-2 rounded-lg bg-[#7C5CFC] hover:bg-[#6D4DF0] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
              >
                {busy ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span>Save changes</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
