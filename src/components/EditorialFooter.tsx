import React, { useState } from 'react';
import { ChevronDown, Shield, X } from 'lucide-react';

interface EditorialFooterProps {
  onAnalyzeClick: () => void;
  onOpenOpeningsTrainer: () => void;
  onOpenEloCalculator: () => void;
  onOpenPuzzles: () => void;
  onQuickImportClick: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Is Love Chess really free?',
    a: 'Yes! Game analysis runs directly inside your browser, giving you unlimited game reviews, full move-by-move classifications, accuracy percentages, and free interactive coach commentary without daily caps or mandatory subscriptions. Creating an optional account lets you save favorite usernames, track solved puzzles, and sync streaks across sessions—with an optional Supercoach tier available for players who want deeper study tools.',
  },
  {
    q: 'How is this different from Chess.com analysis?',
    a: 'Traditional platforms restrict free users to one full game review per day and gate full move classifications, best-move arrows, and coaching notes behind paid memberships. Here, you get unlimited free reviews with Brilliant-to-Blunder labels, full accuracy metrics, evaluation swing charts, and best engine lines on every single game you load.',
  },
  {
    q: 'What does the analysis report show?',
    a: 'Your report displays overall White and Black accuracy scores, estimated game performance ratings, a complete 10-tier breakdown from Brilliant (!!) and Great (!) down to Misses and Blunders (??), an interactive evaluation swing graph highlighting turning points, automatic opening ECO detection, and engine-recommended continuations for any board position.',
  },
  {
    q: 'Do I need to create an account?',
    a: 'No signup is required to analyze games. Simply type any Chess.com or Lichess username, paste a PGN, or upload a .pgn file to start reviewing immediately. Signing up is completely optional and unlocks cloud sync for your connected player profiles, puzzle streaks, and personal study history.',
  },
  {
    q: 'Which platforms can I import games from?',
    a: 'You can pull recent public games automatically from both Chess.com and Lichess using just a username, or upload standard .pgn text and .pgn files exported from any tournament database, over-the-board tracker, or chess app—supporting Bullet, Blitz, Rapid, Classical, and Daily games.',
  },
  {
    q: 'How accurate is the chess analysis?',
    a: 'Every position is evaluated locally on your own device using WebAssembly chess engine analysis paired with win-probability logistic curves and multi-PV tactical verification. Running locally ensures consistent depth, instant step-through exploration of sidelines, and unlimited free analysis.',
  },
];

