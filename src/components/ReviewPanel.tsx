import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { SPRING_CRISP } from '../lib/motionTokens';
import {
  CheckCircle2,
  ChevronDown,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  RotateCcw,
  Sparkles,
  Square as StopIcon,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AnalyzedMove,
  EngineEvaluation,
  GameMetadata,
  GameReviewSummary,
  MoveClassification,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
} from '../engine/classificationMeta';
import { formatEvalScore, StudyProgressInfo } from '../engine/moveClassifier';
import { isSpeechSupported, speakAsMark, stopMarkVoice } from '../utils/coachMarkVoice';
import { ClassificationBadge } from './ClassificationBadge';
import { EvaluationGraph } from './EvaluationGraph';

const COACH_MARK_AVATAR = '/src/assets/images/coach_mark_avatar_1797335697439.jpg';

interface ReviewPanelProps {
  metadata: GameMetadata;
  moves: AnalyzedMove[];
  summary: GameReviewSummary | null;
  currentPly: number;
  isAnalyzing: boolean;
  analysisProgress: { done: number; total: number };
  studyInfo?: StudyProgressInfo | null;
  liveEngineEval: EngineEvaluation | null;
  showEngineLines: boolean;
  onToggleEngineLines: () => void;
  onSelectPly: (ply: number) => void;
  onStartRetryMove: (move: AnalyzedMove) => void;
  onShowCorrectMove?: (move: AnalyzedMove) => void;
  retryState: {
    active: boolean;
    targetMove: AnalyzedMove | null;
    feedback: 'prompt' | 'wrong' | 'solved';
    lastTriedSan?: string;
  };
  onExitRetry: () => void;
  onRunReview: () => void;
  showBestArrow: boolean;
  onToggleBestArrow: () => void;
}

