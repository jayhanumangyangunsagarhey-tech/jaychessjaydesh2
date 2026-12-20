import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Flame,
  Gem,
  Heart,
  Infinity as InfinityIcon,
  Lightbulb,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { fetchChessComPlayer } from '../services/chessComApi';
import {
  GamePhase,
  PlayerStudyReport,
  studyChessComPlayerProfile,
} from '../services/playerStudy';
import {
  buildRoadmapNode,
  countClearedSteps,
  extractHighestClearedStep,
  getDifficultyProfile,
  normalizeClearedIds,
  RoadmapNode,
} from '../services/endlessRoadmap';
import { stockfishEngine } from '../engine/stockfishService';
import { BoardThemeId, EngineEvaluation } from '../types/chess';
import { playChessSound } from '../utils/sound';
import { CoachMarkMascot, playCoachScheduleSound } from './CoachMarkMascot';
import { BoardArrow, ChessBoard } from './ChessBoard';
import { RoadmapDrillFrame, RoadmapStepPage } from './RoadmapStepPage';

interface ProgressTrainingViewProps {
  connectedUsername: string;
  boardTheme?: BoardThemeId;
  xpGems?: number;
  lessonStreak?: number;
  initialStepOrder?: number | null;
  onStepUrlChange?: (stepOrder: number | null) => void;
  onConnectUsername: (username: string) => void;
  onXpEarned?: (amount: number) => void;
  onAskLoveChessAi?: (question: string, fen?: string) => void;
}

type TrainTab = 'roadmap' | 'puzzles' | 'openings' | 'proof';

interface OpeningCourse {
  id: string;
  name: string;
  eco: string;
  side: 'w' | 'b';
  summary: string;
  plan: string;
  pgnMoves: string[]; // full SAN sequence from startpos
}

const STORAGE_PROOFS_KEY = 'love_chess_ktk_proofs_v2';
const STORAGE_HEARTS_KEY = 'love_chess_ktk_hearts_v1';
const MAX_LIFELINES = 4;

const DEFAULT_OPENING_COURSES: OpeningCourse[] = [
  {
    id: 'course-italian-gp',
    name: 'Italian Game: Giuoco Pianissimo',
    eco: 'C54',
    side: 'w',
    summary: 'Calm, controlled development keeping strong central tension.',
    plan: 'Develop Nf3 and Bc4, then shield e4 quietly with d3 and prepare c3 + Nbd2.',
    pgnMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6', 'c3'],
  },
  {
    id: 'course-caro-classical',
    name: 'Caro-Kann Defense: Classical',
    eco: 'B18',
    side: 'b',
    summary: 'Rock-solid structure that eliminates early f7 tactical slips.',
    plan: 'Challenge White’s center with ...d5, recapture cleanly, and bring ...Bf5 outside the pawn chain.',
    pgnMoves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
  },
  {
    id: 'course-slav-solid',
    name: 'Slav Defense: Solid Triangle',
    eco: 'D15',
    side: 'b',
    summary: 'Reliable answer to 1. d4 without locking in your c8 Bishop.',
    plan: 'Support d5 with ...c6, bring out ...Nf6, and keep smooth central piece harmony.',
    pgnMoves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4'],
  },
];

const CONFETTI_PARTICLES = [
  { tx: '-54px', ty: '-44px', rot: '-140deg', color: '#58CC02' },
  { tx: '-26px', ty: '-62px', rot: '120deg', color: '#FFC800' },
  { tx: '22px', ty: '-66px', rot: '-90deg', color: '#1CB0F6' },
  { tx: '58px', ty: '-40px', rot: '150deg', color: '#FF4B4B' },
  { tx: '-48px', ty: '-14px', rot: '95deg', color: '#CE82FF' },
  { tx: '48px', ty: '-12px', rot: '-115deg', color: '#FFC800' },
];

function readClearedNodes(username: string): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROOFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, string[]>;
    const list = parsed[username.trim().toLowerCase() || 'guest'];
    return Array.isArray(list) ? normalizeClearedIds(list) : [];
  } catch {
    return [];
  }
}

