import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart2,
  Bot,
  CheckCircle2,
  ChevronRight,
  Compass,
  Heart,
  Library,
  Lock,
  Play,
  Puzzle,
  RefreshCw,
  UserCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import { buildRoadmapNode, countClearedSteps } from '../services/endlessRoadmap';
import { AppUserProfile } from '../services/userProfileService';
import { BoardThemeId, TrainToolId, WorkspaceTab } from '../types/chess';
import {
  FALLBACK_TRAINING_OPENINGS,
  TrainingOpeningLesson as LessonData,
  fetchTrainingOpenings,
  loadPassedOpenings,
  savePassedOpenings,
} from '../data/trainingOpenings';
import { OpeningMiniBoard } from './OpeningMiniBoard';
import { TrainingOpeningLesson } from './TrainingOpeningLesson';

export type TrainingSubPage = 'roadmap' | 'openings' | 'games';

const STORAGE_PENDING_LESSON_KEY = 'love_chess_training_pending_lesson';
const STORAGE_CLEARED_PREFIX = 'love_chess_ktk_cleared_v1_';
const STORAGE_HEARTS_PREFIX = 'love_chess_ktk_hearts_v1_';

interface MobileTrainingHubProps {
  subPage: TrainingSubPage;
  connectedUsername: string;
  boardTheme: BoardThemeId;
  userProfile: AppUserProfile | null;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  onChangeSubPage: (sub: TrainingSubPage) => void;
  onNavigateTab: (tab: WorkspaceTab, trainTool?: TrainToolId) => void;
  onOpenRoadmapStep: (stepOrder: number) => void;
  onConnectUsername: (username: string) => void;
  onOpenImportModal: () => void;
}

