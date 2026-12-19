import React, { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, Smartphone, X } from 'lucide-react';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_EVENT,
  SiteSettings,
  loadSiteSettings,
  readCachedSiteSettings,
} from '../services/siteSettingsService';
import { DioramaMedia, TactileDiorama } from './TactileDiorama';
import { DURATION_FAST, DURATION_REVEAL, EASE_OUT_CRISP } from '../lib/motionTokens';
import { ClayIOSInstallPrompt } from './ClayIOSInstallPrompt';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type PlatformReleaseId = 'android' | 'microsoft' | 'macos';

/**
 * Assign final store URLs here whenever ready.
 * Empty strings keep buttons clickable with a friendly inline notice.
 */
export const PLATFORM_STORE_LINKS: Record<PlatformReleaseId, string> = {
  android: '',
  microsoft: '',
  macos: '',
};

interface PlatformCardData {
  id: PlatformReleaseId;
  banner: string;
  bannerAlt: string;
  bannerAlign: 'left' | 'right';
  bannerKicker: string;
  bannerHeadline: string;
  title: string;
  description: string;
  releaseNote: string;
  buttonLabel: string;
  accentBg: string;
  accentHover: string;
  accentShadow: string;
}

const PLATFORM_CARDS: PlatformCardData[] = [
  {
    id: 'android',
    banner: '/releases/android.webp',
    bannerAlt: 'Hands playing Love Chess on an Android phone',
    bannerAlign: 'left',
    bannerKicker: 'Mobile App',
    bannerHeadline: 'Love Chess is ready on Android',
    title: 'Love Chess on Android',
    description: 'Play, analyze your games, and climb your roadmap from any Android phone or tablet.',
    releaseNote: 'Android · Google Play & APK',
    buttonLabel: 'Get for Android',
    accentBg: 'bg-[#1D5EC9]',
    accentHover: 'hover:bg-[#174DA8]',
    accentShadow: 'shadow-[0_3px_0_#10377B]',
  },
  {
    id: 'microsoft',
    banner: '/releases/microsoft.webp',
    bannerAlt: 'Isometric village chess plaza for Microsoft Store',
    bannerAlign: 'left',
    bannerKicker: 'Windows PC',
    bannerHeadline: 'Microsoft Store',
    title: 'Love Chess on Microsoft Store',
    description: 'Full-screen desktop board review, crisp figurines, and instant offline puzzle drills on Windows.',
    releaseNote: 'Windows 10 & 11 · Store App',
    buttonLabel: 'Get on Microsoft Store',
    accentBg: 'bg-[#2163B8]',
    accentHover: 'hover:bg-[#194E93]',
    accentShadow: 'shadow-[0_3px_0_#12386B]',
  },
  {
    id: 'macos',
    banner: '/releases/macos.webp',
    bannerAlt: 'Miniature stone castle tower with red pickup truck and chess figurines for macOS',
    bannerAlign: 'right',
    bannerKicker: 'Apple Silicon & Intel',
    bannerHeadline: 'macOS App',
    title: 'Love Chess for macOS',
    description: 'Smooth native window, tactile board animations, and keyboard-fast move review for Mac.',
    releaseNote: 'macOS · Desktop Edition',
    buttonLabel: 'Get for macOS',
    accentBg: 'bg-[#1F2D46]',
    accentHover: 'hover:bg-[#152035]',
    accentShadow: 'shadow-[0_3px_0_#0D1524]',
  },
];

const AndroidMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M17.52 9.21l1.59-2.76a.5.5 0 00-.87-.5l-1.62 2.81a9.16 9.16 0 00-9.24 0L5.76 5.95a.5.5 0 10-.87.5l1.59 2.76A8.48 8.48 0 003 16.25V17a1 1 0 001 1h16a1 1 0 001-1v-.75a8.48 8.48 0 00-3.48-7.04zM8.5 14a1.1 1.1 0 110-2.2 1.1 1.1 0 010 2.2zm7 0a1.1 1.1 0 110-2.2 1.1 1.1 0 010 2.2z" />
  </svg>
);

const MicrosoftMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <rect x="3" y="3" width="8.3" height="8.3" rx="1.2" />
    <rect x="12.7" y="3" width="8.3" height="8.3" rx="1.2" />
    <rect x="3" y="12.7" width="8.3" height="8.3" rx="1.2" />
    <rect x="12.7" y="12.7" width="8.3" height="8.3" rx="1.2" />
  </svg>
);

const AppleMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M16.37 12.63c-.02-2.2 1.8-3.27 1.88-3.32-1.03-1.5-2.62-1.7-3.18-1.72-1.35-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.55 2.68-.39 6.64 1.1 8.81.73 1.06 1.6 2.25 2.75 2.21 1.1-.04 1.52-.71 2.86-.71 1.33 0 1.71.71 2.88.69 1.19-.02 1.94-1.08 2.67-2.14.84-1.22 1.19-2.41 1.21-2.47-.03-.01-2.32-.89-2.34-3.58zM14.19 6.17c.61-.74 1.02-1.77.91-2.8-.88.04-1.95.59-2.58 1.32-.56.65-1.06 1.7-.92 2.71.98.08 1.98-.5 2.59-1.23z" />
  </svg>
);

