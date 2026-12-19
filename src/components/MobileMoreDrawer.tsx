import React, { memo, useEffect, useRef } from 'react';
import { BookOpen, ChevronRight, Flame, Gem, Info, X } from 'lucide-react';
import { WorkspaceTab } from '../types/chess';
import { AppUserProfile } from '../services/userProfileService';
import { CustomNavIcon, CustomUtilityIcon } from './ChessNavIcons';
import { WhiteKnightLogo } from './LoveChessLogo';
import { PlayerAvatar } from './PlayerAvatar';
import { AuthActionButtons } from './AuthActionButtons';
import { PWAInstallButton } from './PWAInstallButton';

export interface MobileNavGroup {
  group: number;
  label: string;
  items: Array<{
    id: WorkspaceTab;
    label: string;
    shortLabel?: string;
    group: number;
    groupLabel: string;
  }>;
}

interface MobileMoreDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  navGroups: MobileNavGroup[];
  activeTab: WorkspaceTab;
  onNavigate: (tab: WorkspaceTab) => void;
  lessonStreak: number;
  xpGems: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onOpenBoardSettings: () => void;
  userProfile: AppUserProfile | null;
  effectiveUserAvatar?: string;
  hasCustomUserAvatar?: boolean;
  onOpenAccount: () => void;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
}

/**
 * Memoized mobile "More" slide-over drawer matching the desktop horse-icon sidebar.
 * Editorial 1px hairline styling, GPU-only transform transitions, Escape/back-button close,
 * focus management, and body scroll lock.
 */
