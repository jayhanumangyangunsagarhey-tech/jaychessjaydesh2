import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BoardThemeId } from '../types/chess';
import { ChessBoard } from './ChessBoard';
import { CoachMarkMascot, CoachMarkMood, playCoachScheduleSound } from './CoachMarkMascot';

export interface ScheduleModalLesson {
  id: string;
  stepNumber: 1 | 2 | 3;
  title: string;
  subtitle: string;
  metaLabel: string;
  pgn: string;
  playerSide: 'w' | 'b';
  startAtEnd?: boolean;
  coachTip: string;
  coachPlan?: string;
  fullWorkspaceLabel?: string;
  onOpenFullWorkspace?: () => void;
}

interface TimelineNode {
  fen: string;
  san?: string;
  from?: Square;
  to?: Square;
}

interface CoachScheduleInteractiveModalProps {
  lesson: ScheduleModalLesson | null;
  isCompleted: boolean;
  isMuted: boolean;
  boardTheme?: BoardThemeId;
  onToggleMute: () => void;
  onCompleteLesson: (lessonId: string) => void;
  onClose: () => void;
}

function parsePgnTimeline(pgn: string): TimelineNode[] {
  const cleanPgn = (pgn || '').trim();
  const base = new Chess();
  const timeline: TimelineNode[] = [{ fen: base.fen() }];

  if (!cleanPgn) return timeline;

  try {
    const loader = new Chess();
    loader.loadPgn(cleanPgn);
    const verbose = loader.history({ verbose: true });
    if (verbose.length > 0) {
      const replay = new Chess();
      for (const mv of verbose) {
        const played = replay.move(mv);
        if (played) {
          timeline.push({
            fen: replay.fen(),
            san: played.san,
            from: played.from as Square,
            to: played.to as Square,
          });
        }
      }
      return timeline;
    }
  } catch {
    // fallback to SAN token parsing below
  }

  const body = cleanPgn
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/(1-0|0-1|1\/2-1\/2|\*)/g, ' ');
  const tokens = body
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const replay = new Chess();
  for (const tok of tokens) {
    try {
      const played = replay.move(tok);
      if (played) {
        timeline.push({
          fen: replay.fen(),
          san: played.san,
          from: played.from as Square,
          to: played.to as Square,
        });
      }
    } catch {
      break;
    }
  }
  return timeline;
}

