import React from 'react';
import { evalToWhiteWinPct, formatEvalScore } from '../engine/moveClassifier';

interface EvalBarProps {
  cp: number;
  mate: number | null;
  flipped?: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = React.memo(({ cp, mate, flipped = false }) => {
  const whiteWinPct = evalToWhiteWinPct(cp, mate);
  const label = formatEvalScore(cp, mate);
  const whiteIsWinning = mate !== null ? mate > 0 : cp >= 0;
  const whiteScale = Math.max(0.04, Math.min(0.96, whiteWinPct / 100));

  return (
    <div
      className="relative w-7 sm:w-8 h-full rounded-xl overflow-hidden border-2 border-[#E5E5E5] dark:border-[#2B3E4A] bg-[#3C3C3C] dark:bg-[#10191E] flex flex-col justify-between select-none shrink-0 shadow-xs"
      aria-label={`Evaluation: ${label}`}
      title={`Position Evaluation: ${label}`}
    >
      <div
        className={`absolute inset-0 bg-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
          flipped ? 'origin-top' : 'origin-bottom'
        }`}
        style={{ transform: `scaleY(${whiteScale.toFixed(4)})` }}
      />

      <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-[#58CC02]/60 z-10 pointer-events-none" />

      <div
        className={`relative z-20 w-full text-center py-1.5 text-[10px] font-mono font-bold tabular-nums leading-none transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          flipped
            ? whiteIsWinning
              ? 'text-[#3C3C3C]'
              : 'text-white mt-auto'
            : whiteIsWinning
              ? 'text-[#3C3C3C] mt-auto'
              : 'text-white'
        }`}
      >
        {label.replace('+', '')}
      </div>
    </div>
  );
});
