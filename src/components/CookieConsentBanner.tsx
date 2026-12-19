import React, { useEffect, useState } from 'react';
import { Cookie, Shield, X } from 'lucide-react';

const COOKIE_CONSENT_KEY = 'love_chess_cookie_consent_v1';

export type CookieConsentChoice = 'accepted' | 'essential';

export function getStoredCookieConsent(): CookieConsentChoice | null {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (raw === 'accepted' || raw === 'essential') return raw;
  } catch {
    // ignore storage errors
  }
  return null;
}

export const CookieConsentBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    const saved = getStoredCookieConsent();
    if (!saved) {
      setVisible(true);
    }
  }, []);

  const handleChoice = (choice: CookieConsentChoice) => {
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, choice);
      localStorage.setItem(`${COOKIE_CONSENT_KEY}_at`, new Date().toISOString());
    } catch {
      // ignore storage errors
    }
    setVisible(false);
  };

  if (!visible && !privacyOpen) return null;

  return (
    <>
      {visible && (
        <aside
          role="region"
          aria-label="Cookie preferences"
          className="fixed bottom-[calc(70px+env(safe-area-inset-bottom))] md:bottom-4 left-2.5 right-2.5 md:left-4 md:right-auto md:max-w-lg z-[60] rounded-2xl bg-white/95 dark:bg-[#161B18]/95 backdrop-blur-md border border-[#DCE2E8] dark:border-[#2C3630] shadow-[0_14px_34px_-12px_rgba(0,0,0,0.38)] px-3.5 py-2.5 md:px-4 md:py-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Cookie className="w-4 h-4 text-[#059669] dark:text-[#E2BC63] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-[11.5px] sm:text-xs leading-snug text-[#334155] dark:text-[#D1D6CE]">
                We use essential cookies and local storage to keep your session, board preferences, and study progress saved.{' '}
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="font-semibold text-[#059669] dark:text-[#E2BC63] underline hover:opacity-80 cursor-pointer whitespace-nowrap"
                >
                  Privacy Policy
                </button>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleChoice('essential')}
                className="flex-1 sm:flex-none min-h-[38px] md:min-h-[36px] px-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] dark:bg-[#222924] dark:hover:bg-[#2C352E] border border-[#CBD5E1] dark:border-[#364038] text-[11.5px] font-display font-bold text-[#334155] dark:text-[#E2E8F0] whitespace-nowrap cursor-pointer transition-colors"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => handleChoice('accepted')}
                className="flex-1 sm:flex-none min-h-[38px] md:min-h-[36px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-[11.5px] font-display font-bold text-white whitespace-nowrap cursor-pointer transition-colors"
              >
                Accept Cookies
              </button>
            </div>
          </div>
        </aside>
      )}

      {privacyOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPrivacyOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Privacy Policy"
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161B18] border border-[#DCE2E8] dark:border-[#2C3630] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#059669] dark:text-[#E2BC63]" />
                <h2 className="text-base font-display font-black text-[#1E293B] dark:text-white">
                  Privacy Policy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                aria-label="Close Privacy Policy"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#1E293B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm text-[#475569] dark:text-[#C5CCC4] leading-relaxed max-h-[60dvh] overflow-y-auto pr-1">
              <p>
                <strong>Cookies &amp; local storage:</strong> Essential browser storage keeps your sign-in session, theme, board preferences, solved puzzles, and study streak working smoothly.
              </p>
              <p>
                <strong>Account information:</strong> When you create an account, we store your email address, display name, preferred time control, and optional Chess.com handle strictly to authenticate your account and sync your chess progress.
              </p>
              <p>
                <strong>Game analysis:</strong> Chess engine evaluation runs directly inside your browser. Public Chess.com and Lichess games are fetched only when you request them.
              </p>
              <p>
                <strong>Your control:</strong> You can choose Essential Only at any time, delete local data through your browser settings, or contact us to remove your account data.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs font-display font-bold text-white cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
