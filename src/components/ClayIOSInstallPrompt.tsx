import React, { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, PlusSquare, Share, Smartphone, Tablet, X } from 'lucide-react';
import { IOSDeviceType, usePWAInstall } from '../hooks/usePWAInstall';
import {
  EASE_OUT_CRISP,
  SPRING_CRISP,
  usePageVisible,
  usePrefersReducedMotion,
} from '../lib/motionTokens';

const DISMISS_STORAGE_KEY = 'love_chess_ios_clay_prompt_dismissed_at';
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

interface ClayIOSInstallPromptProps {
  isOpen: boolean;
  initialDevice?: IOSDeviceType;
  onClose: () => void;
}

const STEPS = [
  {
    id: 0,
    title: 'Tap Share in Safari',
    iphoneHint: 'Tap the Share icon at the bottom of Safari.',
    ipadHint: 'Tap the Share icon in the top-right Safari bar.',
  },
  {
    id: 1,
    title: 'Tap "Add to Home Screen"',
    iphoneHint: 'Scroll the sheet and pick Add to Home Screen.',
    ipadHint: 'Pick Add to Home Screen from the popover menu.',
  },
  {
    id: 2,
    title: 'Tap Add & Play Full-Screen',
    iphoneHint: 'LOVE CHESS lands on your Home Screen like a native app.',
    ipadHint: 'Launch LOVE CHESS full-screen straight from your Dock.',
  },
] as const;

/**
 * Tactile clay-3D animated guide showing iPhone & iPad Safari users
 * how to Add LOVE CHESS to Home Screen using pure GPU transform/opacity motion.
 */