export const MobileMoreDrawer: React.FC<MobileMoreDrawerProps> = memo(
  ({
    isOpen,
    onClose,
    navGroups,
    activeTab,
    onNavigate,
    lessonStreak,
    xpGems,
    darkMode,
    onToggleDarkMode,
    muted,
    onToggleMute,
    onOpenBoardSettings,
    userProfile,
    effectiveUserAvatar,
    hasCustomUserAvatar = false,
    onOpenAccount,
    onOpenLogin,
    onOpenSignup,
  }) => {
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);
    const prevFocusRef = useRef<HTMLElement | null>(null);
    const pushedHistoryRef = useRef(false);

    useEffect(() => {
      if (!isOpen) return;

      prevFocusRef.current = document.activeElement as HTMLElement | null;
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const timer = window.setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 20);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      };

      // Support mobile hardware / browser back button dismissal
      const handlePopState = () => {
        pushedHistoryRef.current = false;
        onClose();
      };

      try {
        window.history.pushState({ mobileMoreDrawer: true }, '');
        pushedHistoryRef.current = true;
      } catch {
        // ignore if history API restricted
      }

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('popstate', handlePopState);

      return () => {
        window.clearTimeout(timer);
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('popstate', handlePopState);
        if (pushedHistoryRef.current) {
          pushedHistoryRef.current = false;
          try {
            if (window.history.state?.mobileMoreDrawer) {
              window.history.back();
            }
          } catch {
            // ignore
          }
        }
        prevFocusRef.current?.focus?.();
      };
    }, [isOpen, onClose]);

    return (
      <div
        className={`md:hidden fixed inset-0 z-50 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isOpen}
      >
        {/* Flat slate backdrop (zero heavy blur) */}
        <div
          className="fixed inset-0 bg-[#0F172A]/45"
          onClick={onClose}
          aria-hidden="true"
        />

        {/* Slide-over drawer (GPU-only translate3d) */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="More Navigation Menu"
          onClick={(e) => e.stopPropagation()}
          className={`fixed inset-y-0 left-0 w-[290px] max-w-[86vw] h-full bg-white dark:bg-[#191B1D] border-r border-[#E2E8F0] dark:border-[#2E3135] flex flex-col justify-between transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
            isOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex flex-col min-h-0 flex-1">
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[#E2E8F0] dark:border-[#2E3135] flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="love-chess-brand inline-flex items-center gap-2 text-base font-display font-black tracking-tight cursor-pointer"
              >
                <WhiteKnightLogo size="sm" />
                <span className="love-chess-gradient">LOVE CHESS</span>
              </button>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close More Menu"
                className="w-9 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2E3135] bg-[#F8FAFC] dark:bg-[#23262B] text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Progress Strip */}
            <div className="px-4 py-2.5 border-b border-[#F1F5F9] dark:border-[#24272B] flex items-center gap-3 text-xs font-mono font-bold shrink-0">
              <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#FBBF24]">
                <Flame className="w-3.5 h-3.5" />
                <span>{lessonStreak} Streak</span>
              </span>
              <span className="h-3.5 w-px bg-[#E2E8F0] dark:bg-[#2E3135]" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-[#047857] dark:text-[#34D399]">
                <Gem className="w-3.5 h-3.5" />
                <span>{xpGems} XP</span>
              </span>
            </div>

            {/* Same Navigation Groups as the Desktop Horse-Icon Sidebar */}
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
              {navGroups.map((group, groupIdx) => (
                <div key={group.group} className="space-y-1">
                  {groupIdx > 0 && (
                    <div
                      aria-hidden="true"
                      className="h-px bg-[#E2E8F0] dark:bg-[#2E3135] mx-2 my-2"
                    />
                  )}
                  <div className="px-2.5 pb-0.5 text-[10.5px] font-display font-bold text-[#64748B] dark:text-[#8E959E] tracking-wide">
                    {group.label}
                  </div>
                  {group.items.map((item) => {
                    const active =
                      activeTab === item.id || (activeTab === 'train' && item.id === 'tools');
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => onNavigate(item.id)}
                        className={`group w-full min-h-[46px] flex items-center gap-2.5 px-2 py-1 rounded-xl text-sm font-display font-bold border transition-colors cursor-pointer text-left ${
                          active
                            ? 'bg-emerald-500/[0.09] dark:bg-emerald-400/[0.12] border-emerald-500/30 dark:border-emerald-400/35 text-[#047857] dark:text-[#ECFDF5]'
                            : 'border-transparent text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#23262B] hover:text-[#0F172A] dark:hover:text-white'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-emerald-500/[0.12] dark:bg-emerald-400/[0.14]'
                              : 'bg-transparent'
                          }`}
                        >
                          <CustomNavIcon id={item.id} active={active} className="w-6 h-6" />
                        </span>
                        <span className="flex-1 truncate">{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-35 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Library / Saved & About/Legal links */}
              <div className="pt-2 space-y-1">
                <div
                  aria-hidden="true"
                  className="h-px bg-[#E2E8F0] dark:bg-[#2E3135] mx-2 my-2"
                />
                <div className="px-2.5 pb-0.5 text-[10.5px] font-display font-bold text-[#64748B] dark:text-[#8E959E] tracking-wide">
                  Library &amp; Info
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('books')}
                  className="w-full min-h-[42px] flex items-center gap-2.5 px-2.5 py-1 rounded-xl text-[13px] font-display font-semibold text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#23262B] cursor-pointer text-left"
                >
                  <BookOpen className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="flex-1">Library &amp; Saved Books</span>
                </button>
                <details className="rounded-xl border border-[#E2E8F0] dark:border-[#2E3135] bg-[#F8FAFC] dark:bg-[#202328] px-3 py-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                  <summary className="cursor-pointer list-none flex items-center gap-2 font-display font-semibold">
                    <Info className="w-4 h-4 text-[#64748B] shrink-0" />
                    <span className="flex-1">About &amp; Legal</span>
                  </summary>
                  <p className="pt-2 text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                    LOVE CHESS (lovechess.in.net) provides chess analysis, opening guides, daily puzzles, and live community study. Game data syncs strictly to your account with local-first privacy.
                  </p>
                </details>
              </div>
            </nav>
          </div>

          {/* Footer Controls: Preferences, Audio, Account / Sign In, PWA */}
          <div className="p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[#E2E8F0] dark:border-[#2E3135] space-y-2.5 shrink-0">
            <div className="p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#202328] border border-[#E2E8F0] dark:border-[#2E3135] grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="min-h-[40px] px-1.5 inline-flex items-center justify-center gap-1.5 rounded-lg hover:bg-white dark:hover:bg-[#2B2F36] text-[11.5px] font-display font-bold text-[#334155] dark:text-[#E2E8F0] cursor-pointer"
              >
                <CustomUtilityIcon id={darkMode ? 'sun' : 'moon'} className="w-[17px] h-[17px]" />
                <span>{darkMode ? 'Light' : 'Dark'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBoardSettings();
                }}
                aria-label="Board and Sound Settings"
                className="min-h-[40px] px-1.5 inline-flex items-center justify-center gap-1.5 rounded-lg hover:bg-white dark:hover:bg-[#2B2F36] text-[11.5px] font-display font-bold text-[#334155] dark:text-[#E2E8F0] cursor-pointer"
              >
                <CustomUtilityIcon id="settings" className="w-[17px] h-[17px]" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label="Toggle Audio"
                className="min-h-[40px] px-1.5 inline-flex items-center justify-center gap-1.5 rounded-lg hover:bg-white dark:hover:bg-[#2B2F36] text-[11.5px] font-display font-bold text-[#334155] dark:text-[#E2E8F0] cursor-pointer"
              >
                <CustomUtilityIcon
                  id={muted ? 'sound-off' : 'sound-on'}
                  className="w-[17px] h-[17px]"
                />
                <span>{muted ? 'Muted' : 'Sound'}</span>
              </button>
            </div>

            {userProfile ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAccount();
                }}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-[#F8FAFC] dark:bg-[#202328] border border-[#E2E8F0] dark:border-[#2E3135] cursor-pointer text-left"
              >
                <PlayerAvatar
                  src={effectiveUserAvatar}
                  username={userProfile.chessComUsername || userProfile.displayName}
                  alt={userProfile.displayName}
                  sizeClass="w-8 h-8"
                  roundedClass="rounded-full"
                  borderClass="border border-emerald-500"
                  fit={hasCustomUserAvatar ? 'cover' : 'contain'}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-display font-extrabold text-[#0F172A] dark:text-white truncate">
                    {userProfile.displayName}
                  </div>
                  <div className="text-[10.5px] font-medium text-[#64748B] truncate">
                    Account &amp; Sync
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              </button>
            ) : (
              <AuthActionButtons
                fullWidth
                compact
                onOpenLogin={() => {
                  onClose();
                  onOpenLogin();
                }}
                onOpenSignup={() => {
                  onClose();
                  onOpenSignup();
                }}
              />
            )}

            <PWAInstallButton onInstalledOrOpened={onClose} />
          </div>
        </aside>
      </div>
    );
  }
);

MobileMoreDrawer.displayName = 'MobileMoreDrawer';