export const MobileTrainingHub: React.FC<MobileTrainingHubProps> = ({
  subPage,
  connectedUsername,
  boardTheme,
  userProfile,
  onOpenLogin,
  onChangeSubPage,
  onNavigateTab,
  onOpenRoadmapStep,
  onConnectUsername,
  onOpenImportModal,
}) => {
  const [catalog, setCatalog] = useState<LessonData[]>(FALLBACK_TRAINING_OPENINGS);
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState<string | null>(null);
  const [passedIds, setPassedIds] = useState<string[]>([]);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [pendingLessonId, setPendingLessonId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(STORAGE_PENDING_LESSON_KEY);
    } catch {
      return null;
    }
  });
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [filterSlot, setFilterSlot] = useState<'white' | 'vs_e4' | 'vs_d4'>('white');
  const [handleDraft, setHandleDraft] = useState(connectedUsername || '');

  const userKey = (connectedUsername || 'guest').trim().toLowerCase();
  const progressUserId = userProfile?.uid || '';

  // Load updatable openings manifest from /data/training-openings.json
  useEffect(() => {
    let cancelled = false;
    void fetchTrainingOpenings().then(({ openings, updatedAt }) => {
      if (cancelled) return;
      setCatalog(openings);
      setCatalogUpdatedAt(updatedAt);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load passed openings for the signed-in user
  useEffect(() => {
    if (!progressUserId) {
      setPassedIds([]);
      return;
    }
    setPassedIds(loadPassedOpenings(progressUserId));
  }, [progressUserId]);

  const orderedCatalog = useMemo(
    () => [...catalog].sort((a, b) => a.order - b.order),
    [catalog]
  );

  const isLessonUnlocked = useCallback(
    (lessonId: string): boolean => {
      const idx = orderedCatalog.findIndex((item) => item.id === lessonId);
      if (idx <= 0) return true;
      const prev = orderedCatalog[idx - 1];
      return passedIds.includes(prev.id);
    },
    [orderedCatalog, passedIds]
  );

  const getPrevLesson = useCallback(
    (lessonId: string): LessonData | null => {
      const idx = orderedCatalog.findIndex((item) => item.id === lessonId);
      return idx > 0 ? orderedCatalog[idx - 1] : null;
    },
    [orderedCatalog]
  );

  const getNextLesson = useCallback(
    (lessonId: string): LessonData | null => {
      const idx = orderedCatalog.findIndex((item) => item.id === lessonId);
      if (idx < 0 || idx >= orderedCatalog.length - 1) return null;
      return orderedCatalog[idx + 1];
    },
    [orderedCatalog]
  );

  // Resume pending lesson automatically after the user completes login/signup
  useEffect(() => {
    if (!userProfile || !pendingLessonId || orderedCatalog.length === 0) return;
    const exists = orderedCatalog.some((o) => o.id === pendingLessonId);
    if (exists && isLessonUnlocked(pendingLessonId)) {
      setActiveLessonId(pendingLessonId);
    }
    setPendingLessonId(null);
    try {
      sessionStorage.removeItem(STORAGE_PENDING_LESSON_KEY);
    } catch {
      // ignore storage errors
    }
  }, [userProfile, pendingLessonId, orderedCatalog, isLessonUnlocked]);

  const handlePlayOpening = useCallback(
    (lesson: LessonData) => {
      setLockNotice(null);

      // Auth gate triggers ONLY when the user clicks Play on an opening
      if (!userProfile) {
        setPendingLessonId(lesson.id);
        try {
          sessionStorage.setItem(STORAGE_PENDING_LESSON_KEY, lesson.id);
        } catch {
          // ignore storage errors
        }
        onOpenLogin();
        return;
      }

      if (!isLessonUnlocked(lesson.id)) {
        const prev = getPrevLesson(lesson.id);
        setLockNotice(
          prev
            ? `Pass ${prev.title} first to unlock ${lesson.title}.`
            : `Complete the previous opening to unlock ${lesson.title}.`
        );
        return;
      }

      setActiveLessonId(lesson.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [getPrevLesson, isLessonUnlocked, onOpenLogin, userProfile]
  );

  const handlePassLesson = useCallback(
    (lessonId: string) => {
      if (!progressUserId) return;
      setPassedIds((prev) => {
        if (prev.includes(lessonId)) return prev;
        const next = [...prev, lessonId];
        savePassedOpenings(progressUserId, next);
        return next;
      });
    },
    [progressUserId]
  );

  const handleOpenNext = useCallback(
    (nextLessonId: string) => {
      setActiveLessonId(nextLessonId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const activeLesson = useMemo(
    () => (activeLessonId ? orderedCatalog.find((o) => o.id === activeLessonId) ?? null : null),
    [activeLessonId, orderedCatalog]
  );

  const nextToLearn = useMemo(
    () =>
      orderedCatalog.find((o) => !passedIds.includes(o.id) && isLessonUnlocked(o.id)) ||
      orderedCatalog[0],
    [orderedCatalog, passedIds, isLessonUnlocked]
  );

  const remainingCount = useMemo(
    () => orderedCatalog.filter((o) => !passedIds.includes(o.id)).length,
    [orderedCatalog, passedIds]
  );

  const filteredCatalog = useMemo(
    () => orderedCatalog.filter((o) => o.slot === filterSlot),
    [orderedCatalog, filterSlot]
  );

  const { clearedSteps, heartsRemaining, nextSteps } = useMemo(() => {
    let clearedIds: string[] = [];
    let hearts = 4;
    try {
      const rawCleared = localStorage.getItem(`${STORAGE_CLEARED_PREFIX}${userKey}`);
      if (rawCleared) {
        const parsed = JSON.parse(rawCleared);
        if (Array.isArray(parsed)) clearedIds = parsed;
      }
      const rawHearts = localStorage.getItem(`${STORAGE_HEARTS_PREFIX}${userKey}`);
      if (rawHearts !== null) {
        const num = Number(rawHearts);
        if (Number.isFinite(num)) hearts = Math.max(0, Math.min(4, Math.floor(num)));
      }
    } catch {
      // ignore storage errors
    }

    const clearedCount = countClearedSteps(clearedIds);
    const startStep = Math.max(1, clearedCount - 1);
    const nodes = Array.from({ length: 9 }, (_, i) =>
      buildRoadmapNode(startStep + i, {
        studyReport: null,
        currentRating: 1200,
        ratingGoalDelta: 200,
      })
    );
    return {
      clearedSteps: clearedCount,
      heartsRemaining: hearts,
      nextSteps: nodes,
    };
  }, [userKey]);

  // If a lesson is open and the user is signed in, show the dedicated Watch → Redo & Pass trainer
  if (subPage === 'openings' && activeLesson && userProfile) {
    return (
      <div className="min-h-screen bg-[#F3EFE6] dark:bg-[#16191D] text-[#1A1D19] dark:text-[#F1F5F9]">
        <TrainingOpeningLesson
          lesson={activeLesson}
          nextLesson={getNextLesson(activeLesson.id)}
          alreadyPassed={passedIds.includes(activeLesson.id)}
          boardTheme={boardTheme}
          onBack={() => setActiveLessonId(null)}
          onPass={handlePassLesson}
          onOpenNext={handleOpenNext}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3EFE6] dark:bg-[#16191D] text-[#1A1D19] dark:text-[#F1F5F9] pb-28 md:pb-16">
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 pt-4 sm:pt-7 space-y-5">
        {/* Recessed Clay Segmented Navigation Tray */}
        <div
          role="tablist"
          aria-label="Training sections"
          className="grid grid-cols-3 gap-1.5 p-1.5 rounded-[22px] bg-[#E8E3D7] dark:bg-[#1E2228] border border-[#DBD5C7] dark:border-[#2C313A] shadow-[inset_0_2px_4px_rgba(26,29,25,0.06)]"
        >
          {(
            [
              { id: 'roadmap', label: 'Roadmap' },
              { id: 'openings', label: 'Openings' },
              { id: 'games', label: 'My games' },
            ] as const
          ).map((tab) => {
            const active = subPage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveLessonId(null);
                  if (tab.id === 'roadmap') {
                    onNavigateTab('progress');
                    return;
                  }
                  onChangeSubPage(tab.id);
                }}
                className={`min-h-[44px] px-3 rounded-[16px] text-sm font-display font-extrabold transition-[transform,background-color,color] duration-150 cursor-pointer whitespace-nowrap active:translate-y-[1px] ${
                  active
                    ? 'bg-[#FAF8F2] dark:bg-[#2A2F37] text-[#1A1D19] dark:text-white border border-white/95 dark:border-[#3A404B] border-b-[3px] border-b-[#D5D0C3] dark:border-b-[#13151A] shadow-[0_4px_10px_-4px_rgba(24,42,78,0.14)]'
                    : 'text-[#5A6058] dark:text-[#94A3B8] hover:text-[#1A1D19] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* SUB-PAGE 1: TRAINING HUB OPENINGS (Watch → Redo & Pass Progression) */}
        {subPage === 'openings' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h1 className="text-[32px] font-display font-extrabold tracking-tight text-[#1A1D19] dark:text-white leading-none">
                  Openings
                </h1>
                <p className="text-xs sm:text-sm font-medium text-[#666B63] dark:text-[#94A3B8]">
                  Watch the full gameplay, redo every move, and pass to unlock the next opening
                  {catalogUpdatedAt ? ` · Updated ${catalogUpdatedAt}` : ''}.
                </p>
              </div>

              {nextToLearn && (
                <button
                  type="button"
                  onClick={() => handlePlayOpening(nextToLearn)}
                  className="min-h-[44px] px-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[4px] border-b-[#D8D4C7] dark:border-b-[#121417] text-sm font-display font-extrabold text-[#1A1D19] dark:text-white inline-flex items-center gap-2.5 shadow-[0_8px_18px_-10px_rgba(24,42,78,0.18)] hover:bg-white dark:hover:bg-[#2A2E35] active:translate-y-[2px] transition-[transform,background-color] duration-150 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#2D5A3D] dark:text-[#86EFAC]" />
                  <span>Continue</span>
                  <span className="w-6 h-6 rounded-full bg-[#58CC02] border-b-[2px] border-[#419900] text-white text-xs font-mono font-bold inline-flex items-center justify-center tabular-nums">
                    {remainingCount}
                  </span>
                </button>
              )}
            </div>

            {lockNotice && (
              <div
                role="status"
                className="rounded-[22px] bg-[#FFF8EB] dark:bg-[#2A2218] border border-[#FDE2B8] dark:border-[#5C4321] border-b-[4px] border-b-[#ECC891] dark:border-b-[#1D160D] px-4 py-3 text-xs sm:text-sm font-semibold text-[#9A3412] dark:text-[#FDBA74] flex items-center justify-between gap-2 shadow-xs"
              >
                <span>{lockNotice}</span>
                <button
                  type="button"
                  onClick={() => setLockNotice(null)}
                  className="text-xs font-bold underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-display font-bold tracking-wider uppercase text-[#666B63] dark:text-[#94A3B8]">
                  Opening Mastery Track
                </span>
                <span className="text-xs font-mono font-bold tabular-nums text-[#2D5A3D] dark:text-[#86EFAC]">
                  {passedIds.length} / {orderedCatalog.length} passed
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5">
                {orderedCatalog.map((item) => {
                  const isPassed = passedIds.includes(item.id);
                  const unlocked = isLessonUnlocked(item.id);
                  const prev = getPrevLesson(item.id);

                  return (
                    <article
                      key={item.id}
                      className={`rounded-[26px] p-3.5 sm:p-4 flex items-center gap-3.5 sm:gap-4 transition-[transform,opacity] duration-150 ${
                        isPassed
                          ? 'bg-[#FAFDF8] dark:bg-[#1E2722] border border-white/95 dark:border-[#2E4D3B] border-b-[5px] border-b-[#C7DEC9] dark:border-b-[#111914] shadow-[0_10px_22px_-12px_rgba(45,90,61,0.2)]'
                          : unlocked
                            ? 'bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] shadow-[0_10px_24px_-12px_rgba(24,42,78,0.18)]'
                            : 'bg-[#F0ECE2]/85 dark:bg-[#1C1F24] border border-[#E6E2D7] dark:border-[#2A2E35] border-b-[4px] border-b-[#D5D0C3] dark:border-b-[#111316] opacity-75'
                      }`}
                    >
                      <OpeningMiniBoard
                        fen={item.fen}
                        flipped={item.flipped}
                        highlightSquares={item.highlightSquares}
                        className="w-[78px] h-[78px] sm:w-[86px] sm:h-[86px]"
                      />

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#666B63] dark:text-[#94A3B8]">
                          <span className="font-mono font-bold text-[#1A1D19] dark:text-white">
                            #{item.order}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.slotLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{item.eco}</span>
                          {isPassed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-bold text-[#2D5A3D] dark:text-[#86EFAC]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Passed
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="text-[17px] sm:text-lg font-display font-extrabold text-[#1A1D19] dark:text-white leading-snug truncate">
                          {item.title}
                        </h2>

                        <p className="text-xs font-medium text-[#666B63] dark:text-[#94A3B8] truncate">
                          {unlocked
                            ? `${item.moves.length} plies · Watch demo then redo all moves`
                            : `Pass ${prev?.title || 'previous opening'} first to unlock`}
                        </p>

                        <div className="h-2.5 w-full rounded-full bg-[#E5E0D4] dark:bg-[#16181C] border border-[#D9D4C6]/70 dark:border-[#2C313A] overflow-hidden p-[1px]">
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${
                              isPassed
                                ? 'bg-[#58CC02]'
                                : unlocked
                                  ? 'bg-[#2D5A3D]/60 dark:bg-[#58CC02]/55'
                                  : 'bg-transparent'
                            }`}
                            style={{ width: isPassed ? '100%' : unlocked ? '20%' : '0%' }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-col items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePlayOpening(item)}
                          aria-label={
                            unlocked
                              ? `Play ${item.title} opening lesson`
                              : `${item.title} locked`
                          }
                          className={`w-[50px] h-[50px] rounded-2xl flex items-center justify-center transition-[transform,background-color] duration-150 cursor-pointer active:translate-y-[2px] ${
                            unlocked
                              ? isPassed
                                ? 'bg-[#2D5A3D] hover:bg-[#234830] border-b-[4px] border-[#1A3825] text-white shadow-[0_8px_16px_-6px_rgba(45,90,61,0.45)]'
                                : 'bg-[#58CC02] hover:bg-[#4FB802] border-b-[4px] border-[#419900] text-white shadow-[0_8px_16px_-6px_rgba(65,153,0,0.45)]'
                              : 'bg-[#E5E0D3] dark:bg-[#262A31] border-b-[4px] border-[#CFCAC0] dark:border-[#14171B] text-[#7A7E76] dark:text-[#94A3B8]'
                          }`}
                        >
                          {unlocked ? (
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                        </button>
                        <span className="text-[11px] font-display font-bold text-[#5A6058] dark:text-[#94A3B8]">
                          {isPassed ? 'Replay' : unlocked ? 'Play' : 'Locked'}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Secondary Slot Filter Recessed Clay Tray */}
            <div
              role="tablist"
              aria-label="Opening repertoire filter"
              className="grid grid-cols-3 gap-1.5 p-1.5 rounded-[20px] bg-[#E8E3D7] dark:bg-[#1E2228] border border-[#DBD5C7] dark:border-[#2C313A] shadow-[inset_0_2px_4px_rgba(26,29,25,0.06)]"
            >
              {(
                [
                  { id: 'white', label: 'White' },
                  { id: 'vs_e4', label: 'vs 1.e4' },
                  { id: 'vs_d4', label: 'vs 1.d4' },
                ] as const
              ).map((seg) => {
                const active = filterSlot === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilterSlot(seg.id)}
                    className={`min-h-[42px] rounded-[15px] text-sm font-display font-extrabold transition-[transform,background-color,color] duration-150 cursor-pointer active:translate-y-[1px] ${
                      active
                        ? 'bg-[#FAF8F2] dark:bg-[#2A2F37] text-[#1A1D19] dark:text-white border border-white/95 dark:border-[#3A404B] border-b-[3px] border-b-[#D5D0C3] dark:border-b-[#13151A]'
                        : 'text-[#5A6058] dark:text-[#94A3B8]'
                    }`}
                  >
                    {seg.label}
                  </button>
                );
              })}
            </div>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-display font-bold tracking-wider uppercase text-[#666B63] dark:text-[#94A3B8]">
                  Browse By Repertoire
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('openings', 'openings')}
                  className="text-xs font-bold text-[#2D5A3D] dark:text-[#86EFAC] underline underline-offset-2 cursor-pointer"
                >
                  Open Study Openings Guide
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
                {filteredCatalog.map((item) => {
                  const unlocked = isLessonUnlocked(item.id);
                  return (
                    <button
                      key={`rec-${item.id}`}
                      type="button"
                      onClick={() => handlePlayOpening(item)}
                      className="w-full min-w-0 rounded-[22px] sm:rounded-[24px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] p-2.5 sm:p-3 text-left shadow-[0_10px_22px_-12px_rgba(24,42,78,0.16)] hover:-translate-y-[2px] active:translate-y-[1px] transition-transform duration-150 cursor-pointer flex flex-col gap-2"
                    >
                      <OpeningMiniBoard
                        fen={item.fen}
                        flipped={item.flipped}
                        highlightSquares={item.highlightSquares}
                        className="w-full aspect-square h-auto"
                      />
                      <div className="space-y-1 px-0.5 min-w-0">
                        <div className="flex items-start justify-between gap-1">
                          <div className="text-[13px] sm:text-sm font-display font-extrabold text-[#1A1D19] dark:text-white leading-tight line-clamp-2">
                            {item.title}
                          </div>
                          {!unlocked && <Lock className="w-3.5 h-3.5 text-[#7D847B] shrink-0 mt-0.5" />}
                        </div>
                        <div className="text-[11px] font-medium text-[#666B63] dark:text-[#94A3B8] line-clamp-2 leading-snug">
                          {item.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* SUB-PAGE 2: ROADMAP */}
        {subPage === 'roadmap' && (
          <div className="space-y-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h1 className="text-[32px] font-display font-extrabold tracking-tight text-[#1A1D19] dark:text-white leading-tight">
                  Roadmap
                </h1>
                <p className="text-sm text-[#5A6058] dark:text-[#94A3B8]">
                  Tap any step to open its full lesson page and interactive board.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('progress')}
                className="min-h-[42px] px-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[4px] border-b-[#D8D4C7] dark:border-b-[#121417] text-xs font-display font-extrabold text-[#2D5A3D] dark:text-[#86EFAC] whitespace-nowrap cursor-pointer active:translate-y-[2px] transition-transform"
              >
                Full Path View
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[24px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] p-4 shadow-xs">
                <div className="text-xs font-semibold text-[#666B63] dark:text-[#94A3B8]">
                  Steps Cleared
                </div>
                <div className="mt-1 text-2xl font-display font-extrabold tabular-nums text-[#1A1D19] dark:text-white">
                  {clearedSteps} <span className="text-sm font-semibold text-[#666B63]">/ ∞</span>
                </div>
              </div>
              <div className="rounded-[24px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] p-4 shadow-xs">
                <div className="text-xs font-semibold text-[#666B63] dark:text-[#94A3B8]">
                  Lifelines Left
                </div>
                <div className="mt-1 text-2xl font-display font-extrabold tabular-nums text-[#B42318] dark:text-[#FDA29B] inline-flex items-center gap-1.5">
                  <Heart className={`w-5 h-5 ${heartsRemaining > 0 ? 'fill-current' : 'opacity-40'}`} />
                  <span>{heartsRemaining}/4</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {nextSteps.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onOpenRoadmapStep(node.stepOrder)}
                  className="w-full rounded-[26px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] p-3.5 sm:p-4 text-left flex items-center gap-3.5 shadow-[0_10px_22px_-12px_rgba(24,42,78,0.16)] hover:-translate-y-[1px] active:translate-y-[1px] transition-transform duration-150 cursor-pointer"
                >
                  <OpeningMiniBoard
                    fen={node.fen}
                    flipped={node.playerColor === 'b'}
                    className="w-[70px] h-[70px]"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="text-xs font-medium text-[#666B63] dark:text-[#94A3B8]">
                      Step {node.stepOrder} · Unit {node.unit}
                    </div>
                    <div className="text-base font-display font-extrabold text-[#1A1D19] dark:text-white leading-snug truncate">
                      {node.title}
                    </div>
                    <div className="text-xs font-semibold text-[#2D5A3D] dark:text-[#86EFAC] tabular-nums">
                      {node.playerColor === 'w' ? 'White to move' : 'Black to move'} · +{node.ratingDelta} Elo
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-[#E5EDE7] dark:bg-[#223B2B] border-b-[3px] border-[#C5DBC9] dark:border-[#132219] text-[#2D5A3D] dark:text-[#86EFAC] flex items-center justify-center shrink-0">
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SUB-PAGE 3: MY GAMES & ALL PAGES DIRECTORY */}
        {subPage === 'games' && (
          <div className="space-y-5">
            <h1 className="text-[32px] font-display font-extrabold tracking-tight text-[#1A1D19] dark:text-white leading-tight">
              My games
            </h1>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (handleDraft.trim()) {
                  onConnectUsername(handleDraft.trim());
                  onNavigateTab('profile');
                }
              }}
              className="rounded-[26px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] p-4 space-y-3 shadow-xs"
            >
              <div className="text-sm font-display font-extrabold text-[#1A1D19] dark:text-white">
                Sync Chess.com Games
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={handleDraft}
                  onChange={(e) => setHandleDraft(e.target.value)}
                  placeholder="Enter Chess.com username…"
                  className="flex-1 min-h-[44px] px-4 rounded-2xl bg-white dark:bg-[#191C21] border border-[#DDD8CB] dark:border-[#34383F] text-sm text-[#1A1D19] dark:text-white focus:outline-none focus:border-[#2D5A3D]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-b-[4px] border-[#419900] text-white text-sm font-display font-extrabold cursor-pointer whitespace-nowrap active:translate-y-[2px] transition-transform"
                >
                  Open Games
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenImportModal}
                className="text-xs font-bold text-[#2D5A3D] dark:text-[#86EFAC] underline underline-offset-2 cursor-pointer"
              >
                Or paste / upload a PGN file
              </button>
            </form>

            <section className="space-y-3">
              <div className="text-xs font-display font-bold tracking-wider uppercase text-[#666B63] dark:text-[#94A3B8]">
                All Pages
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    { id: 'review' as WorkspaceTab, label: 'Game Review', desc: 'Move-by-move accuracy & coach analysis', icon: BarChart2 },
                    { id: 'puzzles' as WorkspaceTab, label: 'Puzzle Vault', desc: 'Sharpen tactics daily', icon: Puzzle },
                    { id: 'rush' as WorkspaceTab, label: 'Blunder Rush', desc: 'Fast pattern recognition drills', icon: Zap },
                    { id: 'openings' as WorkspaceTab, label: 'Study Openings', desc: 'Separate free-browse theory guide', icon: Compass },
                    { id: 'books' as WorkspaceTab, label: 'Chess Books', desc: 'Classic study shelf & reader', icon: Library },
                    { id: 'play-bots' as WorkspaceTab, label: 'Play Bots', desc: 'Practice against engine levels', icon: Bot },
                    { id: 'clonebot' as WorkspaceTab, label: 'YourClonebot', desc: 'Play your own chess style', icon: UserCheck },
                    { id: 'fide' as WorkspaceTab, label: 'FIDE Profile', desc: 'Classical rating & tournament data', icon: Award },
                    { id: 'tools' as WorkspaceTab, label: 'More Tools', desc: 'FEN editor, calculators & drills', icon: Wrench },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateTab(item.id)}
                      className="rounded-[24px] bg-[#FAF8F2] dark:bg-[#22252A] border border-white/95 dark:border-[#34383F] border-b-[5px] border-b-[#DCD8CC] dark:border-b-[#121417] p-4 flex items-center gap-3.5 text-left hover:-translate-y-[1px] active:translate-y-[1px] transition-transform duration-150 cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-[#E5EDE7] dark:bg-[#223B2B] border-b-[3px] border-[#C6DBC9] dark:border-[#132219] text-[#2D5A3D] dark:text-[#86EFAC] flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-display font-extrabold text-[#1A1D19] dark:text-white">
                          {item.label}
                        </div>
                        <div className="text-xs text-[#666B63] dark:text-[#94A3B8] truncate">
                          {item.desc}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#8C9389] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
