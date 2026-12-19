import React, { useMemo, useState } from 'react';
import { Calculator, X } from 'lucide-react';

interface EloCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EloCalculatorModal: React.FC<EloCalculatorModalProps> = ({ isOpen, onClose }) => {
  const [playerRating, setPlayerRating] = useState(1450);
  const [opponentRating, setOpponentRating] = useState(1520);
  const [kFactor, setKFactor] = useState(20);
  const [outcome, setOutcome] = useState<1 | 0.5 | 0>(1);

  const calc = useMemo(() => {
    const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
    const delta = Math.round(kFactor * (outcome - expected));
    const newRating = Math.max(100, playerRating + delta);
    const winExpectPct = Math.round(expected * 100);
    const perfRating =
      outcome === 1
        ? opponentRating + 400
        : outcome === 0
          ? Math.max(100, opponentRating - 400)
          : opponentRating;
    return { expected, delta, newRating, winExpectPct, perfRating };
  }, [playerRating, opponentRating, kFactor, outcome]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#1C2B33] border-2 border-[#2B3F4B] border-b-4 rounded-2xl shadow-2xl overflow-hidden text-[#F1F5F9]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2B3F4B] bg-[#16232B]">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#1CB0F6]" />
            <h2 className="text-base font-display font-black text-white">
              Elo Rating Calculator
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Elo Calculator"
            className="p-1.5 rounded-xl text-[#94A3B8] hover:text-white hover:bg-[#233742] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-display font-bold text-[#94A3B8]">
                Your Rating
              </span>
              <input
                type="number"
                min={100}
                max={3200}
                value={playerRating}
                onChange={(e) => setPlayerRating(Math.max(100, Number(e.target.value) || 100))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#131F24] border-2 border-[#2B3F4B] text-sm font-mono font-black tabular-nums text-white focus:outline-none focus:border-[#1CB0F6]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-display font-bold text-[#94A3B8]">
                Opponent Rating
              </span>
              <input
                type="number"
                min={100}
                max={3200}
                value={opponentRating}
                onChange={(e) => setOpponentRating(Math.max(100, Number(e.target.value) || 100))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#131F24] border-2 border-[#2B3F4B] text-sm font-mono font-black tabular-nums text-white focus:outline-none focus:border-[#1CB0F6]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <span className="block text-xs font-display font-bold text-[#94A3B8]">
                Match Outcome
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Win', val: 1 as const },
                  { label: 'Draw', val: 0.5 as const },
                  { label: 'Loss', val: 0 as const },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setOutcome(opt.val)}
                    className={`py-2 rounded-xl text-xs font-display font-black border-b-4 transition-all cursor-pointer whitespace-nowrap ${
                      outcome === opt.val
                        ? 'bg-[#1CB0F6] border-[#1284BC] text-white'
                        : 'bg-[#131F24] border-[#243640] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-display font-bold text-[#94A3B8]">
                K-Factor
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'K=40 (New)', val: 40 },
                  { label: 'K=20 (Std)', val: 20 },
                  { label: 'K=10 (GM)', val: 10 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setKFactor(opt.val)}
                    className={`py-2 px-1.5 rounded-xl text-[11px] font-display font-black border-b-4 transition-all cursor-pointer whitespace-nowrap ${
                      kFactor === opt.val
                        ? 'bg-[#7C4DFF] border-[#5B32D6] text-white'
                        : 'bg-[#131F24] border-[#243640] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 p-4 rounded-2xl bg-[#131F24] border border-[#2B3F4B] text-center">
            <div>
              <div className="text-[11px] font-bold text-[#94A3B8]">New Rating</div>
              <div className="text-2xl font-mono font-black tabular-nums text-white mt-0.5">
                {calc.newRating}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#94A3B8]">Rating Change</div>
              <div
                className={`text-2xl font-mono font-black tabular-nums mt-0.5 ${
                  calc.delta > 0
                    ? 'text-[#1CB0F6]'
                    : calc.delta < 0
                      ? 'text-[#FF4B4B]'
                      : 'text-[#FFC800]'
                }`}
              >
                {calc.delta >= 0 ? `+${calc.delta}` : calc.delta}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#94A3B8]">Win Expectancy</div>
              <div className="text-2xl font-mono font-black tabular-nums text-[#FFC800] mt-0.5">
                {calc.winExpectPct}%
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
