import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  Shield,
  X,
} from 'lucide-react';
import {
  CoachMarkPreStudyBundle,
  ServerCooldownError,
  analyzeChessComAccountForCoachMark,
  checkVerificationEmailDelivery,
  confirmPasswordReset,
  fetchAuthChallenge,
  loginWithAccount,
  requestPasswordResetCode,
  sendEmailVerificationCode,
  signupWithAutoSync,
  syncCompletedCoachMarkAnalysis,
  verifyEmailWithCode,
} from '../services/authClient';
import {
  AppUserProfile,
  PreferredFormat,
  ensureGoogleUserProfile,
} from '../services/userProfileService';
import { signInWithGooglePopup } from '../lib/firebase';
import { WhiteKnightLogo } from './LoveChessLogo';
import { Sparkles, Volume2 } from 'lucide-react';
import { speakAsMark, stopMarkVoice } from '../utils/coachMarkVoice';
import { ScrollableDropdown } from './ScrollableDropdown';

interface AuthPageProps {
  mode: 'login' | 'signup';
  onSwitchMode: (nextMode: 'login' | 'signup') => void;
  onBack: () => void;
  localSolvedCount: number;
  localStreak: number;
  onAuthenticated: (user: AppUserProfile) => void;
}

const SLIDES = [
  {
    title: 'Master Every Critical Move',
    body: 'Analyze your Chess.com games move by move and let Coach Mark explain where the game turned.',
  },
  {
    title: 'Study Your Last 100 Games',
    body: 'Check any Chess.com profile to uncover top openings, phase mistakes, and rating trends.',
  },
  {
    title: 'Challenge Your Own Clone Bot',
    body: 'Train against bots tuned to real player openings and endgame habits — including your own style.',
  },
  {
    title: 'Curated Tactical Puzzles',
    body: 'Build pattern recognition across curated levels and track your solving streak effortlessly.',
  },
];

