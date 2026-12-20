import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Video,
} from 'lucide-react';
import { BoardThemeId } from '../types/chess';
import { TrainingOpeningLesson as LessonData } from '../data/trainingOpenings';
import { playChessSound } from '../utils/sound';
import {
  clearActiveBoardContext,
  publishActiveBoardContext,
} from '../services/activeBoardContext';
import { BoardArrow, ChessBoard } from './ChessBoard';
import { scheduleCenterActiveBoard } from '../lib/centerActiveBoard';

type LessonPhase = 'watch' | 'redo' | 'passed';

interface ReplayFrame {
  fen: string;
  san: string | null;
  from: Square | null;
  to: Square | null;
  color: 'w' | 'b' | null;
  note: string;
}

interface TrainingOpeningLessonProps {
  lesson: LessonData;
  nextLesson: LessonData | null;
  alreadyPassed: boolean;
  boardTheme: BoardThemeId;
  onBack: () => void;
  onPass: (lessonId: string) => void;
  onOpenNext: (lessonId: string) => void;
}

function buildReplayFrames(lesson: LessonData): ReplayFrame[] {
  const c = new Chess();
  const frames: ReplayFrame[] = [
    {
      fen: c.fen(),
      san: null,
      from: null,
      to: null,
      color: null,
      note: lesson.goal,
    },
  ];
  for (let i = 0; i < lesson.moves.length; i += 1) {
    const san = lesson.moves[i];
    const move = c.move(san);
    if (!move) break;
    frames.push({
      fen: c.fen(),
      san: move.san,
      from: move.from,
      to: move.to,
      color: move.color,
      note: lesson.moveNotes[i] || `Move ${Math.floor(i / 2) + 1}: ${move.san}`,
    });
  }
  return frames;
}

const SPEED_OPTIONS = [
  { label: '0.75×', ms: 1650 },
  { label: '1×', ms: 1150 },
  { label: '1.5×', ms: 750 },
] as const;

// Shared tactile matte-clay surface classes (60% warm canvas, 30% clay slabs, 10% vivid green focus)
const CLAY_PANEL =
  'rounded-[30px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[6px] border-b-[#D9D4C7] dark:border-b-[#111317] shadow-[0_18px_36px_-16px_rgba(24,42,78,0.22),inset_0_3px_5px_rgba(255,255,255,0.92)] dark:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.55),inset_0_2px_4px_rgba(255,255,255,0.05)]';

const CLAY_WELL =
  'rounded-[22px] bg-[#E9E4D8] dark:bg-[#191C21] border border-[#DDD7C9] dark:border-[#2C313A] shadow-[inset_0_3px_7px_rgba(26,29,25,0.08)] dark:shadow-[inset_0_3px_7px_rgba(0,0,0,0.35)]';

const CLAY_CUSHION =
  'rounded-[24px] bg-[#FFFDF8] dark:bg-[#1D2026] border border-white dark:border-[#32363F] border-b-[4px] border-b-[#DDD8CB] dark:border-b-[#101216] shadow-[0_10px_22px_-12px_rgba(24,42,78,0.14),inset_0_2px_4px_rgba(255,255,255,0.9)] dark:shadow-[0_10px_22px_-12px_rgba(0,0,0,0.45)]';

const CLAY_BTN_SECONDARY =
  'rounded-[18px] bg-[#FFFDF8] dark:bg-[#2A2F37] hover:bg-white dark:hover:bg-[#323842] border border-white dark:border-[#3D434F] border-b-[4px] border-b-[#D5D0C3] dark:border-b-[#13151A] shadow-[0_6px_14px_-8px_rgba(24,42,78,0.2),inset_0_2px_3px_rgba(255,255,255,0.9)] dark:shadow-[0_6px_14px_-8px_rgba(0,0,0,0.45)] active:translate-y-[2px] active:border-b-[2px] transition-[transform,background-color] duration-150 cursor-pointer';

const CLAY_BTN_PRIMARY =
  'rounded-[20px] bg-gradient-to-b from-[#67DA0C] to-[#58CC02] hover:from-[#5FD10A] hover:to-[#4FB802] border border-[#8AE842]/70 border-b-[5px] border-b-[#3E9300] text-white shadow-[0_12px_24px_-10px_rgba(62,147,0,0.55),inset_0_2px_4px_rgba(255,255,255,0.45)] active:translate-y-[2px] active:border-b-[3px] transition-[transform,background-color] duration-150 cursor-pointer';

