import React, { memo, useCallback, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Sparkles } from 'lucide-react';
import { usePageVisible, useViewportActive } from '../lib/motionTokens';
import { OpeningMiniBoard } from './OpeningMiniBoard';

interface OpeningFrame {
  fen: string;
  highlightSquares: string[];
  lastSan: string;
}

interface OpeningSlideItem {
  id: string;
  eco: string;
  name: string;
  styleTag: string;
  accentBg: string;
  accentInk: string;
  moves: string[];
  defaultPly: number;
  winWhite: number;
  draw: number;
  winBlack: number;
  tagline: string;
  frames: OpeningFrame[];
}

function buildFrames(moves: string[]): OpeningFrame[] {
  const chess = new Chess();
  const frames: OpeningFrame[] = [
    { fen: chess.fen(), highlightSquares: [], lastSan: 'Start' },
  ];
  for (let i = 0; i < moves.length; i++) {
    try {
      const m = chess.move(moves[i]);
      if (!m) break;
      frames.push({
        fen: chess.fen(),
        highlightSquares: [m.from, m.to],
        lastSan: `${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '…'} ${m.san}`,
      });
    } catch {
      break;
    }
  }
  return frames;
}

const RAW_OPENINGS: Omit<OpeningSlideItem, 'frames'>[] = [
  {
    id: 'sicilian',
    eco: 'B20',
    name: 'Sicilian Defense',
    styleTag: 'Sharp Counterattack',
    accentBg: 'bg-[#E6F8EF] dark:bg-[#143326]',
    accentInk: 'text-[#047857] dark:text-[#6EE7B7]',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6'],
    defaultPly: 6,
    winWhite: 34,
    draw: 32,
    winBlack: 34,
    tagline: 'Fight for the center asymmetrically with dynamic play.',
  },
  {
    id: 'queens-gambit',
    eco: 'D06',
    name: "Queen's Gambit",
    styleTag: 'Classical Control',
    accentBg: 'bg-[#FFF3E0] dark:bg-[#3A2815]',
    accentInk: 'text-[#B45309] dark:text-[#FDBA74]',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
    defaultPly: 4,
    winWhite: 38,
    draw: 39,
    winBlack: 23,
    tagline: 'Pressure Black’s center early and claim lasting space.',
  },
  {
    id: 'ruy-lopez',
    eco: 'C60',
    name: 'Ruy Lopez',
    styleTag: 'Grandmaster Staple',
    accentBg: 'bg-[#E8F1FF] dark:bg-[#172B47]',
    accentInk: 'text-[#1D4ED8] dark:text-[#93C5FD]',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'],
    defaultPly: 5,
    winWhite: 36,
    draw: 40,
    winBlack: 24,
    tagline: 'Timeless strategic pressure against the e5 pawn.',
  },
  {
    id: 'italian',
    eco: 'C50',
    name: 'Italian Game',
    styleTag: 'Rapid Development',
    accentBg: 'bg-[#E8FAF3] dark:bg-[#13322A]',
    accentInk: 'text-[#059669] dark:text-[#6EE7B7]',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'],
    defaultPly: 6,
    winWhite: 37,
    draw: 34,
    winBlack: 29,
    tagline: 'Target f7 early and build a smooth central pawn duo.',
  },
  {
    id: 'french',
    eco: 'C00',
    name: 'French Defense',
    styleTag: 'Solid Structure',
    accentBg: 'bg-[#F3EEFF] dark:bg-[#271C3B]',
    accentInk: 'text-[#6D28D9] dark:text-[#C4B5FD]',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'e5', 'Nfd7'],
    defaultPly: 5,
    winWhite: 35,
    draw: 34,
    winBlack: 31,
    tagline: 'Lock the center and undermine White with c5 breaks.',
  },
  {
    id: 'caro-kann',
    eco: 'B10',
    name: 'Caro-Kann Defense',
    styleTag: 'Rock Solid',
    accentBg: 'bg-[#E6F7FB] dark:bg-[#143038]',
    accentInk: 'text-[#0E7490] dark:text-[#67E8F9]',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
    defaultPly: 6,
    winWhite: 33,
    draw: 38,
    winBlack: 29,
    tagline: 'Ultra-reliable setup with an active light-squared bishop.',
  },
  {
    id: 'kings-indian',
    eco: 'E60',
    name: "King's Indian",
    styleTag: 'Fierce Attack',
    accentBg: 'bg-[#FFECF0] dark:bg-[#3B1821]',
    accentInk: 'text-[#BE123C] dark:text-[#FDA4AF]',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'],
    defaultPly: 6,
    winWhite: 37,
    draw: 29,
    winBlack: 34,
    tagline: 'Hypermodern fianchetto launching a kingside storm.',
  },
  {
    id: 'london',
    eco: 'D00',
    name: 'London System',
    styleTag: 'Universal Setup',
    accentBg: 'bg-[#EEF2F7] dark:bg-[#232730]',
    accentInk: 'text-[#334155] dark:text-[#CBD5E1]',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6'],
    defaultPly: 5,
    winWhite: 36,
    draw: 35,
    winBlack: 29,
    tagline: 'Dependable pyramid structure with smooth development.',
  },
];