export const CoachScheduleInteractiveModal: React.FC<CoachScheduleInteractiveModalProps> = ({
  lesson,
  isCompleted,
  isMuted,
  boardTheme = 'slate',
  onToggleMute,
  onCompleteLesson,
  onClose,
}) => {
  const timeline = useMemo(() => (lesson ? parsePgnTimeline(lesson.pgn) : []), [lesson]);

  const initialPly = useMemo(() => {
    if (!lesson || timeline.length <= 1) return 0;
    if (lesson.startAtEnd) return timeline.length - 1;
    // Start near middlegame for Step 1 loss inspection or opening position for Step 3
    if (lesson.stepNumber === 1) {
      return Math.min(timeline.length - 1, Math.max(4, Math.floor(timeline.length * 0.65)));
    }
    return 0;
  }, [lesson, timeline.length]);

  const [ply, setPly] = useState(initialPly);
  const [flipped, setFlipped] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sandboxFrames, setSandboxFrames] = useState<
    Array<{ fen: string; lastMove: { from: Square; to: Square }; san: string }>
  >([]);
  const [sandboxIdx, setSandboxIdx] = useState<number>(-1);
  const [sandboxCoachFeedback, setSandboxCoachFeedback] = useState<string | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [justCompletedBanner, setJustCompletedBanner] = useState(false);
  const [mascotMood, setMascotMood] = useState<CoachMarkMood>('talk');

  useEffect(() => {
    if (!lesson) return;
    setPly(initialPly);
    setFlipped(lesson.playerSide === 'b');
    setIsPlaying(false);
    setSandboxFrames([]);
    setSandboxIdx(-1);
    setSandboxCoachFeedback(null);
    setJustCompletedBanner(false);
    setMascotMood(isCompleted ? 'celebrate' : 'talk');
  }, [lesson, initialPly, isCompleted]);

  useEffect(() => {
    if (!isPlaying || !lesson) return;
    if (ply >= timeline.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setPly((prev) => {
        if (prev >= timeline.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        playCoachScheduleSound('move', isMuted);
        setReplayNonce((n) => n + 1);
        return prev + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [isPlaying, ply, timeline.length, lesson, isMuted]);

  if (!lesson || typeof document === 'undefined') return null;

  const activeNode = timeline[Math.min(ply, timeline.length - 1)] ?? timeline[0];
  const activeSandboxNode =
    sandboxIdx >= 0 && sandboxIdx < sandboxFrames.length ? sandboxFrames[sandboxIdx] : null;
  const displayFen = activeSandboxNode?.fen || activeNode?.fen || new Chess().fen();
  const displayLastMove = activeSandboxNode
    ? activeSandboxNode.lastMove
    : activeNode?.from && activeNode?.to
      ? { from: activeNode.from, to: activeNode.to }
      : null;

  const stepTo = (nextPly: number) => {
    const clamped = Math.max(0, Math.min(timeline.length - 1, nextPly));
    setIsPlaying(false);
    setSandboxFrames([]);
    setSandboxIdx(-1);
    setSandboxCoachFeedback(null);
    setPly(clamped);
    setReplayNonce((n) => n + 1);
    setMascotMood('talk');
    playCoachScheduleSound('move', isMuted);
  };

  const handleStepBackward = () => {
    if (sandboxIdx > 0) {
      setSandboxIdx((i) => i - 1);
      setReplayNonce((n) => n + 1);
      playCoachScheduleSound('move', isMuted);
      return;
    }
    if (sandboxIdx === 0) {
      setSandboxIdx(-1);
      setSandboxCoachFeedback(null);
      setReplayNonce((n) => n + 1);
      playCoachScheduleSound('move', isMuted);
      return;
    }
    stepTo(ply - 1);
  };

  const handleStepForward = () => {
    if (sandboxFrames.length > 0 && sandboxIdx < sandboxFrames.length - 1) {
      setSandboxIdx((i) => i + 1);
      setReplayNonce((n) => n + 1);
      playCoachScheduleSound('move', isMuted);
      return;
    }
    stepTo(ply + 1);
  };

  const handleBoardMove = (move: { from: Square; to: Square; promotion?: PieceSymbol }): boolean => {
    try {
      const game = new Chess(displayFen);
      const played = game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || 'q',
      });
      if (!played) return false;

      setIsPlaying(false);
      const nextFrames = [
        ...sandboxFrames.slice(0, sandboxIdx + 1),
        { fen: game.fen(), lastMove: { from: move.from, to: move.to }, san: played.san },
      ];
      setSandboxFrames(nextFrames);
      setSandboxIdx(nextFrames.length - 1);
      setReplayNonce((n) => n + 1);
      setMascotMood('talk');
      playCoachScheduleSound('move', isMuted);

      if (game.isCheckmate()) {
        setSandboxCoachFeedback(`Checkmate with ${played.san}! Sharp finishing vision.`);
      } else if (game.inCheck()) {
        setSandboxCoachFeedback(`Check with ${played.san}! Keep testing the king's escape squares.`);
      } else if (played.captured) {
        setSandboxCoachFeedback(`You captured with ${played.san} — check if the piece is cleanly defended!`);
      } else if (played.san === 'O-O' || played.san === 'O-O-O') {
        setSandboxCoachFeedback(`Nice castling (${played.san})! King safety first before opening the center.`);
      } else {
        setSandboxCoachFeedback(`Testing ${played.san} on the board! Explore responses or reset back to the main line anytime.`);
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleComplete = () => {
    playCoachScheduleSound('chime', isMuted);
    setMascotMood('celebrate');
    setJustCompletedBanner(true);
    onCompleteLesson(lesson.id);
  };

  const speechText = (() => {
    if (justCompletedBanner) {
      return 'Awesome work! +15 XP earned — your 45-minute streak is climbing fast!';
    }
    if (sandboxCoachFeedback) return sandboxCoachFeedback;
    if (ply === 0) {
      return lesson.coachPlan || lesson.coachTip;
    }
    const moveNum = Math.ceil(ply / 2);
    const sideText = ply % 2 === 1 ? 'White' : 'Black';
    return `${moveNum}. ${activeNode?.san ?? ''} (${sideText}) — ${lesson.coachPlan || lesson.coachTip}`;
  })();

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="coach-schedule-modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-3 sm:p-5 overflow-y-auto"
      >
        <motion.div
          key="coach-schedule-modal-card"
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={{ type: 'spring', stiffness: 350, damping: 24 }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={lesson.title}
          className="w-full max-w-4xl rounded-3xl bg-[#F7F7F7] dark:bg-[#131F24] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] shadow-2xl overflow-hidden my-auto"
        >
          {/* Modal Top Header */}
          <div className="bg-white dark:bg-[#1A232B] border-b-2 border-[#E5E5E5] dark:border-[#2C3741] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-black text-[#1CB0F6] truncate">
                Step {lesson.stepNumber} · {lesson.metaLabel}
              </div>
              <h3 className="text-base sm:text-lg font-display font-black text-[#1E293B] dark:text-white truncate">
                {lesson.title}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F7F7F7] dark:bg-[#141C22] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:border-b-0 active:translate-y-[3px] flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] cursor-pointer transition-all"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#58CC02]" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Lesson Modal"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F7F7F7] dark:bg-[#141C22] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:border-b-0 active:translate-y-[3px] flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] cursor-pointer transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Celebratory Duolingo Success Banner */}
          <AnimatePresence>
            {(justCompletedBanner || isCompleted) && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                className="bg-[#D7FFB8] dark:bg-[#58CC02]/20 border-b-2 border-[#A5ED6E] dark:border-[#58CC02]/40 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs sm:text-sm font-display font-black text-[#3B8700] dark:text-[#89E219]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {justCompletedBanner
                      ? 'Lesson Complete! +15 XP added to your 45-minute Coach Plan!'
                      : 'Completed · +15 XP Earned'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-black text-[#3B8700] dark:text-[#89E219]">
                  <Sparkles className="w-3.5 h-3.5" />
                  +15 XP
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Modal Body: Interactive Board + Coach Mark Feedback */}
          <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Interactive 8x8 Board & Transport Controls */}
            <div className="lg:col-span-7 space-y-3">
              <motion.div
                key={replayNonce}
                initial={{ scale: 0.992 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                className="w-full max-w-[440px] mx-auto rounded-2xl overflow-hidden border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] bg-white dark:bg-[#1A232B] p-1.5 shadow-sm"
              >
                <ChessBoard
                  fen={displayFen}
                  flipped={flipped}
                  theme={boardTheme}
                  interactive
                  allowedColor="both"
                  lastMove={displayLastMove}
                  replayNonce={replayNonce}
                  onMove={handleBoardMove}
                />
              </motion.div>

              {/* Step Controls */}
              <div className="max-w-[440px] mx-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stepTo(0)}
                    disabled={ply === 0 && sandboxIdx < 0}
                    aria-label="First move"
                    className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:translate-y-[3px] active:border-b-0 disabled:opacity-45 text-[#1E293B] dark:text-white cursor-pointer transition-all"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleStepBackward}
                    disabled={ply === 0 && sandboxIdx < 0}
                    aria-label="Previous move"
                    className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:translate-y-[3px] active:border-b-0 disabled:opacity-45 text-[#1E293B] dark:text-white cursor-pointer transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxFrames([]);
                      setSandboxIdx(-1);
                      setIsPlaying((p) => !p);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#1CB0F6] hover:bg-[#1899D6] border-2 border-b-4 border-[#1899D6] active:translate-y-[3px] active:border-b-0 text-white text-xs font-display font-black inline-flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? 'Pause' : 'Auto Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStepForward}
                    disabled={
                      ply >= timeline.length - 1 &&
                      (sandboxFrames.length === 0 || sandboxIdx >= sandboxFrames.length - 1)
                    }
                    aria-label="Next move"
                    className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:translate-y-[3px] active:border-b-0 disabled:opacity-45 text-[#1E293B] dark:text-white cursor-pointer transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepTo(timeline.length - 1)}
                    disabled={ply >= timeline.length - 1 && sandboxIdx < 0}
                    aria-label="Last move"
                    className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:translate-y-[3px] active:border-b-0 disabled:opacity-45 text-[#1E293B] dark:text-white cursor-pointer transition-all"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {sandboxFrames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => stepTo(ply)}
                      className="min-h-[40px] px-2.5 rounded-xl bg-[#FFC800] border-2 border-b-4 border-[#E5B400] active:translate-y-[3px] active:border-b-0 text-[#3B2600] text-xs font-display font-black inline-flex items-center gap-1 cursor-pointer transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    aria-label="Flip board"
                    className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:translate-y-[3px] active:border-b-0 text-[#475569] dark:text-[#CBD5E1] cursor-pointer transition-all"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Animated Coach Mark Speech Bubble, Move Strip & Complete CTA */}
            <div className="lg:col-span-5 space-y-4">
              {/* Coach Mark Mascot + Speech Bubble */}
              <div className="rounded-2xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <CoachMarkMascot mood={mascotMood} size="md" />
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={speechText}
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                      className="flex-1 rounded-2xl bg-[#F7F7F7] dark:bg-[#141C22] border-2 border-[#E5E5E5] dark:border-[#2C3741] p-3 text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] leading-relaxed"
                    >
                      <div className="text-[11px] font-label font-extrabold tracking-wide text-[#58CC02] mb-1">
                        Coach Mark
                      </div>
                      {speechText}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {lesson.subtitle} · Play moves directly on the board to test ideas!
                </div>
              </div>

              {/* Scrollable Move Chips */}
              {(timeline.length > 1 || sandboxFrames.length > 0) && (
                <div className="rounded-2xl bg-white dark:bg-[#1A232B] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono font-black text-[#64748B] dark:text-[#94A3B8]">
                    <span>Moves ({timeline.length - 1} ply)</span>
                    <span>
                      Move {Math.ceil(ply / 2)}/{Math.ceil((timeline.length - 1) / 2)}
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pr-1">
                    {timeline.slice(1).map((node, idx) => {
                      const targetPly = idx + 1;
                      const active = ply === targetPly && sandboxIdx < 0;
                      const movePrefix = idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : '';
                      return (
                        <button
                          key={`${targetPly}-${node.san}`}
                          type="button"
                          onClick={() => stepTo(targetPly)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1CB0F6] text-white'
                              : 'bg-[#F7F7F7] dark:bg-[#141C22] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E8F7FE] dark:hover:bg-[#1C2B33]'
                          }`}
                        >
                          {movePrefix}
                          {node.san}
                        </button>
                      );
                    })}
                    {sandboxFrames.map((sf, sIdx) => (
                      <button
                        key={`sb-${sIdx}-${sf.san}`}
                        type="button"
                        onClick={() => {
                          setSandboxIdx(sIdx);
                          setReplayNonce((n) => n + 1);
                          playCoachScheduleSound('move', isMuted);
                        }}
                        className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                          sandboxIdx === sIdx
                            ? 'bg-[#58CC02] text-white'
                            : 'bg-[#EEF7EA] dark:bg-[#1D2D23] text-[#2D5A3D] dark:text-[#86EFAC] hover:bg-[#DCFCE7]'
                        }`}
                      >
                        Try: {sf.san}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Primary Complete Lesson (+15 XP) CTA & Secondary Full Workspace Action */}
              <div className="space-y-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ y: 3 }}
                  onClick={handleComplete}
                  className={`w-full min-h-[46px] px-4 py-2.5 rounded-2xl border-2 border-b-4 active:translate-y-[3px] active:border-b-0 text-sm font-display font-black inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    isCompleted
                      ? 'bg-[#EEFAD9] dark:bg-[#58CC02]/20 border-[#58CC02] border-b-[#46A302] text-[#3E9100] dark:text-[#89E219]'
                      : 'bg-[#58CC02] hover:bg-[#61DA02] border-[#46A302] border-b-[#46A302] text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isCompleted ? 'Completed (+15 XP Earned)' : 'Complete Lesson (+15 XP)'}</span>
                </motion.button>

                {lesson.onOpenFullWorkspace && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      lesson.onOpenFullWorkspace?.();
                    }}
                    className="w-full min-h-[40px] px-4 py-2 rounded-2xl bg-white dark:bg-[#1A232B] hover:bg-[#F1F5F9] dark:hover:bg-[#233642] border-2 border-b-4 border-[#E5E5E5] dark:border-[#2C3741] active:translate-y-[3px] active:border-b-0 text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                  >
                    <span>{lesson.fullWorkspaceLabel || 'Open in Full Game Review'}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
};