function renderPlatformIcon(id: PlatformReleaseId, className?: string) {
  if (id === 'android') return <AndroidMark className={className} />;
  if (id === 'microsoft') return <MicrosoftMark className={className} />;
  return <AppleMark className={className} />;
}

export const PlatformReleasesSection: React.FC = memo(() => {
  const { iosDeviceType } = usePWAInstall();
  const [showClayIOS, setShowClayIOS] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformReleaseId | null>(null);
  const [notice, setNotice] = useState<{ id: PlatformReleaseId; label: string; hasUrl: boolean } | null>(null);
  const [storeLinks, setStoreLinks] = useState<Record<PlatformReleaseId, string>>(
    () => readCachedSiteSettings().storeLinks || DEFAULT_SITE_SETTINGS.storeLinks
  );

  useEffect(() => {
    let cancelled = false;
    void loadSiteSettings().then((settings) => {
      if (!cancelled) setStoreLinks(settings.storeLinks);
    });

    const onSettingsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<SiteSettings>).detail;
      if (detail?.storeLinks) {
        setStoreLinks(detail.storeLinks);
      }
    };
    window.addEventListener(SITE_SETTINGS_EVENT, onSettingsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(SITE_SETTINGS_EVENT, onSettingsUpdated);
    };
  }, []);

  const getStoreUrl = (id: PlatformReleaseId) =>
    (storeLinks[id] || PLATFORM_STORE_LINKS[id] || '').trim();

  const handlePlatformClick = (card: PlatformCardData) => {
    setSelectedPlatform(card.id);
    const targetUrl = getStoreUrl(card.id);
    if (targetUrl) {
      window.location.assign(targetUrl);
      return;
    }
    setNotice({ id: card.id, label: card.title, hasUrl: false });
  };

  return (
    <section
      aria-labelledby="latest-releases-heading"
      className="relative w-full py-14 sm:py-20 overflow-hidden bg-transparent"
    >
      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 space-y-10">
        {/* Bold stylized headline with red period accent */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="text-center"
        >
          <h2
            id="latest-releases-heading"
            className="chessarama-heading text-3xl sm:text-5xl font-display font-extrabold tracking-tight"
          >
            Latest Releases
            <span className="inline-block w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#EF4444] ml-1.5 align-baseline shadow-[0_2px_0_rgba(127,29,29,0.5)] dark:shadow-none" />
          </h2>
          <p className="mt-2.5 text-sm sm:text-base font-medium text-white/90 dark:text-[#A1A6AC] max-w-xl mx-auto">
            Play Love Chess on Android, Microsoft Store, and macOS — links ready to connect as each store goes live.
          </p>
        </motion.div>

        {/* Animated 3-Card Showcase (responsive horizontal scroll snap on tiny screens, 3-col grid on md+) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {PLATFORM_CARDS.map((card, idx) => {
            const isHighlighted = selectedPlatform === card.id;
            const hasLink = Boolean(getStoreUrl(card.id));

            return (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: DURATION_REVEAL,
                  delay: idx * 0.06,
                  ease: EASE_OUT_CRISP,
                }}
                className="flex flex-col"
              >
                <TactileDiorama
                  id={`release-card-${card.id}`}
                  maxTiltDeg={2.2}
                  liftPx={5}
                  className={`group flex flex-col flex-1 bg-white dark:bg-[#282b2e] rounded-[26px] dark:rounded-[20px] p-4 sm:p-5 border transition-colors duration-200 ${
                    isHighlighted
                      ? 'border-[#1D5EC9]/60 dark:border-[#64748B]'
                      : 'border-white/80 dark:border-[#36393d]'
                  } shadow-[0_14px_30px_-14px_rgba(20,38,74,0.34)] dark:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.48)]`}
                >
                  {/* Illustrated Banner Art Header */}
                  <button
                    type="button"
                    onClick={() => handlePlatformClick(card)}
                    aria-label={`${card.buttonLabel}`}
                    className="relative w-full aspect-[16/8.6] rounded-[18px] overflow-hidden text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5EC9] bg-[#6D88B8]"
                  >
                    <DioramaMedia
                      src={card.banner}
                      alt={card.bannerAlt}
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />

                  {/* Subtle animated diagonal sheen sweep on hover */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg] translate-x-0 group-hover:translate-x-[360%] transition-transform duration-700 ease-out"
                  />

                  {/* Subtle scrim strictly behind banner copy for 4.5:1 contrast */}
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 pointer-events-none ${
                      card.bannerAlign === 'left'
                        ? 'bg-gradient-to-r from-[#314E84]/82 via-[#314E84]/36 to-transparent'
                        : 'bg-gradient-to-l from-[#314E84]/85 via-[#314E84]/42 to-transparent'
                    }`}
                  />

                  <div
                    className={`absolute inset-0 p-4 flex flex-col justify-center ${
                      card.bannerAlign === 'left'
                        ? 'items-start text-left pr-[42%]'
                        : 'items-end text-right pl-[44%]'
                    }`}
                  >
                    <span className="text-[11px] font-display font-bold tracking-wide text-white/90">
                      {card.bannerKicker}
                    </span>
                    <span className="mt-1 text-base sm:text-lg font-display font-extrabold leading-tight text-white drop-shadow-[0_2px_4px_rgba(14,28,58,0.5)]">
                      {card.bannerHeadline}
                    </span>
                    <span className="mt-2.5 inline-flex items-center gap-1.5 text-white/95">
                      {renderPlatformIcon(card.id, 'w-5 h-5 drop-shadow')}
                    </span>
                  </div>
                </button>

                {/* Card Copy */}
                <div className="flex flex-col flex-1 pt-5 gap-2.5">
                  <h3 className="text-xl font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] tracking-tight leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-sm font-medium text-[#475569] dark:text-[#B4B9C0] leading-relaxed flex-1">
                    {card.description}
                  </p>

                  <div className="text-xs font-medium text-[#64748B] dark:text-[#8E949C] pt-1">
                    {card.releaseNote}
                  </div>

                  {/* Clickable Store Action Button */}
                  <div className="pt-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98, y: 1 }}
                      transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                      onClick={() => handlePlatformClick(card)}
                      className={`w-full min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-display font-bold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5EC9]/45 ${card.accentBg} ${card.accentHover} ${card.accentShadow}`}
                    >
                      {renderPlatformIcon(card.id, 'w-4 h-4 shrink-0')}
                      <span>{card.buttonLabel}</span>
                      <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85" />
                    </motion.button>
                    {!hasLink && (
                      <div className="mt-1.5 text-center text-[11px] font-medium text-[#64748B]">
                        Link will be assigned soon
                      </div>
                    )}
                  </div>
                </div>
                </TactileDiorama>
              </motion.div>
            );
          })}
        </div>

        {/* Bottom Dark-Navy Rounded Platform Dock (matching reference screenshot) */}
        <div className="flex flex-col items-center gap-3 pt-1">
          <div
            role="group"
            aria-label="Quick platform buttons"
            className="inline-flex items-center gap-3 px-4 py-3 rounded-[22px] bg-[#304770] shadow-[0_14px_28px_-12px_rgba(14,28,58,0.58)] ring-1 ring-white/15"
          >
            {PLATFORM_CARDS.map((card) => {
              const active = selectedPlatform === card.id;
              return (
                <motion.button
                  key={`dock-${card.id}`}
                  type="button"
                  whileHover={{ y: -2, scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                  onClick={() => {
                    handlePlatformClick(card);
                    document
                      .getElementById(`release-card-${card.id}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }}
                  aria-label={card.buttonLabel}
                  title={card.buttonLabel}
                  className={`w-11 h-11 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 ${
                    active
                      ? 'bg-white text-[#1D4E9C] shadow-md'
                      : 'bg-white/18 text-white hover:bg-white hover:text-[#1D4E9C]'
                  }`}
                >
                  {renderPlatformIcon(card.id, 'w-5 h-5')}
                </motion.button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowClayIOS(true)}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-[#F7F5EE] dark:bg-[#282B2E] hover:bg-[#EEECE2] dark:hover:bg-[#32363A] border border-white/90 dark:border-[#3A3E44] border-b-[3px] border-b-[#D5D1C5] dark:border-b-[#17191C] text-xs sm:text-sm font-display font-extrabold text-[#1E2E4A] dark:text-[#F1F5F9] inline-flex items-center gap-2 cursor-pointer active:translate-y-[1px] transition-transform shadow-sm"
          >
            <AppleMark className="w-4 h-4 text-[#1E2E4A] dark:text-white shrink-0" />
            <span>iPhone &amp; iPad · Add to Home Screen</span>
          </button>

          {/* Friendly inline feedback when clicking a button whose store link isn't assigned yet */}
          <AnimatePresence>
            {notice && (
              <motion.div
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-2.5 max-w-lg px-4 py-2.5 rounded-2xl bg-white text-[#1E2E4A] shadow-lg text-xs sm:text-sm font-medium"
              >
                {notice.id === 'android' ? (
                  <Smartphone className="w-4 h-4 text-[#1D5EC9] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#1D5EC9] shrink-0" />
                )}
                <span>
                  <strong className="font-bold">{notice.label}</strong> button is ready — assign its store URL later to go live.
                </span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss notice"
                  className="p-1 rounded-lg text-[#64748B] hover:text-[#1E2E4A] hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ClayIOSInstallPrompt
        isOpen={showClayIOS}
        initialDevice={iosDeviceType}
        onClose={() => setShowClayIOS(false)}
      />
    </section>
  );
});

PlatformReleasesSection.displayName = 'PlatformReleasesSection';