export const ClayIOSInstallPrompt: React.FC<ClayIOSInstallPromptProps> = memo(
  ({ isOpen, initialDevice = 'iphone', onClose }) => {
    const [device, setDevice] = useState<IOSDeviceType>(initialDevice);
    const [step, setStep] = useState<number>(0);
    const [paused, setPaused] = useState(false);
    const reducedMotion = usePrefersReducedMotion();
    const pageVisible = usePageVisible();

    useEffect(() => {
      if (isOpen) {
        setDevice(initialDevice);
        setStep(0);
        setPaused(false);
      }
    }, [isOpen, initialDevice]);

    useEffect(() => {
      if (!isOpen || paused || reducedMotion || !pageVisible) return;
      const timer = window.setInterval(() => {
        setStep((prev) => (prev + 1) % STEPS.length);
      }, 2400);
      return () => window.clearInterval(timer);
    }, [isOpen, paused, reducedMotion, pageVisible]);

    if (!isOpen || typeof document === 'undefined') return null;

    const current = STEPS[step];
    const isIPad = device === 'ipad';

    return createPortal(
      <AnimatePresence>
        <motion.div
          key="clay-ios-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT_CRISP }}
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#0F172A]/60 p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            key="clay-ios-card"
            role="dialog"
            aria-modal="true"
            aria-label="Add LOVE CHESS to Home Screen"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.97 }}
            transition={SPRING_CRISP}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[440px] rounded-t-[30px] sm:rounded-[30px] bg-[#F7F5EE] dark:bg-[#22252A] border border-white/90 dark:border-[#34383F] border-b-[6px] border-b-[#DDD9CD] dark:border-b-[#131518] shadow-[0_24px_48px_-14px_rgba(15,23,42,0.42)] p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
          >
            {/* Mobile grab handle */}
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-[#D5D1C5] dark:bg-[#3A3F47] mx-auto -mt-1" />

            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-[#172836] to-[#0F191E] p-1 border border-white/80 shadow-[0_6px_14px_-6px_rgba(15,25,30,0.5),inset_0_2px_3px_rgba(255,255,255,0.2)] shrink-0">
                  <img
                    src="/apple-touch-icon.png"
                    alt="LOVE CHESS app icon"
                    width={48}
                    height={48}
                    decoding="async"
                    className="w-full h-full rounded-[12px] object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-display font-extrabold tracking-tight text-[#1E293B] dark:text-white leading-tight">
                    Add to Home Screen
                  </h2>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    Install LOVE CHESS for {isIPad ? 'iPad' : 'iPhone'} in 3 quick taps
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Add to Home Screen guide"
                className="w-11 h-11 rounded-2xl bg-[#ECE9DF] dark:bg-[#2C3037] hover:bg-[#E2DFD3] dark:hover:bg-[#363B43] border-b-[3px] border-[#D6D2C5] dark:border-[#181A1E] text-[#475569] dark:text-[#CBD5E1] inline-flex items-center justify-center cursor-pointer active:translate-y-[1px] transition-transform shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* iPhone / iPad Clay Segmented Switcher */}
            <div
              role="tablist"
              aria-label="Apple device layout"
              className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#EAE7DC] dark:bg-[#191B1F] border border-[#DFDCD0] dark:border-[#2C3037] shadow-[inset_0_2px_4px_rgba(15,23,42,0.06)]"
            >
              {(
                [
                  { id: 'iphone', label: 'iPhone', Icon: Smartphone },
                  { id: 'ipad', label: 'iPad', Icon: Tablet },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = device === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setDevice(id);
                      setStep(0);
                    }}
                    className={`min-h-[40px] px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-display font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#2B3038] text-[#0E7EB5] dark:text-[#38BDF8] shadow-[0_3px_8px_-3px_rgba(15,23,42,0.18)] border-b-[2px] border-[#DCE2E8] dark:border-[#15181C]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Clay 3D Animated Device Stage */}
            <div
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              className="relative overflow-hidden rounded-[24px] bg-gradient-to-b from-[#DCEEFF] via-[#E8F4FF] to-[#F3F8FF] dark:from-[#1B2838] dark:via-[#1E2B3A] dark:to-[#17212C] border-2 border-white/90 dark:border-[#303B4A] shadow-[inset_0_3px_10px_rgba(59,130,246,0.12)] px-4 pt-5 pb-4 flex flex-col items-center justify-center min-h-[220px]"
            >
              {/* Soft clay clouds / backdrop highlights */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 -left-6 w-28 h-28 rounded-full bg-white/55 dark:bg-white/5"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-8 -right-6 w-32 h-32 rounded-full bg-[#BFDBFE]/45 dark:bg-[#38BDF8]/10"
              />

              {/* Sculpted Clay Miniature Device */}
              <div
                className={`relative bg-[#F9F8F4] dark:bg-[#2A2E35] border-4 border-[#FFFFFF] dark:border-[#3D434D] shadow-[0_14px_26px_-10px_rgba(24,42,78,0.34),0_4px_0_#D5D2C8] dark:shadow-[0_14px_26px_-10px_rgba(0,0,0,0.6),0_4px_0_#15171B] flex flex-col justify-between overflow-hidden transition-[width,height,border-radius] duration-200 ${
                  isIPad ? 'w-[244px] h-[168px] rounded-[20px]' : 'w-[144px] h-[188px] rounded-[24px]'
                }`}
              >
                {/* Top Device Bar */}
                <div className="px-2.5 pt-2 pb-1.5 bg-[#F1EFE8] dark:bg-[#23272D] border-b border-[#E3E0D6] dark:border-[#353A42] flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1] dark:bg-[#475569]" />
                    <span className="text-[8.5px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                      lovechess.in.net
                    </span>
                  </div>

                  {/* iPad Share Icon lives in Top-Right toolbar */}
                  {isIPad && (
                    <motion.div
                      animate={
                        step === 0 && !reducedMotion
                          ? { scale: [1, 1.18, 1], y: [0, -2, 0] }
                          : { scale: 1, y: 0 }
                      }
                      transition={{ duration: 1.1, repeat: step === 0 ? Infinity : 0, ease: EASE_OUT_CRISP }}
                      className={`w-6 h-6 rounded-lg flex items-center justify-center border-b-2 transition-colors ${
                        step === 0
                          ? 'bg-[#1CB0F6] border-[#0E8AC8] text-white shadow-[0_4px_10px_-2px_rgba(28,176,246,0.55)]'
                          : 'bg-white dark:bg-[#323740] border-[#D7D4C9] dark:border-[#1D2026] text-[#1CB0F6]'
                      }`}
                    >
                      <Share className="w-3 h-3" />
                    </motion.div>
                  )}
                </div>

                {/* Inner Clay Screen Content Stage */}
                <div className="relative flex-1 p-2.5 flex items-center justify-center overflow-hidden">
                  <AnimatePresence mode="wait">
                    {step === 0 && (
                      <motion.div
                        key="stage-step-0"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: EASE_OUT_CRISP }}
                        className="flex flex-col items-center gap-1.5 text-center"
                      >
                        <div className="w-10 h-10 rounded-[12px] bg-[#14232E] p-1 shadow-[0_4px_0_#0A131A]">
                          <img
                            src="/apple-touch-icon.png"
                            alt=""
                            className="w-full h-full rounded-[8px] object-cover"
                          />
                        </div>
                        <span className="text-[9.5px] font-display font-extrabold text-[#1E293B] dark:text-white">
                          {isIPad ? 'Tap top-right Share' : 'Tap Share below'}
                        </span>
                      </motion.div>
                    )}

                    {step === 1 && (
                      <motion.div
                        key="stage-step-1"
                        initial={{ opacity: 0, y: 18, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.96 }}
                        transition={SPRING_CRISP}
                        className="w-full rounded-xl bg-white dark:bg-[#323740] border border-[#E2DFD5] dark:border-[#424854] border-b-[3px] border-b-[#D5D2C6] dark:border-b-[#191C21] p-2 space-y-1.5 shadow-sm"
                      >
                        <div className="h-2 w-12 rounded-full bg-[#ECE9DF] dark:bg-[#414752] mx-auto" />
                        <motion.div
                          animate={reducedMotion ? undefined : { scale: [1, 1.03, 1] }}
                          transition={{ duration: 1.2, repeat: Infinity, ease: EASE_OUT_CRISP }}
                          className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-[#ECFDF5] dark:bg-[#059669]/20 border border-[#A7F3D0] dark:border-[#059669]/40"
                        >
                          <span className="text-[9.5px] font-display font-extrabold text-[#065F46] dark:text-[#6EE7B7] truncate">
                            Add to Home Screen
                          </span>
                          <span className="w-4 h-4 rounded-md bg-[#10B981] text-white inline-flex items-center justify-center shrink-0">
                            <PlusSquare className="w-2.5 h-2.5" />
                          </span>
                        </motion.div>
                      </motion.div>
                    )}

                    {step === 2 && (
                      <motion.div
                        key="stage-step-2"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={SPRING_CRISP}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <div className="relative">
                          <motion.div
                            animate={reducedMotion ? undefined : { y: [0, -4, 0] }}
                            transition={{ duration: 1.4, repeat: Infinity, ease: EASE_OUT_CRISP }}
                            className="w-12 h-12 rounded-[15px] bg-[#14232E] p-1 border-2 border-white shadow-[0_6px_0_#CBD5E1,0_10px_18px_-6px_rgba(15,23,42,0.4)]"
                          >
                            <img
                              src="/apple-touch-icon.png"
                              alt=""
                              className="w-full h-full rounded-[10px] object-cover"
                            />
                          </motion.div>
                          <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#58CC02] border-2 border-white text-white inline-flex items-center justify-center shadow-xs">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        </div>
                        <span className="text-[9.5px] font-display font-extrabold text-[#1E293B] dark:text-white">
                          LOVE CHESS Ready!
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* iPhone Safari Bottom Toolbar */}
                {!isIPad && (
                  <div className="px-3 py-1.5 bg-[#F1EFE8] dark:bg-[#23272D] border-t border-[#E3E0D6] dark:border-[#353A42] flex items-center justify-center">
                    <motion.div
                      animate={
                        step === 0 && !reducedMotion
                          ? { scale: [1, 1.2, 1], y: [0, -2, 0] }
                          : { scale: 1, y: 0 }
                      }
                      transition={{ duration: 1.1, repeat: step === 0 ? Infinity : 0, ease: EASE_OUT_CRISP }}
                      className={`w-7 h-6 rounded-lg flex items-center justify-center border-b-2 transition-colors ${
                        step === 0
                          ? 'bg-[#1CB0F6] border-[#0E8AC8] text-white shadow-[0_4px_10px_-2px_rgba(28,176,246,0.55)]'
                          : 'bg-white dark:bg-[#323740] border-[#D7D4C9] dark:border-[#1D2026] text-[#1CB0F6]'
                      }`}
                    >
                      <Share className="w-3 h-3" />
                    </motion.div>
                  </div>
                )}
              </div>

              {/* Interactive Step Dots */}
              <div className="mt-3.5 flex items-center gap-1.5">
                {STEPS.map((s) => {
                  const active = step === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setPaused(true);
                        setStep(s.id);
                      }}
                      aria-label={`Step ${s.id + 1}: ${s.title}`}
                      className={`h-2 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                        active
                          ? 'w-6 bg-[#1CB0F6]'
                          : 'w-2 bg-[#CBD5E1] dark:bg-[#475569] hover:bg-[#94A3B8]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Active Step Clay Instruction Pill */}
            <div className="rounded-2xl bg-white dark:bg-[#2A2E35] border border-[#E6E3D8] dark:border-[#393E47] border-b-[3px] border-b-[#D8D4C6] dark:border-b-[#181A1E] px-4 py-3 flex items-center gap-3">
              <span className="w-7 h-7 rounded-xl bg-[#E8F7FE] dark:bg-[#1CB0F6]/20 text-[#0E7EB5] dark:text-[#38BDF8] font-mono text-xs font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums">
                {step + 1}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-display font-extrabold text-[#1E293B] dark:text-white">
                  {current.title}
                </div>
                <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] leading-snug">
                  {isIPad ? current.ipadHint : current.iphoneHint}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-b-[4px] border-[#419900] text-white text-sm font-display font-extrabold cursor-pointer active:translate-y-[2px] transition-transform"
            >
              Got It
            </button>
          </motion.div>
        </motion.div>
      </AnimatePresence>,
      document.body
    );
  }
);

ClayIOSInstallPrompt.displayName = 'ClayIOSInstallPrompt';

/**
 * Polite, arrival-safe clay floating ask banner strictly for iPhone & iPad Safari users
 * after >= 11s dwell + interaction intent (never fires on immediate load).
 */
export const IOSClayInstallBanner: React.FC = memo(() => {
  const { isIOS, isInstalled, iosDeviceType } = usePWAInstall();
  const [eligible, setEligible] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [openModal, setOpenModal] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!isIOS || isInstalled) return;
    try {
      const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
      if (raw && Date.now() - Number(raw) < DISMISS_COOLDOWN_MS) {
        setDismissed(true);
        return;
      }
    } catch {
      // ignore storage errors
    }
    setDismissed(false);

    let interacted = false;
    let dwelled = false;

    const tryEnable = () => {
      if (interacted && dwelled) setEligible(true);
    };

    const onInteract = () => {
      interacted = true;
      tryEnable();
    };

    const dwellTimer = window.setTimeout(() => {
      dwelled = true;
      tryEnable();
    }, 11000);

    window.addEventListener('pointerdown', onInteract, { once: true, passive: true });
    window.addEventListener('scroll', onInteract, { once: true, passive: true });

    return () => {
      window.clearTimeout(dwellTimer);
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('scroll', onInteract);
    };
  }, [isIOS, isInstalled]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  if (!isIOS || isInstalled || dismissed) {
    return (
      <ClayIOSInstallPrompt
        isOpen={openModal}
        initialDevice={iosDeviceType}
        onClose={() => setOpenModal(false)}
      />
    );
  }

  return (
    <>
      <AnimatePresence>
        {eligible && !openModal && (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            transition={SPRING_CRISP}
            className="fixed bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.5rem))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-[360px] z-[60]"
          >
            <div className="rounded-[22px] bg-[#F7F5EE] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#131518] shadow-[0_16px_32px_-12px_rgba(15,23,42,0.35)] px-3.5 py-2.5 flex items-center gap-3">
              <motion.div
                animate={reducedMotion ? undefined : { y: [0, -3, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: EASE_OUT_CRISP }}
                className="w-10 h-10 rounded-[13px] bg-[#14232E] p-0.5 border border-white shadow-[0_3px_0_#CBD5E1] shrink-0"
              >
                <img
                  src="/apple-touch-icon.png"
                  alt="LOVE CHESS icon"
                  width={40}
                  height={40}
                  decoding="async"
                  className="w-full h-full rounded-[10px] object-cover"
                />
              </motion.div>

              <div className="min-w-0 flex-1">
                <div className="text-xs font-display font-extrabold text-[#1E293B] dark:text-white truncate">
                  Add to Home Screen
                </div>
                <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  Tap for {iosDeviceType === 'ipad' ? 'iPad' : 'iPhone'} clay guide
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpenModal(true)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#1CB0F6] hover:bg-[#1899D6] border-b-[3px] border-[#0E8AC8] text-white text-xs font-display font-extrabold cursor-pointer active:translate-y-[1px] transition-transform shrink-0"
              >
                Add
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss Add to Home Screen prompt"
                className="w-9 h-9 rounded-xl bg-[#ECE9DF] dark:bg-[#2C3037] text-[#64748B] dark:text-[#94A3B8] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ClayIOSInstallPrompt
        isOpen={openModal}
        initialDevice={iosDeviceType}
        onClose={() => setOpenModal(false)}
      />
    </>
  );
});

IOSClayInstallBanner.displayName = 'IOSClayInstallBanner';
