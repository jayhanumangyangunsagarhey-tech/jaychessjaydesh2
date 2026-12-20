import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Layers,
  Lightbulb,
  Radar,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Trophy,
  User,
  Zap,
} from 'lucide-react';
import { BoardThemeId, ChessComDailyPuzzle } from '../types/chess';
import { fetchChessComDailyPuzzle } from '../services/chessComApi';
import {
  BlunderPuzzle,
  BlunderRushBundle,
  extractBlundersFromLast20Games,
  readBlunderRushBest,
  readCachedBlunderRush,
  recordBlunderRushScore,
} from '../services/blunderExtractor';
import {
  PUZZLE_LEVELS,
  PuzzleLevelId,
  TOTAL_VAULT_PUZZLES,
  VaultPuzzle,
  VaultSolutionStep,
  getNextUnsolvedPuzzleId,
  getPuzzleById,
  getRandomUnsolvedPuzzleForLevel,
} from '../data/puzzleVault';
import { playChessSound } from '../utils/sound';
import {
  clearActiveBoardContext,
  publishActiveBoardContext,
} from '../services/activeBoardContext';
import { MascotMood, SpeechBubbleCoach } from './BirdMascot';
import { ChessBoard } from './ChessBoard';
import { LoosePieceRadarDrill } from './LoosePieceRadarDrill';
import { ScrollableDropdown } from './ScrollableDropdown';
import {
  SITE_SETTINGS_EVENT,
  SiteSettings,
  loadSiteSettings,
  readCachedSiteSettings,
} from '../services/siteSettingsService';

interface DailyPuzzleModeProps {
  boardTheme: BoardThemeId;
  connectedUsername?: string;
  mode?: 'rush-only' | 'vault' | 'all';
  initialSubMode?: 'vault' | 'blunder' | 'radar' | 'daily';
  initialSolvedCount?: number;
  initialStreak?: number;
  initialSolvedIds?: number[];
  onProgressChange?: (solved: number, streak: number, solvedIds: number[]) => void;
  onXpEarned?: (xp: number) => void;
  onAnalyzePuzzlePgn: (pgn: string) => void;
}