function writeClearedNodes(username: string, ids: string[]): void {
  try {
    const raw = localStorage.getItem(STORAGE_PROOFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    parsed[username.trim().toLowerCase() || 'guest'] = normalizeClearedIds(ids);
    localStorage.setItem(STORAGE_PROOFS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

function readHearts(username: string): number {
  try {
    const raw = localStorage.getItem(STORAGE_HEARTS_KEY);
    if (!raw) return MAX_LIFELINES;
    const parsed = JSON.parse(raw) as Record<string, number>;
    const val = parsed[username.trim().toLowerCase() || 'guest'];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.max(0, Math.min(MAX_LIFELINES, Math.floor(val)));
    }
    return MAX_LIFELINES;
  } catch {
    return MAX_LIFELINES;
  }
}

function writeHearts(username: string, hearts: number): void {
  try {
    const raw = localStorage.getItem(STORAGE_HEARTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    parsed[username.trim().toLowerCase() || 'guest'] = Math.max(
      0,
      Math.min(MAX_LIFELINES, Math.floor(hearts))
    );
    localStorage.setItem(STORAGE_HEARTS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

function extractOpeningSanList(pgn: string | undefined, fallbackMoves: string[]): string[] {
  if (!pgn) return fallbackMoves;
  try {
    const c = new Chess();
    c.loadPgn(pgn);
    const sans = c.history();
    return sans.length >= 4 ? sans.slice(0, 8) : fallbackMoves;
  } catch {
    return fallbackMoves;
  }
}

function formatEvalText(ev: EngineEvaluation): string {
  if (ev.mate !== null) {
    return ev.mate > 0 ? `#${ev.mate}` : `-#${Math.abs(ev.mate)}`;
  }
  const pawns = ev.cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export const ProgressTrainingView: React.FC<ProgressTrainingViewProps> = ({
  connectedUsername,
  boardTheme = 'emerald',
  xpGems = 120,
  lessonStreak = 5,
  initialStepOrder = null,
  onStepUrlChange,
  onConnectUsername,
  onXpEarned,
  onAskLoveChessAi,
}) => {
  const [activeMode, setActiveMode] = useState<TrainTab>('roadmap');
  const [openStepPage, setOpenStepPage] = useState<boolean>(() => Boolean(initialStepOrder && initialStepOrder >= 1));
  const parsedConnectedHandle = (() => {
    const raw = (connectedUsername || '').trim();
    const isLichess = raw.toLowerCase().startsWith('lichess:');
    return {
      isLichess,
      handle: isLichess ? raw.slice(8).trim() : raw,
    };
  })();
  const initialRoadmapUser = parsedConnectedHandle.handle || 'Hikaru';

  const [usernameInput, setUsernameInput] = useState(initialRoadmapUser);
  const [activeUser, setActiveUser] = useState(initialRoadmapUser);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [studyReport, setStudyReport] = useState<PlayerStudyReport | null>(null);
  const [clearedIds, setClearedIds] = useState<string[]>(() =>
    readClearedNodes(initialRoadmapUser)
  );

  // Duolingo Lifelines (permanent — cannot be refilled), Confetti & Floating XP Feedback
  const [hearts, setHearts] = useState<number>(() => readHearts(initialRoadmapUser));
  const [loadedUnitCount, setLoadedUnitCount] = useState<number>(() => {
    const initialCleared = readClearedNodes(initialRoadmapUser);
    return Math.max(2, Math.ceil((extractHighestClearedStep(initialCleared) + 2) / 3));
  });
  const [xpToast, setXpToast] = useState<{ id: number; amount: number } | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  const loseOneLife = useCallback(() => {
    setHearts((prev) => {
      const next = Math.max(0, prev - 1);
      writeHearts(activeUser, next);
      return next;
    });
  }, [activeUser]);

  // Drill & Puzzle Board State
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [drillFen, setDrillFen] = useState<string>(new Chess().fen());
  const [baseFen, setBaseFen] = useState<string>(new Chess().fen());
  const [baseEvalCp, setBaseEvalCp] = useState<number>(0);
  const [baseBestMoveUci, setBaseBestMoveUci] = useState<string>('');
  const [currentEval, setCurrentEval] = useState<EngineEvaluation | null>(null);
  const [gradingMove, setGradingMove] = useState(false);
  const [showBestArrow, setShowBestArrow] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [drillFrames, setDrillFrames] = useState<RoadmapDrillFrame[]>(() => [
    { fen: new Chess().fen(), lastMove: null, san: '' },
  ]);
  const [drillViewIdx, setDrillViewIdx] = useState<number | null>(null);
  const [drillFeedback, setDrillFeedback] = useState<{
    status: 'ready' | 'pass' | 'warn';
    title: string;
    message: string;
  }>({
    status: 'ready',
    title: 'Your Turn',
    message: 'Play an accurate move on the board to fix this leak.',
  });

  // KingTakesKing Opening Memory Trainer State
  const [selectedCourseId, setSelectedCourseId] = useState<string>('course-0');
  const [coursePly, setCoursePly] = useState<number>(0);
  const [openingFen, setOpeningFen] = useState<string>(new Chess().fen());
  const [openingLastMove, setOpeningLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [openingViewPly, setOpeningViewPly] = useState<number | null>(null);
  const [openingShowHint, setOpeningShowHint] = useState(false);
  const [openingFeedback, setOpeningFeedback] = useState<{
    status: 'ready' | 'good' | 'wrong' | 'complete';
    message: string;
  }>({
    status: 'ready',
    message: 'Play your opening repertoire moves from memory!',
  });

  const lastLoadedUserRef = useRef<string>('');
  const openingReplyTimerRef = useRef<number | null>(null);

  const triggerCelebration = useCallback(
    (amount: number) => {
      onXpEarned?.(amount);
      setXpToast({ id: Date.now(), amount });
      setCelebrating(true);
      playCoachScheduleSound('chime', false);
      window.setTimeout(() => setCelebrating(false), 1600);
      window.setTimeout(() => {
        setXpToast((curr) => (curr && Date.now() - curr.id >= 1400 ? null : curr));
      }, 1600);
    },
    [onXpEarned]
  );

  const loadProgressReport = useCallback(
    async (handle: string, force = false) => {
      const clean = handle.trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!force && lastLoadedUserRef.current === lower) return;
      lastLoadedUserRef.current = lower;
      setLoading(true);
      setErrorMsg(null);
      try {
        const { profile } = await fetchChessComPlayer(clean);
        const report = await studyChessComPlayerProfile(profile.username, {
          maxGames: 60,
          playerMeta: {
            title: profile.title,
            name: profile.name,
            avatar: profile.avatar,
          },
        });
        lastLoadedUserRef.current = profile.username.toLowerCase();
        const nextCleared = readClearedNodes(profile.username);
        setStudyReport(report);
        setActiveUser(profile.username);
        setUsernameInput(profile.username);
        setClearedIds(nextCleared);
        setHearts(readHearts(profile.username));
        setLoadedUnitCount(
          Math.max(2, Math.ceil((extractHighestClearedStep(nextCleared) + 2) / 3))
        );
        if (profile.username.toLowerCase() !== connectedUsername.trim().toLowerCase()) {
          onConnectUsername(profile.username);
        }
      } catch (err) {
        lastLoadedUserRef.current = '';
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not load Chess.com games for this handle.'
        );
      } finally {
        setLoading(false);
      }
    },
    [connectedUsername, onConnectUsername]
  );

  useEffect(() => {
    const raw = (connectedUsername || '').trim();
    const isLichess = raw.toLowerCase().startsWith('lichess:');
    const clean = isLichess ? raw.slice(8).trim() : raw;
    const target = clean || 'Hikaru';
    setUsernameInput(target);
    setActiveUser(target);
    const nextCleared = readClearedNodes(target);
    setClearedIds(nextCleared);
    setHearts(readHearts(target));
    if (isLichess) {
      setErrorMsg(
        `Linked Lichess profile @${target}. Roadmap game sync reads Chess.com archives — enter your Chess.com username above to pull games.`
      );
      return;
    }
    void loadProgressReport(target);
  }, [connectedUsername, loadProgressReport]);

  useEffect(() => {
    return () => {
      if (openingReplyTimerRef.current) {
        window.clearTimeout(openingReplyTimerRef.current);
      }
    };
  }, []);

  // Calculate current baseline rating and dynamic roadmap goals per user requirements:
  // "if below 2000 +200 ratings goal, if above 2000 +100 ratings goal, if above 2700 +50 rating goals"
  const currentRating = useMemo(() => {
    const series = studyReport?.ratingSeries;
    const recent =
      series?.rapid?.[series.rapid.length - 1] ??
      series?.blitz?.[series.blitz.length - 1] ??
      series?.bullet?.[series.bullet.length - 1] ??
      series?.daily?.[series.daily.length - 1];
    if (typeof recent === 'number' && recent > 100) return Math.round(recent);
    if (activeUser.toLowerCase() === 'hikaru') return 2820;
    return 1200;
  }, [studyReport, activeUser]);

  const ratingGoalDelta = useMemo(() => {
    if (currentRating > 2700) return 50;
    if (currentRating >= 2000) return 100;
    return 200;
  }, [currentRating]);

  const targetRating = currentRating + ratingGoalDelta;

  // Ensure the roadmap always stays ahead of the player's highest cleared checkpoint
  const highestClearedStep = useMemo(() => extractHighestClearedStep(clearedIds), [clearedIds]);
  const clearedStepCount = useMemo(() => countClearedSteps(clearedIds), [clearedIds]);

  useEffect(() => {
    const neededUnits = Math.max(2, Math.ceil((highestClearedStep + 2) / 3));
    setLoadedUnitCount((curr) => (curr < neededUnits ? neededUnits : curr));
  }, [highestClearedStep]);

  // Build unlimited progressive stepping-stone nodes (3 per unit, escalating forever)
  const roadmapNodes: RoadmapNode[] = useMemo(() => {
    const totalSteps = Math.max(6, loadedUnitCount * 3);
    const ctx = { studyReport, currentRating, ratingGoalDelta };
    const nodes: RoadmapNode[] = [];
    for (let step = 1; step <= totalSteps; step++) {
      nodes.push(buildRoadmapNode(step, ctx));
    }
    return nodes;
  }, [loadedUnitCount, studyReport, currentRating, ratingGoalDelta]);

  const unitGroups = useMemo(() => {
    const groups: { unit: number; nodes: RoadmapNode[]; doneCount: number }[] = [];
    for (let u = 1; u <= loadedUnitCount; u++) {
      const nodes = roadmapNodes.filter((n) => n.unit === u);
      const doneCount = nodes.filter((n) => clearedIds.includes(n.id)).length;
      groups.push({ unit: u, nodes, doneCount });
    }
    return groups;
  }, [loadedUnitCount, roadmapNodes, clearedIds]);

  const openingCourses: OpeningCourse[] = useMemo(() => {
    if (studyReport?.recommendedOpenings?.length) {
      return studyReport.recommendedOpenings.slice(0, 3).map((rec, idx) => {
        const fb = DEFAULT_OPENING_COURSES[idx] || DEFAULT_OPENING_COURSES[0];
        return {
          id: `course-${idx}`,
          name: rec.name,
          eco: rec.eco,
          side: rec.side === 'Black' ? 'b' : 'w',
          summary: rec.reason,
          plan: rec.keyIdea,
          pgnMoves: extractOpeningSanList(rec.samplePgn, fb.pgnMoves),
        };
      });
    }
    return DEFAULT_OPENING_COURSES;
  }, [studyReport]);

  const activeNode = useMemo(
    () => roadmapNodes.find((n) => n.id === selectedNodeId) || roadmapNodes[0],
    [roadmapNodes, selectedNodeId]
  );

  const activeCourse = useMemo(
    () => openingCourses.find((c) => c.id === selectedCourseId) || openingCourses[0],
    [openingCourses, selectedCourseId]
  );

  const initDrillBoard = useCallback(async (node: RoadmapNode) => {
    setSelectedNodeId(node.id);
    setBaseFen(node.fen);
    setDrillFen(node.fen);
    setLastMove(null);
    setDrillFrames([{ fen: node.fen, lastMove: null, san: '' }]);
    setDrillViewIdx(null);
    setShowBestArrow(false);
    setDrillFeedback({
      status: 'ready',
      title: `Step ${node.stepOrder}: ${node.title}`,
      message: 'Find the strongest move in this position.',
    });
    try {
      const ev = await stockfishEngine.analyzePosition(node.fen, {
        depth: node.difficulty.searchDepth,
        multiPv: 1,
      });
      setCurrentEval(ev);
      setBaseEvalCp(ev.cp);
      setBaseBestMoveUci(ev.bestMoveUci || '');
    } catch {
      setCurrentEval(null);
      setBaseEvalCp(0);
      setBaseBestMoveUci('');
    }
  }, []);

  const openStep = useCallback(
    (node: RoadmapNode) => {
      playCoachScheduleSound('tap', false);
      void initDrillBoard(node);
      setOpenStepPage(true);
      onStepUrlChange?.(node.stepOrder);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [initDrillBoard, onStepUrlChange]
  );

  const closeStepPage = useCallback(() => {
    setOpenStepPage(false);
    onStepUrlChange?.(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [onStepUrlChange]);

  const appliedInitialStepRef = useRef<number | null>(null);
  useEffect(() => {
    if (!initialStepOrder || initialStepOrder < 1) {
      if (appliedInitialStepRef.current !== null) {
        appliedInitialStepRef.current = null;
        setOpenStepPage(false);
      }
      return;
    }
    if (appliedInitialStepRef.current === initialStepOrder) return;
    appliedInitialStepRef.current = initialStepOrder;
    const neededUnits = Math.ceil(initialStepOrder / 3);
    if (neededUnits > loadedUnitCount) setLoadedUnitCount(neededUnits);
    const existing = roadmapNodes.find((n) => n.stepOrder === initialStepOrder);
    const targetNode =
      existing ||
      buildRoadmapNode(initialStepOrder, { studyReport, currentRating, ratingGoalDelta });
    void initDrillBoard(targetNode);
    setOpenStepPage(true);
  }, [initialStepOrder, loadedUnitCount, roadmapNodes, studyReport, currentRating, ratingGoalDelta, initDrillBoard]);

  const lastInitUserRef = useRef<string>('');
  useEffect(() => {
    if (!roadmapNodes.length || (initialStepOrder && initialStepOrder >= 1)) return;
    const isNewUser = lastInitUserRef.current !== activeUser.toLowerCase();
    const exists = roadmapNodes.some((n) => n.id === selectedNodeId);
    if (isNewUser || !selectedNodeId || !exists) {
      lastInitUserRef.current = activeUser.toLowerCase();
      const firstOpen = roadmapNodes.find((n) => !clearedIds.includes(n.id)) || roadmapNodes[0];
      void initDrillBoard(firstOpen);
    }
  }, [activeUser, roadmapNodes, selectedNodeId, clearedIds, initDrillBoard, initialStepOrder]);

  // Initialize / Reset Opening Memory Course
  const resetOpeningCourse = useCallback((course: OpeningCourse) => {
    if (openingReplyTimerRef.current) {
      window.clearTimeout(openingReplyTimerRef.current);
      openingReplyTimerRef.current = null;
    }
    setSelectedCourseId(course.id);
    const start = new Chess();
    let startPly = 0;
    if (course.side === 'b' && course.pgnMoves.length > 0) {
      const m = start.move(course.pgnMoves[0]);
      if (m) {
        startPly = 1;
        setOpeningLastMove({ from: m.from, to: m.to });
      }
    } else {
      setOpeningLastMove(null);
    }
    setCoursePly(startPly);
    setOpeningFen(start.fen());
    setOpeningViewPly(null);
    setOpeningShowHint(false);
    setOpeningFeedback({
      status: 'ready',
      message: `Play as ${course.side === 'w' ? 'White' : 'Black'} from memory! Move 1 ready.`,
    });
  }, []);

  useEffect(() => {
    if (openingCourses[0]) {
      resetOpeningCourse(openingCourses[0]);
    }
  }, [openingCourses, resetOpeningCourse]);

  const handleDrillMove = (move: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }): boolean => {
    if (!activeNode || gradingMove) return false;
    if (hearts <= 0) {
      setDrillFeedback({
        status: 'warn',
        title: '0 Lifelines Remaining',
        message: 'Lifelines cannot be refilled on the unlimited roadmap. Your run is locked.',
      });
      return false;
    }
    try {
      const game = new Chess(drillFen);
      const played = game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || 'q',
      });
      if (!played) return false;

      const nextFen = game.fen();
      const snapshot = activeNode;
      const beforeCp = baseEvalCp;
      const isMate = game.isCheckmate();
      const allowedDrop = snapshot.difficulty.toleranceCp;
      const checkDepth = Math.min(18, snapshot.difficulty.searchDepth + 1);

      setDrillFen(nextFen);
      setLastMove({ from: move.from, to: move.to });
      setDrillFrames((prev) => [
        ...prev,
        { fen: nextFen, lastMove: { from: move.from, to: move.to }, san: played.san },
      ]);
      setDrillViewIdx(null);
      setGradingMove(true);

      void stockfishEngine
        .analyzePosition(nextFen, { depth: checkDepth, multiPv: 1 })
        .then((nextEval) => {
          setCurrentEval(nextEval);

          const moverSign = snapshot.playerColor === 'w' ? 1 : -1;
          const beforePov = beforeCp * moverSign;
          const afterPov = nextEval.cp * moverSign;
          const dropCp = Math.max(0, beforePov - afterPov);

          if (isMate || dropCp <= allowedDrop) {
            playChessSound('brilliant');
            setDrillFeedback({
              status: 'pass',
              title: 'Step Cleared!',
              message: `${played.san} is accurate and keeps full control of the position.`,
            });
            setClearedIds((prev) => {
              if (prev.includes(snapshot.id)) return prev;
              const nextCleared = normalizeClearedIds([...prev, snapshot.id]);
              writeClearedNodes(activeUser, nextCleared);
              triggerCelebration(snapshot.xpReward);
              return nextCleared;
            });
          } else {
            playChessSound('blunder');
            const nextHearts = Math.max(0, hearts - 1);
            loseOneLife();
            setDrillFeedback({
              status: 'warn',
              title: nextHearts === 0 ? 'Out of Tries' : 'Not the Best Move',
              message:
                nextHearts === 0
                  ? `${played.san} gives away too much of the advantage.`
                  : `${played.san} misses a stronger continuation. Try another idea!`,
            });
          }
        })
        .catch(() => {
          setDrillFeedback({
            status: 'ready',
            title: 'Move Played',
            message: `Played ${played.san}. Try Hint or Reset to test the top engine idea.`,
          });
        })
        .finally(() => {
          setGradingMove(false);
        });

      return true;
    } catch {
      setGradingMove(false);
      return false;
    }
  };

  // Opening Memory Trainer Move Handler
  const handleOpeningTrainerMove = (move: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }): boolean => {
    if (!activeCourse || coursePly >= activeCourse.pgnMoves.length) return false;
    if (hearts <= 0) {
      setOpeningFeedback({
        status: 'wrong',
        message: '0 lifelines left — lifelines cannot be refilled.',
      });
      return false;
    }
    try {
      const game = new Chess(openingFen);
      const played = game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || 'q',
      });
      if (!played) return false;

      const expectedSan = activeCourse.pgnMoves[coursePly];
      if (played.san !== expectedSan) {
        playChessSound('blunder');
        const nextHearts = Math.max(0, hearts - 1);
        loseOneLife();
        setOpeningFeedback({
          status: 'wrong',
          message:
            nextHearts === 0
              ? `${played.san} is off-book. 0 lifelines left — no refills allowed!`
              : `${played.san} is off-book (-1 lifeline, ${nextHearts} left). No refills — use Hint if unsure!`,
        });
        return false; // Snap piece back cleanly
      }

      playChessSound(played.captured ? 'capture' : 'move');
      setOpeningFen(game.fen());
      setOpeningLastMove({ from: move.from, to: move.to });
      setOpeningViewPly(null);
      setOpeningShowHint(false);

      const nextPly = coursePly + 1;
      if (nextPly >= activeCourse.pgnMoves.length) {
        setCoursePly(nextPly);
        setOpeningFeedback({
          status: 'complete',
          message: `Line Mastered! You played all ${activeCourse.name} moves cleanly from memory.`,
        });
        const rewardId = `opening-${activeCourse.id}`;
        setClearedIds((prev) => {
          if (prev.includes(rewardId)) return prev;
          const next = [...prev, rewardId];
          writeClearedNodes(activeUser, next);
          return next;
        });
        triggerCelebration(25);
        return true;
      }

      // Opponent reply 320ms later
      setCoursePly(nextPly);
      setOpeningFeedback({
        status: 'good',
        message: `Spot on (${played.san})! Waiting for opponent's book reply…`,
      });

      const snapshotCourse = activeCourse;
      openingReplyTimerRef.current = window.setTimeout(() => {
        try {
          const replyChess = new Chess(game.fen());
          const replySan = snapshotCourse.pgnMoves[nextPly];
          const replyMove = replyChess.move(replySan);
          if (replyMove) {
            playChessSound(replyMove.captured ? 'capture' : 'move');
            setOpeningFen(replyChess.fen());
            setOpeningLastMove({ from: replyMove.from, to: replyMove.to });
            setOpeningViewPly(null);
            const afterReplyPly = nextPly + 1;
            setCoursePly(afterReplyPly);

            if (afterReplyPly >= snapshotCourse.pgnMoves.length) {
              setOpeningFeedback({
                status: 'complete',
                message: `Line Mastered! ${snapshotCourse.name} completed from memory.`,
              });
              triggerCelebration(25);
            } else {
              setOpeningFeedback({
                status: 'good',
                message: `Opponent played ${replyMove.san}. Find your next plan move!`,
              });
            }
          }
        } catch {
          // ignore stale timeout
        }
      }, 320);

      return true;
    } catch {
      return false;
    }
  };

  const hintArrows: BoardArrow[] = useMemo(() => {
    const uci = drillFen === baseFen ? baseBestMoveUci || currentEval?.bestMoveUci : baseBestMoveUci;
    if (!showBestArrow || !uci || uci.length < 4) return [];
    return [
      {
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        color: '#58CC02',
      },
    ];
  }, [showBestArrow, drillFen, baseFen, baseBestMoveUci, currentEval]);

  const openingHintArrows: BoardArrow[] = useMemo(() => {
    if (!openingShowHint || !activeCourse || coursePly >= activeCourse.pgnMoves.length) return [];
    try {
      const c = new Chess(openingFen);
      const m = c.move(activeCourse.pgnMoves[coursePly]);
      if (!m) return [];
      return [{ from: m.from, to: m.to, color: '#1CB0F6' }];
    } catch {
      return [];
    }
  }, [openingShowHint, activeCourse, coursePly, openingFen]);

  const nextUnclearNode = useMemo(() => {
    const found = roadmapNodes.find((n) => !clearedIds.includes(n.id));
    if (found) return found;
    return buildRoadmapNode(roadmapNodes.length + 1, {
      studyReport,
      currentRating,
      ratingGoalDelta,
    });
  }, [roadmapNodes, clearedIds, studyReport, currentRating, ratingGoalDelta]);

  const currentUnitNumber = Math.max(1, Math.ceil((highestClearedStep + 1) / 3));
  const currentUnitDifficulty = getDifficultyProfile((currentUnitNumber - 1) * 3 + 1);
  const currentUnitCleared = [1, 2, 3].filter((offset) => {
    const step = (currentUnitNumber - 1) * 3 + offset;
    return clearedIds.includes(`step-${step}`);
  }).length;
  const currentUnitPct = Math.round((currentUnitCleared / 3) * 100);

  const handleAdvanceToNextNode = () => {
    const nextStepOrder = activeNode.stepOrder + 1;
    const neededUnits = Math.max(loadedUnitCount, Math.ceil(nextStepOrder / 3));
    if (neededUnits > loadedUnitCount) {
      setLoadedUnitCount(neededUnits);
    }
    const existing = roadmapNodes.find((n) => n.stepOrder === nextStepOrder);
    const nextNode =
      existing ||
      buildRoadmapNode(nextStepOrder, { studyReport, currentRating, ratingGoalDelta });
    openStep(nextNode);
  };

  const mistakeNodes = useMemo(
    () => roadmapNodes.filter((n) => n.kind === 'mistake').slice(0, 12),
    [roadmapNodes]
  );

  const endgameNodes = useMemo(
    () => roadmapNodes.filter((n) => n.kind === 'endgame').slice(0, 12),
    [roadmapNodes]
  );

  const openingFrames = useMemo<RoadmapDrillFrame[]>(() => {
    const frames: RoadmapDrillFrame[] = [
      { fen: new Chess().fen(), lastMove: null, san: '' },
    ];
    if (!activeCourse) return frames;
    const chess = new Chess();
    const limit = Math.min(coursePly, activeCourse.pgnMoves.length);
    for (let i = 0; i < limit; i++) {
      const m = chess.move(activeCourse.pgnMoves[i]);
      if (!m) break;
      frames.push({
        fen: chess.fen(),
        lastMove: { from: m.from, to: m.to },
        san: m.san,
      });
    }
    return frames;
  }, [activeCourse, coursePly]);

  const openingMaxIdx = Math.max(0, openingFrames.length - 1);
  const effectiveOpeningPly =
    openingViewPly === null
      ? openingMaxIdx
      : Math.max(0, Math.min(openingViewPly, openingMaxIdx));
  const displayedOpeningFrame =
    openingFrames[effectiveOpeningPly] || {
      fen: openingFen,
      lastMove: openingLastMove,
      san: '',
    };
  const isViewingLiveOpening = effectiveOpeningPly >= openingMaxIdx;

  const openingStepProgressPct = activeCourse
    ? Math.round((coursePly / Math.max(1, activeCourse.pgnMoves.length)) * 100)
    : 0;

  if (openStepPage && activeNode) {
    return (
      <RoadmapStepPage
        node={activeNode}
        drillFen={drillFen}
        drillFrames={drillFrames}
        drillViewIdx={drillViewIdx}
        onSelectDrillIdx={setDrillViewIdx}
        boardTheme={boardTheme}
        currentEval={currentEval}
        gradingMove={gradingMove}
        hearts={hearts}
        maxLifelines={MAX_LIFELINES}
        lastMove={lastMove}
        hintArrows={hintArrows}
        showBestArrow={showBestArrow}
        isCleared={clearedIds.includes(activeNode.id)}
        feedback={drillFeedback}
        onBack={closeStepPage}
        onMove={handleDrillMove}
        onReset={() => {
          setDrillFen(baseFen);
          setLastMove(null);
          setDrillFrames([{ fen: baseFen, lastMove: null, san: '' }]);
          setDrillViewIdx(null);
          setShowBestArrow(false);
          setDrillFeedback({
            status: 'ready',
            title: hearts <= 0 ? 'Out of Tries' : 'Position Reset',
            message:
              hearts <= 0
                ? 'Review the lesson guide on the side to study this position.'
                : 'Try again and look for the strongest move.',
          });
        }}
        onToggleHint={() => {
          if (drillFen !== baseFen || drillViewIdx !== null) {
            setDrillFen(baseFen);
            setLastMove(null);
            setDrillFrames([{ fen: baseFen, lastMove: null, san: '' }]);
            setDrillViewIdx(null);
            setShowBestArrow(true);
            setDrillFeedback({
              status: 'ready',
              title: 'Hint Highlighted',
              message: 'Green arrow marks the top engine idea.',
            });
          } else {
            setShowBestArrow((s) => !s);
          }
        }}
        onNextNode={handleAdvanceToNextNode}
        onAskLoveChessAi={onAskLoveChessAi}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#EFEBE0] dark:bg-[#14171B] text-[#1E293B] dark:text-[#F1F5F9] px-3 sm:px-6 py-5 sm:py-7 pb-28 md:pb-16">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Top Warm Alabaster Clay Header Card matching reference */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-[28px] bg-[#F7F4EC] dark:bg-[#1E2329] border border-white/95 dark:border-[#323842] border-b-[6px] border-b-[#DDD6C6] dark:border-b-[#0E1115] shadow-[0_18px_40px_-20px_rgba(68,57,38,0.2),inset_0_2px_0_rgba(255,255,255,0.92)] dark:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 sm:p-6 space-y-4 relative overflow-visible"
        >
          {/* Confetti celebration overlay */}
          {celebrating && (
            <div className="pointer-events-none absolute top-6 right-12 z-30">
              {CONFETTI_PARTICLES.map((p, idx) => (
                <span
                  key={idx}
                  className="animate-confetti-burst absolute w-2.5 h-2.5 rounded-sm"
                  style={
                    {
                      backgroundColor: p.color,
                      '--tx': p.tx,
                      '--ty': p.ty,
                      '--rot': p.rot,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4">
              <motion.div
                whileHover={{ scale: 1.03 }}
                transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                className="relative shrink-0 p-1 rounded-[22px] bg-[#FAF8F2] dark:bg-[#272D35] border border-white dark:border-[#3A414C] border-b-[4px] border-b-[#DDD6C6] dark:border-b-[#111419] shadow-sm"
              >
                <CoachMarkMascot size="lg" mood={celebrating ? 'celebrate' : 'idle'} />
                <span className="absolute -bottom-1.5 -right-1 px-2 py-0.5 rounded-lg bg-[#FAF8F2] dark:bg-[#272D35] border border-[#DDD6C6] dark:border-[#3A414C] text-[9.5px] font-display font-black tracking-wide text-[#4E5763] dark:text-[#CBD5E1] shadow-xs">
                  COACH
                </span>
              </motion.div>
              <div className="space-y-1">
                <div className="text-xs font-label font-extrabold tracking-wide text-[#2F855A] dark:text-[#34D399]">
                  Progress &amp; Roadmaps
                </div>
                <h1 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-[#1E242B] dark:text-white leading-tight">
                  Your Chess Roadmap
                </h1>
                <p className="text-xs sm:text-sm font-medium text-[#5D6673] dark:text-[#9CA3AF] max-w-xl">
                  Personalized checkpoints and tactical drills for{' '}
                  <span className="font-bold text-[#1E242B] dark:text-white">@{activeUser}</span>.
                </p>
              </div>
            </div>

            {/* Warm Recessed Clay Chess.com Sync Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadProgressReport(usernameInput, true);
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto shrink-0"
            >
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Chess.com ID..."
                aria-label="Chess.com username for training roadmap"
                className="w-full sm:w-44 min-h-[44px] px-4 py-2 rounded-2xl bg-[#EAE4D6] dark:bg-[#16191E] border border-[#DDD5C4] dark:border-[#323842] shadow-[inset_0_2px_4px_rgba(68,57,38,0.08)] text-sm font-bold text-[#1E293B] dark:text-white placeholder:text-[#8E8575] focus:outline-none focus:border-[#5BB928]"
              />
              <motion.button
                type="submit"
                disabled={loading}
                whileTap={{ scale: 0.97, y: 2 }}
                className="min-h-[44px] px-5 py-2 rounded-2xl bg-[#65C431] hover:bg-[#58B326] border-b-[5px] border-b-[#46961B] shadow-[0_8px_18px_-6px_rgba(70,150,27,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] text-white text-sm font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>Sync Games</span>
              </motion.button>
            </form>
          </div>

          {errorMsg && (
            <div className="rounded-2xl bg-[#FFF1F2] dark:bg-[#3A1B22] border border-[#FECDD3] dark:border-[#7F1D1D] px-4 py-2.5 text-xs font-bold text-[#BE123C] dark:text-[#FDA4AF]">
              {errorMsg}
            </div>
          )}

          {/* Warm Clay Progress Bar + Tactile Stat Tiles */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
            <div className="lg:col-span-6 rounded-2xl bg-[#EFEAE0] dark:bg-[#171B20] border border-[#E2DDD0] dark:border-[#2C323B] p-3.5 space-y-2 shadow-[inset_0_2px_4px_rgba(68,57,38,0.06)]">
              <div className="flex items-center justify-between gap-2 text-xs font-display font-extrabold text-[#3D434D] dark:text-[#E2E8F0] tabular-nums">
                <span>
                  {currentUnitCleared}/3 Cleared · Unit {currentUnitNumber}
                </span>
                <span className="inline-flex items-center gap-1 text-[#46961B] dark:text-[#4ADE80] whitespace-nowrap">
                  <span>{currentUnitCleared}/3</span>
                  <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Next</span>
                </span>
              </div>
              <div className="h-3.5 rounded-full bg-[#DFD9C9] dark:bg-[#0F1216] shadow-[inset_0_2px_4px_rgba(0,0,0,0.12)] overflow-hidden p-0.5 relative">
                <motion.div
                  initial={{ width: '8%' }}
                  animate={{ width: `${Math.max(10, currentUnitPct)}%` }}
                  transition={{ type: 'spring', stiffness: 140, damping: 22 }}
                  className="h-full rounded-full bg-gradient-to-r from-[#58B926] to-[#7BE041] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] relative overflow-hidden"
                >
                  <div className="animate-liquid-shine absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                </motion.div>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-3 gap-2.5 tabular-nums">
              <motion.div
                whileHover={{ y: -2 }}
                className={`rounded-2xl p-2.5 sm:p-3 border border-b-[4px] flex flex-col justify-between gap-1 ${
                  hearts === 0
                    ? 'bg-[#FFF1F2] dark:bg-[#36161E] border-[#FECDD3] border-b-[#F43F5E] text-[#BE123C] dark:text-[#FDA4AF]'
                    : 'bg-[#FAF8F2] dark:bg-[#252B33] border-white dark:border-[#363D47] border-b-[#DDD6C6] dark:border-b-[#111419]'
                }`}
              >
                <span className="text-[11px] sm:text-xs font-label font-extrabold tracking-wide text-[#475569] dark:text-[#CBD5E1]">
                  Tries
                </span>
                <div className="flex items-center gap-0.5 flex-wrap">
                  {Array.from({ length: MAX_LIFELINES }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform ${
                        idx < hearts
                          ? 'text-[#EF4444] fill-[#EF4444]'
                          : 'text-[#CBD5E1] dark:text-[#3E4552]'
                      }`}
                    />
                  ))}
                </div>
              </motion.div>

              <motion.div
                whileHover={{ y: -2 }}
                className="rounded-2xl p-2.5 sm:p-3 bg-[#FAF8F2] dark:bg-[#252B33] border border-white dark:border-[#363D47] border-b-[4px] border-b-[#DDD6C6] dark:border-b-[#111419] flex flex-col justify-between gap-1"
              >
                <span className="text-[11px] sm:text-xs font-label font-extrabold tracking-wide text-[#475569] dark:text-[#CBD5E1]">
                  Streak
                </span>
                <div className="inline-flex items-center gap-1 text-sm sm:text-base font-display font-black text-[#D97706] dark:text-[#FBBF24]">
                  <Flame className="w-4 h-4 fill-current shrink-0" />
                  <span>{lessonStreak}</span>
                </div>
              </motion.div>

              <motion.div
                whileHover={{ y: -2 }}
                className="rounded-2xl p-2.5 sm:p-3 bg-[#FAF8F2] dark:bg-[#252B33] border border-white dark:border-[#363D47] border-b-[4px] border-b-[#DDD6C6] dark:border-b-[#111419] flex flex-col justify-between gap-1"
              >
                <span className="text-[11px] sm:text-xs font-label font-extrabold tracking-wide text-[#475569] dark:text-[#CBD5E1]">
                  Cleared
                </span>
                <div className="inline-flex items-center gap-1 text-sm sm:text-base font-display font-black text-[#0284C7] dark:text-[#38BDF8]">
                  <Crown className="w-4 h-4 fill-current shrink-0" />
                  <span>{clearedStepCount}</span>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Clean Tactile Mode Tabs inside Header Card */}
          <div className="flex items-center gap-2 pt-1 overflow-x-auto flex-nowrap sm:flex-wrap no-scrollbar">
            {(
              [
                { id: 'roadmap' as TrainTab, label: 'Roadmap Path', icon: Target },
                { id: 'puzzles' as TrainTab, label: 'Mistake Puzzles', icon: Zap },
                { id: 'openings' as TrainTab, label: 'Opening Trainer', icon: BookOpen },
                { id: 'proof' as TrainTab, label: 'Endgame Drills', icon: TrendingUp },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    playCoachScheduleSound('tap', false);
                    setActiveMode(tab.id);
                    if (tab.id === 'puzzles' && mistakeNodes[0]) {
                      void initDrillBoard(mistakeNodes[0]);
                    } else if (tab.id === 'proof' && endgameNodes[0]) {
                      void initDrillBoard(endgameNodes[0]);
                    }
                  }}
                  className={`relative px-4 py-2 rounded-2xl text-xs sm:text-sm font-display font-black inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#3D434D] dark:text-[#CBD5E1] hover:bg-[#EFEAE0] dark:hover:bg-[#272D35]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="ktk-duo-train-tab"
                      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                      className="absolute inset-0 rounded-2xl bg-[#65C431] border-b-[4px] border-b-[#46961B] shadow-[0_6px_14px_-6px_rgba(70,150,27,0.5),inset_0_1px_0_rgba(255,255,255,0.3)]"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10 shrink-0" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </motion.section>

        {/* MODE 1: WINDING CLAY STONE ROADMAP MATCHING REFERENCE */}
        {activeMode === 'roadmap' && (
          <div className="max-w-xl mx-auto w-full space-y-6">
            <div className="space-y-8">
              {unitGroups.map((group, groupIdx) => {
                const diff = getDifficultyProfile((group.unit - 1) * 3 + 1);
                return (
                  <motion.div
                    key={`unit-${group.unit}`}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.34,
                      delay: Math.min(groupIdx * 0.08, 0.28),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="space-y-0"
                  >
                    {/* Vibrant Clay Green Unit Header Banner */}
                    <div className="rounded-[24px] bg-gradient-to-b from-[#74D43B] to-[#5BB928] border border-[#96E663]/65 border-b-[6px] border-b-[#428E19] px-5 py-4 text-white flex items-center justify-between gap-3 shadow-[0_14px_26px_-12px_rgba(70,150,27,0.45),inset_0_2px_0_rgba(255,255,255,0.38)] relative z-10">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-[11px] font-mono font-bold text-white/90 truncate">
                          Unit {group.unit}
                        </div>
                        <h2 className="text-lg sm:text-xl font-display font-extrabold text-white leading-snug truncate">
                          {diff.tierName}
                        </h2>
                      </div>
                      <div className="px-3.5 py-1.5 rounded-2xl bg-white/20 border border-white/25 text-xs font-mono font-black tabular-nums whitespace-nowrap shrink-0">
                        {group.doneCount}/3
                      </div>
                    </div>

                    {/* Open Canvas S-Curve Winding Stone Track */}
                    <div className="relative max-w-[420px] mx-auto w-full pt-8 pb-6">
                      {/* Winding S-Curve Stone Road SVG */}
                      <svg
                        viewBox="0 0 400 470"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <path
                          d="M 200 0 L 200 105 C 200 155, 308 130, 308 215 C 308 300, 92 275, 92 365 C 92 435, 200 430, 200 470"
                          fill="none"
                          className="stroke-[#DDD6C4] dark:stroke-[#262B34]"
                          strokeWidth="36"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M 200 0 L 200 105 C 200 155, 308 130, 308 215 C 308 300, 92 275, 92 365 C 92 435, 200 430, 200 470"
                          fill="none"
                          className="stroke-[#F9F6EE] dark:stroke-[#3D4554]"
                          strokeWidth="3"
                          strokeDasharray="9 9"
                          strokeLinecap="round"
                        />
                      </svg>

                      <div className="relative z-10 flex flex-col gap-10">
                        {group.nodes.map((node, nodeIdx) => {
                          const isCleared = clearedIds.includes(node.id);
                          const isSelected = activeNode.id === node.id;
                          const isNext = nextUnclearNode.id === node.id;
                          const isLockedTile = !isCleared && !isNext && node.stepOrder > highestClearedStep + 1;
                          const NodeIcon =
                            node.kind === 'opening'
                              ? Compass
                              : node.kind === 'endgame'
                                ? Award
                                : node.stepOrder % 3 === 1
                                  ? Target
                                  : node.stepOrder % 3 === 2
                                    ? ShieldCheck
                                    : Zap;

                          const alignClass =
                            nodeIdx === 0
                              ? 'items-center'
                              : nodeIdx === 1
                                ? 'items-end pr-6 sm:pr-10'
                                : 'items-start pl-6 sm:pl-10';

                          return (
                            <div
                              key={node.id}
                              className={`flex flex-col ${alignClass} min-h-[126px] justify-center`}
                            >
                              <div className="flex flex-col items-center gap-2.5">
                                {isNext && !isCleared && (
                                  <motion.div
                                    animate={{ y: [0, -4, 0] }}
                                    transition={{ repeat: Infinity, duration: 1.7, ease: 'easeInOut' }}
                                    className="px-3 py-0.5 rounded-full bg-[#FAF8F2] dark:bg-[#272D35] border border-[#DDD6C6] dark:border-[#3B424D] border-b-[3px] text-[10.5px] font-display font-black tracking-wide text-[#46961B] dark:text-[#4ADE80] shadow-xs"
                                  >
                                    {hearts <= 0 ? 'PAUSED' : `STEP ${node.stepOrder}`}
                                  </motion.div>
                                )}

                                <motion.button
                                  type="button"
                                  whileHover={{ scale: 1.06, y: -2 }}
                                  whileTap={{ scale: 0.94, y: 2 }}
                                  transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                                  onClick={() => openStep(node)}
                                  aria-label={`Open step ${node.stepOrder}: ${node.title}`}
                                  className={`relative flex items-center justify-center cursor-pointer transition-colors ${
                                    isCleared
                                      ? 'w-[70px] h-[70px] rounded-[20px] bg-gradient-to-b from-[#FDE047] to-[#F59E0B] border-2 border-[#FEF08A] border-b-[6px] border-b-[#B45309] text-[#451A03] shadow-[0_12px_22px_-10px_rgba(245,158,11,0.5)]'
                                      : isNext || isSelected
                                        ? 'w-[74px] h-[74px] rounded-[22px] bg-gradient-to-b from-[#7BE041] to-[#56B623] border-2 border-[#AAF07E] border-b-[6px] border-b-[#3C8814] text-white shadow-[0_0_26px_rgba(101,196,49,0.55)]'
                                        : 'w-[66px] h-[66px] rounded-[20px] bg-[#EAE4D6] dark:bg-[#262B33] border border-[#DDD5C4] dark:border-[#363D48] border-b-[5px] border-b-[#CEC5B2] dark:border-b-[#14171C] text-[#9A9180] dark:text-[#7C8594] hover:text-[#5D6673] shadow-sm'
                                  }`}
                                >
                                  {isCleared ? (
                                    <Crown className="w-7 h-7" />
                                  ) : isLockedTile ? (
                                    <Lock className="w-6 h-6" />
                                  ) : (
                                    <NodeIcon className="w-7 h-7" />
                                  )}
                                </motion.button>

                                {(isNext || isCleared || isSelected) ? (
                                  <div className="text-center min-w-[172px] max-w-[220px] px-4 py-3 rounded-[20px] bg-[#FAF8F2] dark:bg-[#232830] border border-[#E2DDD0] dark:border-[#343B46] border-b-[5px] border-b-[#CFC8B7] dark:border-b-[#11151A] shadow-[0_12px_24px_-12px_rgba(68,57,38,0.22)] space-y-1.5">
                                    <div className="text-xs font-display font-black text-[#1E242B] dark:text-white leading-tight">
                                      #{node.stepOrder} · {node.shortTitle}
                                    </div>
                                    <div className="text-[11px] font-semibold text-[#6E7785] dark:text-[#94A3B8]">
                                      {isCleared ? 'Completed' : node.leakCategory}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => openStep(node)}
                                      className="w-full min-h-[34px] px-3 py-1.5 rounded-xl bg-[#65C431] hover:bg-[#58B326] border-b-[3px] border-b-[#46961B] text-white text-xs font-display font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <span>
                                        {isCleared
                                          ? `Replay Step ${node.stepOrder}`
                                          : `Open Step ${node.stepOrder} →`}
                                      </span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openStep(node)}
                                    className="px-2.5 py-1 rounded-xl bg-[#FAF8F2]/85 dark:bg-[#232830]/85 border border-[#E2DDD0] dark:border-[#343B46] text-[11px] font-display font-bold text-[#6E7785] dark:text-[#94A3B8] hover:text-[#1E242B] dark:hover:text-white cursor-pointer"
                                  >
                                    #{node.stepOrder} · {node.shortTitle}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                );
              })}

              {/* Infinite Path Expansion Control */}
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => {
                  playCoachScheduleSound('tap', false);
                  setLoadedUnitCount((c) => c + 1);
                }}
                className="w-full py-4 px-5 rounded-[24px] bg-[#FAF8F2] dark:bg-[#1E2329] hover:bg-white dark:hover:bg-[#252B33] border border-[#DDD6C6] dark:border-[#323842] border-b-[5px] border-b-[#CFC8B7] dark:border-b-[#0E1115] text-xs font-display font-black text-[#1E242B] dark:text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[#58B926]" />
                <span>Load Unit {loadedUnitCount + 1}</span>
              </motion.button>
            </div>
          </div>
        )}

        {/* MODE 2: MISTAKE PUZZLES FROM YOUR REAL GAMES */}
        {activeMode === 'puzzles' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-[32px] bg-[#FAF5EC] dark:bg-[#221F1B] border border-white/95 dark:border-[#36312A] p-5 sm:p-6 space-y-5 shadow-[0_20px_44px_-16px_rgba(74,56,34,0.22),0_5px_0_#E6DEC9,inset_0_2px_0_rgba(255,255,255,0.92)] dark:shadow-[0_20px_44px_-16px_rgba(0,0,0,0.65),0_5px_0_#12100E,inset_0_1px_0_rgba(255,255,255,0.08)]">
                <div className="flex items-start justify-between gap-3 border-b border-[#EAE2D3] dark:border-[#342F28] pb-4">
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FBE0D8] dark:bg-[#3F2622] text-[10.5px] font-display font-extrabold uppercase tracking-[0.06em] text-[#C85F4B] dark:text-[#FCA597] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
                      From Your Chess.com &amp; Lichess Games
                    </span>
                    <h2 className="text-[22px] sm:text-[24px] font-display font-black tracking-tight text-[#223247] dark:text-[#FBF7F0] leading-tight">
                      Personal Mistake Puzzles
                    </h2>
                  </div>
                  <svg
                    viewBox="0 0 40 44"
                    className="w-9 h-10 shrink-0 drop-shadow-[0_4px_6px_rgba(217,140,26,0.38)]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="clayBoltGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#FFE873" />
                        <stop offset="55%" stopColor="#FFCA3A" />
                        <stop offset="100%" stopColor="#E69A14" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M23.5 3.5c.8-1.4 2.9-.7 2.7.9l-1.5 12h8.6c1.5 0 2.3 1.7 1.4 2.9L16.2 40.6c-1 1.3-3 .4-2.7-1.2l2.1-13.2H7c-1.5 0-2.4-1.7-1.5-2.9L23.5 3.5z"
                      fill="url(#clayBoltGrad)"
                      stroke="#D98A0E"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M21 9L10.5 22.8h6.2"
                      fill="none"
                      stroke="#FFF6C2"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      opacity="0.7"
                    />
                  </svg>
                </div>

                <div className="space-y-3.5">
                  {mistakeNodes.map((node, idx) => {
                    const isSelected = activeNode.id === node.id;
                    const isCleared = clearedIds.includes(node.id);
                    const puzzleNum = String(idx + 1).padStart(2, '0');
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => openStep(node)}
                        className={`w-full text-left rounded-[24px] p-4 sm:p-5 cursor-pointer transition-all duration-150 active:translate-y-[2px] flex flex-col gap-3 ${
                          isSelected
                            ? 'bg-gradient-to-b from-[#FFA896] to-[#F78F7B] border border-[#FFBFB2] shadow-[0_14px_26px_-12px_rgba(229,102,78,0.5),0_4px_0_#DF735E,inset_0_2px_0_rgba(255,255,255,0.48)]'
                            : 'bg-[#FDFBF6] dark:bg-[#2B2722] border border-white dark:border-[#3D372F] shadow-[0_10px_22px_-12px_rgba(74,56,34,0.18),0_4px_0_#E6DEC9,inset_0_2px_0_rgba(255,255,255,0.95)] dark:shadow-[0_10px_22px_-12px_rgba(0,0,0,0.45),0_4px_0_#14120F] hover:-translate-y-[1px]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-display font-bold tracking-tight ${
                              isSelected
                                ? 'text-[#5C2C23]'
                                : 'text-[#736D65] dark:text-[#AFA79B]'
                            }`}
                          >
                            Puzzle {puzzleNum} · {node.sourceLabel}
                          </span>
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-display font-extrabold leading-none ${
                              isCleared
                                ? isSelected
                                  ? 'bg-[#22C55E] text-white shadow-[0_2px_0_rgba(21,128,61,0.4)]'
                                  : 'bg-[#DCFCE7] dark:bg-[#173A26] text-[#15803D] dark:text-[#86EFAC]'
                                : isSelected
                                  ? 'bg-[#E9755F] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                                  : 'bg-[#FDE2DC] dark:bg-[#412420] text-[#D1604B] dark:text-[#FCA597]'
                            }`}
                          >
                            {isCleared ? 'Solved' : 'Unsolved'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={`text-[15px] sm:text-base font-display font-black leading-snug ${
                              isSelected
                                ? 'text-[#1C293B]'
                                : 'text-[#223247] dark:text-[#FBF7F0]'
                            }`}
                          >
                            {node.title}
                          </span>
                          <span
                            className={`w-9 h-9 rounded-full shrink-0 inline-flex items-center justify-center transition-transform ${
                              isSelected
                                ? 'bg-[#FFF9F2] text-[#B86E5C] shadow-[0_3px_0_rgba(176,88,70,0.25),inset_0_1px_0_#FFFFFF]'
                                : 'bg-[#F7F3EA] dark:bg-[#3A342D] text-[#A19686] dark:text-[#C7BEB0] shadow-[0_3px_0_#E2DAC8,inset_0_1px_0_#FFFFFF] dark:shadow-[0_3px_0_#14120F]'
                            }`}
                          >
                            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <DrillBoardCard
                node={activeNode}
                drillFen={drillFen}
                baseFen={baseFen}
                drillFrames={drillFrames}
                drillViewIdx={drillViewIdx}
                onSelectDrillIdx={setDrillViewIdx}
                boardTheme={boardTheme}
                currentEval={currentEval}
                gradingMove={gradingMove}
                hearts={hearts}
                lastMove={lastMove}
                hintArrows={hintArrows}
                showBestArrow={showBestArrow}
                isCleared={clearedIds.includes(activeNode.id)}
                feedback={drillFeedback}
                onMove={handleDrillMove}
                onReset={() => {
                  setDrillFen(baseFen);
                  setLastMove(null);
                  setDrillFrames([{ fen: baseFen, lastMove: null, san: '' }]);
                  setDrillViewIdx(null);
                  setShowBestArrow(false);
                  setDrillFeedback({
                    status: 'ready',
                    title: hearts <= 0 ? 'Out of Tries' : 'Puzzle Reset',
                    message:
                      hearts <= 0
                        ? 'Review the position guide to study the solution.'
                        : 'Find the clean move that saves the game.',
                  });
                }}
                onToggleHint={() => {
                  if (drillFen !== baseFen || drillViewIdx !== null) {
                    setDrillFen(baseFen);
                    setLastMove(null);
                    setDrillFrames([{ fen: baseFen, lastMove: null, san: '' }]);
                    setDrillViewIdx(null);
                    setShowBestArrow(true);
                  } else {
                    setShowBestArrow((s) => !s);
                  }
                }}
                onNextNode={handleAdvanceToNextNode}
                onAskLoveChessAi={onAskLoveChessAi}
              />
            </div>
          </div>
        )}

        {/* MODE 3: KTK GUIDED OPENING MEMORY TRAINER */}
        {activeMode === 'openings' && activeCourse && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-[32px] bg-[#FAF5EC] dark:bg-[#221F1B] border border-white/95 dark:border-[#36312A] p-5 sm:p-6 space-y-5 shadow-[0_20px_44px_-16px_rgba(74,56,34,0.22),0_5px_0_#E6DEC9,inset_0_2px_0_rgba(255,255,255,0.92)] dark:shadow-[0_20px_44px_-16px_rgba(0,0,0,0.65),0_5px_0_#12100E,inset_0_1px_0_rgba(255,255,255,0.08)]">
                <div className="flex items-start justify-between gap-3 border-b border-[#EAE2D3] dark:border-[#342F28] pb-4">
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FBE0D8] dark:bg-[#3F2622] text-[10.5px] font-display font-extrabold uppercase tracking-[0.06em] text-[#C85F4B] dark:text-[#FCA597] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
                      Recommended For Your Repertoire
                    </span>
                    <h2 className="text-[22px] sm:text-[24px] font-display font-black tracking-tight text-[#223247] dark:text-[#FBF7F0] leading-tight">
                      Opening Memory Courses
                    </h2>
                  </div>
                  <svg
                    viewBox="0 0 42 40"
                    className="w-10 h-9 shrink-0 drop-shadow-[0_4px_6px_rgba(217,140,26,0.34)]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="clayBookGold" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#FFE873" />
                        <stop offset="60%" stopColor="#FFCA3A" />
                        <stop offset="100%" stopColor="#E69A14" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M4 10c0-2 1.8-3.4 3.8-3.1 4.2.7 8.4 2.1 12.2 4.6v22c-3.8-2.3-8-3.7-12.2-4.2C5.8 29 4 27.6 4 25.6V10z"
                      fill="url(#clayBookGold)"
                      stroke="#D98A0E"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M38 10c0-2-1.8-3.4-3.8-3.1-4.2.7-8.4 2.1-12.2 4.6v22c3.8-2.3 8-3.7 12.2-4.2 2-.3 3.8-1.7 3.8-3.7V10z"
                      fill="#FFF3BF"
                      stroke="#D98A0E"
                      strokeWidth="1.2"
                    />
                  </svg>
                </div>

                <div className="space-y-3.5">
                  {openingCourses.map((course) => {
                    const isSelected = activeCourse.id === course.id;
                    const isDone = clearedIds.includes(`opening-${course.id}`);
                    return (
                      <button
                        key={course.id}
                        type="button"
                        onClick={() => {
                          playCoachScheduleSound('tap', false);
                          resetOpeningCourse(course);
                        }}
                        className={`w-full text-left rounded-[24px] p-4 sm:p-5 cursor-pointer transition-all duration-150 active:translate-y-[2px] flex flex-col gap-2.5 ${
                          isSelected
                            ? 'bg-gradient-to-b from-[#FFA896] to-[#F78F7B] border border-[#FFBFB2] shadow-[0_14px_26px_-12px_rgba(229,102,78,0.5),0_4px_0_#DF735E,inset_0_2px_0_rgba(255,255,255,0.48)]'
                            : 'bg-[#FDFBF6] dark:bg-[#2B2722] border border-white dark:border-[#3D372F] shadow-[0_10px_22px_-12px_rgba(74,56,34,0.18),0_4px_0_#E6DEC9,inset_0_2px_0_rgba(255,255,255,0.95)] dark:shadow-[0_10px_22px_-12px_rgba(0,0,0,0.45),0_4px_0_#14120F] hover:-translate-y-[1px]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-display font-bold tracking-tight ${
                              isSelected
                                ? 'text-[#5C2C23]'
                                : 'text-[#736D65] dark:text-[#AFA79B]'
                            }`}
                          >
                            {course.eco} · {course.side === 'w' ? 'White' : 'Black'}
                          </span>
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-display font-extrabold leading-none ${
                              isDone
                                ? isSelected
                                  ? 'bg-[#22C55E] text-white shadow-[0_2px_0_rgba(21,128,61,0.4)]'
                                  : 'bg-[#DCFCE7] dark:bg-[#173A26] text-[#15803D] dark:text-[#86EFAC]'
                                : isSelected
                                  ? 'bg-[#E9755F] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                                  : 'bg-[#FDE2DC] dark:bg-[#412420] text-[#D1604B] dark:text-[#FCA597]'
                            }`}
                          >
                            {isDone ? 'Mastered' : `${course.pgnMoves.length} plies`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div
                              className={`text-[15px] sm:text-base font-display font-black leading-snug ${
                                isSelected
                                  ? 'text-[#1C293B]'
                                  : 'text-[#223247] dark:text-[#FBF7F0]'
                              }`}
                            >
                              {course.name}
                            </div>
                            <p
                              className={`text-xs font-medium line-clamp-2 ${
                                isSelected
                                  ? 'text-[#5C2C23]/90'
                                  : 'text-[#736D65] dark:text-[#AFA79B]'
                              }`}
                            >
                              {course.summary}
                            </p>
                          </div>
                          <span
                            className={`w-9 h-9 rounded-full shrink-0 inline-flex items-center justify-center transition-transform ${
                              isSelected
                                ? 'bg-[#FFF9F2] text-[#B86E5C] shadow-[0_3px_0_rgba(176,88,70,0.25),inset_0_1px_0_#FFFFFF]'
                                : 'bg-[#F7F3EA] dark:bg-[#3A342D] text-[#A19686] dark:text-[#C7BEB0] shadow-[0_3px_0_#E2DAC8,inset_0_1px_0_#FFFFFF] dark:shadow-[0_3px_0_#14120F]'
                            }`}
                          >
                            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono font-bold text-[#1CB0F6]">
                    {activeCourse.eco} · Play {activeCourse.side === 'w' ? 'White' : 'Black'} Moves From Memory
                  </div>
                  <h2 className="text-xl font-display font-black text-[#1E293B] dark:text-white">
                    {activeCourse.name}
                  </h2>
                </div>
                <div className="text-xs font-mono font-black text-[#58CC02] tabular-nums">
                  {coursePly} / {activeCourse.pgnMoves.length} Plies
                </div>
              </div>

              {/* Duolingo Segmented Opening Step Bar */}
              <div className="h-3 rounded-full bg-[#E5E5E5] dark:bg-[#131F24] overflow-hidden">
                <div
                  className="h-full bg-[#1CB0F6] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(8, openingStepProgressPct)}%` }}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-7 space-y-2.5">
                  <div className="w-full max-w-[400px] mx-auto rounded-2xl overflow-hidden border-2 border-[#E5E5E5] dark:border-[#293B47]">
                    <ChessBoard
                      fen={displayedOpeningFrame.fen}
                      flipped={activeCourse.side === 'b'}
                      theme={boardTheme}
                      interactive={
                        coursePly < activeCourse.pgnMoves.length &&
                        hearts > 0 &&
                        isViewingLiveOpening
                      }
                      allowedColor={activeCourse.side}
                      lastMove={displayedOpeningFrame.lastMove}
                      arrows={isViewingLiveOpening ? openingHintArrows : []}
                      onMove={handleOpeningTrainerMove}
                    />
                  </div>

                  <div className="w-full max-w-[400px] mx-auto space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setOpeningViewPly(Math.max(0, effectiveOpeningPly - 1))}
                        disabled={effectiveOpeningPly <= 0}
                        aria-label="Previous move"
                        className="min-h-[36px] px-3 rounded-xl bg-[#F7F7F7] dark:bg-[#233642] border border-[#E5E5E5] dark:border-[#293B47] text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Prev</span>
                      </button>

                      <span className="text-[11px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                        {effectiveOpeningPly === 0
                          ? 'Start'
                          : `Ply ${effectiveOpeningPly}/${openingMaxIdx}`}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          const nextPly = effectiveOpeningPly + 1;
                          setOpeningViewPly(nextPly >= openingMaxIdx ? null : nextPly);
                        }}
                        disabled={isViewingLiveOpening}
                        aria-label="Next move"
                        className="min-h-[36px] px-3 rounded-xl bg-[#F7F7F7] dark:bg-[#233642] border border-[#E5E5E5] dark:border-[#293B47] text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {openingFrames.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <button
                          type="button"
                          onClick={() => setOpeningViewPly(0)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                            effectiveOpeningPly === 0
                              ? 'bg-[#1CB0F6] text-white'
                              : 'bg-[#F1F5F9] dark:bg-[#233642] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]'
                          }`}
                        >
                          Start
                        </button>
                        {openingFrames.slice(1).map((frame, i) => {
                          const ply = i + 1;
                          const moveNum = Math.floor(i / 2) + 1;
                          const label =
                            i % 2 === 0 ? `${moveNum}.${frame.san}` : `${moveNum}...${frame.san}`;
                          const isSelected = effectiveOpeningPly === ply;
                          return (
                            <button
                              key={`${ply}-${frame.san}`}
                              type="button"
                              onClick={() =>
                                setOpeningViewPly(ply >= openingMaxIdx ? null : ply)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#1CB0F6] text-white'
                                  : 'bg-[#F1F5F9] dark:bg-[#233642] text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#E2E8F0]'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="md:col-span-5 space-y-3.5">
                  {hearts <= 0 && (
                    <div className="rounded-2xl bg-[#FFE4E6] dark:bg-[#9F1239]/25 border-2 border-[#F43F5E] p-3.5 text-xs font-bold text-[#9F1239] dark:text-[#FDA4AF] flex items-start gap-2">
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Out of tries for this run.
                      </span>
                    </div>
                  )}

                  <div className="rounded-2xl bg-[#F7F7F7] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#293B47] p-4 space-y-1.5">
                    <div className="text-xs font-display font-black text-[#1E293B] dark:text-white">
                      Coach Plan
                    </div>
                    <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                      {activeCourse.plan}
                    </p>
                  </div>

                  {/* Duolingo Instant Feedback Box */}
                  <div
                    className={`rounded-2xl border-2 p-4 text-xs font-bold leading-relaxed ${
                      openingFeedback.status === 'complete'
                        ? 'bg-[#D7FFB8] dark:bg-[#58CC02]/20 border-[#58CC02] text-[#2F6E00] dark:text-[#A3E635]'
                        : openingFeedback.status === 'wrong'
                          ? 'bg-[#FFDFE0] dark:bg-[#FF4B4B]/20 border-[#FF4B4B] text-[#B91C1C] dark:text-[#FCA5A5]'
                          : 'bg-[#E8F7FE] dark:bg-[#1CB0F6]/15 border-[#1CB0F6]/40 text-[#0E7EB5] dark:text-[#38BDF8]'
                    }`}
                  >
                    {openingFeedback.message}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => resetOpeningCourse(activeCourse)}
                      className="px-3 py-2.5 rounded-2xl bg-[#F7F7F7] dark:bg-[#233642] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 active:translate-y-[3px] active:border-b-0 text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restart Line
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpeningShowHint((s) => !s)}
                      className="px-3 py-2.5 rounded-2xl bg-[#FFC800] border-2 border-[#E5B400] border-b-4 active:translate-y-[3px] active:border-b-0 text-xs font-display font-black text-[#3B2600] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      Hint
                    </button>
                  </div>

                  {onAskLoveChessAi && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskLoveChessAi(
                          `Explain the strategic ideas behind ${activeCourse.name} (${activeCourse.eco}) for ${
                            activeCourse.side === 'w' ? 'White' : 'Black'
                          }.`,
                          openingFen
                        )
                      }
                      className="w-full py-2.5 px-3 rounded-2xl bg-white dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 active:translate-y-[3px] active:border-b-0 text-[#0E7EB5] dark:text-[#38BDF8] text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Ask Natasha</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODE 4: ENDGAME PROOFS & DIAGNOSTIC MATRIX */}
        {activeMode === 'proof' && (
          <div className="space-y-6">
            {/* 4 KPI Proof Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 p-4 space-y-1">
                <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Games Studied
                </div>
                <div className="text-2xl font-display font-black text-[#1E293B] dark:text-white tabular-nums">
                  {studyReport?.gamesStudied ?? '--'}
                </div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  {studyReport ? `${studyReport.winRate}% overall win rate` : 'Sync to measure'}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 p-4 space-y-1">
                <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Biggest Leak Phase
                </div>
                <div className="text-2xl font-display font-black text-[#EA2B2B] dark:text-[#FF7878]">
                  {studyReport?.mostMistakePhase || 'Middlegame'}
                </div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  {studyReport
                    ? `${studyReport.phases[studyReport.mostMistakePhase].mistakes} mistakes detected`
                    : 'Phase scan'}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 p-4 space-y-1">
                <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Color Win Balance
                </div>
                <div className="text-2xl font-display font-black text-[#1CB0F6] tabular-nums">
                  {studyReport ? `${studyReport.whiteWinRate}% / ${studyReport.blackWinRate}%` : '--'}
                </div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  White · Black win ratio
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 p-4 space-y-1">
                <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Clock Discipline
                </div>
                <div className="text-2xl font-display font-black text-[#58CC02] tabular-nums">
                  {studyReport ? `${studyReport.timeoutLossPct}%` : '--'}
                </div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Losses by timeout
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Phase Breakdown */}
              <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 p-5 space-y-4">
                <div className="flex items-center justify-between border-b-2 border-[#F1F5F9] dark:border-[#233642] pb-3">
                  <h2 className="text-base font-display font-black text-[#1E293B] dark:text-white">
                    Error Distribution by Phase
                  </h2>
                  <TrendingUp className="w-4 h-4 text-[#1CB0F6]" />
                </div>

                {studyReport ? (
                  <div className="space-y-3.5">
                    {(['Opening', 'Middlegame', 'Endgame'] as GamePhase[]).map((phase) => {
                      const p = studyReport.phases[phase];
                      const isWorst = p.phase === studyReport.mostMistakePhase;
                      return (
                        <div key={phase} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-bold text-[#334155] dark:text-[#CBD5E1] tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              {isWorst ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-[#EA2B2B]" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#58CC02]" />
                              )}
                              <span>
                                {phase} {isWorst ? '(Primary Leak)' : '(Stable)'}
                              </span>
                            </span>
                            <span className="font-mono">
                              {p.mistakes} err · {p.errorRatePer100}/100m
                            </span>
                          </div>
                          <div className="h-3 rounded-full bg-[#E5E5E5] dark:bg-[#131F24] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isWorst ? 'bg-[#FF4B4B]' : 'bg-[#58CC02]'
                              }`}
                              style={{
                                width: `${Math.min(100, Math.max(10, p.mistakeSharePct || p.errorRatePer100 * 6))}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Sync a Chess.com username above to generate phase diagnostics.
                  </div>
                )}

                {/* Endgame drill selector buttons */}
                <div className="pt-2 space-y-2 border-t-2 border-[#F1F5F9] dark:border-[#233642]">
                  <div className="text-xs font-display font-black text-[#1E293B] dark:text-white">
                    Endgame Drills
                  </div>
                  {endgameNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => openStep(node)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-2xl border-2 border-b-4 text-xs font-display font-black flex items-center justify-between cursor-pointer transition-all ${
                        activeNode.id === node.id
                          ? 'bg-[#F5E8FF] dark:bg-[#2C1F3D] border-[#CE82FF] text-[#6B21A8] dark:text-[#E9D5FF]'
                          : 'bg-[#F7F7F7] dark:bg-[#131F24] border-[#E5E5E5] dark:border-[#293B47] text-[#1E293B] dark:text-white'
                      }`}
                    >
                      <span>{node.title}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7">
                <DrillBoardCard
                  node={activeNode}
                  drillFen={drillFen}
                  baseFen={baseFen}
                  drillFrames={drillFrames}
                  drillViewIdx={drillViewIdx}
                  onSelectDrillIdx={setDrillViewIdx}
                  boardTheme={boardTheme}
                  currentEval={currentEval}
                  gradingMove={gradingMove}
                  hearts={hearts}
                  lastMove={lastMove}
                  hintArrows={hintArrows}
                  showBestArrow={showBestArrow}
                  isCleared={clearedIds.includes(activeNode.id)}
                  feedback={drillFeedback}
                  onMove={handleDrillMove}
                  onReset={() => {
                    setDrillFen(baseFen);
                    setLastMove(null);
                    setDrillFrames([{ fen: baseFen, lastMove: null, san: '' }]);
                    setDrillViewIdx(null);
                    setShowBestArrow(false);
                  }}
                  onToggleHint={() => {
                    if (drillFen !== baseFen || drillViewIdx !== null) {
                      setDrillFen(baseFen);
                      setLastMove(null);
                      setDrillFrames([{ fen: baseFen, lastMove: null, san: '' }]);
                      setDrillViewIdx(null);
                      setShowBestArrow(true);
                    } else {
                      setShowBestArrow((s) => !s);
                    }
                  }}
                  onNextNode={handleAdvanceToNextNode}
                  onAskLoveChessAi={onAskLoveChessAi}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface DrillBoardCardProps {
  node: RoadmapNode;
  drillFen: string;
  baseFen: string;
  drillFrames?: RoadmapDrillFrame[];
  drillViewIdx?: number | null;
  onSelectDrillIdx?: (idx: number | null) => void;
  boardTheme: BoardThemeId;
  currentEval: EngineEvaluation | null;
  gradingMove: boolean;
  hearts: number;
  lastMove: { from: Square; to: Square } | null;
  hintArrows: BoardArrow[];
  showBestArrow: boolean;
  isCleared: boolean;
  feedback: {
    status: 'ready' | 'pass' | 'warn';
    title: string;
    message: string;
  };
  onMove: (move: { from: Square; to: Square; promotion?: PieceSymbol }) => boolean;
  onReset: () => void;
  onToggleHint: () => void;
  onNextNode: () => void;
  onAskLoveChessAi?: (question: string, fen?: string) => void;
}

const DrillBoardCard: React.FC<DrillBoardCardProps> = ({
  node,
  drillFen,
  drillFrames,
  drillViewIdx = null,
  onSelectDrillIdx,
  boardTheme,
  currentEval,
  gradingMove,
  hearts,
  lastMove,
  hintArrows,
  showBestArrow,
  isCleared,
  feedback,
  onMove,
  onReset,
  onToggleHint,
  onNextNode,
  onAskLoveChessAi,
}) => {
  const lockedOut = hearts <= 0;
  const frames: RoadmapDrillFrame[] =
    drillFrames && drillFrames.length > 0
      ? drillFrames
      : [{ fen: drillFen, lastMove, san: '' }];
  const maxFrameIdx = frames.length - 1;
  const activeFrameIdx =
    drillViewIdx === null ? maxFrameIdx : Math.max(0, Math.min(drillViewIdx, maxFrameIdx));
  const displayedFrame = frames[activeFrameIdx] || { fen: drillFen, lastMove, san: '' };
  const isViewingLive = activeFrameIdx >= maxFrameIdx;

  return (
    <div className="rounded-3xl bg-white dark:bg-[#182630] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 overflow-hidden shadow-sm">
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#F1F5F9] dark:border-[#233642] pb-4">
          <div className="space-y-1">
            <div className="text-xs font-mono font-bold text-[#58CC02]">
              Step {node.stepOrder}
            </div>
            <h2 className="text-xl font-display font-black text-[#1E293B] dark:text-white leading-tight">
              {node.title}
            </h2>
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {node.summary}
            </p>
          </div>

          {currentEval && (
            <div className="px-3 py-1.5 rounded-2xl bg-[#F7F7F7] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#293B47] text-xs font-mono font-black tabular-nums text-[#1E293B] dark:text-white shrink-0">
              Eval {formatEvalText(currentEval)}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          <div className="md:col-span-7 space-y-2.5">
            <div className="w-full max-w-[400px] mx-auto rounded-2xl overflow-hidden border-2 border-[#E5E5E5] dark:border-[#293B47]">
              <ChessBoard
                fen={displayedFrame.fen}
                flipped={node.playerColor === 'b'}
                theme={boardTheme}
                interactive={!gradingMove && !lockedOut && isViewingLive}
                allowedColor={node.playerColor}
                lastMove={displayedFrame.lastMove}
                arrows={isViewingLive ? hintArrows : []}
                onMove={onMove}
              />
            </div>

            {onSelectDrillIdx && (
              <div className="w-full max-w-[400px] mx-auto space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectDrillIdx(Math.max(0, activeFrameIdx - 1))}
                    disabled={activeFrameIdx <= 0}
                    aria-label="Previous move"
                    className="min-h-[36px] px-3 rounded-xl bg-[#F7F7F7] dark:bg-[#233642] border border-[#E5E5E5] dark:border-[#293B47] text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>

                  <span className="text-[11px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {activeFrameIdx === 0
                      ? 'Start'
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
                    className="min-h-[36px] px-3 rounded-xl bg-[#F7F7F7] dark:bg-[#233642] border border-[#E5E5E5] dark:border-[#293B47] text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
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
                          ? 'bg-[#58CC02] text-white'
                          : 'bg-[#F1F5F9] dark:bg-[#233642] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]'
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
                              ? 'bg-[#58CC02] text-white'
                              : 'bg-[#F1F5F9] dark:bg-[#233642] text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#E2E8F0]'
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

          <div className="md:col-span-5 space-y-3">
            {lockedOut && (
              <div className="rounded-2xl bg-[#FFE4E6] dark:bg-[#9F1239]/25 border-2 border-[#F43F5E] p-3.5 text-xs font-bold text-[#9F1239] dark:text-[#FDA4AF] flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Out of tries for this run.
                </span>
              </div>
            )}

            <div className="rounded-2xl bg-[#F7F7F7] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#293B47] p-3.5 space-y-1">
              <div className="text-xs font-display font-black text-[#1E293B] dark:text-white">
                Goal
              </div>
              <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                {node.proofGoal}
              </p>
            </div>

            {showBestArrow && (
              <div className="rounded-2xl bg-[#FFF8DC] dark:bg-[#FFC800]/15 border-2 border-[#FFC800] p-3 text-xs font-semibold text-[#78350F] dark:text-[#FDE68A] flex items-start gap-2">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                <span>{node.hintText}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onReset}
                className="px-3 py-2.5 rounded-2xl bg-[#F7F7F7] dark:bg-[#233642] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 active:translate-y-[3px] active:border-b-0 text-xs font-display font-black text-[#1E293B] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={onToggleHint}
                className="px-3 py-2.5 rounded-2xl bg-[#FFC800] border-2 border-[#E5B400] border-b-4 active:translate-y-[3px] active:border-b-0 text-xs font-display font-black text-[#3B2600] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Hint
              </button>
            </div>

            {isCleared ? (
              <div className="w-full py-2.5 px-4 rounded-2xl bg-[#D7FFB8] dark:bg-[#1D351A] border-2 border-[#58CC02] text-[#2F6E00] dark:text-[#A3E635] text-xs font-display font-black inline-flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Checkpoint Cleared</span>
              </div>
            ) : (
              <div className="w-full py-2.5 px-4 rounded-2xl bg-[#F1F5F9] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#293B47] text-[#475569] dark:text-[#94A3B8] text-xs font-display font-bold inline-flex items-center justify-center gap-1.5">
                <Target className="w-4 h-4 text-[#1CB0F6]" />
                <span>Play the best move on the board</span>
              </div>
            )}

            {onAskLoveChessAi && (
              <button
                type="button"
                onClick={() =>
                  onAskLoveChessAi(
                    `What is the strongest move and positional plan here (${node.leakCategory})?`,
                    drillFen
                  )
                }
                className="w-full py-2.5 px-3 rounded-2xl bg-white dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#293B47] border-b-4 active:translate-y-[3px] active:border-b-0 text-[#0E7EB5] dark:text-[#38BDF8] text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Ask Natasha</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Duolingo Bottom Lesson Feedback Banner */}
      <div
        className={`px-5 sm:px-6 py-4 border-t-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          feedback.status === 'pass'
            ? 'bg-[#D7FFB8] dark:bg-[#1D351A] border-[#58CC02]'
            : feedback.status === 'warn'
              ? 'bg-[#FFDFE0] dark:bg-[#3A1E24] border-[#FF4B4B]'
              : 'bg-[#F7F7F7] dark:bg-[#131F24] border-[#E5E5E5] dark:border-[#293B47]'
        }`}
      >
        <div className="space-y-0.5">
          <div
            className={`text-sm font-display font-black ${
              feedback.status === 'pass'
                ? 'text-[#2F6E00] dark:text-[#A3E635]'
                : feedback.status === 'warn'
                  ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                  : 'text-[#1E293B] dark:text-white'
            }`}
          >
            {gradingMove ? 'Checking Move…' : feedback.title}
          </div>
          <div className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
            {gradingMove ? 'Evaluating position accuracy with chess engine…' : feedback.message}
          </div>
        </div>

        <button
          type="button"
          onClick={feedback.status === 'warn' ? onReset : onNextNode}
          className={`px-5 py-2.5 rounded-2xl border-b-4 active:translate-y-[3px] active:border-b-0 text-xs font-display font-black text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0 ${
            feedback.status === 'warn'
              ? 'bg-[#FF4B4B] border-[#EA2B2B]'
              : 'bg-[#58CC02] border-[#46A302]'
          }`}
        >
          <span>{feedback.status === 'warn' ? 'Try Again' : 'Continue'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