export const EditorialFooter: React.FC<EditorialFooterProps> = ({
  onAnalyzeClick,
  onOpenOpeningsTrainer,
  onOpenEloCalculator,
  onOpenPuzzles,
  onQuickImportClick,
}) => {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  return (
    <footer className="w-full bg-white dark:bg-[#191b1d] border-t border-[#E4E9F1] dark:border-[#2e3135] text-[#24344D] dark:text-[#E2E8F0]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-14">
        {/* Section Intro & Feature Overview Grid (3 Clean Cards) */}
        <section className="space-y-8">
          <div className="max-w-2xl space-y-2.5">
            <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-[#1E293B] dark:text-white [text-wrap:balance]">
              Review As Many Games As You Want
            </h2>
            <p className="text-sm sm:text-base font-medium text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              Run engine analysis in your browser, spot the moments that cost you points, and practice the exact tactics you missed.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 1 */}
            <div className="duo-card p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <h3 className="text-lg font-display font-extrabold text-[#1E293B] dark:text-white">
                  Free Chess Analysis for Every Game
                </h3>
                <p className="text-sm font-medium text-[#475569] dark:text-[#A3B5C4] leading-relaxed">
                  Load any recent game by typing a Chess.com or Lichess username. Get move grades, coach commentary, opening detection, and engine lines right on your device.
                </p>
              </div>
              <button
                type="button"
                onClick={onAnalyzeClick}
                className="self-start text-xs font-display font-extrabold text-[#1CB0F6] hover:underline cursor-pointer whitespace-nowrap"
              >
                Analyze a game now →
              </button>
            </div>

            {/* Card 2 */}
            <div className="duo-card p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <h3 className="text-lg font-display font-extrabold text-[#1E293B] dark:text-white">
                  What Your Game Report Shows
                </h3>
                <p className="text-sm font-medium text-[#475569] dark:text-[#A3B5C4] leading-relaxed">
                  Inspect move-by-move quality grades from Brilliant to Blunder alongside an interactive evaluation graph that pinpoints turning points. Step through missed variations on the analysis board, spot automatic opening theory, and test any custom FEN position instantly.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenOpeningsTrainer}
                className="self-start text-xs font-display font-extrabold text-[#7C4DFF] dark:text-[#A485FF] hover:underline cursor-pointer whitespace-nowrap"
              >
                Openings Trainer →
              </button>
            </div>

            {/* Card 3 */}
            <div className="duo-card p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <h3 className="text-lg font-display font-extrabold text-[#1E293B] dark:text-white">
                  Works with Chess.com, Lichess & PGN
                </h3>
                <p className="text-sm font-medium text-[#475569] dark:text-[#A3B5C4] leading-relaxed">
                  Load games automatically via Chess.com or Lichess usernames, or upload standard .pgn text and files across Blitz, Rapid, Bullet, and Classical controls without paywalls—plus calculate your match rating changes before your next tournament.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onQuickImportClick}
                  className="text-xs font-display font-extrabold text-[#1CB0F6] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Import PGN / ID →
                </button>
                <button
                  type="button"
                  onClick={onOpenEloCalculator}
                  className="text-xs font-display font-extrabold text-[#FFC800] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Elo Rating Calculator →
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Frequently Asked Questions Accordion */}
        <section className="space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-display font-extrabold text-[#1E293B] dark:text-white">
              Frequently Asked Questions
            </h2>
            <p className="text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              Quick answers about importing games, browser analysis, and saving your progress.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="duo-card overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="text-sm sm:text-[15px] font-display font-extrabold text-[#1E293B] dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-[#64748B] dark:text-[#94A3B8] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#1CB0F6]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-1 border-t-2 border-[#E8EDF2] dark:border-[#2A3F4B] text-sm font-medium text-[#475569] dark:text-[#A3B5C4] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Legal & Navigation Bar */}
        <div className="pt-8 border-t border-[#DCE2E8] dark:border-[#21313B] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p className="font-medium text-[#64748B] dark:text-[#8296A6]">
            © 2026 LOVE CHESS. Free interactive chess review & training.
          </p>

          <nav aria-label="Footer Navigation" className="flex flex-wrap items-center justify-center gap-5 font-display font-bold text-[#475569] dark:text-[#9BB0C1]">
            <button
              type="button"
              onClick={onAnalyzeClick}
              className="hover:text-[#1CB0F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyze
            </button>
            <button
              type="button"
              onClick={onOpenOpeningsTrainer}
              className="hover:text-[#1CB0F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Openings Trainer
            </button>
            <button
              type="button"
              onClick={onOpenEloCalculator}
              className="hover:text-[#1CB0F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Elo Calculator
            </button>
            <button
              type="button"
              onClick={onOpenPuzzles}
              className="hover:text-[#1CB0F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Puzzles
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-[#1CB0F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="hover:text-[#1CB0F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Terms
            </button>
          </nav>
        </div>
      </div>

      {/* Lightweight Privacy / Terms Info Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#1C2B33] border border-[#DCE2E8] dark:border-[#2B3E4A] rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#1CB0F6]" />
                <h3 className="text-base font-display font-black text-[#1E293B] dark:text-white">
                  {legalDoc === 'privacy' ? 'Privacy Summary' : 'Terms of Use'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                aria-label="Close legal notice"
                className="p-1 rounded-lg text-[#64748B] hover:text-[#1E293B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-medium text-[#475569] dark:text-[#A3B5C4] leading-relaxed">
              {legalDoc === 'privacy'
                ? 'Game analysis and chess engine calculations run directly inside your browser. Public Chess.com and Lichess usernames are fetched only on request, and your saved streak, XP gems, and puzzle progress stay locally unless you sign in to sync.'
                : 'LOVE CHESS provides free client-side chess analysis, openings exploration, and interactive drills for educational and training purposes. All chess game notation you import remains yours.'}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="px-4 py-2 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1284BC] text-xs font-display font-black text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};