// Precompute all board positions ONCE at module load — zero chess.js work during scrolling or renders!
const FEATURED_OPENINGS: OpeningSlideItem[] = RAW_OPENINGS.map((item) => ({
  ...item,
  frames: buildFrames(item.moves),
}));

interface OpeningClayCardProps {
  opening: OpeningSlideItem;
  onOpenTrainings: () => void;
}

const OpeningClayCard: React.FC<OpeningClayCardProps> = memo(
  ({ opening, onOpenTrainings }) => {
    const [peekPly, setPeekPly] = useState<number | null>(null);
    const activePly = peekPly ?? opening.defaultPly;
    const frame = opening.frames[Math.min(activePly, opening.frames.length - 1)] ?? opening.frames[0];

    return (
      <article
        role="button"
        tabIndex={0}
        onClick={onOpenTrainings}
        onMouseLeave={() => setPeekPly(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenTrainings();
          }
        }}
        className="group w-[274px] sm:w-[296px] shrink-0 rounded-[26px] p-4 bg-[#FAF8F2] dark:bg-[#22272F] border border-white/90 dark:border-[#373E49] border-b-[5px] border-b-[#DAD4C5] dark:border-b-[#0F1217] flex flex-col gap-3 cursor-pointer text-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5"
      >
        {/* Top Row: ECO + Style */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-xl text-[11px] font-mono font-black tracking-wide ${opening.accentBg} ${opening.accentInk} border-b-2 border-black/10`}
          >
            {opening.eco}
          </span>
          <span className="text-[11px] font-display font-bold text-[#64748B] dark:text-[#9CA3AF] truncate">
            {opening.styleTag}
          </span>
        </div>

        {/* Sculpted Clay Mini Board + Title & Tagline */}
        <div className="flex items-center gap-3.5">
          <OpeningMiniBoard
            fen={frame.fen}
            highlightSquares={frame.highlightSquares}
            animateLastMove={peekPly !== null}
            className="w-[102px] h-[102px] sm:w-[108px] sm:h-[108px]"
            roundedClass="rounded-[18px]"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <h3 className="text-[15px] sm:text-base font-display font-black text-[#18212F] dark:text-white leading-snug line-clamp-2 group-hover:text-[#059669] dark:group-hover:text-[#34D399] transition-colors">
              {opening.name}
            </h3>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl bg-white dark:bg-[#16191F] border border-[#E5E0D5] dark:border-[#323842] border-b-2 border-b-[#D4CFC2] dark:border-b-[#0D1014] text-[10.5px] font-mono font-black text-[#1E293B] dark:text-[#E2E8F0] tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>{frame.lastSan}</span>
            </div>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] leading-snug line-clamp-2">
              {opening.tagline}
            </p>
          </div>
        </div>

        {/* Interactive Move Chips — hover or tap to preview exact move on the mini board */}
        <div
          className="flex flex-wrap gap-1 rounded-2xl bg-[#EFECE3] dark:bg-[#161A20] border border-[#E3DDD0] dark:border-[#2C323C] p-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {opening.moves.slice(0, 6).map((san, idx) => {
            const movePly = idx + 1;
            const active = activePly === movePly;
            const prefix = idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : '';
            return (
              <button
                key={`${opening.id}-m-${idx}`}
                type="button"
                onMouseEnter={() => setPeekPly(movePly)}
                onFocus={() => setPeekPly(movePly)}
                onClick={(e) => {
                  e.stopPropagation();
                  setPeekPly(movePly);
                }}
                className={`px-1.5 py-0.5 rounded-lg text-[10px] font-mono font-extrabold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#2F3641] text-[#059669] dark:text-[#34D399]'
                    : 'text-[#5B6779] dark:text-[#9CA3AF] hover:bg-white/70 dark:hover:bg-[#262B34]'
                }`}
              >
                {prefix}
                {san}
              </button>
            );
          })}
        </div>

        {/* Win / Draw / Black Balance Bar */}
        <div className="space-y-1">
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#E3DFD4] dark:bg-[#12151A] p-[1.5px]">
            <div className="bg-[#FFFFFF] dark:bg-[#E2E8F0] h-full rounded-l-full" style={{ width: `${opening.winWhite}%` }} />
            <div className="bg-[#94A3B8] h-full" style={{ width: `${opening.draw}%` }} />
            <div className="bg-[#27303F] dark:bg-[#0F172A] h-full rounded-r-full" style={{ width: `${opening.winBlack}%` }} />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            <span>W {opening.winWhite}%</span>
            <span>D {opening.draw}%</span>
            <span>B {opening.winBlack}%</span>
          </div>
        </div>

        {/* Gemini-Logo Colored Tactile Clay Redirect Button to Training Openings */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenTrainings();
          }}
          className="clay-btn-gemini w-full min-h-[40px] px-4 rounded-2xl text-white text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Train Opening</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </article>
    );
  }
);

OpeningClayCard.displayName = 'OpeningClayCard';

interface OpeningSliderShowcaseProps {
  onOpenOpenings: () => void;
}

export const OpeningSliderShowcase: React.FC<OpeningSliderShowcaseProps> = memo(
  ({ onOpenOpenings }) => {
    const { ref: sectionRef, inView } = useViewportActive<HTMLElement>();
    const pageVisible = usePageVisible();
    const [paused, setPaused] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [offsetIdx, setOffsetIdx] = useState(0);

    const handlePrev = useCallback(() => {
      setPaused(true);
      setOffsetIdx((prev) => (prev - 1 + FEATURED_OPENINGS.length) % FEATURED_OPENINGS.length);
    }, []);

    const handleNext = useCallback(() => {
      setPaused(true);
      setOffsetIdx((prev) => (prev + 1) % FEATURED_OPENINGS.length);
    }, []);

    const rotatedOpenings = useMemo(() => {
      if (offsetIdx === 0) return FEATURED_OPENINGS;
      return [
        ...FEATURED_OPENINGS.slice(offsetIdx),
        ...FEATURED_OPENINGS.slice(0, offsetIdx),
      ];
    }, [offsetIdx]);

    const trackItems = useMemo(
      () => [...rotatedOpenings, ...rotatedOpenings],
      [rotatedOpenings]
    );

    const isMotionPaused = paused || hovered || !inView || !pageVisible;

    return (
      <section
        ref={sectionRef}
        aria-label="Interactive Clay Chess Opening Slider"
        className="w-full py-6 sm:py-10 space-y-5 overflow-hidden"
      >
        {/* Header Bar */}
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 flex flex-wrap items-end justify-between gap-3 sm:gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 dark:bg-[#222831] border border-[#E6E2D6] dark:border-[#343C48] border-b-[3px] border-b-[#DCD6C7] dark:border-b-[#12151B]">
              <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
              <span className="text-xs font-label font-extrabold tracking-wide text-[#059669] dark:text-[#34D399]">
                Opening Repertoire
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-display font-black tracking-tight text-[#141D2B] dark:text-white leading-tight">
              Watch Classic Openings Unfold
            </h2>
            <p className="text-sm sm:text-base font-display font-black text-white tracking-tight leading-snug drop-shadow-[0_2px_0_rgba(24,42,78,0.3)] dark:drop-shadow-none max-w-2xl">
              Hover any move chip to preview the line on the clay board, or click any opening card to start Training Openings right away.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous opening"
              className="w-10 h-10 rounded-2xl bg-[#FAF8F2] dark:bg-[#22262C] border border-white dark:border-[#343942] border-b-[4px] border-b-[#DAD4C6] dark:border-b-[#121519] active:translate-y-[2px] active:border-b-2 text-[#1E293B] dark:text-white inline-flex items-center justify-center cursor-pointer transition-transform"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Resume opening slider' : 'Pause opening slider'}
              className="h-10 px-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#22262C] border border-white dark:border-[#343942] border-b-[4px] border-b-[#DAD4C6] dark:border-b-[#121519] active:translate-y-[2px] active:border-b-2 text-[#1E293B] dark:text-white text-xs font-display font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-transform"
            >
              {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
              <span>{paused ? 'Play' : 'Pause'}</span>
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next opening"
              className="w-10 h-10 rounded-2xl bg-[#FAF8F2] dark:bg-[#22262C] border border-white dark:border-[#343942] border-b-[4px] border-b-[#DAD4C6] dark:border-b-[#121519] active:translate-y-[2px] active:border-b-2 text-[#1E293B] dark:text-white inline-flex items-center justify-center cursor-pointer transition-transform"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenOpenings}
              className="hidden sm:inline-flex h-10 px-4 rounded-2xl bg-[#18212F] hover:bg-[#0F172A] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#0F172A] text-xs font-display font-extrabold border-b-[4px] border-b-black/40 dark:border-b-[#CBD5E1] active:translate-y-[2px] active:border-b-2 items-center gap-1.5 cursor-pointer transition-transform"
            >
              <span>All Openings</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Zero-JS-overhead Pure GPU Clay Card Marquee Carousel */}
        <div
          className="relative w-full overflow-hidden py-3"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-20 z-10 bg-gradient-to-r from-[#F4F6F9] dark:from-[#16181A] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 sm:w-20 z-10 bg-gradient-to-l from-[#F4F6F9] dark:from-[#16181A] to-transparent"
          />

          <div
            className={`opening-clay-track flex items-stretch gap-4 sm:gap-5 w-max px-4 ${
              isMotionPaused ? 'opening-clay-paused' : ''
            }`}
          >
            {trackItems.map((opening, idx) => (
              <OpeningClayCard
                key={`${opening.id}-${idx}`}
                opening={opening}
                onOpenTrainings={onOpenOpenings}
              />
            ))}
          </div>
        </div>
      </section>
    );
  }
);

OpeningSliderShowcase.displayName = 'OpeningSliderShowcase';