export const ReviewPanel: React.FC<ReviewPanelProps> = React.memo(({
  metadata,
  moves,
  summary,
  currentPly,
  isAnalyzing,
  analysisProgress,
  studyInfo,
  liveEngineEval,
  showEngineLines,
  onToggleEngineLines,
  onSelectPly,
  onStartRetryMove,
  onShowCorrectMove,
  retryState,
  onExitRetry,
  onRunReview,
  showBestArrow,
  onToggleBestArrow,
}) => {
  const [subTab, setSubTab] = useState<'review' | 'report'>('report');
  const [showOpeningDetails, setShowOpeningDetails] = useState(false);
  const [autoVoice, setAutoVoice] = useState<boolean>(false);
  const [isMarkSpeaking, setIsMarkSpeaking] = useState<boolean>(false);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const moveListScrollRef = useRef<HTMLDivElement | null>(null);
  const lastSpokenKeyRef = useRef<string>('');
  const prevPlyRef = useRef<number>(currentPly);

  const activeMove = currentPly > 0 ? moves[currentPly - 1] ?? null : null;

  useEffect(() => {
    const container = moveListScrollRef.current;
    const item = activeMoveRef.current;
    if (!container || !item) return;

    const cRect = container.getBoundingClientRect();
    const iRect = item.getBoundingClientRect();
    if (iRect.top < cRect.top) {
      container.scrollTo({
        top: Math.max(0, container.scrollTop + (iRect.top - cRect.top)),
        behavior: 'smooth',
      });
    } else if (iRect.bottom > cRect.bottom) {
      container.scrollTo({
        top: container.scrollTop + (iRect.bottom - cRect.bottom),
        behavior: 'smooth',
      });
    }
  }, [currentPly, subTab]);

  // Switch to Coach Mark move view automatically when user steps into a move
  useEffect(() => {
    if (currentPly > 0 && prevPlyRef.current !== currentPly) {
      setSubTab('review');
    }
    prevPlyRef.current = currentPly;
  }, [currentPly]);

  useEffect(() => {
    if (!autoVoice || !isSpeechSupported()) {
      stopMarkVoice();
      setIsMarkSpeaking(false);
      return;
    }

    if (retryState.active && retryState.targetMove) {
      const retryKey = `retry-${retryState.targetMove.ply}-${retryState.feedback}-${retryState.lastTriedSan || ''}`;
      if (lastSpokenKeyRef.current === retryKey) return;
      lastSpokenKeyRef.current = retryKey;

      const text =
        retryState.feedback === 'prompt'
          ? `Let's fix ${retryState.targetMove.san}! Try finding the best move on the board.`
          : retryState.feedback === 'wrong'
            ? `Not quite! ${retryState.lastTriedSan || 'That move'} isn't the strongest here. Give it another shot!`
            : `Yes! ${retryState.targetMove.evalBefore.bestMoveSan} is the exact best move. Great job!`;

      speakAsMark(text, {
        onStart: () => setIsMarkSpeaking(true),
        onEnd: () => setIsMarkSpeaking(false),
      });
      return;
    }

    if (activeMove) {
      const moveKey = `move-${activeMove.ply}-${activeMove.classification}`;
      if (lastSpokenKeyRef.current === moveKey) return;
      lastSpokenKeyRef.current = moveKey;

      speakAsMark(activeMove.coachSummary, {
        onStart: () => setIsMarkSpeaking(true),
        onEnd: () => setIsMarkSpeaking(false),
      });
    }
  }, [autoVoice, activeMove, retryState]);

  useEffect(() => {
    return () => {
      stopMarkVoice();
    };
  }, []);

  const handlePlayMarkVoice = () => {
    if (isMarkSpeaking) {
      stopMarkVoice();
      setIsMarkSpeaking(false);
      return;
    }

    const lineToSpeak =
      retryState.active && retryState.targetMove
        ? retryState.feedback === 'solved'
          ? `Yes! ${retryState.targetMove.evalBefore.bestMoveSan} is the best move!`
          : `Look closely at the position and try finding a stronger move than ${retryState.targetMove.san}.`
        : activeMove
          ? activeMove.coachSummary
          : summary
            ? `I'm Mark. White finished at ${summary.whiteAccuracy.toFixed(0)} percent accuracy and Black at ${summary.blackAccuracy.toFixed(0)} percent. Step through the moves and I will break down every turning point and mistake.`
            : `I'm Coach Mark. Step forward or select any mistake and I will explain what happened.`;

    speakAsMark(lineToSpeak, {
      onStart: () => setIsMarkSpeaking(true),
      onEnd: () => setIsMarkSpeaking(false),
    });
  };

  const movePairs = useMemo(() => {
    const pairs: Array<{ moveNumber: number; white?: AnalyzedMove; black?: AnalyzedMove }> = [];
    for (let i = 0; i < moves.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: moves[i],
        black: moves[i + 1],
      });
    }
    return pairs;
  }, [moves]);

  const jumpToClassification = (cls: MoveClassification, color: 'w' | 'b') => {
    const matching = moves.filter((m) => m.classification === cls && m.color === color);
    if (matching.length === 0) return;
    const nextAfterCurrent = matching.find((m) => m.ply > currentPly) ?? matching[0];
    onSelectPly(nextAfterCurrent.ply);
    setSubTab('review');
  };

  const jumpToNextMistake = () => {
    const errors = moves.filter(
      (m) =>
        m.classification === 'inaccuracy' ||
        m.classification === 'mistake' ||
        m.classification === 'miss' ||
        m.classification === 'blunder'
    );
    const pool = errors.length > 0 ? errors : moves;
    if (pool.length === 0) return;
    const next = pool.find((m) => m.ply > currentPly) ?? pool[0];
    onSelectPly(next.ply);
  };

  const activeMeta = activeMove ? CLASSIFICATION_META[activeMove.classification] : null;
  const canRetryActive =
    activeMove &&
    (activeMove.classification === 'inaccuracy' ||
      activeMove.classification === 'mistake' ||
      activeMove.classification === 'miss' ||
      activeMove.classification === 'blunder');

  const hasErrors = useMemo(
    () =>
      moves.some(
        (m) =>
          m.classification === 'mistake' ||
          m.classification === 'miss' ||
          m.classification === 'blunder'
      ),
    [moves]
  );

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#1C2B33] border-2 border-[#DCE2E8] dark:border-[#2B3E4A] border-b-4 rounded-2xl overflow-hidden shadow-md">
      {/* Top Sub-Tab Switcher & Toggles */}
      <div className="w-full max-w-full box-border overflow-hidden flex flex-wrap items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 border-b-2 border-[#DCE2E8] dark:border-[#2B3E4A] bg-[#FAFBFD] dark:bg-[#16232B] shrink-0">
        <div className="flex items-center gap-1 p-1 bg-[#E9EEF2] dark:bg-[#101920] rounded-xl min-w-0 max-w-full">
          {(
            [
              { id: 'report', label: 'Game Review' },
              { id: 'review', label: 'Coach Mark' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`relative px-2.5 py-1.5 text-[11.5px] font-display font-extrabold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#1E293B] dark:text-[#F1F5F9]'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="review-panel-subtab-indicator"
                    transition={SPRING_CRISP}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-white dark:bg-[#233742] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 min-w-0 shrink-0">
          <button
            onClick={() => {
              const next = !autoVoice;
              setAutoVoice(next);
              if (!next) {
                stopMarkVoice();
                setIsMarkSpeaking(false);
              }
            }}
            title={autoVoice ? 'Auto Voice On' : 'Auto Voice Muted'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-display font-bold rounded-xl border-2 transition-colors whitespace-nowrap cursor-pointer ${
              autoVoice
                ? 'bg-[#EEFAD9] dark:bg-[#58CC02]/20 text-[#3E9100] dark:text-[#89E219] border-[#B3E87E] dark:border-[#58CC02]/50'
                : 'bg-white dark:bg-[#1B2B34] text-[#777777] dark:text-[#94A3B8] border-[#E5E5E5] dark:border-[#2B3E4A] hover:text-[#3C3C3C] dark:hover:text-white'
            }`}
          >
            {autoVoice ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>Voice</span>
          </button>

          <button
            onClick={onToggleBestArrow}
            title="Toggle Best Move Arrow"
            className={`px-2 py-1.5 text-[11px] font-display font-bold rounded-xl border-2 transition-colors whitespace-nowrap cursor-pointer ${
              showBestArrow
                ? 'bg-[#E8F7FE] dark:bg-[#1CB0F6]/20 text-[#0E7EB5] dark:text-[#57C9FF] border-[#9ADCF9] dark:border-[#1CB0F6]/45'
                : 'bg-white dark:bg-[#1B2B34] text-[#777777] dark:text-[#94A3B8] border-[#E5E5E5] dark:border-[#2B3E4A] hover:text-[#3C3C3C] dark:hover:text-white'
            }`}
          >
            Arrow
          </button>

          <button
            onClick={onToggleEngineLines}
            title="Toggle Live Engine Lines"
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-display font-bold rounded-xl border-2 transition-colors whitespace-nowrap cursor-pointer ${
              showEngineLines
                ? 'bg-[#FFF9DF] dark:bg-[#FFC800]/20 text-[#A67C00] dark:text-[#FFD94A] border-[#FFE37A] dark:border-[#FFC800]/45'
                : 'bg-white dark:bg-[#1B2B34] text-[#777777] dark:text-[#94A3B8] border-[#E5E5E5] dark:border-[#2B3E4A] hover:text-[#3C3C3C] dark:hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Studying Progress Bar (No Timer) */}
      {isAnalyzing && (
        <div className="px-3.5 py-2.5 bg-[#F4FBE8] dark:bg-[#58CC02]/15 border-b-2 border-[#D8F0B4] dark:border-[#58CC02]/30 shrink-0">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#3E9100] dark:text-[#89E219] mb-1.5">
            <span className="truncate">Coach is studying your game...</span>
          </div>
          <div className="h-2.5 w-full bg-[#E5E5E5] dark:bg-[#131F24] rounded-full overflow-hidden">
            <div
              className="w-full h-full bg-[#58CC02] rounded-full origin-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{
                transform: `scaleX(${
                  (studyInfo?.phase === 'finalizing'
                    ? 96
                    : studyInfo?.phase === 'deepening'
                      ? Math.min(92, 62 + Math.min(30, (studyInfo.refinedCount ?? 0) * 3))
                      : analysisProgress.total > 0
                        ? Math.max(10, Math.round((analysisProgress.done / analysisProgress.total) * 60))
                        : 12) / 100
                })`,
              }}
            />
          </div>
        </div>
      )}

      {/* Main Content Area (fits inside viewport on desktop) */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
        {showEngineLines && (
          <div className="bg-[#F7F8FA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] rounded-2xl p-2.5 space-y-1 shrink-0">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#777777] dark:text-[#94A3B8]">
              <span>Engine · Depth {liveEngineEval?.depth ?? '—'}</span>
              <span className="font-mono tabular-nums text-[#3C3C3C] dark:text-[#F1F5F9]">
                {liveEngineEval ? formatEvalScore(liveEngineEval.cp, liveEngineEval.mate) : 'Evaluating...'}
              </span>
            </div>
            {liveEngineEval?.lines.slice(0, 2).map((line) => (
              <div
                key={line.multipv}
                className="flex items-center gap-2 text-xs font-mono py-0.5 border-t border-[#E5E5E5] dark:border-[#2B3E4A] first:border-t-0"
              >
                <span className="w-12 shrink-0 font-bold tabular-nums text-[#58CC02]">
                  {formatEvalScore(line.cp, line.mate)}
                </span>
                <span className="text-[#3C3C3C] dark:text-[#E2E8F0] truncate">
                  {line.pvSan && line.pvSan.length > 0 ? line.pvSan.join(' ') : line.pvUci.slice(0, 5).join(' ')}
                </span>
              </div>
            ))}
          </div>
        )}

        {subTab === 'review' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            {/* Coach Mark Dialogue Card */}
            <div className="flex items-start gap-3 shrink-0">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div
                  className={`relative w-16 h-16 rounded-2xl overflow-hidden border-2 bg-[#E9F9EF] dark:bg-[#131F24] shadow-xs transition-transform ${
                    isMarkSpeaking
                      ? 'border-[#58CC02] scale-[1.03]'
                      : 'border-[#D5E6DA] dark:border-[#2B3E4A]'
                  }`}
                >
                  {!avatarFailed ? (
                    <img
                      src={COACH_MARK_AVATAR}
                      alt="Coach Mark"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-display font-black text-lg text-[#3E9100]">
                      MK
                    </div>
                  )}
                </div>
                <span className="text-[11px] font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9]">
                  Mark
                </span>
              </div>

              {retryState.active && retryState.targetMove ? (
                <div className="flex-1 min-w-0 rounded-2xl border-2 border-[#9ADCF9] dark:border-[#1CB0F6]/50 bg-[#E8F7FE] dark:bg-[#132936] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-display font-extrabold text-[#0E7EB5] dark:text-[#57C9FF]">
                      <Target className="w-4 h-4 shrink-0" />
                      <span>Fix Move · Instead of {retryState.targetMove.san}</span>
                    </div>
                    <button
                      onClick={onExitRetry}
                      className="text-xs font-bold text-[#777777] dark:text-[#94A3B8] hover:text-[#3C3C3C] dark:hover:text-white cursor-pointer"
                    >
                      Exit
                    </button>
                  </div>

                  <p className="text-[13px] font-medium leading-relaxed text-[#2F3B47] dark:text-[#E2E8F0]">
                    {retryState.feedback === 'prompt' &&
                      `Your turn! Play ${retryState.targetMove.color === 'w' ? 'White' : 'Black'}'s strongest move right on the board.`}
                    {retryState.feedback === 'wrong' &&
                      `Not quite — ${retryState.lastTriedSan || 'that move'} lets the chance slip. Try another move!`}
                    {retryState.feedback === 'solved' &&
                      `Spot on! ${retryState.targetMove.evalBefore.bestMoveSan} is the exact best move!`}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      onClick={handlePlayMarkVoice}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-[#1B2B34] border-2 border-[#9ADCF9] dark:border-[#1CB0F6]/45 text-xs font-display font-bold text-[#0E7EB5] dark:text-[#57C9FF] cursor-pointer"
                    >
                      {isMarkSpeaking ? <StopIcon className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{isMarkSpeaking ? 'Stop' : 'Hear Mark'}</span>
                    </button>

                    {retryState.targetMove.evalBefore.bestMoveSan && retryState.feedback !== 'solved' && (
                      <button
                        type="button"
                        onClick={() => onShowCorrectMove?.(retryState.targetMove!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#58CC02] hover:bg-[#4FB802] border-b-3 border-[#46A302] active:border-b-0 active:translate-y-0.5 text-white text-xs font-display font-extrabold transition-all whitespace-nowrap cursor-pointer shadow-xs"
                        title="Show the solution on the board"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Show Correct Move ({retryState.targetMove.evalBefore.bestMoveSan})</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  className="flex-1 min-w-0 rounded-2xl border-2 p-3.5 space-y-2.5 transition-colors bg-[#F7F8FA] dark:bg-[#131F24] border-[#E5E5E5] dark:border-[#2B3E4A]"
                  style={
                    activeMeta
                      ? {
                          borderColor: activeMeta.color,
                        }
                      : undefined
                  }
                >
                  {activeMove && activeMeta ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ClassificationBadge classification={activeMove.classification} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9]">
                              <span className="font-mono">
                                {activeMove.moveNumber}
                                {activeMove.color === 'w' ? '.' : '...'} {activeMove.san}
                              </span>
                              <span aria-hidden="true" className="text-[#AFAFAF] dark:text-[#64748B]">
                                ·
                              </span>
                              <span style={{ color: activeMeta.color }}>{activeMeta.label}</span>
                            </div>
                          </div>
                        </div>

                        <span className="font-mono text-xs font-extrabold tabular-nums px-2 py-1 rounded-lg bg-white dark:bg-[#1B2B34] border border-[#E5E5E5] dark:border-[#2B3E4A] text-[#3C3C3C] dark:text-[#F1F5F9] shrink-0">
                          {formatEvalScore(activeMove.evalAfter.cp, activeMove.evalAfter.mate)}
                        </span>
                      </div>

                      <p className="h-[58px] overflow-y-auto no-scrollbar text-[13.5px] font-semibold leading-relaxed text-[#1E293B] dark:text-[#E2E8F0]">
                        “{activeMove.coachSummary}”
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/8 dark:border-white/10">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={handlePlayMarkVoice}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-[#1B2B34] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] border-b-3 active:border-b-2 text-xs font-display font-bold text-[#3C3C3C] dark:text-[#F1F5F9] hover:bg-[#FAFAFA] dark:hover:bg-[#223540] cursor-pointer"
                          >
                            {isMarkSpeaking ? (
                              <>
                                <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                                  <span className="w-0.5 h-full bg-[#58CC02] rounded animate-voice-bar" />
                                  <span className="w-0.5 h-full bg-[#58CC02] rounded animate-voice-bar [animation-delay:0.15s]" />
                                  <span className="w-0.5 h-full bg-[#58CC02] rounded animate-voice-bar [animation-delay:0.3s]" />
                                </span>
                                <span>Stop Voice</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5 text-[#58CC02]" />
                                <span>Hear Mark</span>
                              </>
                            )}
                          </button>

                          {activeMove.evalBefore.bestMoveSan &&
                            activeMove.evalBefore.bestMoveSan !== activeMove.san && (
                              <span className="text-xs text-[#666666] dark:text-[#94A3B8] font-medium">
                                Best:{' '}
                                <span className="font-mono font-bold text-[#3E9100] dark:text-[#89E219]">
                                  {activeMove.evalBefore.bestMoveSan}
                                </span>
                              </span>
                            )}
                        </div>

                        {canRetryActive && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => onStartRetryMove(activeMove)}
                              className="duo-btn duo-btn-cyan inline-flex items-center gap-1 px-3 py-1 rounded-xl text-white text-xs font-display font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Retry Mistake</span>
                            </button>

                            {activeMove.evalBefore.bestMoveSan && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onShowCorrectMove) {
                                    onShowCorrectMove(activeMove);
                                  } else {
                                    onStartRetryMove(activeMove);
                                  }
                                }}
                                className="duo-btn duo-btn-emerald inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-white text-xs font-display font-extrabold whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                                title={`Show correct move: ${activeMove.evalBefore.bestMoveSan}`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Correct Move: {activeMove.evalBefore.bestMoveSan}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className="text-sm font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9] break-words min-w-0">
                          {summary
                            ? `${summary.openingEco} · ${summary.openingName}`
                            : metadata.openingName || 'Ready to Review'}
                        </span>
                        {!isAnalyzing && moves.length === 0 && (
                          <button
                            onClick={onRunReview}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#58CC02] hover:bg-[#4FB802] border-b-3 border-[#46A302] text-white text-xs font-display font-extrabold cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Review Game</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[13.5px] font-semibold text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                        {summary
                          ? `“White reached ${summary.whiteAccuracy.toFixed(0)}% accuracy and Black reached ${summary.blackAccuracy.toFixed(0)}%. Step forward or jump straight to a mistake and I’ll walk you through it.”`
                          : '“Click Next Move or press the right arrow key to inspect the game together.”'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={handlePlayMarkVoice}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-[#1B2B34] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] text-xs font-display font-bold text-[#3C3C3C] dark:text-[#F1F5F9] cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-[#58CC02]" />
                          <span>{isMarkSpeaking ? 'Stop Voice' : 'Hear Mark'}</span>
                        </button>
                        {hasErrors && (
                          <button
                            onClick={jumpToNextMistake}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#FF9600] hover:bg-[#EB8A00] border-b-3 border-[#CC7700] text-white text-xs font-display font-extrabold cursor-pointer"
                          >
                            <span>Explain First Mistake →</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Advantage Graph */}
            <EvaluationGraph moves={moves} currentPly={currentPly} onSelectPly={onSelectPly} />

            {/* Two-Column Algebraic Move List */}
            <div className="flex-1 min-h-[140px] flex flex-col rounded-2xl bg-[#FAFAFA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] overflow-hidden">
              <div className="flex items-center justify-between px-3.5 py-2 border-b-2 border-[#E5E5E5] dark:border-[#2B3E4A] bg-white dark:bg-[#16232B] text-[11px] font-bold text-[#777777] dark:text-[#94A3B8] shrink-0">
                <span className="truncate">
                  {summary?.openingName || metadata.openingName || 'Move List'}
                </span>
                {hasErrors && (
                  <button
                    onClick={jumpToNextMistake}
                    className="text-[#E06800] dark:text-[#FFAA33] hover:underline font-display font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    Next Mistake →
                  </button>
                )}
              </div>

              <div
                ref={moveListScrollRef}
                className="relative flex-1 min-h-0 overflow-y-auto divide-y divide-[#EFEFEF] dark:divide-[#1F313B]"
              >
                {movePairs.map((pair) => (
                  <div
                    key={pair.moveNumber}
                    className="grid grid-cols-[40px_1fr_1fr] items-center text-[13px] font-mono"
                  >
                    <span className="px-2.5 py-1.5 text-[#9B9B9B] dark:text-[#64748B] text-xs font-bold tabular-nums select-none">
                      {pair.moveNumber}.
                    </span>

                    {[pair.white, pair.black].map((m, idx) => {
                      if (!m) {
                        return (
                          <div
                            key={`empty-${pair.moveNumber}-${idx}`}
                            className="px-2 py-1.5"
                          />
                        );
                      }
                      const isActive = m.ply === currentPly;
                      const showInlineBadge =
                        m.classification === 'brilliant' ||
                        m.classification === 'great' ||
                        m.classification === 'best' ||
                        m.classification === 'book' ||
                        m.classification === 'inaccuracy' ||
                        m.classification === 'mistake' ||
                        m.classification === 'miss' ||
                        m.classification === 'blunder';

                      return (
                        <button
                          key={`ply-${m.ply}`}
                          ref={isActive ? activeMoveRef : null}
                          onClick={() => onSelectPly(m.ply)}
                          className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#EEFAD9] dark:bg-[#58CC02]/20 text-[#2F6E00] dark:text-[#A3F547] font-extrabold'
                              : 'text-[#3C3C3C] dark:text-[#E2E8F0] hover:bg-[#F0F2F5] dark:hover:bg-[#1B2B34]'
                          }`}
                        >
                          <span className="truncate">{m.san}</span>
                          {showInlineBadge && (
                            <ClassificationBadge classification={m.classification} size="xs" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* CHESS.COM-STYLE GAME REVIEW SCORECARD */
          <div className="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto overflow-x-hidden">
            {summary ? (
              <div className="w-full max-w-full box-border rounded-2xl bg-[#FAFBFD] dark:bg-[#262421] border-2 border-[#DCE2E8] dark:border-[#3A3733] px-3 sm:px-4 py-2.5 flex-1 min-h-0 flex flex-col justify-between shadow-sm overflow-hidden">
                {/* Accuracy Top Row */}
                <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(54px,1fr)_32px_minmax(54px,1fr)] items-center gap-1.5 pb-2 border-b border-[#E5E7EB] dark:border-white/10 shrink-0 min-w-0">
                  <div className="text-sm sm:text-base font-display font-black text-[#1E293B] dark:text-[#F5F5F5] truncate min-w-0">
                    Accuracy
                  </div>

                  <div className="min-w-0 rounded-xl bg-white text-[#262421] border-2 border-[#DCE2E8] dark:border-transparent py-1 px-1.5 text-center font-mono text-base sm:text-lg font-black tabular-nums shadow-xs overflow-hidden truncate">
                    {summary.whiteAccuracy.toFixed(1)}
                  </div>

                  <div />

                  <div className="min-w-0 rounded-xl bg-[#3B3936] text-white border-2 border-[#2C2A28] py-1 px-1.5 text-center font-mono text-base sm:text-lg font-black tabular-nums shadow-xs overflow-hidden truncate">
                    {summary.blackAccuracy.toFixed(1)}
                  </div>
                </div>

                {/* 10 Classification Breakdown Rows */}
                <div className="flex-1 min-h-0 flex flex-col justify-evenly py-1">
                  {CLASSIFICATION_ORDER.map((cls) => {
                    const meta = CLASSIFICATION_META[cls];
                    const wCount = summary.whiteCounts[cls];
                    const bCount = summary.blackCounts[cls];
                    return (
                      <div
                        key={cls}
                        className="grid grid-cols-[minmax(0,1.45fr)_minmax(54px,1fr)_32px_minmax(54px,1fr)] items-center gap-1.5 py-0.5 px-1 rounded-xl hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors min-w-0"
                      >
                        <span className="text-[13.5px] sm:text-[14.5px] font-display font-black tracking-tight text-[#1E293B] dark:text-[#F1F5F9] truncate min-w-0">
                          {meta.label}
                        </span>

                        <button
                          disabled={wCount === 0}
                          onClick={() => jumpToClassification(cls, 'w')}
                          title={wCount > 0 ? `Jump to White's ${meta.label} move` : undefined}
                          className={`min-w-0 text-center font-mono text-base sm:text-[17px] font-black tabular-nums transition-transform ${
                            wCount > 0 ? 'hover:scale-110 cursor-pointer' : 'opacity-80 cursor-default'
                          }`}
                          style={{ color: meta.color }}
                        >
                          {wCount}
                        </button>

                        <div className="flex items-center justify-center shrink-0">
                          <ClassificationBadge classification={cls} size="sm" />
                        </div>

                        <button
                          disabled={bCount === 0}
                          onClick={() => jumpToClassification(cls, 'b')}
                          title={bCount > 0 ? `Jump to Black's ${meta.label} move` : undefined}
                          className={`min-w-0 text-center font-mono text-base sm:text-[17px] font-black tabular-nums transition-transform ${
                            bCount > 0 ? 'hover:scale-110 cursor-pointer' : 'opacity-80 cursor-default'
                          }`}
                          style={{ color: meta.color }}
                        >
                          {bCount}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Expandable Opening / Coach Summary Chevron */}
                <div className="shrink-0">
                  <button
                    onClick={() => setShowOpeningDetails((v) => !v)}
                    aria-label="Toggle opening and coach summary"
                    className="w-full flex items-center justify-center py-0.5 text-[#64748B] dark:text-[#A8A29E] hover:text-[#1E293B] dark:hover:text-white cursor-pointer"
                  >
                    {showOpeningDetails ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showOpeningDetails && (
                    <div className="mb-2 rounded-xl bg-white dark:bg-[#1E1C1A] border border-[#DCE2E8] dark:border-white/10 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-display font-bold text-[#1E293B] dark:text-[#E7E5E4]">
                        {summary.openingEco} · {summary.openingName}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handlePlayMarkVoice}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEFAD9] dark:bg-[#58CC02]/20 text-[#3E9100] dark:text-[#89E219] font-display font-extrabold cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isMarkSpeaking ? 'Stop' : 'Hear Mark'}</span>
                        </button>
                        {hasErrors && (
                          <button
                            onClick={jumpToNextMistake}
                            className="px-2.5 py-1 rounded-lg bg-[#FF9600] text-white font-display font-extrabold cursor-pointer"
                          >
                            Review Mistakes →
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Game Rating Row */}
                <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(54px,1fr)_32px_minmax(54px,1fr)] items-center gap-1.5 pt-2 border-t border-[#E5E7EB] dark:border-white/10 shrink-0 min-w-0">
                  <div className="text-sm sm:text-base font-display font-black text-[#1E293B] dark:text-[#F5F5F5] truncate min-w-0">
                    Game Rating
                  </div>

                  <div className="min-w-0 rounded-xl bg-white text-[#262421] border-2 border-[#DCE2E8] dark:border-transparent py-1 px-1.5 text-center font-mono text-base sm:text-lg font-black tabular-nums shadow-xs overflow-hidden truncate">
                    {summary.whiteEstimatedElo}
                  </div>

                  <div />

                  <div className="min-w-0 rounded-xl bg-[#3B3936] text-white border-2 border-[#2C2A28] py-1 px-1.5 text-center font-mono text-base sm:text-lg font-black tabular-nums shadow-xs overflow-hidden truncate">
                    {summary.blackEstimatedElo}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F4F6F8] dark:bg-[#262421] border-2 border-[#DCE2E8] dark:border-[#3A3733] p-5 text-center space-y-3 my-auto">
                {isAnalyzing ? (
                  <>
                    <div className="mx-auto w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#58CC02] shadow-sm">
                      {!avatarFailed ? (
                        <img
                          src={COACH_MARK_AVATAR}
                          alt="Coach Mark"
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-display font-black text-lg text-[#3E9100]">
                          MK
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-display font-black text-[#1E293B] dark:text-white">
                        Coach is studying your game
                      </div>
                      <p className="text-xs font-bold text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                        Coach Mark is studying your game before revealing your report.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 text-center">
                      <div className="rounded-xl bg-white dark:bg-[#1C2B33] border border-[#DCE2E8] dark:border-[#2B3E4A] p-2">
                        <div className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">Moves</div>
                        <div className="font-mono text-xs font-black text-[#1E293B] dark:text-white tabular-nums">
                          {analysisProgress.done}/{analysisProgress.total}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white dark:bg-[#1C2B33] border border-[#DCE2E8] dark:border-[#2B3E4A] p-2">
                        <div className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">Peak Depth</div>
                        <div className="font-mono text-xs font-black text-[#1CB0F6] tabular-nums">
                          {studyInfo?.maxDepthReached ? `d${studyInfo.maxDepthReached}` : '—'}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-[#475569] dark:text-[#CBD5E1]">
                      Run Game Review to view accuracy, move classifications, and estimated game ratings.
                    </p>
                    <button
                      onClick={onRunReview}
                      className="px-5 py-2.5 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] active:border-b-0 active:translate-y-[3px] text-white text-xs font-display font-extrabold transition-all cursor-pointer"
                    >
                      Start Game Review
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tactile Duolingo Playback Transport Bar */}
      <div className="px-3.5 py-2 border-t-2 border-[#E5E5E5] dark:border-[#2B3E4A] bg-[#FAFAFA] dark:bg-[#16232B] shrink-0">
        <div className="grid grid-cols-4 gap-2">
          <button
            onClick={() => onSelectPly(0)}
            disabled={currentPly === 0}
            aria-label="First Move"
            className="flex items-center justify-center py-2 rounded-xl bg-white dark:bg-[#1B2B34] hover:bg-[#F5F5F5] dark:hover:bg-[#233742] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] border-b-4 active:border-b-2 active:translate-y-0.5 disabled:opacity-40 text-[#3C3C3C] dark:text-[#F1F5F9] transition-[background-color,transform,opacity] duration-150 cursor-pointer disabled:cursor-default"
          >
            <ChevronFirst className="w-4 h-4" />
          </button>
          <button
            onClick={() => onSelectPly(Math.max(0, currentPly - 1))}
            disabled={currentPly === 0}
            aria-label="Previous Move"
            className="flex items-center justify-center py-2 rounded-xl bg-white dark:bg-[#1B2B34] hover:bg-[#F5F5F5] dark:hover:bg-[#233742] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] border-b-4 active:border-b-2 active:translate-y-0.5 disabled:opacity-40 text-[#3C3C3C] dark:text-[#F1F5F9] transition-[background-color,transform,opacity] duration-150 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => onSelectPly(Math.min(moves.length, currentPly + 1))}
            disabled={currentPly >= moves.length}
            aria-label="Next Move"
            className="flex items-center justify-center py-2 rounded-xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] active:border-b-0 active:translate-y-[3px] disabled:bg-[#E5E5E5] dark:disabled:bg-[#263843] disabled:border-[#D0D0D0] dark:disabled:border-[#1E2E37] disabled:text-[#999999] dark:disabled:text-[#64748B] text-white transition-[background-color,transform,opacity] duration-150 cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onSelectPly(moves.length)}
            disabled={currentPly >= moves.length}
            aria-label="Last Move"
            className="flex items-center justify-center py-2 rounded-xl bg-white dark:bg-[#1B2B34] hover:bg-[#F5F5F5] dark:hover:bg-[#233742] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] border-b-4 active:border-b-2 active:translate-y-0.5 disabled:opacity-40 text-[#3C3C3C] dark:text-[#F1F5F9] transition-[background-color,transform,opacity] duration-150 cursor-pointer disabled:cursor-default"
          >
            <ChevronLast className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
});
