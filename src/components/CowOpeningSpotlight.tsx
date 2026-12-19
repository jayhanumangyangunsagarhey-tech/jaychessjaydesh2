import React, { useEffect, useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Sparkles } from 'lucide-react';
import { ChessPiece } from './ChessPiece';

interface AnnaStreamerCoachProps {
  mood?: 'idle' | 'hype' | 'celebrate';
  className?: string;
}

/**
 * Anna Cramling Duolingo-style chess streamer coach featuring the custom
 * illustrated portrait inside an animated, sparkle-accented frame.
 */
export const AnnaStreamerCoach: React.FC<AnnaStreamerCoachProps> = ({
  mood = 'idle',
  className = '',
}) => {
  const animCls = mood === 'celebrate' ? 'anna-coach-celebrate' : 'anna-coach-idle';

  return (
    <div
      className={`relative select-none shrink-0 ${animCls} ${className}`}
      aria-label="Anna Cramling Chess Coach"
    >
      <div className="relative w-full h-full rounded-2xl overflow-hidden border-[3px] border-[#FFC800] bg-[#7CD4DE] shadow-[0_10px_22px_rgba(0,0,0,0.42)]">
        <img
          src="/assets/aistudio/image_b4095bed.png"
          alt="Anna Cramling Coach"
          className="w-full h-full object-cover scale-[1.14]"
        />
      </div>

      {/* Celebratory sparkles */}
      <svg
        viewBox="0 0 132 132"
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <g className="animate-cow-sparkle" style={{ transformOrigin: '10px 14px' }}>
          <path d="M10 6 L12.5 11.5 L18 14 L12.5 16.5 L10 22 L7.5 16.5 L2 14 L7.5 11.5 Z" fill="#FFC800" />
        </g>
        <g className="animate-cow-sparkle" style={{ transformOrigin: '122px 18px', animationDelay: '0.5s' }}>
          <path d="M122 11 L124 15.5 L128.5 17.5 L124 19.5 L122 24 L120 19.5 L115.5 17.5 L120 15.5 Z" fill="#FF69B4" />
        </g>
      </svg>
    </div>
  );
};

interface CowStepFrame {
  label: string;
  fen: string;
  lastFrom: Square | null;
  lastTo: Square | null;
  hornsLit: Square[];
}

const COW_PREVIEW_SEQUENCE: CowStepFrame[] = (() => {
  const c = new Chess();
  const steps: Array<{ san: string; label: string; horns: Square[] }> = [
    { san: '', label: 'Ready to unleash The Cow...', horns: [] },
    { san: 'e3', label: '1. e3 · Open the stable', horns: [] },
    { san: 'e5', label: '1... e5', horns: [] },
    { san: 'd3', label: '2. d3 · Twin center pawns', horns: [] },
    { san: 'd5', label: '2... d5', horns: [] },
    { san: 'Ne2', label: '3. Ne2 · Right knight hops in', horns: [] },
    { san: 'Nf6', label: '3... Nf6', horns: [] },
    { san: 'Ng3', label: '4. Ng3 · Right Cow Horn locked!', horns: ['g3'] },
    { san: 'Nc6', label: '4... Nc6', horns: ['g3'] },
    { san: 'Nd2', label: '5. Nd2 · Left knight marches', horns: ['g3'] },
    { san: 'Bc5', label: '5... Bc5', horns: ['g3'] },
    { san: 'Nb3', label: '6. Nb3 · Full Cow Horns!', horns: ['g3', 'b3'] },
  ];

  const frames: CowStepFrame[] = [];
  for (const s of steps) {
    let lastFrom: Square | null = null;
    let lastTo: Square | null = null;
    if (s.san) {
      const m = c.move(s.san);
      lastFrom = m ? (m.from as Square) : null;
      lastTo = m ? (m.to as Square) : null;
    }
    frames.push({
      label: s.label,
      fen: c.fen(),
      lastFrom,
      lastTo,
      hornsLit: s.horns,
    });
  }
  return frames;
})();

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

/**
 * Compact, auto-looping mini chessboard preview illustrating knights hopping into
 * the signature "Cow Horns" squares (b3 and g3) behind e3 and d3.
 */