export const TrainingOpeningLesson: React.FC<TrainingOpeningLessonProps> = ({
  lesson,
  nextLesson,
  alreadyPassed,
  boardTheme,
  onBack,
  onPass,
  onOpenNext,
}) => {
  const frames = useMemo(() => buildReplayFrames(lesson), [lesson]);
  const totalPlies = frames.length - 1;

  const [phase, setPhase] = useState<LessonPhase>('watch');

  // Watch (video playback) state
  const [watchPly, setWatchPly] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedIdx, setSpeedIdx] = useState(1);

  // Redo challenge state
  const [redoPly, setRedoPly] = useState(0);
  const [redoViewPly, setRedoViewPly] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [goodMsg, setGoodMsg] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [redoReplayNonce, setRedoReplayNonce] = useState(0);
  const oppTimerRef = useRef<number | null>(null);
  const boardStageRef = useRef<HTMLDivElement | null>(null);

  const centerLessonBoard = useCallback(() => {
    scheduleCenterActiveBoard({
      force: true,
      target: boardStageRef.current,
      allowDesktop: true,
    });
  }, []);

  const playerMovesTotal = useMemo(() => {
    let count = 0;
    for (let i = 1; i < frames.length; i += 1) {
      if (frames[i].color === lesson.playerColor) count += 1;
    }
    return Math.max(1, count);
  }, [frames, lesson.playerColor]);

  // Clear pending opponent timer cleanly on unmount or lesson switch
  useEffect(() => {
    return () => {
      if (oppTimerRef.current !== null) {
        window.clearTimeout(oppTimerRef.current);
      }
    };
  }, []);

  // Reset everything cleanly when switching lessons
  useEffect(() => {
    if (oppTimerRef.current !== null) {
      window.clearTimeout(oppTimerRef.current);
      oppTimerRef.current = null;
    }
    setPhase('watch');
    setWatchPly(0);
    setIsPlaying(true);
    setRedoPly(0);
    setRedoViewPly(null);
    setShowHint(false);
    setWrongMsg(null);
    setGoodMsg(null);
    setMistakes(0);
    centerLessonBoard();
  }, [lesson.id, centerLessonBoard]);

  // Auto-advance video playback during Watch phase
  useEffect(() => {
    if (phase !== 'watch' || !isPlaying) return;
    if (watchPly >= totalPlies) {
      setIsPlaying(false);
      return;
    }
    const delayMs = watchPly === 0 ? 650 : SPEED_OPTIONS[speedIdx].ms;
    const id = window.setTimeout(() => {
      const next = watchPly + 1;
      setWatchPly(next);
      const fr = frames[next];
      if (fr?.san) {
        playChessSound(
          fr.san.includes('x') ? 'capture' : fr.san.startsWith('O-') ? 'castle' : 'move'
        );
      }
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [phase, isPlaying, watchPly, totalPlies, speedIdx, frames]);

  const scheduleOpponentReply = useCallback(
    (fromPly: number) => {
      if (oppTimerRef.current !== null) {
        window.clearTimeout(oppTimerRef.current);
      }
      const nextFrame = frames[fromPly + 1];
      if (!nextFrame || nextFrame.color === lesson.playerColor) return;

      oppTimerRef.current = window.setTimeout(() => {
        const target = fromPly + 1;
        setRedoPly(target);
        setRedoViewPly(null);
        setRedoReplayNonce((n) => n + 1);
        setShowHint(false);
        setWrongMsg(null);
        if (nextFrame.san) {
          playChessSound(
            nextFrame.san.includes('x')
              ? 'capture'
              : nextFrame.san.startsWith('O-')
                ? 'castle'
                : 'move'
          );
        }
        if (target >= totalPlies) {
          playChessSound('gameover');
          onPass(lesson.id);
          setPhase('passed');
        }
      }, 520);
    },
    [frames, lesson.id, lesson.playerColor, onPass, totalPlies]
  );

  const startRedo = useCallback(() => {
    if (oppTimerRef.current !== null) {
      window.clearTimeout(oppTimerRef.current);
      oppTimerRef.current = null;
    }
    setIsPlaying(false);
    setPhase('redo');
    setRedoPly(0);
    setRedoViewPly(null);
    setShowHint(false);
    setWrongMsg(null);
    setGoodMsg(null);
    setMistakes(0);
    setRedoReplayNonce((n) => n + 1);
    centerLessonBoard();

    // If learner plays Black, automatically play White's opening move after a brief beat
    if (frames[1]?.color && frames[1].color !== lesson.playerColor) {
      oppTimerRef.current = window.setTimeout(() => {
        setRedoPly(1);
        setRedoViewPly(null);
        setRedoReplayNonce((n) => n + 1);
        if (frames[1].san) {
          playChessSound(frames[1].san.includes('x') ? 'capture' : 'move');
        }
      }, 480);
    }
  }, [frames, lesson.playerColor, centerLessonBoard]);

  const startWatch = useCallback(() => {
    if (oppTimerRef.current !== null) {
      window.clearTimeout(oppTimerRef.current);
      oppTimerRef.current = null;
    }
    setPhase('watch');
    setWatchPly(0);
    setRedoViewPly(null);
    setIsPlaying(true);
    setShowHint(false);
    setWrongMsg(null);
    setGoodMsg(null);
    centerLessonBoard();
  }, [centerLessonBoard]);

  const handleRedoMove = useCallback(
    ({
      from,
      to,
      promotion,
    }: {
      from: Square;
      to: Square;
      promotion?: PieceSymbol;
    }) => {
      if (phase !== 'redo') return false;
      const expected = frames[redoPly + 1];
      if (!expected || expected.color !== lesson.playerColor) return false;

      const temp = new Chess(frames[redoPly].fen);
      try {
        const played = temp.move({ from, to, promotion });
        if (!played) return false;

        if (played.from === expected.from && played.to === expected.to) {
          const nextPly = redoPly + 1;
          setRedoPly(nextPly);
          setRedoViewPly(null);
          setRedoReplayNonce((n) => n + 1);
          setShowHint(false);
          setWrongMsg(null);
          setGoodMsg(`Nice! ${expected.san} — ${expected.note}`);
          playChessSound(
            played.captured
              ? 'capture'
              : played.isKingsideCastle() || played.isQueensideCastle()
                ? 'castle'
                : 'move'
          );

          if (nextPly >= totalPlies) {
            window.setTimeout(() => {
              playChessSound('gameover');
              onPass(lesson.id);
              setPhase('passed');
            }, 350);
          } else {
            scheduleOpponentReply(nextPly);
          }
          return true;
        }

        // Legal move, but not the lesson move
        setMistakes((m) => m + 1);
        setGoodMsg(null);
        setWrongMsg(
          `Not quite — ${played.san} leaves the ${lesson.title} line. Try again or tap Hint.`
        );
        playChessSound('blunder');
        return false;
      } catch {
        return false;
      }
    },
    [
      frames,
      lesson.id,
      lesson.playerColor,
      lesson.title,
      onPass,
      phase,
      redoPly,
      scheduleOpponentReply,
      totalPlies,
    ]
  );

  // Active display frame + arrows
  const activeDisplayPly =
    phase === 'watch'
      ? watchPly
      : redoViewPly !== null
        ? Math.min(redoViewPly, redoPly)
        : redoPly;
  const isViewingLatestRedo = redoViewPly === null || redoViewPly >= redoPly;
  const activeFrame = frames[activeDisplayPly] ?? frames[0];
  const expectedNext = phase === 'redo' ? frames[redoPly + 1] : undefined;

  useEffect(() => {
    const currentPly = activeDisplayPly;
    const activeFen = activeFrame?.fen ?? frames[0]?.fen;
    if (!activeFen) return;
    const playedSans = frames
      .slice(1, currentPly + 1)
      .map((f) => f.san)
      .filter((s): s is string => Boolean(s));

    publishActiveBoardContext({
      sourceKey: 'training-opening',
      fen: activeFen,
      movesSan: playedSans,
      lastMoveSan: playedSans[playedSans.length - 1],
      contextLabel: `Training Hub · ${lesson.title}`,
      openingName: `${lesson.title} (${lesson.eco})`,
      playerColor: lesson.playerColor,
    });
  }, [
    phase,
    watchPly,
    redoPly,
    activeFrame,
    frames,
    lesson.title,
    lesson.eco,
    lesson.playerColor,
  ]);

  useEffect(() => {
    return () => clearActiveBoardContext('training-opening');
  }, []);

  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (phase === 'watch' && activeFrame?.from && activeFrame?.to) {
      return [
        {
          from: activeFrame.from,
          to: activeFrame.to,
          color: activeFrame.color === lesson.playerColor ? '#10B981' : '#F59E0B',
          opacity: 0.72,
        },
      ];
    }
    if (phase === 'redo' && showHint && expectedNext?.from && expectedNext?.to) {
      return [
        {
          from: expectedNext.from,
          to: expectedNext.to,
          color: '#10B981',
          opacity: 0.85,
        },
      ];
    }
    return [];
  }, [activeFrame, expectedNext, lesson.playerColor, phase, showHint]);

  const lastMove =
    activeFrame?.from && activeFrame?.to
      ? { from: activeFrame.from, to: activeFrame.to }
      : null;

  const watchProgressPct = totalPlies > 0 ? Math.round((watchPly / totalPlies) * 100) : 0;
  const redoProgressPct = totalPlies > 0 ? Math.round((redoPly / totalPlies) * 100) : 0;

  // Move list pairs for clean notation display
  const movePairs = useMemo(() => {
    const out: Array<{ num: number; wIdx: number; w: string; bIdx?: number; b?: string }> = [];
    for (let i = 1; i < frames.length; i += 2) {
      out.push({
        num: Math.floor((i + 1) / 2),
        wIdx: i,
        w: frames[i].san || '',
        bIdx: frames[i + 1] ? i + 1 : undefined,
        b: frames[i + 1]?.san ?? undefined,
      });
    }
    return out;
  }, [frames]);

  const accuracyPct = useMemo(() => {
    const pct = Math.round((playerMovesTotal / (playerMovesTotal + mistakes)) * 100);
    return Math.max(50, Math.min(100, pct));
  }, [mistakes, playerMovesTotal]);

  return (
    <div className="max-w-[1080px] mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-28 space-y-5">
      {/* Top navigation & recessed clay mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 text-sm font-display font-extrabold text-[#1A1D19] dark:text-white whitespace-nowrap shrink-0 ${CLAY_BTN_SECONDARY}`}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Openings</span>
        </button>

        {/* Recessed Clay Step Switcher */}
        <div
          role="tablist"
          aria-label="Lesson steps"
          className={`inline-flex items-center gap-1.5 p-1.5 ${CLAY_WELL}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={phase === 'watch'}
            onClick={startWatch}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-[16px] text-xs font-display font-extrabold transition-[transform,background-color,color] duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
              phase === 'watch'
                ? 'bg-[#FFFDF8] dark:bg-[#2A2F37] text-[#1A1D19] dark:text-white border border-white dark:border-[#3A404B] border-b-[3px] border-b-[#D5D0C3] dark:border-b-[#13151A] shadow-[0_6px_12px_-6px_rgba(24,42,78,0.18)]'
                : 'text-[#5A6058] dark:text-[#94A3B8] hover:text-[#1A1D19] dark:hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>1. Watch</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={phase === 'redo' || phase === 'passed'}
            onClick={startRedo}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-[16px] text-xs font-display font-extrabold transition-[transform,background-color,color] duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
              phase === 'redo' || phase === 'passed'
                ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white shadow-[0_6px_14px_-6px_rgba(62,147,0,0.5),inset_0_1px_2px_rgba(255,255,255,0.45)]'
                : 'text-[#5A6058] dark:text-[#94A3B8] hover:text-[#1A1D19] dark:hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>2. Redo &amp; Pass</span>
          </button>
        </div>
      </div>

      {/* Main 2-column clay theater workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,530px)_1fr] gap-5 items-start">
        {/* Left: Sculpted Matte Clay Video Stage & Transport Deck */}
        <div className="space-y-4">
          <div ref={boardStageRef} className={`${CLAY_PANEL} p-3.5 sm:p-4 space-y-3`}>
            {/* Subtle clay theater caption bar */}
            <div className="flex items-center justify-between gap-2 px-1 text-xs font-semibold text-[#5A6058] dark:text-[#94A3B8]">
              <span className="truncate">
                {phase === 'watch'
                  ? `Video Walkthrough · ${SPEED_OPTIONS[speedIdx].label} speed`
                  : phase === 'redo'
                    ? `Interactive Test · ${lesson.playerColor === 'w' ? 'White' : 'Black'} to match line`
                    : 'Sequence Mastered'}
              </span>
              <span className="font-mono font-bold tabular-nums text-[#2D5A3D] dark:text-[#86EFAC] shrink-0">
                {phase === 'watch' ? `${watchPly}/${totalPlies}` : `${redoPly}/${totalPlies}`}
              </span>
            </div>

            {/* Inner recessed clay board bed */}
            <div className="rounded-[22px] bg-[#E8E3D6] dark:bg-[#171A1F] p-1.5 sm:p-2 shadow-[inset_0_3px_8px_rgba(26,29,25,0.12)]">
              <div className="rounded-[16px] overflow-hidden">
                <ChessBoard
                  fen={activeFrame?.fen ?? frames[0].fen}
                  flipped={lesson.playerColor === 'b'}
                  theme={boardTheme}
                  interactive={
                    phase === 'redo' &&
                    isViewingLatestRedo &&
                    expectedNext?.color === lesson.playerColor
                  }
                  autoCenterOnMount={true}
                  allowedColor={lesson.playerColor}
                  lastMove={lastMove}
                  arrows={boardArrows}
                  hintSquare={
                    phase === 'redo' && isViewingLatestRedo && showHint && expectedNext?.from
                      ? expectedNext.from
                      : null
                  }
                  replayNonce={phase === 'redo' ? redoReplayNonce : watchPly}
                  onMove={handleRedoMove}
                />
              </div>
            </div>

            {phase !== 'watch' && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = Math.max(0, activeDisplayPly - 1);
                    setRedoViewPly(target >= redoPly ? null : target);
                  }}
                  disabled={activeDisplayPly <= 0}
                  aria-label="Previous move"
                  className={`flex-1 min-h-[38px] px-3 inline-flex items-center justify-center gap-1 text-xs font-display font-extrabold text-[#1A1D19] dark:text-white disabled:opacity-40 disabled:cursor-default ${CLAY_BTN_SECONDARY}`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev</span>
                </button>
                <span className="px-2.5 text-[11px] font-mono font-bold tabular-nums text-[#5A6058] dark:text-[#94A3B8] shrink-0">
                  {activeDisplayPly}/{redoPly}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (redoViewPly === null) return;
                    const target = activeDisplayPly + 1;
                    setRedoViewPly(target >= redoPly ? null : target);
                  }}
                  disabled={isViewingLatestRedo}
                  aria-label="Next move"
                  className={`flex-1 min-h-[38px] px-3 inline-flex items-center justify-center gap-1 text-xs font-display font-extrabold text-[#1A1D19] dark:text-white disabled:opacity-40 disabled:cursor-default ${CLAY_BTN_SECONDARY}`}
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Tactile Clay Video Playback Bar during Watch phase */}
          {phase === 'watch' && (
            <div className={`${CLAY_PANEL} p-4 sm:p-5 space-y-4`}>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#5A6058] dark:text-[#94A3B8]">
                  <span>
                    {watchPly === 0
                      ? 'Ready to play demo'
                      : `Move ${Math.ceil(watchPly / 2)} · ${activeFrame?.san ?? ''}`}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#1A1D19] dark:text-white">
                    {watchProgressPct}%
                  </span>
                </div>

                {/* Sculpted puffy clay scrubber track */}
                <div className="relative h-6 flex items-center">
                  <div className="w-full h-3.5 rounded-full bg-[#E6E1D4] dark:bg-[#171A1F] border border-[#D8D3C5] dark:border-[#2C313A] shadow-[inset_0_2px_5px_rgba(26,29,25,0.14)] overflow-hidden p-[2px]">
                    <div
                      className="h-full rounded-full bg-gradient-to-b from-[#69DD12] to-[#58CC02] shadow-[0_2px_6px_rgba(88,204,2,0.4),inset_0_1.5px_2px_rgba(255,255,255,0.5)] transition-[width] duration-200"
                      style={{ width: `${Math.max(watchProgressPct > 0 ? 6 : 0, watchProgressPct)}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={totalPlies}
                    value={watchPly}
                    aria-label="Opening demo timeline"
                    onChange={(e) => {
                      setIsPlaying(false);
                      setWatchPly(Number(e.target.value));
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#FFFDF8] dark:bg-[#F1F5F9] border-2 border-[#4FB802] shadow-[0_4px_10px_rgba(24,42,78,0.28),inset_0_2px_3px_rgba(255,255,255,0.9)] transition-[left] duration-200"
                    style={{ left: `clamp(10px, ${watchProgressPct}%, calc(100% - 10px))` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setWatchPly((p) => Math.max(0, p - 1));
                    }}
                    aria-label="Previous move"
                    className={`w-10 h-10 flex items-center justify-center text-[#1A1D19] dark:text-white ${CLAY_BTN_SECONDARY}`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (watchPly >= totalPlies) {
                        setWatchPly(0);
                        setIsPlaying(true);
                      } else {
                        setIsPlaying((v) => !v);
                      }
                    }}
                    aria-label={isPlaying ? 'Pause demo' : 'Play demo'}
                    className={`w-12 h-12 flex items-center justify-center ${CLAY_BTN_PRIMARY}`}
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setWatchPly((p) => Math.min(totalPlies, p + 1));
                    }}
                    aria-label="Next move"
                    className={`w-10 h-10 flex items-center justify-center text-[#1A1D19] dark:text-white ${CLAY_BTN_SECONDARY}`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Recessed clay speed selector */}
                <div className={`inline-flex items-center gap-1 p-1 ${CLAY_WELL} rounded-[16px]`}>
                  {SPEED_OPTIONS.map((opt, idx) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSpeedIdx(idx)}
                      className={`px-3 py-1.5 rounded-[12px] text-xs font-mono font-bold transition-[transform,background-color,color] duration-150 cursor-pointer whitespace-nowrap ${
                        speedIdx === idx
                          ? 'bg-[#FFFDF8] dark:bg-[#2A2F37] text-[#1A1D19] dark:text-white border border-white dark:border-[#3D434F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#13151A] shadow-xs'
                          : 'text-[#5A6058] dark:text-[#94A3B8] hover:text-[#1A1D19] dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rewatch + Redo All Moves to Pass side by side */}
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setWatchPly(0);
                    setIsPlaying(true);
                    centerLessonBoard();
                  }}
                  aria-label="Rewatch demo"
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 sm:px-4 text-xs sm:text-sm font-display font-extrabold text-[#1A1D19] dark:text-white whitespace-nowrap shrink-0 ${CLAY_BTN_SECONDARY}`}
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Rewatch</span>
                </button>
                <button
                  type="button"
                  onClick={startRedo}
                  className={`flex-1 min-w-0 min-h-[48px] px-3 sm:px-5 py-2.5 text-xs sm:text-sm font-display font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${CLAY_BTN_PRIMARY}`}
                >
                  <span className="truncate">Redo All Moves to Pass</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sculpted Clay Coaching & Move Study Panel */}
        <aside className={`${CLAY_PANEL} p-5 sm:p-6 space-y-5`}>
          <div className="space-y-2 border-b border-[#E5E0D4] dark:border-[#32363F] pb-4">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#5A6058] dark:text-[#94A3B8]">
              <span className="font-mono font-bold text-[#1A1D19] dark:text-white">
                {lesson.eco}
              </span>
              <span aria-hidden="true">·</span>
              <span>{lesson.slotLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Playing as {lesson.playerColor === 'w' ? 'White' : 'Black'}</span>
              {alreadyPassed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#2D5A3D] dark:text-[#86EFAC]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Passed
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-[26px] font-display font-extrabold tracking-tight text-[#1A1D19] dark:text-white leading-tight">
              {lesson.title}
            </h1>
            <p className="text-sm text-[#5A6058] dark:text-[#94A3B8] leading-relaxed">
              {lesson.goal}
            </p>
          </div>

          {/* PHASE 1: WATCH */}
          {phase === 'watch' && (
            <div className="space-y-4">
              {/* Soft clay cushion explaining the active move */}
              <div className={`${CLAY_CUSHION} p-4 space-y-1.5`}>
                <div className="text-xs font-display font-extrabold text-[#2D5A3D] dark:text-[#86EFAC]">
                  {watchPly === 0
                    ? 'Gameplay Walkthrough'
                    : `Move ${Math.ceil(watchPly / 2)} · ${
                        activeFrame?.color === 'w' ? 'White' : 'Black'
                      }: ${activeFrame?.san}`}
                </div>
                <p className="text-sm font-medium text-[#1A1D19] dark:text-[#F1F5F9] leading-relaxed">
                  {activeFrame?.note}
                </p>
              </div>

              {/* Recessed clay move sequence tray with clickable ply pebbles */}
              <div className={`${CLAY_WELL} p-3 space-y-2.5`}>
                <div className="flex items-center justify-between px-1 text-xs font-display font-bold text-[#5A6058] dark:text-[#94A3B8]">
                  <span>Full Move Sequence</span>
                  <span className="font-mono tabular-nums">{totalPlies} plies</span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[32px_1fr_1fr] items-center gap-1.5 text-sm font-mono"
                    >
                      <span className="text-xs font-bold text-[#6E756B] dark:text-[#94A3B8] tabular-nums pl-1">
                        {pair.num}.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setWatchPly(pair.wIdx);
                        }}
                        className={`text-left px-2.5 py-1.5 rounded-[12px] transition-[transform,background-color,color] duration-150 cursor-pointer ${
                          watchPly === pair.wIdx
                            ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white font-bold shadow-xs'
                            : 'bg-[#FAF8F2] dark:bg-[#23272E] border border-white/80 dark:border-[#32363F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#121417] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-white dark:hover:bg-[#2B3039]'
                        }`}
                      >
                        {pair.w}
                      </button>
                      {pair.b && pair.bIdx ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setWatchPly(pair.bIdx!);
                          }}
                          className={`text-left px-2.5 py-1.5 rounded-[12px] transition-[transform,background-color,color] duration-150 cursor-pointer ${
                            watchPly === pair.bIdx
                              ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white font-bold shadow-xs'
                              : 'bg-[#FAF8F2] dark:bg-[#23272E] border border-white/80 dark:border-[#32363F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#121417] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-white dark:hover:bg-[#2B3039]'
                          }`}
                        >
                          {pair.b}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 2: REDO ALL MOVES */}
          {phase === 'redo' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#5A6058] dark:text-[#94A3B8]">
                  <span>Redo Progress</span>
                  <span className="font-mono font-bold tabular-nums text-[#2D5A3D] dark:text-[#86EFAC]">
                    {redoPly} / {totalPlies} plies
                  </span>
                </div>
                <div className="h-3.5 rounded-full bg-[#E6E1D4] dark:bg-[#171A1F] border border-[#D8D3C5] dark:border-[#2C313A] shadow-[inset_0_2px_5px_rgba(26,29,25,0.12)] overflow-hidden p-[2px]">
                  <div
                    className="h-full rounded-full bg-gradient-to-b from-[#69DD12] to-[#58CC02] shadow-[0_2px_6px_rgba(88,204,2,0.4),inset_0_1.5px_2px_rgba(255,255,255,0.5)] transition-[width] duration-300"
                    style={{ width: `${Math.max(5, redoProgressPct)}%` }}
                  />
                </div>
              </div>

              <div className={`${CLAY_CUSHION} p-4 space-y-2`}>
                <div className="text-xs font-display font-extrabold text-[#2D5A3D] dark:text-[#86EFAC]">
                  {expectedNext?.color === lesson.playerColor
                    ? `Your Turn (${lesson.playerColor === 'w' ? 'White' : 'Black'}) · Move ${Math.ceil(
                        (redoPly + 1) / 2
                      )}`
                    : 'Opponent Responding…'}
                </div>
                <p className="text-sm font-medium text-[#1A1D19] dark:text-[#F1F5F9] leading-relaxed">
                  {wrongMsg
                    ? wrongMsg
                    : goodMsg
                      ? goodMsg
                      : `Play the exact ${lesson.title} sequence from memory to pass and unlock the next opening.`}
                </p>
              </div>

              {showHint && expectedNext?.san && (
                <div className="rounded-[20px] bg-[#E8F4EC] dark:bg-[#1D2D23] border border-[#C6DEC9] dark:border-[#2E543C] border-b-[4px] border-b-[#B6D4BC] dark:border-b-[#132018] px-4 py-3 text-xs font-semibold text-[#1E462C] dark:text-[#86EFAC] shadow-xs">
                  Hint: Play <span className="font-mono font-bold">{expectedNext.san}</span> (highlighted on the board).
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-display font-bold text-[#1A1D19] dark:text-white whitespace-nowrap ${CLAY_BTN_SECONDARY}`}
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                </button>
                <button
                  type="button"
                  onClick={startRedo}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-display font-bold text-[#5A6058] dark:text-[#CBD5E1] whitespace-nowrap ${CLAY_BTN_SECONDARY}`}
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Restart Redo</span>
                </button>
                <button
                  type="button"
                  onClick={startWatch}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-display font-bold text-[#5A6058] dark:text-[#CBD5E1] whitespace-nowrap ${CLAY_BTN_SECONDARY}`}
                >
                  <Video className="w-3.5 h-3.5 shrink-0" />
                  <span>Rewatch Demo</span>
                </button>
              </div>

              {redoPly > 0 && (
                <div className={`${CLAY_WELL} p-3 space-y-2`}>
                  <div className="flex items-center justify-between px-1 text-xs font-display font-bold text-[#5A6058] dark:text-[#94A3B8]">
                    <span>Moves Played</span>
                    <span className="font-mono tabular-nums">{redoPly} plies</span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {movePairs
                      .filter((pair) => pair.wIdx <= redoPly)
                      .map((pair) => (
                        <div
                          key={pair.num}
                          className="grid grid-cols-[32px_1fr_1fr] items-center gap-1.5 text-sm font-mono"
                        >
                          <span className="text-xs font-bold text-[#6E756B] dark:text-[#94A3B8] tabular-nums pl-1">
                            {pair.num}.
                          </span>
                          <button
                            type="button"
                            onClick={() => setRedoViewPly(pair.wIdx >= redoPly ? null : pair.wIdx)}
                            className={`text-left px-2.5 py-1 rounded-[12px] transition-[transform,background-color,color] duration-150 cursor-pointer ${
                              activeDisplayPly === pair.wIdx
                                ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white font-bold shadow-xs'
                                : 'bg-[#FAF8F2] dark:bg-[#23272E] border border-white/80 dark:border-[#32363F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#121417] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-white dark:hover:bg-[#2B3039]'
                            }`}
                          >
                            {pair.w}
                          </button>
                          {pair.b && pair.bIdx && pair.bIdx <= redoPly ? (
                            <button
                              type="button"
                              onClick={() =>
                                setRedoViewPly(pair.bIdx! >= redoPly ? null : pair.bIdx!)
                              }
                              className={`text-left px-2.5 py-1 rounded-[12px] transition-[transform,background-color,color] duration-150 cursor-pointer ${
                                activeDisplayPly === pair.bIdx
                                  ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white font-bold shadow-xs'
                                  : 'bg-[#FAF8F2] dark:bg-[#23272E] border border-white/80 dark:border-[#32363F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#121417] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-white dark:hover:bg-[#2B3039]'
                              }`}
                            >
                              {pair.b}
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PHASE 3: PASSED */}
          {phase === 'passed' && (
            <div className="space-y-4">
              <div className="rounded-[26px] bg-[#EEF7EA] dark:bg-[#1C2C20] border border-[#CFEACA] dark:border-[#2E5438] border-b-[6px] border-b-[#B5D6AA] dark:border-b-[#111C14] p-5 text-center space-y-2.5 shadow-[0_14px_26px_-14px_rgba(45,90,61,0.3),inset_0_3px_5px_rgba(255,255,255,0.8)]">
                <div className="w-14 h-14 rounded-[20px] bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border border-[#8AE842]/70 border-b-[5px] border-b-[#3E9300] text-white flex items-center justify-center mx-auto shadow-[0_10px_20px_-8px_rgba(62,147,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.45)]">
                  <Award className="w-7 h-7" />
                </div>
                <h2 className="text-xl font-display font-extrabold text-[#1A1D19] dark:text-white">
                  {lesson.title} Passed!
                </h2>
                <p className="text-sm text-[#3F5947] dark:text-[#B7DFC3]">
                  You completed the entire move sequence with{' '}
                  <strong className="font-mono tabular-nums">{accuracyPct}%</strong> accuracy
                  {nextLesson
                    ? `. ${nextLesson.title} is now unlocked!`
                    : '. You passed every opening currently in the Training Hub!'}
                </p>
              </div>

              <div className="space-y-3">
                {nextLesson && (
                  <button
                    type="button"
                    onClick={() => onOpenNext(nextLesson.id)}
                    className={`w-full min-h-[52px] px-5 py-3 text-sm font-display font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap ${CLAY_BTN_PRIMARY}`}
                  >
                    <span>Learn Next: {nextLesson.title}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={startWatch}
                    className={`min-h-[46px] px-4 py-2 text-xs font-display font-bold text-[#1A1D19] dark:text-white whitespace-nowrap ${CLAY_BTN_SECONDARY}`}
                  >
                    Watch Again
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className={`min-h-[46px] px-4 py-2 text-xs font-display font-bold text-[#1A1D19] dark:text-white whitespace-nowrap ${CLAY_BTN_SECONDARY}`}
                  >
                    All Openings
                  </button>
                </div>

                <div className={`${CLAY_WELL} p-3 space-y-2`}>
                  <div className="flex items-center justify-between px-1 text-xs font-display font-bold text-[#5A6058] dark:text-[#94A3B8]">
                    <span>Moves Played</span>
                    <span className="font-mono tabular-nums">{totalPlies} plies</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {movePairs.map((pair) => (
                      <div
                        key={pair.num}
                        className="grid grid-cols-[32px_1fr_1fr] items-center gap-1.5 text-sm font-mono"
                      >
                        <span className="text-xs font-bold text-[#6E756B] dark:text-[#94A3B8] tabular-nums pl-1">
                          {pair.num}.
                        </span>
                        <button
                          type="button"
                          onClick={() => setRedoViewPly(pair.wIdx >= redoPly ? null : pair.wIdx)}
                          className={`text-left px-2.5 py-1 rounded-[12px] transition-[transform,background-color,color] duration-150 cursor-pointer ${
                            activeDisplayPly === pair.wIdx
                              ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white font-bold shadow-xs'
                              : 'bg-[#FAF8F2] dark:bg-[#23272E] border border-white/80 dark:border-[#32363F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#121417] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-white dark:hover:bg-[#2B3039]'
                          }`}
                        >
                          {pair.w}
                        </button>
                        {pair.b && pair.bIdx ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRedoViewPly(pair.bIdx! >= redoPly ? null : pair.bIdx!)
                            }
                            className={`text-left px-2.5 py-1 rounded-[12px] transition-[transform,background-color,color] duration-150 cursor-pointer ${
                              activeDisplayPly === pair.bIdx
                                ? 'bg-gradient-to-b from-[#67DA0C] to-[#58CC02] border-b-[3px] border-[#3E9300] text-white font-bold shadow-xs'
                                : 'bg-[#FAF8F2] dark:bg-[#23272E] border border-white/80 dark:border-[#32363F] border-b-[2px] border-b-[#D5D0C3] dark:border-b-[#121417] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-white dark:hover:bg-[#2B3039]'
                            }`}
                          >
                            {pair.b}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
