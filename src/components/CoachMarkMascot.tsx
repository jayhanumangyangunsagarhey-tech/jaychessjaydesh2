import React from 'react';

export type CoachMarkMood = 'idle' | 'hover' | 'talk' | 'celebrate';

interface CoachMarkMascotProps {
  mood?: CoachMarkMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Web Audio API synthesized Duolingo-style chimes & tactile move pops (zero external audio files).
 */
export function playCoachScheduleSound(
  type: 'chime' | 'move' | 'tap',
  muted: boolean
): void {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'chime') {
      // Bright Duolingo-style ascending major arpeggio: C5 -> E5 -> G5 -> C6
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.085);

        gain.gain.setValueAtTime(0.0001, now + i * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.34);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + 0.36);
      });
      setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 900);
      return;
    }

    if (type === 'move') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.07);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 200);
      return;
    }

    // tap
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 150);
  } catch {
    // ignore Web Audio block or unavailable context
  }
}

export const CoachMarkMascot: React.FC<CoachMarkMascotProps> = ({
  mood = 'idle',
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-12 h-12'
      : size === 'lg'
        ? 'w-20 h-20'
        : 'w-16 h-16';

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-2xl bg-[#D7F5EA] dark:bg-[#19332A] border-2 border-b-4 border-[#58CC02] dark:border-[#58CC02]/70 shadow-sm shrink-0 overflow-hidden select-none ${sizeClass} ${className}`}
    >
      <img
        src="/assets/coach_mark.jpg"
        alt="Coach Mark"
        className="w-full h-full object-cover object-top"
        draggable={false}
      />
      {mood === 'celebrate' && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#FFC800] border border-[#E5B400] flex items-center justify-center text-[9px] font-black text-[#3B2600] shadow-xs"
        >
          ★
        </span>
      )}
    </div>
  );
};