export const CowMiniBoardPreview: React.FC = () => {
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    const delay = frameIdx === COW_PREVIEW_SEQUENCE.length - 1 ? 1850 : 760;
    const timer = window.setTimeout(() => {
      setFrameIdx((prev) => (prev + 1) % COW_PREVIEW_SEQUENCE.length);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [frameIdx]);

  const frame = COW_PREVIEW_SEQUENCE[frameIdx] ?? COW_PREVIEW_SEQUENCE[0];
  const boardChess = useMemo(() => new Chess(frame.fen), [frame.fen]);

  const glideVector = useMemo(() => {
    if (!frame.lastFrom || !frame.lastTo) return { dx: '0%', dy: '0%' };
    const fromCol = FILES.indexOf(frame.lastFrom[0]);
    const fromRow = RANKS.indexOf(frame.lastFrom[1]);
    const toCol = FILES.indexOf(frame.lastTo[0]);
    const toRow = RANKS.indexOf(frame.lastTo[1]);
    const stepPct = 100 / 0.88;
    return {
      dx: `${(fromCol - toCol) * stepPct}%`,
      dy: `${(fromRow - toRow) * stepPct}%`,
    };
  }, [frame.lastFrom, frame.lastTo]);

  return (
    <div className="w-[156px] sm:w-[172px] shrink-0 space-y-1.5">
      <div className="relative aspect-square w-full rounded-xl p-1.5 bg-[#161B2E] border-2 border-[#FFC800]/75 shadow-[0_8px_20px_rgba(0,0,0,0.45)]">
        <div className="w-full h-full rounded-lg overflow-hidden grid grid-cols-8 grid-rows-8">
          {RANKS.map((rank, rIdx) =>
            FILES.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const isLight = (fIdx + rIdx) % 2 === 0;
              const piece = boardChess.get(sq);
              const isLast = frame.lastTo === sq;
              const isHorn = frame.hornsLit.includes(sq);

              return (
                <div
                  key={sq}
                  className="relative flex items-center justify-center"
                  style={{
                    backgroundColor: isLast
                      ? '#FFE066'
                      : isLight
                        ? '#F2F5E8'
                        : '#7AC74F',
                  }}
                >
                  {isHorn && (
                    <span
                      aria-hidden="true"
                      className="animate-cow-sparkle absolute -top-0.5 -right-0.5 z-20 pointer-events-none"
                    >
                      <svg width="10" height="10" viewBox="0 0 12 12">
                        <path
                          d="M6 0L7.6 4.2L12 4.8L8.6 7.6L9.5 12L6 9.8L2.5 12L3.4 7.6L0 4.8L4.4 4.2Z"
                          fill="#FF69B4"
                        />
                      </svg>
                    </span>
                  )}
                  {piece && (
                    <div
                      key={isLast ? `glide-${sq}-${frameIdx}` : sq}
                      style={
                        isLast
                          ? ({
                              '--glide-dx': glideVector.dx,
                              '--glide-dy': glideVector.dy,
                            } as React.CSSProperties)
                          : undefined
                      }
                      className={`w-[88%] h-[88%] ${isLast ? 'animate-piece-glide' : ''}`}
                    >
                      <ChessPiece type={piece.type} color={piece.color} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="text-center font-mono text-[10.5px] font-black text-[#FFE680] truncate px-1">
        {frame.label}
      </div>
    </div>
  );
};

interface CowOpeningSpotlightProps {
  isActiveLesson: boolean;
  onStartCowLesson: () => void;
}

export const CowOpeningSpotlight: React.FC<CowOpeningSpotlightProps> = ({
  isActiveLesson,
  onStartCowLesson,
}) => {
  return (
    <section
      aria-label="Featured Cow Opening Spotlight"
      className="relative overflow-hidden rounded-3xl p-5 sm:p-6 border-2 border-[#FFC800]/80"
      style={{
        background: 'linear-gradient(128deg, #1E2E3A 0%, #22273F 52%, #282144 100%)',
        boxShadow:
          '0 5px 0 #141126, 0 14px 36px -8px rgba(255, 105, 180, 0.28), 0 0 0 1px rgba(255, 105, 180, 0.35)',
      }}
    >
      {/* Subtle floating cow-spot & chess-knight background motifs */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden opacity-15">
        <svg viewBox="0 0 600 220" className="w-full h-full object-cover">
          <path
            d="M42 28 C64 16, 86 38, 72 62 C58 84, 24 72, 26 48 Z"
            fill="#FFFFFF"
          />
          <path
            d="M520 148 C548 130, 580 152, 566 184 C550 214, 505 198, 508 168 Z"
            fill="#FF69B4"
          />
          <path
            d="M285 18 C306 10, 326 24, 318 46 C310 66, 274 60, 276 38 Z"
            fill="#FFC800"
          />
          <text x="165" y="196" fontSize="56" fill="#FFC800" opacity="0.55">
            ♞
          </text>
          <text x="415" y="64" fontSize="48" fill="#FF69B4" opacity="0.55">
            ♘
          </text>
        </svg>
      </div>

      <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-5 sm:gap-6">
        {/* Left: Anna Cramling-inspired Duolingo Coach + Speech Bubble + CTA */}
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
          <AnnaStreamerCoach mood="hype" className="w-24 h-24 sm:w-28 sm:h-28" />

          <div className="flex-1 min-w-0 space-y-3.5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF69B4]/20 border border-[#FF69B4]/65 text-[11px] font-display font-extrabold text-[#FF9ED2]">
                <Sparkles className="w-3 h-3" />
                <span>Featured Streamer Opening · A00</span>
              </span>
              <span className="text-xs font-mono font-black text-[#FFC800]">
                1. e3 · 2. d3 · Ne2–g3 &amp; Nd2–b3
              </span>
            </div>

            {/* Crisp Rounded Comic Speech Bubble */}
            <div className="relative rounded-2xl bg-white/95 dark:bg-[#152029] border-2 border-[#FFC800]/80 px-4 py-3 shadow-lg">
              <span
                aria-hidden="true"
                className="hidden sm:block absolute -left-2.5 top-6 w-4 h-4 rotate-45 bg-white dark:bg-[#152029] border-l-2 border-b-2 border-[#FFC800]/80"
              />
              <p className="text-xs sm:text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC] leading-snug">
                “MOO-ve over, boring theory! Ready to learn my signature{' '}
                <strong className="font-display font-black text-[#E84393] dark:text-[#FF7AC6]">
                  Cow Opening
                </strong>{' '}
                and totally confuse your opponents?!”
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <button
                type="button"
                onClick={onStartCowLesson}
                className={`duo-btn ${
                  isActiveLesson ? 'duo-btn-emerald' : 'duo-btn-gold'
                } min-h-[48px] px-6 py-3 rounded-2xl text-sm font-display font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_6px_20px_rgba(255,200,0,0.3)]`}
              >
                <span>
                  {isActiveLesson ? '🐮 Playing The Cow Lesson (+50 XP)' : '🐮 Play The Cow Lesson (+50 XP)'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Auto-Looping Mini Cow Horns Preview Board */}
        <div className="flex flex-col items-center gap-1.5 shrink-0 bg-[#131B26]/70 border-2 border-[#FF69B4]/45 rounded-2xl p-3">
          <CowMiniBoardPreview />
        </div>
      </div>
    </section>
  );
};