export const AuthPage: React.FC<AuthPageProps> = ({
  mode,
  onSwitchMode,
  onBack,
  localSolvedCount,
  localStreak,
  onAuthenticated,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);

  // Auth form fields
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [chessComId, setChessComId] = useState('');
  const [lichessId, setLichessId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preferredFormat, setPreferredFormat] = useState<PreferredFormat>('rapid');
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Forgot password / email verification recovery state
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Sign-up / unverified-login email verification state
  const [verifyEmailMode, setVerifyEmailMode] = useState(false);
  const [verifyTargetEmail, setVerifyTargetEmail] = useState('');
  const [verifyOtpCode, setVerifyOtpCode] = useState('');
  const [otpDeliveryState, setOtpDeliveryState] = useState<{
    status: 'sending' | 'sent' | 'failed' | 'unknown';
    reason?: string;
  }>({ status: 'sending' });

  // Coach Mark live background analysis during OTP waiting window
  const [otpAnalysisHandle, setOtpAnalysisHandle] = useState('');
  const [otpAnalysisBusy, setOtpAnalysisBusy] = useState(false);
  const [otpAnalysisError, setOtpAnalysisError] = useState<string | null>(null);
  const [otpStudyBundle, setOtpStudyBundle] = useState<CoachMarkPreStudyBundle | null>(null);

  const [challengeToken, setChallengeToken] = useState('');

  // Submission & 240s cooldown state
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const runCoachMarkOtpWindowStudy = async (handleRaw: string) => {
    const clean = handleRaw.trim();
    if (!clean) return;
    setOtpAnalysisBusy(true);
    setOtpAnalysisError(null);
    try {
      const bundle = await analyzeChessComAccountForCoachMark(clean);
      setOtpStudyBundle(bundle);
    } catch (err) {
      setOtpAnalysisError(
        err instanceof Error ? err.message : 'Could not load Chess.com games right now.'
      );
    } finally {
      setOtpAnalysisBusy(false);
    }
  };

  const loadNewChallenge = async (playerHint = '') => {
    try {
      const ch = await fetchAuthChallenge(playerHint);
      setChallengeToken(ch.challengeToken);
      if (ch.cooldownSecondsRemaining > 0) {
        setCooldownSec(ch.cooldownSecondsRemaining);
      }
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
      }
    }
  };

  useEffect(() => {
    setErrorMsg(null);
    setStatusMessage(null);
    setForgotMode(false);
    setVerifyEmailMode(false);
    setVerifyOtpCode('');
    setOtpStudyBundle(null);
    setOtpAnalysisError(null);
    setResetStep('request');
    void loadNewChallenge(email || identifier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (!verifyEmailMode) return;
    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      const res = await checkVerificationEmailDelivery();
      if (cancelled) return;
      setOtpDeliveryState(res);
      attempts += 1;
      if (res.status === 'sending' && attempts < 12) {
        window.setTimeout(() => void poll(), 1200);
      }
    };
    const timer = window.setTimeout(() => void poll(), 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopMarkVoice();
    };
  }, [verifyEmailMode]);

  // Countdown tick for 240-second server-load cooldown
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  // Auto-advance decorative showcase slide subtly every 5.5s
  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  const formatCooldown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMessage(null);

    if (mode === 'signup' && password.length < 8) {
      setErrorMsg('Use at least 8 characters for your LOVE CHESS password.');
      return;
    }

    if (mode === 'signup' && !agreedToPrivacy) {
      setErrorMsg('Please agree to the Privacy Policy to create your account.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        setStatusMessage('Creating your account immediately...');
        const res = await signupWithAutoSync({
          email,
          displayName,
          chessComId,
          lichessId,
          primaryPlatform: lichessId.trim() && !chessComId.trim() ? 'lichess' : 'chesscom',
          password,
          preferredFormat,
          goal: 'Reach the next rating milestone',
          challengeToken,
          humanChecked: true,
          website: websiteHoneypot,
          localSolvedCount,
          localStreak,
        });
        if (res.requiresEmailVerification) {
          setVerifyEmailMode(true);
          setVerifyTargetEmail(res.user.email || email.trim().toLowerCase());
          setVerifyOtpCode('');
          setOtpDeliveryState({ status: 'sending' });
          setStatusMessage(
            res.message || 'Account created! Enter the 6-digit code arriving in your inbox.'
          );
          const initialHandle = chessComId.trim() || res.user.chessComUsername || '';
          if (initialHandle) {
            setOtpAnalysisHandle(initialHandle);
            void runCoachMarkOtpWindowStudy(initialHandle);
          }
          return;
        }
        onAuthenticated(res.user);
      } else {
        setStatusMessage('Signing in to LOVE CHESS...');
        const res = await loginWithAccount({
          identifier,
          password,
          challengeToken,
          humanChecked: true,
          website: websiteHoneypot,
        });
        if (res.requiresEmailVerification) {
          setVerifyEmailMode(true);
          setVerifyTargetEmail(res.user.email || identifier.trim().toLowerCase());
          setVerifyOtpCode('');
          setOtpDeliveryState({ status: 'sending' });
          setStatusMessage(
            res.message || 'Enter the 6-digit verification code sent to your email.'
          );
          if (res.user.chessComUsername) {
            setOtpAnalysisHandle(res.user.chessComUsername);
            void runCoachMarkOtpWindowStudy(res.user.chessComUsername);
          }
          return;
        }
        onAuthenticated(res.user);
      }
    } catch (err) {
      setStatusMessage(null);
      void loadNewChallenge(mode === 'signup' ? email : identifier);

      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to authenticate.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRequestResetCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const targetEmail = (recoveryEmail || identifier).trim();
      setRecoveryEmail(targetEmail);
      const res = await requestPasswordResetCode(targetEmail, websiteHoneypot);
      setStatusMessage(res.message);
      setResetStep('verify');
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to send verification code.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMessage(null);

    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await confirmPasswordReset({
        email: recoveryEmail,
        code: resetCode,
        newPassword,
      });
      setForgotMode(false);
      setResetStep('request');
      setIdentifier(recoveryEmail.trim());
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStatusMessage(res.message);
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMessage(null);

    if (verifyOtpCode.length !== 6) {
      setErrorMsg('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setBusy(true);
    try {
      const verified = await verifyEmailWithCode(verifyOtpCode);
      let finalUser = verified.user;
      if (otpStudyBundle) {
        const syncedUser = await syncCompletedCoachMarkAnalysis(otpStudyBundle);
        if (syncedUser) finalUser = syncedUser;
      }
      setVerifyEmailMode(false);
      setVerifyOtpCode('');
      onAuthenticated(finalUser);
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to verify email code.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerificationCode = async () => {
    if (busy || cooldownSec > 0) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setOtpDeliveryState({ status: 'sending' });
    setBusy(true);
    try {
      const res = await sendEmailVerificationCode();
      setStatusMessage(res.message);
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to resend verification code.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy || cooldownSec > 0) return;
    if (mode === 'signup' && !agreedToPrivacy) {
      setErrorMsg('Please agree to the Privacy Policy before creating an account.');
      return;
    }
    setErrorMsg(null);
    setStatusMessage('Opening Google Sign-In...');
    setBusy(true);
    try {
      const fbUser = await signInWithGooglePopup();
      let localIds: number[] = [];
      try {
        const raw = localStorage.getItem('love_chess_solved_puzzle_ids_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localIds = parsed.filter((n) => typeof n === 'number' && Number.isInteger(n) && n > 0);
          }
        }
      } catch {
        // ignore storage errors
      }
      const profile = await ensureGoogleUserProfile(fbUser, {
        solved: localSolvedCount,
        streak: localStreak,
        solvedIds: localIds,
      });
      setStatusMessage(null);
      onAuthenticated(profile);
    } catch (err) {
      setStatusMessage(null);
      const code = (err as { code?: string } | null)?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google sign-in window was closed before finishing.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setErrorMsg(
          `Google sign-in is not yet authorized for "${host}". Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setBusy(false);
    }
  };

  const activeSlide = SLIDES[slideIdx];

  return (
    <div className="min-h-[100dvh] md:min-h-screen w-full bg-white md:bg-[#666969] md:dark:bg-[#141C22] flex items-stretch md:items-center justify-center p-0 md:p-8">
      <div className="w-full max-w-[940px] rounded-none md:rounded-xl overflow-hidden md:shadow-[0_30px_70px_-14px_rgba(0,0,0,0.48)] flex flex-col md:grid md:grid-cols-2 min-h-[100dvh] md:min-h-0 bg-white">
        {/* Left Sage-Mint Illustrated Panel (Desktop / Tablet >= md) */}
        <div className="hidden md:flex bg-[#A4C6B8] p-11 flex-col justify-between items-center text-center relative min-h-[600px]">
          <div className="w-full flex justify-start">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-display font-extrabold text-white/95 hover:text-white bg-black/10 hover:bg-black/20 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          </div>

          {/* Flat Botanical & Chess Character Vector Artwork */}
          <div className="my-4 w-full max-w-[270px] flex items-center justify-center">
            <svg viewBox="0 0 280 260" className="w-full h-auto drop-shadow-sm" aria-hidden="true">
              <ellipse cx="140" cy="236" rx="74" ry="8" fill="#89AE9F" />
              <path
                d="M140 226 C138 175 130 120 156 58"
                fill="none"
                stroke="#5F7E6D"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M138 182 C110 158 94 128 96 86"
                fill="none"
                stroke="#5F7E6D"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M144 150 C176 130 194 106 202 80"
                fill="none"
                stroke="#5F7E6D"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <ellipse cx="122" cy="112" rx="14" ry="7" transform="rotate(-32 122 112)" fill="#779C85" />
              <ellipse cx="164" cy="102" rx="15" ry="7" transform="rotate(28 164 102)" fill="#779C85" />
              <ellipse cx="182" cy="134" rx="13" ry="6" transform="rotate(18 182 134)" fill="#6B8E78" />
              <ellipse cx="102" cy="146" rx="12" ry="6" transform="rotate(-24 102 146)" fill="#6B8E78" />
              <path d="M92 92 C78 74 90 54 108 62 C118 54 134 72 116 94 Z" fill="#E4526D" />
              <path d="M196 86 C188 68 206 58 214 68 C224 62 232 76 218 90 Z" fill="#EE956D" />
              <circle cx="156" cy="48" r="9" fill="#FBE58C" />
              <circle cx="174" cy="58" r="7" fill="#FFFDF5" />
              <circle cx="136" cy="60" r="6" fill="#FFFDF5" />
              <path d="M108 42 C102 30 116 24 120 34 C126 28 134 38 122 48 Z" fill="#9E243B" />
              <path d="M72 232 V210" stroke="#5F7E6D" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="72" cy="206" r="5.5" fill="#FFFDF7" />
              <circle cx="72" cy="206" r="2" fill="#F4C55A" />
              <path d="M214 232 V208" stroke="#5F7E6D" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M206 206 C206 196 222 196 222 206 C222 214 206 214 206 206 Z" fill="#F7DC79" />
              <g transform="translate(86, 114)">
                <path d="M76 82 C106 58 134 62 128 84 C118 98 92 96 76 90 Z" fill="#9B233D" />
                <path d="M72 74 C98 44 126 42 120 62 C110 78 88 84 72 80 Z" fill="#EE834E" />
                <path d="M68 66 C86 30 112 28 106 48 C98 64 82 74 68 72 Z" fill="#F5AC69" />
                <path
                  d="M24 114 C24 104 34 99 44 99 H72 C82 99 90 105 90 114 V120 H24 V114 Z"
                  fill="#FFFDF8"
                  stroke="#5F7E6D"
                  strokeWidth="2.5"
                />
                <path
                  d="M34 99 C33 78 44 68 42 52 C35 56 26 62 17 64 C11 65 6 60 8 54 C11 46 21 36 28 24 C29 18 33 11 40 9 C42 14 45 17 48 19 C54 12 62 10 66 13 C67 19 65 24 63 27 C84 34 92 60 80 99 H34 Z"
                  fill="#E49E72"
                  stroke="#5F7E6D"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <path d="M44 68 C56 64 70 72 68 88 C62 96 46 94 40 84 Z" fill="#A32C44" />
                <circle cx="38" cy="27" r="6.5" fill="#FFFFFF" />
                <circle cx="37" cy="27" r="3" fill="#22302B" />
                <circle cx="36" cy="26" r="1" fill="#FFFFFF" />
              </g>
            </svg>
          </div>

          <div className="space-y-2.5 max-w-[300px]">
            <h2 className="text-xl sm:text-2xl font-display font-black text-white tracking-tight">
              {activeSlide.title}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-white/90 leading-relaxed">
              {activeSlide.body}
            </p>
            <div className="flex items-center justify-center gap-2 pt-3">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    slideIdx === idx ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right Clean White Auth Form Panel (Single-viewport 100dvh on mobile) */}
        <div className="bg-white flex-1 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-8 md:p-11 flex flex-col justify-between text-[#1E293B]">
          {/* Compact Mobile Header Row */}
          <div className="flex items-center justify-between md:hidden pb-2 border-b border-[#E4E9F1]">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#334155] hover:text-[#0F172A] px-2.5 py-1.5 rounded-lg border border-[#E4E9F1] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <div className="inline-flex items-center gap-1.5 select-none">
              <WhiteKnightLogo size="sm" />
              <span className="text-sm font-display font-black tracking-tight love-chess-gradient">
                LOVE CHESS
              </span>
            </div>
            <div className="w-[56px]" aria-hidden="true" />
          </div>

          <div className="flex flex-col items-center text-center pt-2 md:pt-1">
            <div className="hidden md:inline-flex love-chess-brand items-center gap-2.5 cursor-pointer select-none">
              <WhiteKnightLogo size="sm" />
              <span className="text-2xl font-display font-black tracking-tight love-chess-gradient">
                LOVE CHESS
              </span>
            </div>
            <h1 className="text-lg sm:text-xl md:text-base font-display font-extrabold md:font-bold text-[#0F172A] md:text-[#64748B] md:mt-3">
              {verifyEmailMode
                ? 'Verify your Email address'
                : forgotMode
                  ? 'Recover your password'
                  : mode === 'login'
                    ? 'Sign in with your Email'
                    : 'Create your Email account'}
            </h1>
            <p className="md:hidden text-[11.5px] font-medium text-[#64748B] mt-0.5">
              {mode === 'login'
                ? 'Sync puzzles, game reviews, and ratings across devices.'
                : 'Quick setup using your email address.'}
            </p>
          </div>

          {verifyEmailMode ? (
            <div className="space-y-4 my-4">
              <form onSubmit={handleVerifyEmailSubmit} className="space-y-3.5">
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 flex items-start gap-2.5 text-xs font-semibold text-[#475569]">
                  <MailCheck className="w-4 h-4 text-[#58CC02] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div>
                      Your account is created! We are delivering a 6-digit verification code to{' '}
                      <strong className="text-[#1E293B]">{verifyTargetEmail}</strong>.
                    </div>
                    <div className="text-[11px] font-bold">
                      {otpDeliveryState.status === 'sending' && (
                        <span className="text-[#0E7EB5]">
                          Dispatching OTP to inbox right now...
                        </span>
                      )}
                      {otpDeliveryState.status === 'sent' && (
                        <span className="text-[#2F6E00]">
                          OTP code sent! Check your inbox or spam folder.
                        </span>
                      )}
                      {otpDeliveryState.status === 'failed' && (
                        <span className="text-[#C41C1C]">
                          {otpDeliveryState.reason ||
                            'Email delivery hit a snag — tap Resend code below.'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Coach Mark Game Analysis During OTP Receiving Window */}
                <div className="rounded-2xl bg-[#F4F8FB] border-2 border-[#D9E7F2] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/src/assets/images/coach_mark_avatar_1797335697439.jpg"
                      alt="Coach Mark"
                      className="w-9 h-9 rounded-full object-cover border-2 border-[#58CC02] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-display font-black text-[#1E293B] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#1CB0F6] shrink-0" />
                        <span>Coach Mark · OTP Window Analysis</span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#64748B]">
                        {otpAnalysisBusy
                          ? `Analyzing ${otpAnalysisHandle}'s recent games while your OTP arrives...`
                          : otpStudyBundle?.studyReport
                            ? `Ready! Studied ${otpStudyBundle.studyReport.gamesStudied} games for ${otpStudyBundle.canonicalUsername}.`
                            : 'Analyze your Chess.com games while waiting for your 6-digit code'}
                      </div>
                    </div>
                  </div>

                  {!otpStudyBundle?.studyReport && !otpAnalysisBusy && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={otpAnalysisHandle}
                        onChange={(e) => setOtpAnalysisHandle(e.target.value)}
                        placeholder="Chess.com username (e.g. Hikaru)"
                        aria-label="Chess.com username for Coach Mark analysis during OTP wait"
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white border border-[#DCE2E8] text-xs font-bold text-[#1E293B] focus:outline-none focus:border-[#1CB0F6]"
                      />
                      <button
                        type="button"
                        onClick={() => void runCoachMarkOtpWindowStudy(otpAnalysisHandle)}
                        disabled={!otpAnalysisHandle.trim() || otpAnalysisBusy}
                        className="px-3 py-1.5 rounded-xl bg-[#1CB0F6] hover:bg-[#179FE0] text-white text-[11px] font-display font-black cursor-pointer disabled:opacity-45 whitespace-nowrap"
                      >
                        Analyze Now
                      </button>
                    </div>
                  )}

                  {otpAnalysisBusy && (
                    <div className="h-2 rounded-full bg-[#DCE2E8] overflow-hidden">
                      <div className="h-full w-2/3 bg-gradient-to-r from-[#58CC02] via-[#1CB0F6] to-[#7C4DFF] animate-pulse rounded-full" />
                    </div>
                  )}

                  {otpAnalysisError && (
                    <div className="text-[11px] font-bold text-[#C41C1C]">
                      {otpAnalysisError}
                    </div>
                  )}

                  {otpStudyBundle?.studyReport && (
                    <div className="rounded-xl bg-white border border-[#DCE2E8] p-2.5 space-y-2 text-[11px]">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-[#F8FAFC] py-1 px-1.5">
                          <div className="text-[10px] font-bold text-[#64748B]">Win Rate</div>
                          <div className="font-mono font-black text-[#2F6E00]">
                            {otpStudyBundle.studyReport.winRate}%
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F8FAFC] py-1 px-1.5">
                          <div className="text-[10px] font-bold text-[#64748B]">Focus Phase</div>
                          <div className="font-display font-black text-[#C41C1C]">
                            {otpStudyBundle.studyReport.mostMistakePhase}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F8FAFC] py-1 px-1.5">
                          <div className="text-[10px] font-bold text-[#64748B]">Top Opening</div>
                          <div className="font-display font-black text-[#0E7EB5] truncate">
                            {otpStudyBundle.studyReport.mostPlayedOverall[0]?.name || 'Balanced'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-start justify-between gap-2 text-[#475569] font-semibold leading-snug">
                        <p className="line-clamp-3">
                          <strong className="text-[#1E293B]">Coach Mark:</strong>{' '}
                          {otpStudyBundle.studyReport.improvementGuide[0]?.detail ||
                            otpStudyBundle.studyReport.summaryNarrative}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            speakAsMark(
                              `Hey ${otpStudyBundle.canonicalUsername}, while your code arrives I checked ${otpStudyBundle.studyReport?.gamesStudied} of your games! Your win rate is ${otpStudyBundle.studyReport?.winRate} percent, and your biggest edge is fixing ${otpStudyBundle.studyReport?.mostMistakePhase} accuracy. ${otpStudyBundle.studyReport?.improvementGuide[0]?.detail || ''}`
                            )
                          }
                          title="Listen to Coach Mark"
                          aria-label="Listen to Coach Mark"
                          className="p-1.5 rounded-lg bg-[#E8F7FE] text-[#0E7EB5] hover:bg-[#1CB0F6] hover:text-white shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-[#94A3B8]">
                      6-Digit Verification Code *
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleResendVerificationCode()}
                      disabled={busy || cooldownSec > 0}
                      className="text-[11px] font-display font-extrabold text-[#1CB0F6] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Resend code
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    required
                    autoFocus
                    maxLength={6}
                    value={verifyOtpCode}
                    onChange={(e) =>
                      setVerifyOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                    }
                    placeholder="123456"
                    className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 text-base font-mono font-black tracking-[0.35em] text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                  />
                </div>

                {cooldownSec > 0 && (
                  <div className="rounded-lg bg-[#FFF0F0] border border-[#FCA5A5] px-3 py-2 flex items-center gap-2 text-xs font-extrabold text-[#B91C1C]">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      Server load cooldown active: wait {formatCooldown(cooldownSec)} before retrying.
                    </span>
                  </div>
                )}

                {statusMessage && (
                  <div className="rounded-lg bg-[#EEFAD9] border border-[#B3E87E] px-3 py-2 text-xs font-extrabold text-[#2F6E00]">
                    {statusMessage}
                  </div>
                )}

                {errorMsg && cooldownSec === 0 && (
                  <div className="rounded-lg bg-[#FFECEC] border border-[#FFA6A6] px-3 py-2 text-xs font-extrabold text-[#C41C1C]">
                    {errorMsg}
                  </div>
                )}

                <div className="pt-1 flex flex-col gap-2.5">
                  <button
                    type="submit"
                    disabled={busy || cooldownSec > 0 || verifyOtpCode.length !== 6}
                    className="w-full px-6 py-3 rounded-2xl bg-[#191D28] hover:bg-[#282E3E] text-white font-display font-bold text-sm sm:text-base transition-all shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    <MailCheck className="w-4 h-4" />
                    <span>{busy ? 'Verifying...' : 'Verify Email & Continue'}</span>
                  </button>

                  <div className="flex items-center justify-between text-xs font-bold pt-1">
                    <span className="text-[#94A3B8]">Expires in 10 minutes</span>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyEmailMode(false);
                        setVerifyOtpCode('');
                        setErrorMsg(null);
                        setStatusMessage(null);
                      }}
                      className="text-[#4E6C62] font-display font-extrabold underline hover:text-[#1E293B] cursor-pointer"
                    >
                      Back to {mode === 'login' ? 'Log In' : 'Sign Up'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          ) : forgotMode ? (
            <form
              onSubmit={
                resetStep === 'request' ? handleRequestResetCode : handleConfirmPasswordReset
              }
              className="space-y-4 my-6"
            >
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 flex items-start gap-2.5 text-xs font-semibold text-[#475569]">
                <MailCheck className="w-4 h-4 text-[#58CC02] shrink-0 mt-0.5" />
                <span>
                  {resetStep === 'request'
                    ? 'Enter your registered email address and we will send a 6-digit verification code to reset your password.'
                    : `Enter the 6-digit verification code sent to ${recoveryEmail} along with your new password.`}
                </span>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-[#94A3B8]">
                  Registered Email Address *
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                />
              </div>

              {resetStep === 'verify' && (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        6-Digit Verification Code *
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleRequestResetCode()}
                        disabled={busy || cooldownSec > 0}
                        className="text-[11px] font-display font-extrabold text-[#1CB0F6] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Resend code
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      required
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 text-sm font-mono font-black tracking-[0.35em] text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        New Password *
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        Confirm New Password *
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                      />
                    </div>
                  </div>
                </>
              )}

              {cooldownSec > 0 && (
                <div className="rounded-lg bg-[#FFF0F0] border border-[#FCA5A5] px-3 py-2 flex items-center gap-2 text-xs font-extrabold text-[#B91C1C]">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    Server load cooldown active: wait {formatCooldown(cooldownSec)} before retrying.
                  </span>
                </div>
              )}

              {statusMessage && (
                <div className="rounded-lg bg-[#EEFAD9] border border-[#B3E87E] px-3 py-2 text-xs font-extrabold text-[#2F6E00]">
                  {statusMessage}
                </div>
              )}

              {errorMsg && cooldownSec === 0 && (
                <div className="rounded-lg bg-[#FFECEC] border border-[#FFA6A6] px-3 py-2 text-xs font-extrabold text-[#C41C1C]">
                  {errorMsg}
                </div>
              )}

              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="submit"
                  disabled={busy || cooldownSec > 0}
                  className="w-full px-6 py-3 rounded-2xl bg-[#191D28] hover:bg-[#282E3E] text-white font-display font-bold text-sm sm:text-base transition-all shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {busy
                      ? 'Working...'
                      : resetStep === 'request'
                        ? 'Send Verification Code'
                        : 'Verify Email & Reset Password'}
                  </span>
                </button>

                <div className="flex items-center justify-between text-xs font-bold pt-1">
                  {resetStep === 'request' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setResetStep('verify');
                      }}
                      className="text-[#1CB0F6] hover:underline cursor-pointer"
                    >
                      Already have a code?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setResetStep('request');
                      }}
                      className="text-[#64748B] hover:underline cursor-pointer"
                    >
                      Change email
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setErrorMsg(null);
                      setStatusMessage(null);
                    }}
                    className="text-[#4E6C62] font-display font-extrabold underline hover:text-[#1E293B] cursor-pointer"
                  >
                    Back to Log In
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-center space-y-3 md:space-y-4 my-2 md:my-6">
              {/* Google Sign-In Option */}
              <div className="space-y-2.5 md:space-y-3">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={busy || cooldownSec > 0}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[#1E293B] font-display font-bold text-sm transition-colors shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2.5"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12Z"
                    />
                    <path
                      fill="#34A853"
                      d="M3.3 7.5 6.5 9.8C7.4 7.7 9.5 6.2 12 6.2c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 8.2 2.2 4.9 4.4 3.3 7.5Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M12 21.8c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.2 4.9 5.4 8.8 5.4Z"
                    />
                    <path
                      fill="#4285F4"
                      d="M21.6 14.5c0-.5-.1-.9-.1-1.3H12v3.9h5.4c-.3 1.3-1.1 2.4-2.1 3l3 2.5c1.8-1.6 3.3-4.1 3.3-8.1Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  <span className="flex-1 h-px bg-[#E2E8F0]" />
                  <span>or with email</span>
                  <span className="flex-1 h-px bg-[#E2E8F0]" />
                </div>
              </div>

              {/* Hidden honeypot input to trap spam bots */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="website-hp">Website</label>
                <input
                  id="website-hp"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHoneypot}
                  onChange={(e) => setWebsiteHoneypot(e.target.value)}
                />
              </div>

              {mode === 'login' ? (
                <>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-[#94A3B8]">
                      Email Address
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setResetStep('request');
                          setRecoveryEmail(identifier.includes('@') ? identifier : '');
                          setErrorMsg(null);
                          setStatusMessage(null);
                        }}
                        className="text-[11px] font-display font-extrabold text-[#1CB0F6] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-2 pr-8 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-[#94A3B8]">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-1.5 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        Display Name
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your Name"
                        className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-1.5 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        Chess.com ID (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={64}
                        value={chessComId}
                        onChange={(e) => setChessComId(e.target.value)}
                        placeholder="For syncing Chess.com profile"
                        className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-1.5 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-[#94A3B8]">
                      Lichess ID (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={lichessId}
                      onChange={(e) => setLichessId(e.target.value)}
                      placeholder="For syncing Lichess profile & ratings"
                      className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-1.5 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        LOVE CHESS Password *
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min 8 characters"
                          className="w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-1.5 pr-8 text-sm font-bold text-[#1E293B] placeholder:text-[#CBD5E1] bg-transparent outline-none transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-[#94A3B8]">
                        Preferred Time Control
                      </label>
                      <ScrollableDropdown
                        options={[
                          { value: 'rapid', label: 'Rapid' },
                          { value: 'blitz', label: 'Blitz' },
                          { value: 'bullet', label: 'Bullet' },
                          { value: 'daily', label: 'Daily' },
                        ]}
                        value={preferredFormat}
                        onChange={(val) => setPreferredFormat(val as PreferredFormat)}
                        ariaLabel="Preferred Time Control"
                        variant="underline"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Security Disclaimer (collapsible disclosure on mobile, always shown on desktop) */}
              <details className="md:hidden group rounded-lg bg-[#F8FAFC] border border-[#E4E9F1] px-3 py-1.5 text-[11px] text-[#475569]">
                <summary className="cursor-pointer font-semibold text-[#334155] list-none flex items-center justify-between gap-2">
                  <span>About Email sign-in &amp; features</span>
                  <span className="text-[10px] text-[#64748B] group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <div className="pt-1.5 space-y-1.5 text-[11px] leading-relaxed">
                  <p>
                    Accounts sign in with your Email Address only. Optional Chess.com IDs are strictly for checking profiles and cannot be used to log in.
                  </p>
                  <p className="text-[#64748B]">
                    {activeSlide.title}: {activeSlide.body}
                  </p>
                </div>
              </details>
              <div className="hidden md:flex rounded-lg bg-[#FFF9E6] border border-[#F2D16B] px-3 py-2 items-start gap-2 text-[11px] font-bold text-[#7A5400]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#D98200] shrink-0 mt-0.5" />
                <span>
                  Accounts sign in with your Email Address only. Optional Chess.com IDs are used strictly for checking profiles and cannot be used to log in.
                </span>
              </div>

              {mode === 'signup' && (
                <label className="flex items-start gap-2.5 rounded-lg bg-[#F8FAFC] border border-[#DCE2E8] px-3 py-2.5 text-xs text-[#334155] cursor-pointer select-none min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={agreedToPrivacy}
                    onChange={(e) => {
                      setAgreedToPrivacy(e.target.checked);
                      if (e.target.checked && errorMsg?.includes('Privacy Policy')) {
                        setErrorMsg(null);
                      }
                    }}
                    aria-invalid={!agreedToPrivacy && Boolean(errorMsg?.includes('Privacy Policy'))}
                    className="mt-0.5 h-4 w-4 rounded border-[#94A3B8] accent-[#059669] shrink-0 cursor-pointer"
                  />
                  <span className="leading-snug">
                    I agree to the{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowPrivacyModal(true);
                      }}
                      className="font-display font-bold text-[#059669] underline hover:opacity-80 cursor-pointer"
                    >
                      Privacy Policy
                    </button>{' '}
                    and consent to essential cookies/storage for my LOVE CHESS account.
                  </span>
                </label>
              )}

              {/* Live 240s Server-Load Cooldown Banner */}
              {cooldownSec > 0 && (
                <div className="rounded-lg bg-[#FFF0F0] border border-[#FCA5A5] px-3 py-2 flex items-center gap-2 text-xs font-extrabold text-[#B91C1C]">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    Server load cooldown active: wait {formatCooldown(cooldownSec)} (240s protection) before retrying.
                  </span>
                </div>
              )}

              {statusMessage && (
                <div className="rounded-lg bg-[#EEFAD9] border border-[#B3E87E] px-3 py-2 text-xs font-extrabold text-[#2F6E00]">
                  {statusMessage}
                </div>
              )}

              {errorMsg && cooldownSec === 0 && (
                <div className="rounded-lg bg-[#FFECEC] border border-[#FFA6A6] px-3 py-2 text-xs font-extrabold text-[#C41C1C]">
                  {errorMsg}
                </div>
              )}

              {/* Primary Submit Buttons pinned cleanly above mobile keyboard/safe area */}
              <div className="sticky bottom-0 bg-white pt-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:static md:pt-3 md:pb-0 flex items-center justify-center gap-2.5 sm:gap-4">
                <button
                  type={mode === 'login' ? 'submit' : 'button'}
                  onClick={mode === 'login' ? undefined : () => onSwitchMode('login')}
                  disabled={busy || cooldownSec > 0}
                  className={`flex-1 md:flex-none md:min-w-[140px] min-h-[46px] px-4 md:px-7 py-2.5 md:py-3 rounded-xl md:rounded-2xl font-display font-bold text-sm sm:text-base md:text-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    mode === 'login'
                      ? 'bg-[#059669] hover:bg-[#047857] text-white md:bg-[#F0F2F5] md:hover:bg-[#E4E7EC] md:text-[#191D28] md:ring-2 md:ring-[#191D28]/15'
                      : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#1E293B] border border-[#CBD5E1] md:border-0 opacity-85 hover:opacity-100'
                  }`}
                >
                  {busy && mode === 'login' ? 'Logging in...' : 'Log In'}
                </button>

                <button
                  type={mode === 'signup' ? 'submit' : 'button'}
                  onClick={mode === 'signup' ? undefined : () => onSwitchMode('signup')}
                  disabled={busy || cooldownSec > 0}
                  className={`flex-1 md:flex-none md:min-w-[140px] min-h-[46px] px-4 md:px-7 py-2.5 md:py-3 rounded-xl md:rounded-2xl font-display font-bold text-sm sm:text-base md:text-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    mode === 'signup'
                      ? 'bg-[#059669] hover:bg-[#047857] text-white md:bg-[#191D28] md:hover:bg-[#282E3E] md:ring-2 md:ring-[#191D28]/30'
                      : 'bg-[#191D28] hover:bg-[#282E3E] text-white opacity-90 hover:opacity-100'
                  }`}
                >
                  {busy && mode === 'signup' ? 'Signing up...' : 'Sign Up'}
                </button>
              </div>
            </form>
          )}

          {/* Bottom Switch Link */}
          <div className="text-center text-xs font-semibold text-[#64748B] pt-1 pb-0.5 md:pb-1">
            {mode === 'login' ? (
              <>
                New to LOVE CHESS?{' '}
                <button
                  type="button"
                  onClick={() => onSwitchMode('signup')}
                  className="text-[#059669] md:text-[#4E6C62] font-display font-extrabold underline hover:text-[#1E293B] cursor-pointer"
                >
                  Create Account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onSwitchMode('login')}
                  className="text-[#059669] md:text-[#4E6C62] font-display font-extrabold underline hover:text-[#1E293B] cursor-pointer"
                >
                  Log In
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {showPrivacyModal && (
        <div
          className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowPrivacyModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Privacy Policy"
            className="w-full max-w-md rounded-2xl bg-white border border-[#DCE2E8] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#059669]" />
                <h2 className="text-base font-display font-black text-[#1E293B]">
                  Privacy Policy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                aria-label="Close Privacy Policy"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#1E293B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm text-[#475569] leading-relaxed max-h-[60dvh] overflow-y-auto pr-1">
              <p>
                <strong>Account data:</strong> We collect your email address, optional display name, preferred time control, and optional Chess.com ID solely to create your account, verify your email, and sync your chess progress.
              </p>
              <p>
                <strong>Cookies &amp; local storage:</strong> Essential cookies and local storage keep you signed in and remember your board theme, sound settings, and saved puzzle streak.
              </p>
              <p>
                <strong>Chess analysis:</strong> Engine evaluation runs locally in your browser. Public Chess.com and Lichess games are loaded only when you request them.
              </p>
              <p>
                <strong>No selling of data:</strong> Your email and chess study history are never sold to third parties. You may request deletion of your account at any time.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAgreedToPrivacy(true);
                  if (errorMsg?.includes('Privacy Policy')) setErrorMsg(null);
                  setShowPrivacyModal(false);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs font-display font-bold text-white cursor-pointer"
              >
                Agree &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

