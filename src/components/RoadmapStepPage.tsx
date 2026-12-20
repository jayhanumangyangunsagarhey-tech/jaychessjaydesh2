import React, { useEffect } from 'react';
import { PieceSymbol, Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { RoadmapNode } from '../services/endlessRoadmap';
import { BoardThemeId, EngineEvaluation } from '../types/chess';
import {
  clearActiveBoardContext,
  publishActiveBoardContext,
} from '../services/activeBoardContext';
import { BoardArrow, ChessBoard } from './ChessBoard';
import { CoachMarkMascot, playCoachScheduleSound } from './CoachMarkMascot';

export interface RoadmapDrillFrame {
  fen: string;
  lastMove: { from: Square; to: Square } | null;
  san: string;
}

interface RoadmapStepPageProps {
  node: RoadmapNode;
  drillFen: string;
  drillFrames?: RoadmapDrillFrame[];
  drillViewIdx?: number | null;
  onSelectDrillIdx?: (idx: number | null) => void;
  boardTheme: BoardThemeId;
  currentEval: EngineEvaluation | null;
  gradingMove: boolean;
  hearts: number;
  maxLifelines: number;
  lastMove: { from: Square; to: Square } | null;
  hintArrows: BoardArrow[];
  showBestArrow: boolean;
  isCleared: boolean;
  feedback: {
    status: 'ready' | 'pass' | 'warn';
    title: string;
    message: string;
  };
  onBack: () => void;
  onMove: (move: { from: Square; to: Square; promotion?: PieceSymbol }) => boolean | void;
  onReset: () => void;
  onToggleHint: () => void;
  onNextNode: () => void;
  onAskLoveChessAi?: (prompt: string) => void;
}

export const RoadmapStepPage: React.FC<RoadmapStepPageProps> = ({
  node,
  drillFen,
  drillFrames,
  drillViewIdx = null,
  onSelectDrillIdx,
  boardTheme,
  currentEval,
  gradingMove,
  hearts,
  maxLifelines,
  lastMove,
  hintArrows,
  showBestArrow,
  isCleared,
  feedback,
  onBack,
  onMove,
  onReset,
  onToggleHint,
  onNextNode,
  onAskLoveChessAi,
}) => {
  const frames: RoadmapDrillFrame[] =
    drillFrames && drillFrames.length > 0
      ? drillFrames
      : [{ fen: drillFen, lastMove, san: '' }];
  const maxFrameIdx = frames.length - 1;
  const activeFrameIdx =
    drillViewIdx === null ? maxFrameIdx : Math.max(0, Math.min(drillViewIdx, maxFrameIdx));
  const displayedFrame = frames[activeFrameIdx] || { fen: drillFen, lastMove, san: '' };
  const isViewingLive = activeFrameIdx >= maxFrameIdx;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [node.stepOrder]);

  useEffect(() => {
    publishActiveBoardContext({
      sourceKey: 'roadmap-step',
      fen: drillFen,
      movesSan: [],
      contextLabel: `Roadmap Step ${node.stepOrder} · ${node.title}`,
      openingName: node.title,
      playerColor: node.playerColor,
    });
  }, [drillFen, node.stepOrder, node.title, node.playerColor]);

  useEffect(() => {
    return () => clearActiveBoardContext('roadmap-step');
  }, []);

  const evalText = currentEval
    ? currentEval.mate !== null && currentEval.mate !== undefined
      ? `M${Math.abs(currentEval.mate)}`
      : `${currentEval.cp / 100 >= 0 ? '+' : ''}${(currentEval.cp / 100).toFixed(2)}`
    : 'Analyzing…';

  const sideToMoveLabel = node.playerColor === 'w' ? 'White to move' : 'Black to move';

  return (
    <div className="min-h-screen bg-[#F4F5F0] dark:bg-[#111613] text-[#1A1D19] dark:text-[#F1F3EE] pb-28 md:pb-16">
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-5">
        {/* Clean App Top Navigation Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              playCoachScheduleSound('tap', false);
              onBack();
            }}
            className="min-h-[42px] px-4 rounded-full bg-white dark:bg-[#1A211D] border border-[#E2E4DC] dark:border-[#2C3630] text-sm font-display font-bold text-[#1A1D19] dark:text-white inline-flex items-center gap-2 hover:bg-[#ECEEE8] dark:hover:bg-[#232C27] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Roadmap</span>
          </button>

          <div className="flex items-center gap-1.5" aria-label={`${hearts} of ${maxLifelines} tries remaining`}>
            {Array.from({ length: maxLifelines }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-4 h-4 ${
                  idx < hearts
                    ? 'text-[#EF4444] fill-[#EF4444]'
                    : 'text-[#CBD5E1] dark:text-[#3E4552]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Hero Lesson Header */}
        <section className="rounded-[24px] bg-white dark:bg-[#1A211D] border border-[#E4E6DE] dark:border-[#2C3630] p-5 sm:p-6 shadow-[0_8px_24px_-14px_rgba(26,29,25,0.12)] flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="shrink-0">
            <CoachMarkMascot
              size="md"
              mood={feedback.status === 'pass' ? 'celebrate' : 'talk'}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-[#1A1D19] dark:text-white leading-tight">
              Step {node.stepOrder}: {node.title}
            </h1>
            <p className="text-sm sm:text-[15px] text-[#4A5048] dark:text-[#C5CCC4] leading-relaxed">
              {node.lesson.coachBriefing}
            </p>
          </div>
        </section>

        {/* Main Split: Interactive Board + Full Step Guide */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Interactive Board Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-[24px] bg-white dark:bg-[#1A211D] border border-[#E4E6DE] dark:border-[#2C3630] p-3.5 sm:p-5 shadow-[0_8px_24px_-14px_rgba(26,29,25,0.12)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#5A6058] dark:text-[#A3ACA2]">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#1A1D19] dark:text-white">
                  {isCleared ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#2D5A3D] dark:text-[#86EFAC]" />
                      <span>Checkpoint Cleared</span>
                    </>
                  ) : (
                    <>
                      <Target className="w-4 h-4 text-[#2D5A3D] dark:text-[#86EFAC]" />
                      <span>Play the best move</span>
                    </>
                  )}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#2D5A3D] dark:text-[#86EFAC]">
                  Eval: {evalText}
                </span>
              </div>

              {hearts <= 0 && !isCleared && (
                <div className="rounded-2xl bg-[#FEF3F2] dark:bg-[#7A271A]/25 border border-[#FECDCA] dark:border-[#B42318]/40 px-4 py-3 text-xs sm:text-sm font-medium text-[#B42318] dark:text-[#FDA29B]">
                  Out of tries for this run. Review the lesson guide alongside the board.
                </div>
              )}

              <div className="w-full max-w-[490px] mx-auto space-y-2.5">
                <ChessBoard
                  fen={displayedFrame.fen}
                  flipped={node.playerColor === 'b'}
                  theme={boardTheme}
                  interactive={hearts > 0 && !gradingMove && isViewingLive}
                  allowedColor={node.playerColor}
                  lastMove={displayedFrame.lastMove}
                  arrows={showBestArrow && isViewingLive ? hintArrows : []}
                  onMove={onMove}
                />

                {onSelectDrillIdx && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectDrillIdx(Math.max(0, activeFrameIdx - 1))}
                        disabled={activeFrameIdx <= 0}
                        aria-label="Previous move"
                        className="min-h-[38px] px-3 rounded-xl bg-[#F1F2EC] dark:bg-[#232C27] hover:bg-[#E5E7DF] dark:hover:bg-[#2C3731] text-xs font-display font-bold text-[#1A1D19] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Prev</span>
                      </button>

                      <span className="text-[11px] font-mono font-bold text-[#5A6058] dark:text-[#A3ACA2] tabular-nums">
                        {activeFrameIdx === 0
                          ? 'Start Position'
                          : `Move ${activeFrameIdx}/${maxFrameIdx}`}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          const nextIdx = activeFrameIdx + 1;
                          onSelectDrillIdx(nextIdx >= maxFrameIdx ? null : nextIdx);
                        }}
                        disabled={isViewingLive}
                        aria-label="Next move"
                        className="min-h-[38px] px-3 rounded-xl bg-[#F1F2EC] dark:bg-[#232C27] hover:bg-[#E5E7DF] dark:hover:bg-[#2C3731] text-xs font-display font-bold text-[#1A1D19] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {frames.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectDrillIdx(0)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                            activeFrameIdx === 0
                              ? 'bg-[#2D5A3D] text-white'
                              : 'bg-[#F1F2EC] dark:bg-[#232C27] text-[#4A5048] dark:text-[#C5CCC4] hover:bg-[#E5E7DF]'
                          }`}
                        >
                          Start
                        </button>
                        {frames.slice(1).map((frame, i) => {
                          const frameIdx = i + 1;
                          const isSelected = activeFrameIdx === frameIdx;
                          return (
                            <button
                              key={`${frameIdx}-${frame.san}`}
                              type="button"
                              onClick={() =>
                                onSelectDrillIdx(frameIdx >= maxFrameIdx ? null : frameIdx)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#2D5A3D] text-white'
                                  : 'bg-[#F1F2EC] dark:bg-[#232C27] text-[#1A1D19] dark:text-[#E2E8F0] hover:bg-[#E5E7DF]'
                              }`}
                            >
                              {frameIdx}. {frame.san}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Touch-friendly Action Controls */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onReset}
                  className="min-h-[44px] px-3 rounded-xl bg-[#F1F2EC] dark:bg-[#232C27] hover:bg-[#E5E7DF] dark:hover:bg-[#2C3731] text-xs sm:text-sm font-display font-bold text-[#1A1D19] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleHint}
                  className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-display font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    showBestArrow
                      ? 'bg-[#2D5A3D] text-white'
                      : 'bg-[#E5EDE7] dark:bg-[#1F3527] text-[#2D5A3D] dark:text-[#86EFAC] hover:bg-[#D7E4DB]'
                  }`}
                >
                  <Lightbulb className="w-4 h-4 shrink-0" />
                  <span>{showBestArrow ? 'Hide Hint' : 'Hint'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskLoveChessAi?.(
                      `Walk me through Roadmap Step ${node.stepOrder} (${node.title}). Position FEN: ${node.fen}. It is ${sideToMoveLabel}. Explain the key idea simply.`
                    )
                  }
                  className="min-h-[44px] px-3 rounded-xl bg-[#F1F2EC] dark:bg-[#232C27] hover:bg-[#E5E7DF] dark:hover:bg-[#2C3731] text-xs sm:text-sm font-display font-bold text-[#1A1D19] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>Ask Natasha</span>
                </button>
              </div>

              {/* Navigation row directly below Retry / Hint / Ask Natasha */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playCoachScheduleSound('tap', false);
                    onBack();
                  }}
                  className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-white dark:bg-[#232C27] hover:bg-[#ECEEE8] dark:hover:bg-[#2C3731] border border-[#D8DCD3] dark:border-[#344039] text-xs sm:text-sm font-display font-bold text-[#1A1D19] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Back to Roadmap</span>
                </button>
                <button
                  type="button"
                  onClick={onNextNode}
                  className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#2D5A3D] hover:bg-[#244A32] text-white text-xs sm:text-sm font-display font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <span className="truncate">Next Step (Step {node.stepOrder + 1})</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          {/* Full Step Explanation Column */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="rounded-[24px] bg-white dark:bg-[#1A211D] border border-[#E4E6DE] dark:border-[#2C3630] p-5 space-y-4 shadow-[0_8px_24px_-14px_rgba(26,29,25,0.12)]">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#2D5A3D] dark:text-[#86EFAC]">
                  <Compass className="w-4 h-4" />
                  <span>Why This Matters</span>
                </div>
                <p className="text-sm text-[#3F453E] dark:text-[#CFD6CE] leading-relaxed">
                  {node.lesson.whyItMatters}
                </p>
              </div>

              <div className="h-px bg-[#E8EAE3] dark:bg-[#2B352F]" />

              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#1A1D19] dark:text-white">
                  <Sparkles className="w-4 h-4 text-[#2D5A3D] dark:text-[#86EFAC]" />
                  <span>3-Step Thinking Checklist</span>
                </div>
                <ol className="space-y-2.5">
                  {node.lesson.thinkChecklist.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-sm text-[#373D36] dark:text-[#D5DCD4] leading-relaxed"
                    >
                      <span className="w-6 h-6 rounded-full bg-[#E5EDE7] dark:bg-[#223B2B] text-[#2D5A3D] dark:text-[#86EFAC] text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="h-px bg-[#E8EAE3] dark:bg-[#2B352F]" />

              <div className="rounded-2xl bg-[#FFF8EB] dark:bg-[#4A320C]/35 border border-[#F3DFAF] dark:border-[#7A5518]/50 p-3.5 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#9A5B06] dark:text-[#FCD34D]">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Common Trap to Avoid</span>
                </div>
                <p className="text-xs sm:text-sm text-[#6E4409] dark:text-[#FDE68A] leading-relaxed">
                  {node.lesson.commonTrap}
                </p>
              </div>

              <div className="rounded-2xl bg-[#F4F6F2] dark:bg-[#212A24] border border-[#E2E6DE] dark:border-[#2E3A32] p-3.5 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#2D5A3D] dark:text-[#86EFAC]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Lesson Goal</span>
                </div>
                <p className="text-xs sm:text-sm text-[#3E453D] dark:text-[#CFD6CE] leading-relaxed">
                  {node.lesson.victoryCondition}
                </p>
              </div>

              {showBestArrow && (
                <div className="rounded-2xl bg-[#E8F3EB] dark:bg-[#1F3A28] border border-[#BFE0C9] dark:border-[#2D5A3D] p-3.5 space-y-1">
                  <div className="text-xs font-display font-bold text-[#2D5A3D] dark:text-[#86EFAC]">
                    Coach Hint
                  </div>
                  <p className="text-xs sm:text-sm text-[#1E3B28] dark:text-[#DCFCE7] leading-relaxed">
                    {node.hintText}
                  </p>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Bottom Feedback & Step Progression Banner */}
        <section
          className={`rounded-[24px] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs ${
            feedback.status === 'pass'
              ? 'bg-[#E7F4EB] dark:bg-[#1B3324] border-[#B6DEC3] dark:border-[#2D5A3D]'
              : feedback.status === 'warn'
                ? 'bg-[#FEF3F2] dark:bg-[#4A1C19]/40 border-[#FECDCA] dark:border-[#912018]'
                : 'bg-white dark:bg-[#1A211D] border-[#E4E6DE] dark:border-[#2C3630]'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-sm sm:text-base font-display font-extrabold text-[#1A1D19] dark:text-white">
              {gradingMove ? 'Checking your move…' : feedback.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#4A5048] dark:text-[#CFD6CE] leading-relaxed">
              {gradingMove
                ? 'Evaluating your move against the best reply.'
                : feedback.message}
            </p>
          </div>

          {feedback.status === 'warn' && hearts > 0 && (
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={onReset}
                className="min-h-[44px] px-4 rounded-xl bg-[#B42318] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-display font-bold cursor-pointer whitespace-nowrap transition-colors"
              >
                Try Again
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
