import React, { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { Square } from 'chess.js';
import { MoveClassification } from '../types/chess';
import {
  usePageVisible,
  usePrefersReducedMotion,
  useViewportActive,
} from '../lib/motionTokens';
import { ChessBoard } from './ChessBoard';
import { ClassificationBadge } from './ClassificationBadge';

interface DemoFrame {
  fen: string;
  lastMove: { from: Square; to: Square };
  badgeSquare: Square;
  classification: MoveClassification;
  moveLabel: string;
  evalLabel: string;
  evalPct: number;
  caption: string;
}

interface HeroGameSlide {
  id: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  flipped?: boolean;
  frames: DemoFrame[];
}

const HERO_SLIDES: HeroGameSlide[] = [
  {
    id: 'morphy',
    shortTitle: 'Morphy 1858',
    title: 'Morphy · Opera Game (1858)',
    subtitle: 'Queen sacrifice & back-rank mate',
    frames: [
      {
        fen: '4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 1 14',
        lastMove: { from: 'h1', to: 'd1' },
        badgeSquare: 'd1',
        classification: 'best',
        moveLabel: '14. Rd1',
        evalLabel: '+2.8',
        evalPct: 76,
        caption: 'Bringing the last rook into the attack with tempo',
      },
      {
        fen: '4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15',
        lastMove: { from: 'b5', to: 'd7' },
        badgeSquare: 'd7',
        classification: 'great',
        moveLabel: '15. Bxd7+',
        evalLabel: '+4.6',
        evalPct: 86,
        caption: 'Removing the key defender on d7 with check',
      },
      {
        fen: '1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16',
        lastMove: { from: 'b3', to: 'b8' },
        badgeSquare: 'b8',
        classification: 'brilliant',
        moveLabel: '16. Qb8+!!',
        evalLabel: 'M2',
        evalPct: 95,
        caption: 'Queen sacrifice deflects the knight off the d-file',
      },
      {
        fen: '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17',
        lastMove: { from: 'd1', to: 'd8' },
        badgeSquare: 'd8',
        classification: 'brilliant',
        moveLabel: '17. Rd8#',
        evalLabel: '1-0',
        evalPct: 98,
        caption: 'Clean back-rank checkmate · 98.4% Accuracy',
      },
    ],
  },
  {
    id: 'kasparov',
    shortTitle: 'Kasparov 1999',
    title: 'Kasparov vs Topalov (1999)',
    subtitle: 'Immortal king hunt on the queenside',
    frames: [
      {
        fen: 'b2r3r/k4p1p/p2q1np1/NppP4/3R1Q2/P4PPB/1PP4P/1K2R3 b - - 0 24',
        lastMove: { from: 'd1', to: 'd4' },
        badgeSquare: 'd4',
        classification: 'brilliant',
        moveLabel: '24. Rxd4!!',
        evalLabel: '+3.9',
        evalPct: 82,
        caption: 'Rook sacrifice drags the Black King into the storm',
      },
      {
        fen: 'b2r3r/k3Rp1p/p2q1np1/Np1P4/3p1Q2/P4PPB/1PP4P/1K6 b - - 1 25',
        lastMove: { from: 'e1', to: 'e7' },
        badgeSquare: 'e7',
        classification: 'brilliant',
        moveLabel: '25. Re7+!!',
        evalLabel: '+6.2',
        evalPct: 90,
        caption: 'Second rook sacrifice cuts off defense along the 7th rank',
      },
      {
        fen: 'b2r3r/4Rp1p/pk1q1np1/Np1P4/3Q4/P4PPB/1PP4P/1K6 b - - 0 26',
        lastMove: { from: 'f4', to: 'd4' },
        badgeSquare: 'd4',
        classification: 'great',
        moveLabel: '26. Qxd4+',
        evalLabel: '+7.8',
        evalPct: 94,
        caption: 'Centralizing Queen with check and forcing Ka5',
      },
      {
        fen: 'b2r3r/4Rp1p/p2q1np1/kp1P4/1P1Q4/P4PPB/2P4P/1K6 b - - 0 27',
        lastMove: { from: 'b2', to: 'b4' },
        badgeSquare: 'b4',
        classification: 'best',
        moveLabel: '27. b4+',
        evalLabel: '+9.5',
        evalPct: 97,
        caption: 'Pushing the pawn forward locks the King in a mating net',
      },
    ],
  },
  {
    id: 'fischer',
    shortTitle: 'Fischer 1956',
    title: 'Fischer · Game of the Century',
    subtitle: '13-year-old Queen sacrifice masterpiece',
    flipped: true,
    frames: [
      {
        fen: 'r3r1k1/pp3pbp/1qp1b1p1/2B5/2BP4/Q1n2N2/P4PPP/3R1K1R w - - 4 18',
        lastMove: { from: 'g4', to: 'e6' },
        badgeSquare: 'e6',
        classification: 'brilliant',
        moveLabel: '17...Be6!!',
        evalLabel: '-4.2',
        evalPct: 22,
        caption: 'Leaves the Queen hanging to unleash discovered windmill checks',
      },
      {
        fen: 'r3r1k1/pp3pbp/1Bp3p1/8/2bP4/Q1n2N2/P4PPP/3R1K1R w - - 0 19',
        lastMove: { from: 'e6', to: 'c4' },
        badgeSquare: 'c4',
        classification: 'great',
        moveLabel: '18...Bxc4+!',
        evalLabel: '-5.8',
        evalPct: 14,
        caption: 'First deadly check—Black’s minor pieces take full command',
      },
      {
        fen: 'r3r1k1/pp3pbp/1Bp3p1/8/2bP4/Q4N2/P3nPPP/3R2KR w - - 2 20',
        lastMove: { from: 'c3', to: 'e2' },
        badgeSquare: 'e2',
        classification: 'brilliant',
        moveLabel: '19...Ne2+!',
        evalLabel: '-6.9',
        evalPct: 10,
        caption: 'Knight check sets up a textbook discovered windmill',
      },
      {
        fen: 'r3r1k1/pp3pbp/1Bp3p1/8/2bn4/Q4N2/P4PPP/3R1K1R w - - 0 21',
        lastMove: { from: 'e2', to: 'd4' },
        badgeSquare: 'd4',
        classification: 'great',
        moveLabel: '20...Nxd4+!',
        evalLabel: '-8.4',
        evalPct: 6,
        caption: 'Devastating windmill destroys White’s entire position',
      },
    ],
  },
  {
    id: 'rubinstein',
    shortTitle: 'Rubinstein 1907',
    title: 'Rubinstein · Polish Immortal',
    subtitle: 'Double Rook + Bishop sacrifices on f2/h2',
    flipped: true,
    frames: [
      {
        fen: '3r2k1/1b3ppp/pb2p3/1p2P3/1P2BPnq/P1r3P1/1B2Q2P/R4R1K w - - 0 23',
        lastMove: { from: 'c8', to: 'c3' },
        badgeSquare: 'c3',
        classification: 'brilliant',
        moveLabel: '22...Rxc3!!',
        evalLabel: '-3.6',
        evalPct: 24,
        caption: 'Leaves the Queen en prise to eliminate the e4 defender',
      },
      {
        fen: '6k1/1b3ppp/pb2p3/1p2P3/1P2BPnP/P1r5/1B1rQ2P/R4R1K w - - 1 24',
        lastMove: { from: 'd8', to: 'd2' },
        badgeSquare: 'd2',
        classification: 'brilliant',
        moveLabel: '23...Rd2!!',
        evalLabel: '-6.4',
        evalPct: 11,
        caption: 'A second rook sacrifice pins down the Queen and e4 Bishop',
      },
      {
        fen: '6k1/5ppp/pb2p3/1p2P3/1P2bPnP/P1r5/1B1Q3P/R4R1K w - - 0 25',
        lastMove: { from: 'b7', to: 'e4' },
        badgeSquare: 'e4',
        classification: 'great',
        moveLabel: '24...Bxe4+',
        evalLabel: '-8.1',
        evalPct: 6,
        caption: 'Opening the long diagonal directly toward the h1 King',
      },
      {
        fen: '6k1/5ppp/pb2p3/1p2P3/1P2bPnP/P6r/1B4QP/R4R1K w - - 2 26',
        lastMove: { from: 'c3', to: 'h3' },
        badgeSquare: 'h3',
        classification: 'brilliant',
        moveLabel: '25...Rh3!!',
        evalLabel: '-M4',
        evalPct: 3,
        caption: 'Quiet coup de grâce—every Black piece aims at h2',
      },
    ],
  },
];

export const LoveChessHeroShowcase: React.FC = memo(() => {
  const { ref: showcaseRef, inView } = useViewportActive<HTMLDivElement>('120px 0px', 0.05);
  const pageVisible = usePageVisible();
  const reducedMotion = usePrefersReducedMotion();
  const [slideIdx, setSlideIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [frameIdx, setFrameIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const activeSlide = HERO_SLIDES[slideIdx];
  const frame = activeSlide.frames[frameIdx % activeSlide.frames.length];

  const switchSlide = (nextIdx: number, dir?: 1 | -1) => {
    const normalized = (nextIdx + HERO_SLIDES.length) % HERO_SLIDES.length;
    setSlideDir(dir ?? (normalized >= slideIdx ? 1 : -1));
    setSlideIdx(normalized);
    setFrameIdx(0);
  };

  useEffect(() => {
    if (paused || !inView || !pageVisible || reducedMotion) return;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => {
        if (prev + 1 >= activeSlide.frames.length) {
          setSlideDir(1);
          setSlideIdx((s) => (s + 1) % HERO_SLIDES.length);
          return 0;
        }
        return prev + 1;
      });
    }, 3600);
    return () => window.clearInterval(id);
  }, [paused, inView, pageVisible, reducedMotion, activeSlide.frames.length]);

  const slideProgressRatio = (frameIdx + 1) / activeSlide.frames.length;

  return (
    <motion.div
      ref={showcaseRef}
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="w-full max-w-[680px] mx-auto relative"
    >
      {/* Floating Kinetic Slider Card */}
      <div className="bg-white dark:bg-[#182630] border-2 border-[#DCE2E8] dark:border-[#293B47] border-b-[6px] rounded-3xl p-4 sm:p-5 shadow-2xl space-y-3 overflow-hidden">
        {/* Top Game Slider Selector Tabs */}
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#E8EDF2] dark:border-[#243642]">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
            {HERO_SLIDES.map((slide, idx) => {
              const active = idx === slideIdx;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => switchSlide(idx)}
                  className={`relative px-2.5 py-1 rounded-xl text-[11px] font-display font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'text-[#0E7EB5] dark:text-white bg-[#E8F7FE] dark:bg-[#233642]'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                  }`}
                >
                  {slide.shortTitle}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-[#1CB0F6]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => switchSlide(slideIdx - 1, -1)}
              aria-label="Previous masterpiece slide"
              className="w-7 h-7 rounded-lg bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#293B47] inline-flex items-center justify-center text-[#64748B] dark:text-[#CBD5E1] hover:text-[#1CB0F6] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Play slider animation' : 'Pause slider animation'}
              className="w-7 h-7 rounded-lg bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#293B47] inline-flex items-center justify-center text-[#1CB0F6] cursor-pointer"
            >
              {paused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3 fill-current" />}
            </button>
            <button
              type="button"
              onClick={() => switchSlide(slideIdx + 1, 1)}
              aria-label="Next masterpiece slide"
              className="w-7 h-7 rounded-lg bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#293B47] inline-flex items-center justify-center text-[#64748B] dark:text-[#CBD5E1] hover:text-[#1CB0F6] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Move Header with Fixed Height to Prevent Jitter */}
        <div className="flex items-center justify-between gap-3 min-h-[42px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeSlide.id}-${frame.moveLabel}`}
              initial={{ opacity: 0, x: slideDir * 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDir * -12 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <ClassificationBadge classification={frame.classification} size="sm" />
              <div className="min-w-0">
                <div className="text-sm font-display font-black text-[#1E293B] dark:text-white truncate">
                  {frame.moveLabel}
                </div>
                <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                  {frame.caption}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#293B47] text-[#1E293B] dark:text-white tabular-nums shrink-0">
            {frame.evalLabel}
          </span>
        </div>

        {/* Directional Animated Board Slide + GPU-Composited Vertical Eval Bar */}
        <div className="flex items-stretch gap-2.5 overflow-hidden">
          <div className="w-5 rounded-lg overflow-hidden border border-[#DCE2E8] dark:border-[#293B47] bg-[#243038] relative shrink-0">
            <motion.div
              className="absolute inset-0 bg-white origin-bottom will-change-transform"
              animate={{ scaleY: frame.evalPct / 100 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          <div className="flex-1 min-w-0 pointer-events-none overflow-hidden rounded-2xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, x: slideDir * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: slideDir * -24 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="w-full"
              >
                <ChessBoard
                  fen={frame.fen}
                  flipped={Boolean(activeSlide.flipped)}
                  theme="tournament"
                  interactive={false}
                  lastMove={frame.lastMove}
                  classificationBadge={{
                    square: frame.badgeSquare,
                    classification: frame.classification,
                  }}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* GPU-Composited Timeline Strip */}
        <div className="h-1.5 rounded-full bg-[#E8EDF2] dark:bg-[#101920] overflow-hidden">
          <motion.div
            className="h-full w-full rounded-full bg-gradient-to-r from-[#58CC02] via-[#1CB0F6] to-[#7C4DFF] origin-left will-change-transform"
            animate={{ scaleX: slideProgressRatio }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {/* Interactive Move Step Dots + Active Game Title */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="min-w-0">
            <div className="text-[11px] font-mono font-bold text-[#1E293B] dark:text-[#E2E8F0] truncate">
              {activeSlide.title}
            </div>
            <div className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
              {activeSlide.subtitle}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeSlide.frames.map((item, idx) => (
              <button
                key={item.moveLabel}
                type="button"
                onClick={() => setFrameIdx(idx)}
                aria-label={`Preview ${item.moveLabel}`}
                className={`h-2 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                  idx === frameIdx
                    ? 'w-6 bg-[#58CC02]'
                    : 'w-2 bg-[#DCE2E8] dark:bg-[#293B47] hover:bg-[#94A3B8]'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
});

LoveChessHeroShowcase.displayName = 'LoveChessHeroShowcase';