const GlossyHeart: React.FC<{ lost: boolean }> = ({ lost }) => (
  <svg
    viewBox="0 0 28 26"
    className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 transition-all duration-300 ${
      lost
        ? 'animate-heart-lost text-[#475569]'
        : 'text-[#FF4B4B] drop-shadow-[0_2px_6px_rgba(255,75,75,0.4)]'
    }`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="glossyHeartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF7A7A" />
        <stop offset="50%" stopColor="#FF4B4B" />
        <stop offset="100%" stopColor="#CC1E2B" />
      </linearGradient>
    </defs>
    <path
      d="M14 23.6C13.5 23.6 3.5 16.9 2.1 9.8C1.2 5.2 4.6 1.5 8.8 1.5C11.2 1.5 13 2.8 14 4.5C15 2.8 16.8 1.5 19.2 1.5C23.4 1.5 26.8 5.2 25.9 9.8C24.5 16.9 14.5 23.6 14 23.6Z"
      fill={lost ? '#2A3F4B' : 'url(#glossyHeartGrad)'}
      stroke={lost ? '#3F5867' : '#A61722'}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {!lost && (
      <path
        d="M6.2 6.8C6.6 5 8.1 4 9.7 4.2"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.72"
        fill="none"
      />
    )}
    {lost && (
      <path
        d="M14 4.5 L12.5 10.5 L16 14 L13.5 21.5"
        stroke="#64748B"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    )}
  </svg>
);

const STORAGE_SOLVED_KEY = 'love_chess_puzzles_solved';
const STORAGE_STREAK_KEY = 'love_chess_puzzle_streak';
const STORAGE_SOLVED_IDS_KEY = 'love_chess_solved_puzzle_ids_v1';

function readStoredSolvedIds(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_SOLVED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n) => typeof n === 'number' && Number.isInteger(n) && n > 0);
  } catch {
    return [];
  }
}

export const DailyPuzzleMode: React.FC<DailyPuzzleModeProps> = ({
  boardTheme,
  connectedUsername = '',
  mode = 'all',
  initialSubMode = 'vault',
  initialSolvedCount,
  initialStreak,
  initialSolvedIds,
  onProgressChange,
  onXpEarned,
  onAnalyzePuzzlePgn,
}) => {
  const [solvedIds, setSolvedIds] = useState<number[]>(() => {
    const merged = new Set<number>([...readStoredSolvedIds(), ...(initialSolvedIds ?? [])]);
    return Array.from(merged);
  });

  const [hiddenPuzzleIds, setHiddenPuzzleIds] = useState<number[]>(
    () => readCachedSiteSettings().hiddenPuzzleIds
  );

  const resolvedDefaultSubMode: 'vault' | 'blunder' | 'radar' | 'daily' =
    mode === 'rush-only' ? 'blunder' : mode === 'vault' && initialSubMode === 'blunder' ? 'vault' : initialSubMode;

  const [sourceMode, setSourceMode] = useState<'vault' | 'blunder' | 'radar' | 'daily'>(resolvedDefaultSubMode);
  const [selectedLevel, setSelectedLevel] = useState<PuzzleLevelId>('beginner');
  const [activePuzzleId, setActivePuzzleId] = useState<number>(() => {
    const excluded = new Set<number>([
      ...readStoredSolvedIds(),
      ...(initialSolvedIds ?? []),
      ...readCachedSiteSettings().hiddenPuzzleIds,
    ]);
    return getNextUnsolvedPuzzleId(0, excluded, 'beginner');
  });
  const [jumpInput, setJumpInput] = useState<string>(() => String(activePuzzleId));

  const [vaultPuzzle, setVaultPuzzle] = useState<VaultPuzzle>(() => getPuzzleById(activePuzzleId));
  const [dailyPuzzle, setDailyPuzzle] = useState<ChessComDailyPuzzle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fen, setFen] = useState<string>(vaultPuzzle.fen);
  const [solutionMoves, setSolutionMoves] = useState<VaultSolutionStep[]>(
    vaultPuzzle.solutionMoves
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>(vaultPuzzle.playerColor);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [hintSq, setHintSq] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [moveFrames, setMoveFrames] = useState<
    Array<{ fen: string; lastMove: { from: Square; to: Square } | null; san: string }>
  >(() => [{ fen: vaultPuzzle.fen, lastMove: null, san: '' }]);
  const [viewFrameIdx, setViewFrameIdx] = useState<number | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [boardFlippedOverride, setBoardFlippedOverride] = useState<boolean | null>(null);

  // Blunder-Only Replay Mode state
  const linkedCleanHandle = (() => {
    const raw = (connectedUsername || '').trim();
    return raw.toLowerCase().startsWith('lichess:') ? raw.slice(8).trim() : raw;
  })();
  const [blunderUsername, setBlunderUsername] = useState<string>(linkedCleanHandle || 'Hikaru');
  const [blunderBundle, setBlunderBundle] = useState<BlunderRushBundle | null>(() =>
    linkedCleanHandle ? readCachedBlunderRush(linkedCleanHandle) : null
  );
  const [blunderScanning, setBlunderScanning] = useState(false);
  const [blunderScanProgress, setBlunderScanProgress] = useState({ label: '', percent: 0 });
  const [blunderError, setBlunderError] = useState<string | null>(null);
  const [blunderIdx, setBlunderIdx] = useState(0);
  const [rushFormat, setRushFormat] = useState<'rush3min' | 'practice'>('rush3min');
  const [rushPhase, setRushPhase] = useState<'idle' | 'active' | 'finished'>('idle');
  const [rushTimeLeft, setRushTimeLeft] = useState(180);
  const [rushStrikes, setRushStrikes] = useState(0);
  const [rushScore, setRushScore] = useState(0);
  const [blunderBest, setBlunderBest] = useState(() => readBlunderRushBest());
  const blunderAbortRef = useRef<AbortController | null>(null);

  const [solvedCount, setSolvedCount] = useState<number>(() =>
    Math.max(
      Number(localStorage.getItem(STORAGE_SOLVED_KEY) || '0'),
      initialSolvedCount ?? 0,
      solvedIds.length
    )
  );
  const [streak, setStreak] = useState<number>(() =>
    Math.max(
      Number(localStorage.getItem(STORAGE_STREAK_KEY) || '0'),
      initialStreak ?? 0
    )
  );

  const lastSyncedBlunderRef = useRef<string>(linkedCleanHandle.toLowerCase());
  useEffect(() => {
    if (!linkedCleanHandle) return;
    const key = linkedCleanHandle.toLowerCase();
    if (lastSyncedBlunderRef.current === key) return;
    lastSyncedBlunderRef.current = key;
    setBlunderUsername(linkedCleanHandle);
    const cached = readCachedBlunderRush(linkedCleanHandle);
    if (cached) {
      setBlunderBundle(cached);
    }
  }, [linkedCleanHandle]);

  useEffect(() => {
    return () => {
      blunderAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    void loadSiteSettings().then((s) => {
      setHiddenPuzzleIds(s.hiddenPuzzleIds);
    });
    const onSettingsUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<SiteSettings>).detail ?? readCachedSiteSettings();
      setHiddenPuzzleIds(detail.hiddenPuzzleIds);
    };
    window.addEventListener(SITE_SETTINGS_EVENT, onSettingsUpdate);
    return () => window.removeEventListener(SITE_SETTINGS_EVENT, onSettingsUpdate);
  }, []);

  useEffect(() => {
    if (!initialSolvedIds || initialSolvedIds.length === 0) return;
    setSolvedIds((prev) => {
      const merged = new Set<number>([...prev, ...initialSolvedIds]);
      if (merged.size === prev.length) return prev;
      const arr = Array.from(merged);
      localStorage.setItem(STORAGE_SOLVED_IDS_KEY, JSON.stringify(arr.slice(-2000)));
      return arr;
    });
  }, [initialSolvedIds]);

  useEffect(() => {
    if (typeof initialSolvedCount === 'number' && initialSolvedCount > solvedCount) {
      setSolvedCount(initialSolvedCount);
      localStorage.setItem(STORAGE_SOLVED_KEY, String(initialSolvedCount));
    }
  }, [initialSolvedCount, solvedCount]);

  useEffect(() => {
    if (typeof initialStreak === 'number' && initialStreak > streak) {
      setStreak(initialStreak);
      localStorage.setItem(STORAGE_STREAK_KEY, String(initialStreak));
    }
  }, [initialStreak, streak]);

  // 3-Minute Blitz Rush countdown timer for Blunder Rush
  useEffect(() => {
    if (sourceMode !== 'blunder' || rushFormat !== 'rush3min' || rushPhase !== 'active') {
      return;
    }
    const id = window.setInterval(() => {
      setRushTimeLeft((prev) => {
        if (prev <= 1) {
          setRushPhase('finished');
          playChessSound('gameover');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sourceMode, rushFormat, rushPhase]);

  const activeBlunderPuzzle: BlunderPuzzle | null =
    blunderBundle && blunderBundle.puzzles.length > 0
      ? blunderBundle.puzzles[blunderIdx % blunderBundle.puzzles.length]
      : null;

  const loadBlunderBoard = (puzzle: BlunderPuzzle) => {
    setFen(puzzle.fenBefore);
    setMoveFrames([{ fen: puzzle.fenBefore, lastMove: null, san: '' }]);
    setViewFrameIdx(null);
    setSolutionMoves(puzzle.solutionMoves);
    setPlayerColor(puzzle.playerColor);
    setStepIdx(0);
    setStatus('playing');
    setHintSq(null);
    setLastMove(null);
    setError(null);
    setReplayNonce((n) => n + 1);
  };

  const handleScanLast20Games = async (targetUser = blunderUsername, force = false) => {
    const clean = targetUser.trim();
    if (!clean) {
      setBlunderError('Enter your Chess.com username first.');
      return;
    }
    setBlunderError(null);
    if (!force) {
      const cached = readCachedBlunderRush(clean);
      if (cached && cached.puzzles.length > 0) {
        setBlunderBundle(cached);
        setBlunderIdx(0);
        setRushScore(0);
        setRushStrikes(0);
        setRushTimeLeft(180);
        setRushPhase(rushFormat === 'rush3min' ? 'active' : 'idle');
        loadBlunderBoard(cached.puzzles[0]);
        return;
      }
    }

    blunderAbortRef.current?.abort();
    const controller = new AbortController();
    blunderAbortRef.current = controller;
    setBlunderScanning(true);
    setBlunderScanProgress({ label: `Fetching last 20 games for ${clean}...`, percent: 8 });

    try {
      const bundle = await extractBlundersFromLast20Games(clean, {
        maxGames: 20,
        signal: controller.signal,
        onProgress: (label, percent) => setBlunderScanProgress({ label, percent }),
      });
      setBlunderBundle(bundle);
      setBlunderIdx(0);
      setRushScore(0);
      setRushStrikes(0);
      setRushTimeLeft(180);
      if (bundle.puzzles.length > 0) {
        setRushPhase(rushFormat === 'rush3min' ? 'active' : 'idle');
        loadBlunderBoard(bundle.puzzles[0]);
      } else {
        setRushPhase('idle');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setBlunderError(
          err instanceof Error ? err.message : 'Unable to scan Chess.com games right now.'
        );
      }
    } finally {
      setBlunderScanning(false);
    }
  };

  const loadVaultPuzzle = (id: number) => {
    const clamped = Math.max(1, Math.min(TOTAL_VAULT_PUZZLES, Math.floor(id)));
    if (hiddenPuzzleIds.includes(clamped)) {
      const excluded = new Set<number>([...solvedIds, ...hiddenPuzzleIds]);
      const fallbackId = getNextUnsolvedPuzzleId(clamped, excluded, selectedLevel);
      const fallback = getPuzzleById(fallbackId);
      setSourceMode('vault');
      setSelectedLevel(fallback.level);
      setActivePuzzleId(fallback.id);
      setJumpInput(String(fallback.id));
      setVaultPuzzle(fallback);
      setFen(fallback.fen);
      setMoveFrames([{ fen: fallback.fen, lastMove: null, san: '' }]);
      setViewFrameIdx(null);
      setSolutionMoves(fallback.solutionMoves);
      setPlayerColor(fallback.playerColor);
      setStepIdx(0);
      setStatus('playing');
      setHintSq(null);
      setLastMove(null);
      setError(`Puzzle #${clamped} is currently unavailable. Loaded Puzzle #${fallback.id} instead.`);
      return;
    }
    const p = getPuzzleById(clamped);
    setSourceMode('vault');
    setSelectedLevel(p.level);
    setActivePuzzleId(p.id);
    setJumpInput(String(p.id));
    setVaultPuzzle(p);
    setFen(p.fen);
    setMoveFrames([{ fen: p.fen, lastMove: null, san: '' }]);
    setViewFrameIdx(null);
    setSolutionMoves(p.solutionMoves);
    setPlayerColor(p.playerColor);
    setStepIdx(0);
    setStatus('playing');
    setHintSq(null);
    setLastMove(null);
    setError(null);
  };

  const initDailyPuzzle = (data: ChessComDailyPuzzle) => {
    setDailyPuzzle(data);
    try {
      const baseChess = new Chess(data.fen);
      const pgnChess = new Chess();
      pgnChess.loadPgn(data.pgn);
      const hist = pgnChess.history({ verbose: true });

      let startMoves = hist;
      const fenIndex = hist.findIndex((m) => m.before === data.fen);
      if (fenIndex >= 0) {
        startMoves = hist.slice(fenIndex);
      }

      const mapped: VaultSolutionStep[] = startMoves.map((m) => ({
        from: m.from,
        to: m.to,
        san: m.san,
        promotion: m.promotion as PieceSymbol | undefined,
      }));

      setSolutionMoves(mapped);
      const baseFen = baseChess.fen();
      setFen(baseFen);
      setMoveFrames([{ fen: baseFen, lastMove: null, san: '' }]);
      setViewFrameIdx(null);
      setPlayerColor(baseChess.turn());
      setStepIdx(0);
      setStatus('playing');
      setHintSq(null);
      setLastMove(null);
    } catch {
      setError('Could not parse today’s Chess.com puzzle.');
    }
  };

  const loadDailyPuzzle = async () => {
    setSourceMode('daily');
    if (dailyPuzzle) {
      initDailyPuzzle(dailyPuzzle);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchChessComDailyPuzzle();
      initDailyPuzzle(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Chess.com Daily Puzzle.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sourceMode === 'vault') {
      const excluded = new Set<number>([...solvedIds, ...hiddenPuzzleIds]);
      const firstUnsolved = getNextUnsolvedPuzzleId(0, excluded, 'beginner');
      loadVaultPuzzle(firstUnsolved);
    }
    fetchChessComDailyPuzzle()
      .then((data) => setDailyPuzzle(data))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sourceMode === 'vault' && hiddenPuzzleIds.includes(activePuzzleId)) {
      const excluded = new Set<number>([...solvedIds, ...hiddenPuzzleIds]);
      const nextId = getNextUnsolvedPuzzleId(activePuzzleId, excluded, selectedLevel);
      if (nextId !== activePuzzleId && !hiddenPuzzleIds.includes(nextId)) {
        loadVaultPuzzle(nextId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenPuzzleIds]);

  const recordSolve = () => {
    let nextSolvedIds = solvedIds;
    let isNewSolve = true;
    if (sourceMode === 'vault') {
      if (solvedIds.includes(activePuzzleId)) {
        isNewSolve = false;
      } else {
        nextSolvedIds = [...solvedIds, activePuzzleId].slice(-2000);
        setSolvedIds(nextSolvedIds);
        localStorage.setItem(STORAGE_SOLVED_IDS_KEY, JSON.stringify(nextSolvedIds));
      }
    }

    if (sourceMode === 'blunder') {
      const nextRushScore = rushScore + 1;
      setRushScore(nextRushScore);
      setBlunderBest(recordBlunderRushScore(nextRushScore));
      onXpEarned?.(20);
      if (rushFormat === 'rush3min' && blunderBundle && blunderBundle.puzzles.length > 0) {
        window.setTimeout(() => {
          const nextIdx = blunderIdx + 1;
          if (nextIdx >= blunderBundle.puzzles.length) {
            setRushPhase('finished');
            playChessSound('gameover');
          } else {
            setBlunderIdx(nextIdx);
            loadBlunderBoard(blunderBundle.puzzles[nextIdx]);
          }
        }, 700);
      }
    } else {
      onXpEarned?.(15);
    }

    const nextSolved = isNewSolve ? Math.max(solvedCount + 1, nextSolvedIds.length) : solvedCount;
    const nextStreak = streak + 1;
    setSolvedCount(nextSolved);
    setStreak(nextStreak);
    localStorage.setItem(STORAGE_SOLVED_KEY, String(nextSolved));
    localStorage.setItem(STORAGE_STREAK_KEY, String(nextStreak));
    onProgressChange?.(nextSolved, nextStreak, nextSolvedIds);
  };

  const handleMove = ({
    from,
    to,
    promotion,
  }: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }) => {
    if (status === 'solved' || stepIdx >= solutionMoves.length) return false;
    if (sourceMode === 'blunder' && rushFormat === 'rush3min' && rushPhase === 'finished') {
      return false;
    }

    const expected = solutionMoves[stepIdx];
    const chess = new Chess(fen);
    try {
      const played = chess.move({ from, to, promotion });
      if (!played) return false;

      const isCorrect =
        (played.from === expected.from &&
          played.to === expected.to &&
          (played.promotion ?? undefined) === (expected.promotion ?? undefined)) ||
        chess.isCheckmate();

      if (!isCorrect) {
        playChessSound('blunder');
        setStatus('wrong');
        setStreak(0);
        localStorage.setItem(STORAGE_STREAK_KEY, '0');
        onProgressChange?.(solvedCount, 0, solvedIds);

        if (sourceMode === 'blunder' && rushFormat === 'rush3min' && rushPhase === 'active') {
          const nextStrikes = rushStrikes + 1;
          setRushStrikes(nextStrikes);
          if (nextStrikes >= 3) {
            setRushPhase('finished');
            playChessSound('gameover');
          } else if (blunderBundle && blunderBundle.puzzles.length > 1) {
            window.setTimeout(() => {
              const nextIdx = (blunderIdx + 1) % blunderBundle.puzzles.length;
              setBlunderIdx(nextIdx);
              loadBlunderBoard(blunderBundle.puzzles[nextIdx]);
            }, 650);
          }
        }
        return false;
      }

      setHintSq(null);
      const playedFen = chess.fen();
      const playedLm = { from: played.from, to: played.to };
      setFen(playedFen);
      setLastMove(playedLm);
      setMoveFrames((prev) => [...prev, { fen: playedFen, lastMove: playedLm, san: played.san }]);
      setViewFrameIdx(null);
      setReplayNonce((n) => n + 1);

      if (chess.isCheck()) playChessSound('check');
      else if (played.captured) playChessSound('capture');
      else playChessSound('move');

      const nextIdx = stepIdx + 1;
      if (nextIdx >= solutionMoves.length || chess.isCheckmate()) {
        setStepIdx(nextIdx);
        setStatus('solved');
        playChessSound('brilliant');
        recordSolve();
        return true;
      }

      setStepIdx(nextIdx);
      setStatus('playing');
      const oppMove = solutionMoves[nextIdx];
      setTimeout(() => {
        const replyChess = new Chess(chess.fen());
        const m = replyChess.move({
          from: oppMove.from,
          to: oppMove.to,
          promotion: oppMove.promotion,
        });
        if (m) {
          const replyFen = replyChess.fen();
          const replyLm = { from: m.from, to: m.to };
          setFen(replyFen);
          setLastMove(replyLm);
          setMoveFrames((prev) => [...prev, { fen: replyFen, lastMove: replyLm, san: m.san }]);
          setViewFrameIdx(null);
          setStepIdx(nextIdx + 1);
          playChessSound(
            replyChess.isCheck()
              ? 'check'
              : m.san.includes('O-O')
                ? 'castle'
                : m.captured
                  ? 'capture'
                  : 'move'
          );
          if (nextIdx + 1 >= solutionMoves.length) {
            setStatus('solved');
            playChessSound('brilliant');
            recordSolve();
          }
        }
      }, 340);

      return true;
    } catch {
      return false;
    }
  };

  const handleResetPuzzle = () => {
    if (sourceMode === 'daily') {
      if (dailyPuzzle) initDailyPuzzle(dailyPuzzle);
    } else if (sourceMode === 'blunder') {
      if (activeBlunderPuzzle) loadBlunderBoard(activeBlunderPuzzle);
    } else {
      loadVaultPuzzle(activePuzzleId);
    }
  };

  const handleShowHint = () => {
    const expected = solutionMoves[stepIdx];
    if (expected) setHintSq(expected.from);
  };

  const handleSelectLevel = (levelId: PuzzleLevelId) => {
    setSelectedLevel(levelId);
    const excluded = new Set([...solvedIds, ...hiddenPuzzleIds]);
    const nextId = getNextUnsolvedPuzzleId(0, excluded, levelId);
    loadVaultPuzzle(nextId);
  };

  const handleRandomInLevel = () => {
    const excluded = new Set([...solvedIds, ...hiddenPuzzleIds]);
    const p = getRandomUnsolvedPuzzleForLevel(selectedLevel, excluded, activePuzzleId);
    loadVaultPuzzle(p.id);
  };

  const handleNextPuzzle = () => {
    if (sourceMode === 'blunder' && blunderBundle && blunderBundle.puzzles.length > 0) {
      const nextIdx = (blunderIdx + 1) % blunderBundle.puzzles.length;
      setBlunderIdx(nextIdx);
      loadBlunderBoard(blunderBundle.puzzles[nextIdx]);
      return;
    }
    const excluded = new Set([...solvedIds, ...hiddenPuzzleIds]);
    const nextId = getNextUnsolvedPuzzleId(activePuzzleId, excluded, selectedLevel);
    loadVaultPuzzle(nextId);
  };

  const startFreshBlunderRush = (nextFormat: 'rush3min' | 'practice' = rushFormat) => {
    if (!blunderBundle || blunderBundle.puzzles.length === 0) return;
    setRushFormat(nextFormat);
    setBlunderIdx(0);
    setRushScore(0);
    setRushStrikes(0);
    setRushTimeLeft(180);
    setRushPhase(nextFormat === 'rush3min' ? 'active' : 'idle');
    loadBlunderBoard(blunderBundle.puzzles[0]);
  };

  const activePgn = useMemo(() => {
    if (sourceMode === 'daily') return dailyPuzzle?.pgn;
    if (sourceMode === 'blunder') {
      if (!activeBlunderPuzzle) return undefined;
      return activeBlunderPuzzle.pgn || `[FEN "${activeBlunderPuzzle.fenBefore}"]\n[SetUp "1"]\n*`;
    }
    return vaultPuzzle.pgn;
  }, [sourceMode, dailyPuzzle, activeBlunderPuzzle, vaultPuzzle]);

  const levelDropdownOptions = useMemo(
    () =>
      PUZZLE_LEVELS.map((lvl) => ({
        value: lvl.id,
        label: `${lvl.label} · ELO ${lvl.ratingRange}`,
        badge: `${lvl.count.toLocaleString()} puzzles`,
      })),
    []
  );

  const mascotFeedback = useMemo<{ mood: MascotMood; title: string; message: string }>(() => {
    if (sourceMode === 'blunder') {
      if (!activeBlunderPuzzle) {
        return {
          mood: 'idle',
          title: 'Coach Mark',
          message: blunderScanning
            ? `Scanning **${blunderUsername}'s** last 20 games...`
            : 'Enter a Chess.com username and tap **Extract** to turn recent blunders into a rush.',
        };
      }
      if (status === 'solved') {
        return {
          mood: 'hyped',
          title: `${activeBlunderPuzzle.openingName} · Fixed!`,
          message: `Sharp find — **${activeBlunderPuzzle.bestSan}!!** saves **+${activeBlunderPuzzle.winPctLoss}%** win chance.`,
        };
      }
      if (status === 'wrong') {
        return {
          mood: 'shocked',
          title: `${activeBlunderPuzzle.openingName} · Watch Out!`,
          message: `Yikes! That slips too — find the winning move instead of **${activeBlunderPuzzle.playedSan}??**!`,
        };
      }
      if (stepIdx > 0) {
        return {
          mood: 'encouraging',
          title: `${activeBlunderPuzzle.openingName} · Keep Going`,
          message: `Great start! Finish the **winning tactic** to lock in the save!`,
        };
      }
      return {
        mood: 'idle',
        title: `${activeBlunderPuzzle.openingName} · Puzzle ${blunderIdx + 1}/${blunderBundle?.puzzles.length ?? 1}`,
        message: `${playerColor === 'w' ? 'White' : 'Black'} to move — find the crushing move instead of **${activeBlunderPuzzle.playedSan}??**!`,
      };
    }

    if (status === 'solved') {
      return {
        mood: 'hyped',
        title: 'Tactic Solved!',
        message: '**Clean calculation!** Ready for the next puzzle?',
      };
    }
    if (status === 'wrong') {
      return {
        mood: 'shocked',
        title: 'Try Again!',
        message: 'Hold on — look for a **sharper forcing move**!',
      };
    }
    return {
      mood: stepIdx > 0 ? 'encouraging' : 'idle',
      title: sourceMode === 'daily' ? 'Chess.com Official Daily' : `${vaultPuzzle.source} · ${vaultPuzzle.theme}`,
      message: `${playerColor === 'w' ? 'White' : 'Black'} to move — spot the **winning tactic**!`,
    };
  }, [
    sourceMode,
    activeBlunderPuzzle,
    blunderScanning,
    blunderUsername,
    status,
    stepIdx,
    blunderIdx,
    blunderBundle,
    playerColor,
    vaultPuzzle,
  ]);

  const rushClockUrgent = rushFormat === 'rush3min' && rushTimeLeft > 0 && rushTimeLeft < 30;
  const rushClockProgress = Math.max(0, Math.min(1, rushTimeLeft / 180));
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - rushClockProgress);

  useEffect(() => {
    if (sourceMode === 'radar') {
      clearActiveBoardContext('puzzle-mode');
      return;
    }
    const playedSans = solutionMoves.slice(0, stepIdx).map((s) => s.san).filter(Boolean);
    const label =
      sourceMode === 'blunder'
        ? activeBlunderPuzzle
          ? `Blunder Rush · vs ${activeBlunderPuzzle.opponent}`
          : 'Blunder Rush'
        : sourceMode === 'daily'
          ? 'Chess.com Official Daily Puzzle'
          : `Puzzle Vault · #${vaultPuzzle.id} (${vaultPuzzle.theme})`;

    const remainingSolutionSan = solutionMoves.slice(stepIdx).map((s) => s.san).filter(Boolean);

    publishActiveBoardContext({
      sourceKey: 'puzzle-mode',
      fen,
      movesSan: playedSans,
      lastMoveSan: playedSans[playedSans.length - 1],
      contextLabel: label,
      openingName:
        sourceMode === 'blunder'
          ? activeBlunderPuzzle?.openingName
          : sourceMode === 'vault'
            ? vaultPuzzle.title
            : dailyPuzzle?.title,
      playerColor,
      puzzleSolutionSan: remainingSolutionSan.length > 0 ? remainingSolutionSan : undefined,
    });
  }, [
    sourceMode,
    fen,
    stepIdx,
    solutionMoves,
    activeBlunderPuzzle,
    vaultPuzzle.id,
    vaultPuzzle.theme,
    vaultPuzzle.title,
    dailyPuzzle?.title,
    playerColor,
  ]);

  useEffect(() => {
    return () => clearActiveBoardContext('puzzle-mode');
  }, []);

  const arenaTabs =
    mode === 'rush-only' || mode === 'vault' ? null : (
      <div className="duo-card grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5">
        <button
          type="button"
          onClick={() => loadVaultPuzzle(activePuzzleId)}
          className={`py-2 px-3 text-xs font-display font-extrabold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            sourceMode === 'vault'
              ? 'duo-btn duo-btn-emerald'
              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
          }`}
        >
          Tactical Puzzles
        </button>
        <button
          type="button"
          onClick={() => {
            setSourceMode('blunder');
            if (blunderBundle && blunderBundle.puzzles.length > 0) {
              loadBlunderBoard(blunderBundle.puzzles[blunderIdx % blunderBundle.puzzles.length]);
            }
          }}
          className={`py-2 px-3 text-xs font-display font-extrabold rounded-xl transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
            sourceMode === 'blunder'
              ? 'duo-btn duo-btn-coral'
              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Blunder Rush</span>
        </button>
        <button
          type="button"
          onClick={() => setSourceMode('radar')}
          className={`py-2 px-3 text-xs font-display font-extrabold rounded-xl transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
            sourceMode === 'radar'
              ? 'duo-btn duo-btn-cyan'
              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
          }`}
        >
          <Radar className="w-3.5 h-3.5" />
          <span>5s Loose-Piece Radar</span>
        </button>
        <button
          type="button"
          onClick={loadDailyPuzzle}
          className={`py-2 px-3 text-xs font-display font-extrabold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            sourceMode === 'daily'
              ? 'duo-btn duo-btn-gold'
              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
          }`}
        >
          Chess.com Daily
        </button>
      </div>
    );

  return (
    <div
      className={
        mode === 'vault'
          ? 'w-full space-y-4'
          : 'max-w-[1880px] mx-auto w-full space-y-4'
      }
    >
      {arenaTabs}

      {sourceMode === 'radar' ? (
        <LoosePieceRadarDrill boardTheme={boardTheme} onXpEarned={onXpEarned} />
      ) : (
        <div className="max-w-[1440px] mx-auto w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px] gap-3 lg:gap-5 items-start">
          {/* Left Column: Mascot Speech Bubble + Game Context + Board + Docked Action Bar */}
          <div className="board-col w-full max-w-[min(96vw,720px)] lg:w-[min(calc(100dvh-150px),100%,720px)] lg:max-w-full lg:min-w-[380px] mx-auto space-y-2.5 box-border">
            <SpeechBubbleCoach
              mood={mascotFeedback.mood}
              title={mascotFeedback.title}
              message={mascotFeedback.message}
            />

            {sourceMode === 'blunder' && activeBlunderPuzzle && (
              <div className="duo-card flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-bold w-full box-border overflow-hidden">
                <div className="min-w-0 truncate text-[#1E293B] dark:text-white">
                  vs {activeBlunderPuzzle.opponent} ({activeBlunderPuzzle.opponentRating}) · Move{' '}
                  {activeBlunderPuzzle.moveNumber} · You played{' '}
                  <span className="font-mono font-black text-[#FF4B4B]">
                    {activeBlunderPuzzle.playedSan}??
                  </span>
                </div>
                <span className="font-mono font-black text-[#1CB0F6] px-2 py-0.5 rounded-lg bg-[#1CB0F6]/12 shrink-0 tabular-nums">
                  {activeBlunderPuzzle.evalBeforeText}
                </span>
              </div>
            )}

            {(() => {
              const maxFrame = Math.max(0, moveFrames.length - 1);
              const activeFrameIdx =
                viewFrameIdx !== null ? Math.min(viewFrameIdx, maxFrame) : maxFrame;
              const isViewingLatest = viewFrameIdx === null || viewFrameIdx >= maxFrame;
              const displayFen = moveFrames[activeFrameIdx]?.fen ?? fen;
              const displayLastMove =
                activeFrameIdx === 0 ? null : moveFrames[activeFrameIdx]?.lastMove ?? lastMove;

              return (
                <>
                  <div className="relative w-full aspect-square">
                    <ChessBoard
                      fen={displayFen}
                      flipped={
                        boardFlippedOverride !== null ? boardFlippedOverride : playerColor === 'b'
                      }
                      theme={boardTheme}
                      interactive={
                        !loading &&
                        status !== 'solved' &&
                        isViewingLatest &&
                        !(
                          sourceMode === 'blunder' &&
                          (!activeBlunderPuzzle ||
                            (rushFormat === 'rush3min' && rushPhase === 'finished'))
                        )
                      }
                      allowedColor={playerColor}
                      lastMove={displayLastMove}
                      classificationBadge={
                        isViewingLatest && status === 'solved' && displayLastMove
                          ? { square: displayLastMove.to, classification: 'brilliant' }
                          : isViewingLatest && status === 'wrong' && displayLastMove
                            ? { square: displayLastMove.to, classification: 'blunder' }
                            : null
                      }
                      hintSquare={isViewingLatest ? hintSq : null}
                      replayNonce={replayNonce}
                      onMove={handleMove}
                    />
                  </div>

                  {/* Move History Strip + Backward / Forward Navigation */}
                  <div className="w-full max-w-full box-border rounded-2xl bg-[#EAEFF4] dark:bg-[#0F191E] border-2 border-[#DCE2E8] dark:border-[#233642] p-1.5 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const target = Math.max(0, activeFrameIdx - 1);
                          setViewFrameIdx(target >= maxFrame ? null : target);
                        }}
                        disabled={activeFrameIdx <= 0}
                        aria-label="Previous move"
                        className="duo-btn duo-btn-slate min-h-[38px] px-3 rounded-xl disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center justify-center gap-1 text-xs font-display font-extrabold"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Prev</span>
                      </button>

                      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar px-1">
                        {moveFrames.length <= 1 ? (
                          <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] mx-auto">
                            Moves appear here as you play
                          </span>
                        ) : (
                          moveFrames.slice(1).map((fr, idx) => {
                            const ply = idx + 1;
                            const active = activeFrameIdx === ply;
                            return (
                              <button
                                key={`${ply}-${fr.san}`}
                                type="button"
                                onClick={() => setViewFrameIdx(ply >= maxFrame ? null : ply)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#58CC02] text-white'
                                    : 'bg-white dark:bg-[#1B2B34] text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#DCE2E8] dark:hover:bg-[#233642]'
                                }`}
                              >
                                {ply}. {fr.san}
                              </button>
                            );
                          })
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (viewFrameIdx === null) return;
                          const target = activeFrameIdx + 1;
                          setViewFrameIdx(target >= maxFrame ? null : target);
                        }}
                        disabled={isViewingLatest}
                        aria-label="Next move"
                        className="duo-btn duo-btn-slate min-h-[38px] px-3 rounded-xl disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center justify-center gap-1 text-xs font-display font-extrabold"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}

            {/* Docked Primary Puzzle Control Bar Directly Below Chessboard */}
            <div className="w-full max-w-full box-border rounded-2xl bg-[#EAEFF4] dark:bg-[#0F191E] border-2 border-[#DCE2E8] dark:border-[#233642] p-1.5 pb-2.5 grid grid-cols-4 gap-1.5 shrink-0 shadow-inner">
              {/* Reset (↺) */}
              <button
                type="button"
                onClick={handleResetPuzzle}
                disabled={loading}
                title="Reset Puzzle (↺)"
                aria-label="Reset Puzzle"
                className="duo-btn duo-btn-slate min-h-[48px] w-full min-w-0 px-1.5 sm:px-2.5 rounded-xl disabled:opacity-45 cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[11px] sm:text-xs font-display font-extrabold whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-[#1CB0F6] shrink-0" />
                <span>Reset</span>
              </button>

              {/* Flip Board (⇄) */}
              <button
                type="button"
                onClick={() => setBoardFlippedOverride((prev) => (prev === null ? !(playerColor === 'b') : !prev))}
                title="Flip Board (⇄)"
                aria-label="Flip Board"
                className="duo-btn duo-btn-slate min-h-[48px] w-full min-w-0 px-1.5 sm:px-2.5 rounded-xl cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[11px] sm:text-xs font-display font-extrabold whitespace-nowrap"
              >
                <ArrowLeftRight className="w-4 h-4 text-[#FFC800] shrink-0" />
                <span>Flip</span>
              </button>

              {/* Show / Hide Hint (💡) */}
              <button
                type="button"
                onClick={handleShowHint}
                disabled={status === 'solved' || loading}
                title="Show Hint (💡)"
                aria-label="Show Hint"
                className="duo-btn duo-btn-gold min-h-[48px] w-full min-w-0 px-1.5 sm:px-2.5 rounded-xl disabled:opacity-45 cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[11px] sm:text-xs font-display font-extrabold whitespace-nowrap"
              >
                <Lightbulb className="w-4 h-4 shrink-0 fill-current" />
                <span>{hintSq ? 'Hide' : 'Hint'}</span>
              </button>

              {/* Next Puzzle (Next →) */}
              <button
                type="button"
                onClick={handleNextPuzzle}
                disabled={loading || (rushFormat === 'rush3min' && rushPhase === 'finished')}
                title="Next Puzzle (Next →)"
                aria-label="Next Puzzle"
                className="duo-btn duo-btn-emerald min-h-[48px] w-full min-w-0 px-1.5 sm:px-2.5 rounded-xl disabled:opacity-45 cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[11px] sm:text-xs font-display font-extrabold whitespace-nowrap"
              >
                <ArrowRight className="w-4 h-4 shrink-0 sm:order-2" />
                <span className="sm:hidden">Next</span>
                <span className="hidden sm:inline sm:order-1">Next Puzzle</span>
              </button>
            </div>

            {/* Quick Open in Review row */}
            {activePgn && (
              <div className="w-full max-w-full box-border pb-1.5 flex items-center pt-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onAnalyzePuzzlePgn(activePgn)}
                  className="duo-btn duo-btn-slate min-h-[40px] w-full px-3 py-1.5 rounded-xl text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-[#58CC02] shrink-0" />
                  <span>Open in Review</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Apple Books-Inspired Editorial Sidebar for Vault/Daily, or Blunder Telemetry */}
          <aside
            className={
              sourceMode === 'blunder'
                ? 'duo-card p-5 sm:p-6 space-y-5'
                : 'rounded-2xl bg-white dark:bg-[#1B1E23] border border-[#E2E8F0] dark:border-[#2E3238] p-5 sm:p-6 space-y-5'
            }
          >
            {mode === 'vault' && (
              <div
                role="tablist"
                aria-label="Puzzle mode"
                className="rounded-full bg-[#F1F5F9] dark:bg-[#13161A] border border-[#E2E8F0] dark:border-[#2A2E35] p-1 grid grid-cols-2 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceMode === 'vault'}
                  onClick={() => loadVaultPuzzle(activePuzzleId)}
                  className={`min-h-[34px] py-1.5 px-3 text-xs font-semibold rounded-full transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    sourceMode === 'vault'
                      ? 'bg-[#0F172A] dark:bg-[#065F46] text-white'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  Tactical Vault
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceMode === 'daily'}
                  onClick={loadDailyPuzzle}
                  className={`min-h-[34px] py-1.5 px-3 text-xs font-semibold rounded-full transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    sourceMode === 'daily'
                      ? 'bg-[#0F172A] dark:bg-[#065F46] text-white'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  Chess.com Daily
                </button>
              </div>
            )}

            {/* Header & Compact Hairline Stats Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E2E8F0] dark:border-[#2E3238] pb-4">
              <div className="min-w-0">
                <h1
                  className={
                    sourceMode === 'blunder'
                      ? 'text-xl sm:text-2xl font-display font-extrabold text-[#1E293B] dark:text-white leading-tight'
                      : 'text-lg sm:text-[19px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-snug'
                  }
                >
                  {sourceMode === 'blunder'
                    ? 'Blunder-Only Daily Rush'
                    : sourceMode === 'daily'
                      ? 'Chess.com Official Daily'
                      : 'Tactical Training Vault'}
                </h1>
                {sourceMode === 'blunder' && (
                  <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    Fix your real recent mistakes against the clock
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#14171B] border border-[#E2E8F0] dark:border-[#2E3238] text-[#334155] dark:text-[#CBD5E1] text-[11px] font-medium tabular-nums">
                  <Flame className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8]" />
                  <span>{streak} Streak</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#14171B] border border-[#E2E8F0] dark:border-[#2E3238] text-[#334155] dark:text-[#CBD5E1] text-[11px] font-medium tabular-nums">
                  <CheckCircle2 className="w-3 h-3 text-[#059669] dark:text-[#34D399]" />
                  <span>{solvedCount} Solved</span>
                </span>
              </div>
            </div>

            {/* Blunder-Only Daily Rush Controls & Telemetry */}
            {sourceMode === 'blunder' && (
              <div className="space-y-4 w-full max-w-full box-border">
                {/* Sleek Username & Extraction Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleScanLast20Games(blunderUsername, true);
                  }}
                  className="flex items-center gap-2 w-full min-w-0"
                >
                  <div className="relative flex-1 min-w-0 flex items-center rounded-full bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] focus-within:border-[#1CB0F6] transition-colors px-1.5 py-1">
                    <span className="w-7 h-7 rounded-full bg-[#1CB0F6]/15 border border-[#1CB0F6]/40 flex items-center justify-center text-[#1CB0F6] shrink-0">
                      <User className="w-3.5 h-3.5" />
                    </span>
                    <input
                      type="text"
                      value={blunderUsername}
                      onChange={(e) => setBlunderUsername(e.target.value)}
                      placeholder="Chess.com username..."
                      aria-label="Chess.com username for blunder extraction"
                      className="flex-1 min-w-0 bg-transparent px-2.5 py-1 text-xs sm:text-sm font-bold text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={blunderScanning}
                    className="relative overflow-hidden duo-btn duo-btn-cyan min-h-[42px] px-4 py-2 rounded-full text-xs sm:text-sm font-display font-extrabold whitespace-nowrap cursor-pointer shrink-0 disabled:opacity-75"
                  >
                    {blunderScanning && (
                      <span
                        aria-hidden="true"
                        className="animate-btn-shimmer pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                      />
                    )}
                    <span>{blunderScanning ? 'Scanning...' : 'Extract'}</span>
                  </button>
                </form>

                {blunderScanning && (
                  <div className="duo-card-inset p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#1CB0F6]">
                      <span className="truncate">{blunderScanProgress.label}</span>
                      <span className="font-mono tabular-nums">{blunderScanProgress.percent}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#DCE2E8] dark:bg-[#1C2B33] overflow-hidden">
                      <div
                        className="relative w-full h-full bg-[#1CB0F6] rounded-full origin-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform overflow-hidden"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, blunderScanProgress.percent / 100))})` }}
                      >
                        <span
                          aria-hidden="true"
                          className="animate-liquid-shine absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {blunderError && (
                  <div className="rounded-2xl bg-[#FFECEC] dark:bg-[#FF4B4B]/15 border-2 border-[#FF4B4B]/45 p-3.5 text-xs font-bold text-[#C41C1C] dark:text-[#FCA5A5]">
                    {blunderError}
                  </div>
                )}

                {blunderBundle && blunderBundle.puzzles.length > 0 ? (
                  <div className="space-y-4">
                    {/* Segmented Mode Switcher */}
                    <div className="duo-card-inset w-full max-w-full box-border overflow-hidden grid grid-cols-2 gap-1.5 sm:gap-2 p-1.5">
                      <button
                        type="button"
                        onClick={() => startFreshBlunderRush('rush3min')}
                        className={`min-h-[42px] w-full min-w-0 py-2 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all ${
                          rushFormat === 'rush3min'
                            ? 'duo-btn duo-btn-coral'
                            : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span className="truncate">3-Min Rush (3 Lives)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => startFreshBlunderRush('practice')}
                        className={`min-h-[42px] w-full min-w-0 py-2 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all ${
                          rushFormat === 'practice'
                            ? 'duo-btn duo-btn-cyan'
                            : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span className="truncate">Mistake Deck ({blunderBundle.puzzles.length})</span>
                      </button>
                    </div>

                    {/* Live Rush Telemetry HUD */}
                    {rushFormat === 'rush3min' && (
                      <div className="duo-card-inset grid grid-cols-3 gap-1.5 sm:gap-2.5 p-2.5 items-stretch text-center">
                        {/* Countdown Clock with Circular SVG Ring */}
                        <div className="flex flex-col items-center justify-between gap-1 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] truncate w-full">
                            Clock
                          </span>
                          <div
                            className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl border-2 transition-colors max-w-full ${
                              rushClockUrgent
                                ? 'bg-[#FF4B4B]/18 border-[#FF4B4B] text-[#FF4B4B] animate-clock-urgent'
                                : 'bg-white dark:bg-[#1C2B33] border-[#DCE2E8] dark:border-[#2A3F4B] text-[#1CB0F6]'
                            }`}
                          >
                            <svg viewBox="0 0 38 38" className="w-4 h-4 -rotate-90 shrink-0" aria-hidden="true">
                              <circle
                                cx="19"
                                cy="19"
                                r={ringRadius}
                                fill="none"
                                stroke="currentColor"
                                strokeOpacity="0.2"
                                strokeWidth="3.5"
                              />
                              <circle
                                cx="19"
                                cy="19"
                                r={ringRadius}
                                fill="none"
                                stroke={rushClockUrgent ? '#FF4B4B' : '#1CB0F6'}
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                strokeDasharray={ringCircumference}
                                strokeDashoffset={ringDashOffset}
                                className="transition-all duration-700"
                              />
                            </svg>
                            <span className="text-xs font-mono font-black tabular-nums whitespace-nowrap">
                              {Math.floor(rushTimeLeft / 60)}:{String(rushTimeLeft % 60).padStart(2, '0')}
                            </span>
                          </div>
                        </div>

                        {/* 3-Lives Glossy Heart Meter */}
                        <div className="flex flex-col items-center justify-between gap-1 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] truncate w-full">
                            Lives
                          </span>
                          <div className="flex items-center justify-center gap-0.5 sm:gap-1 py-1 min-h-[28px]">
                            {[0, 1, 2].map((i) => (
                              <GlossyHeart key={i} lost={i >= 3 - rushStrikes} />
                            ))}
                          </div>
                        </div>

                        {/* Rush · Daily Best Trophy */}
                        <div className="flex flex-col items-center justify-between gap-1 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] truncate w-full">
                            Rush / Best
                          </span>
                          <div className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl bg-white dark:bg-[#1C2B33] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-xs font-mono font-black text-[#FFC800] tabular-nums max-w-full">
                            <Trophy className="w-3.5 h-3.5 shrink-0" />
                            <span className="whitespace-nowrap">
                              {rushScore} / {blunderBest.dailyBest}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {rushPhase === 'finished' && rushFormat === 'rush3min' && (
                      <div className="rounded-2xl bg-[#FFF9DF] dark:bg-[#FFC800]/12 border-2 border-[#FFC800]/55 p-5 text-center space-y-3">
                        <Trophy className="w-9 h-9 text-[#FFC800] mx-auto" />
                        <div className="text-lg font-display font-extrabold text-[#1E293B] dark:text-white">
                          Blunder Rush Complete · {rushScore} Fixed!
                        </div>
                        <div className="text-xs font-bold text-[#64748B] dark:text-[#CBD5E1] tabular-nums">
                          Daily Best: {blunderBest.dailyBest} · All-Time Best: {blunderBest.allTimeBest}
                        </div>
                        <button
                          type="button"
                          onClick={() => startFreshBlunderRush('rush3min')}
                          className="duo-btn duo-btn-emerald px-6 py-2.5 rounded-2xl text-xs font-display font-extrabold cursor-pointer"
                        >
                          Run Again
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  !blunderScanning && (
                    <div className="duo-card-inset p-4 text-xs font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                      {blunderBundle
                        ? `Clean sheet! Zero major blunders detected across ${blunderBundle.gamesScanned} recent games for ${blunderBundle.username}.`
                        : 'Enter your Chess.com username and tap "Extract" to turn mistakes from your last 20 games into a personalized rush.'}
                    </div>
                  )
                )}
              </div>
            )}

            {/* Aligned Hairline Level & Puzzle Jump Toolbar (Vault only) */}
            {sourceMode === 'vault' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <ScrollableDropdown
                  variant="editorial"
                  showSelectedSublabel={false}
                  options={levelDropdownOptions}
                  value={selectedLevel}
                  onChange={(val) => handleSelectLevel(val as PuzzleLevelId)}
                  ariaLabel="Select your puzzle level"
                  className="flex-1 min-w-0"
                  buttonClassName="min-h-[38px] py-2 px-3 rounded-xl"
                  menuWidth="wide"
                />

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const num = Number(jumpInput);
                    if (!Number.isNaN(num)) loadVaultPuzzle(num);
                  }}
                  className="inline-flex items-center rounded-xl bg-[#F8FAFC] dark:bg-[#14171B] border border-[#E2E8F0] dark:border-[#2E3238] overflow-hidden shrink-0 h-[38px]"
                >
                  <span className="pl-2.5 pr-1 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] select-none">
                    #
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={TOTAL_VAULT_PUZZLES}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    className="w-16 py-1.5 pr-1.5 bg-transparent text-xs font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none"
                    aria-label="Jump to puzzle number"
                  />
                  <button
                    type="submit"
                    className="h-full px-3 border-l border-[#E2E8F0] dark:border-[#2E3238] bg-white dark:bg-[#1F2329] hover:bg-[#F1F5F9] dark:hover:bg-[#282D35] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Go
                  </button>
                </form>
              </div>
            )}

            {/* Editorial Tactical Mission Card */}
            {(sourceMode !== 'blunder' || activeBlunderPuzzle) && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#15181C] border border-[#E2E8F0] dark:border-[#2E3238] p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        {sourceMode === 'daily'
                          ? 'Chess.com Official Daily'
                          : sourceMode === 'blunder' && activeBlunderPuzzle
                            ? `${activeBlunderPuzzle.openingName} · Puzzle ${blunderIdx + 1}/${blunderBundle?.puzzles.length}`
                            : vaultPuzzle.source}
                      </div>

                      <h2 className="font-serif text-[19px] sm:text-[21px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                        {sourceMode === 'daily'
                          ? loading
                            ? 'Loading Daily Puzzle...'
                            : dailyPuzzle?.title || 'Daily Tactical Puzzle'
                          : sourceMode === 'blunder' && activeBlunderPuzzle
                            ? `Fix ${activeBlunderPuzzle.playedSan}`
                            : vaultPuzzle.title}
                      </h2>

                      {sourceMode === 'vault' && (
                        <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                          <span>Rating {vaultPuzzle.rating}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{vaultPuzzle.theme}</span>
                        </div>
                      )}
                      {sourceMode === 'blunder' && activeBlunderPuzzle && (
                        <div className="text-[11.5px] font-mono font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                          {activeBlunderPuzzle.severity.toUpperCase()} ??
                        </div>
                      )}
                    </div>

                    {sourceMode === 'vault' ? (
                      <button
                        type="button"
                        onClick={handleRandomInLevel}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1B1E23] hover:bg-[#F1F5F9] dark:hover:bg-[#242830] border border-[#E2E8F0] dark:border-[#2E3238] text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                        title="Random Puzzle in This Level"
                      >
                        <Shuffle className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8]" />
                        <span>Random</span>
                      </button>
                    ) : sourceMode === 'daily' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLoading(true);
                          fetchChessComDailyPuzzle()
                            .then((data) => initDailyPuzzle(data))
                            .catch((err) =>
                              setError(
                                err instanceof Error ? err.message : 'Unable to load Chess.com Daily Puzzle.'
                              )
                            )
                            .finally(() => setLoading(false));
                        }}
                        disabled={loading}
                        className="w-8 h-8 rounded-lg bg-white dark:bg-[#1B1E23] hover:bg-[#F1F5F9] dark:hover:bg-[#242830] border border-[#E2E8F0] dark:border-[#2E3238] text-[#475569] dark:text-[#CBD5E1] flex items-center justify-center cursor-pointer shrink-0"
                        title="Reload Daily Puzzle"
                        aria-label="Reload Daily Puzzle"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      </button>
                    ) : null}
                  </div>

                  {error ? (
                    <div className="rounded-lg bg-[#FEF2F2] dark:bg-[#2A1718] border border-[#FECACA] dark:border-[#5C2629] px-3 py-2 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
                      {error}
                    </div>
                  ) : (
                    <>
                      {/* Soft restrained 1px feedback banner */}
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs font-medium flex items-center gap-2 ${
                          status === 'solved'
                            ? 'bg-[#ECFDF5] dark:bg-[#122920] border-[#A7F3D0] dark:border-[#1E4D3B] text-[#065F46] dark:text-[#6EE7B7]'
                            : status === 'wrong'
                              ? 'bg-[#FEF2F2] dark:bg-[#2A1718] border-[#FECACA] dark:border-[#5C2629] text-[#991B1B] dark:text-[#FCA5A5]'
                              : 'bg-white dark:bg-[#1B1E23] border-[#E2E8F0] dark:border-[#2E3238] text-[#334155] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {status === 'solved' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                            <span>
                              {sourceMode === 'blunder' && activeBlunderPuzzle
                                ? `Fixed! ${activeBlunderPuzzle.bestSan} rescued ${activeBlunderPuzzle.winPctLoss}% win chance.`
                                : 'Puzzle solved — clean calculation.'}
                            </span>
                          </>
                        ) : status === 'wrong' ? (
                          <span>Not quite — look for a sharper move!</span>
                        ) : (
                          <span>
                            {playerColor === 'w' ? 'White to move' : 'Black to move'} —{' '}
                            {sourceMode === 'blunder' && activeBlunderPuzzle
                              ? `Find the winning move instead of ${activeBlunderPuzzle.playedSan}`
                              : 'Find the winning tactic'}
                          </span>
                        )}
                      </div>

                      {/* Slim Segmented Winning Line Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                          <span>Winning Line Progress</span>
                        </div>
                        <div
                          className="grid gap-1.5"
                          style={{
                            gridTemplateColumns: `repeat(${Math.max(1, solutionMoves.length)}, minmax(0, 1fr))`,
                          }}
                        >
                          {Array.from({ length: Math.max(1, solutionMoves.length) }).map((_, idx) => {
                            const done = idx < stepIdx || status === 'solved';
                            return (
                              <div
                                key={idx}
                                className={`h-1.5 rounded-full transition-colors duration-150 ${
                                  done
                                    ? 'bg-[#059669] dark:bg-[#10B981]'
                                    : 'bg-[#E2E8F0] dark:bg-[#2A2E35]'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Hierarchical Editorial Bottom Actions: 1 Primary CTA + Compact Hairline Icon Controls */}
                {!error && (
                  <div className="w-full flex items-center gap-2 pt-0.5">
                    {(sourceMode === 'vault' || (sourceMode === 'blunder' && activeBlunderPuzzle)) && (
                      <button
                        type="button"
                        onClick={handleNextPuzzle}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#065F46] hover:bg-[#047857] dark:bg-[#059669] dark:hover:bg-[#10B981] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Next Puzzle</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}

                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleShowHint}
                        disabled={status === 'solved' || loading}
                        title="Show Hint"
                        aria-label="Show Hint"
                        className="w-[42px] h-[42px] rounded-xl bg-white dark:bg-[#1C1F24] hover:bg-[#F8FAFC] dark:hover:bg-[#242830] border border-[#E2E8F0] dark:border-[#2E3238] text-[#475569] dark:text-[#CBD5E1] disabled:opacity-40 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Lightbulb className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleResetPuzzle}
                        disabled={loading}
                        title="Reset Puzzle"
                        aria-label="Reset Puzzle"
                        className="w-[42px] h-[42px] rounded-xl bg-white dark:bg-[#1C1F24] hover:bg-[#F8FAFC] dark:hover:bg-[#242830] border border-[#E2E8F0] dark:border-[#2E3238] text-[#475569] dark:text-[#CBD5E1] disabled:opacity-40 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>

                      {activePgn && (
                        <button
                          type="button"
                          onClick={() => onAnalyzePuzzlePgn(activePgn)}
                          title="Inspect in Game Review"
                          aria-label="Inspect in Game Review"
                          className="w-[42px] h-[42px] rounded-xl bg-white dark:bg-[#1C1F24] hover:bg-[#F8FAFC] dark:hover:bg-[#242830] border border-[#E2E8F0] dark:border-[#2E3238] text-[#475569] dark:text-[#CBD5E1] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Search className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {sourceMode === 'daily' && dailyPuzzle?.url && (
                  <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#2E3238]">
                    <a
                      href={dailyPuzzle.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#065F46] dark:text-[#34D399] hover:underline"
                    >
                      <span>View Puzzle on Chess.com</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};

