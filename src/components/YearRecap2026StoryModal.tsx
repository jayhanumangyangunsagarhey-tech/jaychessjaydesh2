import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  ChessComGame,
  ChessComProfile,
  ChessComStats,
} from '../types/chess';
import {
  fetchChessComArchiveGames,
  formatChessComOutcome,
} from '../services/chessComApi';
import { OpeningStat, PlayerStudyReport } from '../services/playerStudy';
import { detectOpeningFromMoves, OPENING_BOOK } from '../engine/openings';
import { usePrefersReducedMotion } from '../lib/motionTokens';
import { OpeningMiniBoard } from './OpeningMiniBoard';
import { PlayerAvatar } from './PlayerAvatar';

/**
 * 2026 Year Recap remains active through January 15, 2027 (local time)
 * and hides automatically starting January 16, 2027.
 */
export function is2026RecapAvailable(now: Date = new Date()): boolean {
  const start = new Date(2026, 0, 1, 0, 0, 0, 0).getTime();
  const end = new Date(2027, 0, 15, 23, 59, 59, 999).getTime();
  const ts = now.getTime();
  return ts >= start && ts <= end;
}

const YEAR_2026_START_SEC = Math.floor(Date.UTC(2026, 0, 1, 0, 0, 0) / 1000);
const YEAR_2026_END_SEC = Math.floor(Date.UTC(2026, 11, 31, 23, 59, 59) / 1000);
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SLIDE_DURATION_MS = 6000;
const TOTAL_SLIDES = 6;

interface OpeningSpotlight {
  name: string;
  eco: string;
  games: number;
  wins: number;
  winRate: number;
  fen: string;
  flipped: boolean;
  highlightSquares: string[];
}

interface BestWinSpotlight {
  opponent: string;
  opponentRating: number;
  playerRating: number;
  timeClass: string;
  dateLabel: string;
  game: ChessComGame;
}

export interface YearRecap2026Data {
  username: string;
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  whiteGames: number;
  whiteWinRate: number;
  blackGames: number;
  blackWinRate: number;
  decisiveRate: number;
  activeMonthsCount: number;
  monthlyCounts: number[];
  peakMonthIdx: number;
  peakMonthCount: number;
  totalMovesPlayed: number;
  longestGameMoves: number;
  bestWin: BestWinSpotlight | null;
  topWhiteOpening: OpeningSpotlight | null;
  topBlackOpening: OpeningSpotlight | null;
  favoriteTimeClass: string;
  peakRatingValue: number;
  peakRatingLabel: string;
}

const recapCache = new Map<string, { signature: string; data: YearRecap2026Data }>();

function extractSanMovesFast(pgn?: string): string[] {
  if (!pgn) return [];
  const bodyIdx = pgn.indexOf('\n\n');
  const body = bodyIdx >= 0 ? pgn.slice(bodyIdx + 2) : pgn;
  const cleaned = body
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\$\d+/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, ' ');
  const tokens = cleaned.trim().split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!t || t === '...') continue;
    out.push(t);
  }
  return out;
}

function cleanEcoName(ecoUrl?: string): string {
  if (!ecoUrl) return '';
  const slug = ecoUrl.split('/openings/')[1];
  if (!slug) return '';
  return slug
    .replace(/\.\.\..*$/, '')
    .replace(/-\d+\..*$/, '')
    .replace(/-/g, ' ')
    .trim();
}

function buildOpeningFen(openingName: string, sampleMoves: string[], flipped: boolean): {
  fen: string;
  highlightSquares: string[];
} {
  const bookEntry = OPENING_BOOK.find(
    (entry) =>
      entry.name.toLowerCase() === openingName.toLowerCase() ||
      openingName.toLowerCase().includes(entry.name.toLowerCase())
  );
  const sans = bookEntry ? bookEntry.moves.split(/\s+/) : sampleMoves.slice(0, 8);
  const chess = new Chess();
  let lastFrom = '';
  let lastTo = '';
  for (let i = 0; i < Math.min(sans.length, 10); i++) {
    try {
      const mv = chess.move(sans[i]);
      if (!mv) break;
      lastFrom = mv.from;
      lastTo = mv.to;
    } catch {
      break;
    }
  }
  if (lastFrom && lastTo) {
    return { fen: chess.fen(), highlightSquares: [lastFrom, lastTo] };
  }
  const fallback = new Chess();
  try {
    if (flipped) {
      fallback.move('e4');
      fallback.move('c5');
      return { fen: fallback.fen(), highlightSquares: ['c7', 'c5'] };
    }
    fallback.move('e4');
    fallback.move('e5');
    fallback.move('Nf3');
    return { fen: fallback.fen(), highlightSquares: ['g1', 'f3'] };
  } catch {
    return { fen: fallback.fen(), highlightSquares: [] };
  }
}

function compute2026RecapData(
  username: string,
  games2026: ChessComGame[],
  stats: ChessComStats | null,
  studyReport: PlayerStudyReport | null
): YearRecap2026Data {
  const targetLower = username.trim().toLowerCase();
  const seenUrls = new Set<string>();
  const uniqueGames: ChessComGame[] = [];

  for (const g of games2026) {
    if (g.rules && g.rules !== 'chess') continue;
    if (g.end_time < YEAR_2026_START_SEC || g.end_time > YEAR_2026_END_SEC) continue;
    const key = g.url || `${g.end_time}-${g.white.username}-${g.black.username}`;
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    uniqueGames.push(g);
  }

  let wins = 0;
  let losses = 0;
  let draws = 0;
  let whiteGames = 0;
  let whiteWins = 0;
  let blackGames = 0;
  let blackWins = 0;
  let totalMovesPlayed = 0;
  let longestGameMoves = 0;

  const monthlyCounts = new Array(12).fill(0);
  const timeClassCounts = new Map<string, number>();
  const whiteOpenings = new Map<string, { eco: string; games: number; wins: number; sampleMoves: string[] }>();
  const blackOpenings = new Map<string, { eco: string; games: number; wins: number; sampleMoves: string[] }>();
  let bestWin: BestWinSpotlight | null = null;

  for (const g of uniqueGames) {
    const isWhite = g.white.username.toLowerCase() === targetLower;
    const me = isWhite ? g.white : g.black;
    const opp = isWhite ? g.black : g.white;
    const outcome = formatChessComOutcome(me.result);

    if (outcome === 'Win') wins += 1;
    else if (outcome === 'Loss') losses += 1;
    else draws += 1;

    if (isWhite) {
      whiteGames += 1;
      if (outcome === 'Win') whiteWins += 1;
    } else {
      blackGames += 1;
      if (outcome === 'Win') blackWins += 1;
    }

    const d = new Date(g.end_time * 1000);
    if (d.getUTCFullYear() === 2026) {
      monthlyCounts[d.getUTCMonth()] += 1;
    }

    const tc = (g.time_class || 'blitz').toLowerCase();
    timeClassCounts.set(tc, (timeClassCounts.get(tc) ?? 0) + 1);

    const sans = extractSanMovesFast(g.pgn);
    const fullMoves = Math.ceil(sans.length / 2);
    const myMoves = Math.ceil((isWhite ? sans.length + 1 : sans.length) / 2);
    totalMovesPlayed += myMoves;
    if (fullMoves > longestGameMoves) {
      longestGameMoves = fullMoves;
    }

    if (outcome === 'Win' && opp.rating > (bestWin?.opponentRating ?? 0)) {
      bestWin = {
        opponent: opp.username,
        opponentRating: opp.rating,
        playerRating: me.rating,
        timeClass: g.time_class || 'chess',
        dateLabel: new Date(g.end_time * 1000).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        game: g,
      };
    }

    if (sans.length >= 2) {
      const detected = detectOpeningFromMoves(sans.slice(0, 14));
      const cleanName =
        detected.name !== 'Unclassified Opening'
          ? detected.name
          : cleanEcoName(g.eco) || 'Open Game';
      const bucket = isWhite ? whiteOpenings : blackOpenings;
      const existing = bucket.get(cleanName);
      if (existing) {
        existing.games += 1;
        if (outcome === 'Win') existing.wins += 1;
      } else {
        bucket.set(cleanName, {
          eco: detected.eco,
          games: 1,
          wins: outcome === 'Win' ? 1 : 0,
          sampleMoves: sans.slice(0, 10),
        });
      }
    }
  }

  let peakMonthIdx = 0;
  let peakMonthCount = 0;
  let activeMonthsCount = 0;
  for (let m = 0; m < 12; m++) {
    if (monthlyCounts[m] > 0) activeMonthsCount += 1;
    if (monthlyCounts[m] > peakMonthCount) {
      peakMonthCount = monthlyCounts[m];
      peakMonthIdx = m;
    }
  }

  let favoriteTimeClass = 'Blitz';
  let topTcCount = 0;
  for (const [tc, count] of timeClassCounts.entries()) {
    if (count > topTcCount) {
      topTcCount = count;
      favoriteTimeClass = tc.charAt(0).toUpperCase() + tc.slice(1);
    }
  }

  const pickTopOpening = (
    map: Map<string, { eco: string; games: number; wins: number; sampleMoves: string[] }>,
    flipped: boolean,
    fallback: OpeningStat | null
  ): OpeningSpotlight | null => {
    let bestName = '';
    let bestEntry: { eco: string; games: number; wins: number; sampleMoves: string[] } | null = null;
    for (const [name, entry] of map.entries()) {
      if (!bestEntry || entry.games > bestEntry.games) {
        bestName = name;
        bestEntry = entry;
      }
    }
    if (bestEntry) {
      const board = buildOpeningFen(bestName, bestEntry.sampleMoves, flipped);
      return {
        name: bestName,
        eco: bestEntry.eco,
        games: bestEntry.games,
        wins: bestEntry.wins,
        winRate: Math.round((bestEntry.wins / Math.max(1, bestEntry.games)) * 100),
        fen: board.fen,
        flipped,
        highlightSquares: board.highlightSquares,
      };
    }
    if (fallback) {
      const board = buildOpeningFen(fallback.name, [], flipped);
      return {
        name: fallback.name,
        eco: fallback.eco || 'A00',
        games: fallback.games,
        wins: fallback.wins,
        winRate: fallback.winRate,
        fen: board.fen,
        flipped,
        highlightSquares: board.highlightSquares,
      };
    }
    return null;
  };

  const totalGames = uniqueGames.length;
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : studyReport?.winRate ?? 0;
  const decisiveRate =
    totalGames > 0
      ? Math.round(((wins + losses) / totalGames) * 100)
      : studyReport?.personality.decisiveRate ?? 84;

  const ratingModes = [
    { label: 'Blitz', r: stats?.chess_blitz?.best?.rating || stats?.chess_blitz?.last?.rating || 0 },
    { label: 'Rapid', r: stats?.chess_rapid?.best?.rating || stats?.chess_rapid?.last?.rating || 0 },
    { label: 'Bullet', r: stats?.chess_bullet?.best?.rating || stats?.chess_bullet?.last?.rating || 0 },
    { label: 'Daily', r: stats?.chess_daily?.best?.rating || stats?.chess_daily?.last?.rating || 0 },
  ];
  let peakRatingValue = 0;
  let peakRatingLabel = 'Rating';
  for (const rm of ratingModes) {
    if (rm.r > peakRatingValue) {
      peakRatingValue = rm.r;
      peakRatingLabel = rm.label;
    }
  }

  return {
    username,
    totalGames,
    wins,
    losses,
    draws,
    winRate,
    whiteGames,
    whiteWinRate:
      whiteGames > 0 ? Math.round((whiteWins / whiteGames) * 100) : studyReport?.whiteWinRate ?? 0,
    blackGames,
    blackWinRate:
      blackGames > 0 ? Math.round((blackWins / blackGames) * 100) : studyReport?.blackWinRate ?? 0,
    decisiveRate,
    activeMonthsCount,
    monthlyCounts,
    peakMonthIdx,
    peakMonthCount,
    totalMovesPlayed,
    longestGameMoves,
    bestWin,
    topWhiteOpening: pickTopOpening(whiteOpenings, false, studyReport?.mostPlayedWhite?.[0] ?? null),
    topBlackOpening: pickTopOpening(blackOpenings, true, studyReport?.mostPlayedBlack?.[0] ?? null),
    favoriteTimeClass,
    peakRatingValue,
    peakRatingLabel,
  };
}

interface YearRecap2026StoryModalProps {
  open: boolean;
  profile: ChessComProfile;
  stats: ChessComStats | null;
  archives: string[];
  games: ChessComGame[];
  studyReport: PlayerStudyReport | null;
  onClose: () => void;
  onReviewGame?: (game: ChessComGame) => void;
}

export const YearRecap2026StoryModal: React.FC<YearRecap2026StoryModalProps> = ({
  open,
  profile,
  stats,
  archives,
  games,
  studyReport,
  onClose,
  onReviewGame,
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [holdPaused, setHoldPaused] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [loadingArchives, setLoadingArchives] = useState(false);
  const [archiveProgress, setArchiveProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  const initialSeedData = useMemo(() => {
    const cached = recapCache.get(profile.username.toLowerCase());
    if (cached) return cached.data;
    return compute2026RecapData(profile.username, games, stats, studyReport);
  }, [profile.username, games, stats, studyReport]);

  const [recap, setRecap] = useState<YearRecap2026Data>(initialSeedData);

  // Sync seed immediately when user switches player
  useEffect(() => {
    setRecap(initialSeedData);
  }, [initialSeedData]);

  // Reset to Slide 1 whenever opened
  useEffect(() => {
    if (open) {
      setSlideIdx(0);
      setPaused(false);
      setHoldPaused(false);
      setCopiedSummary(false);
    }
  }, [open, profile.username]);

  // Load all 2026 monthly archives for authentic full-year 2026 stats
  useEffect(() => {
    if (!open) return;
    const archives2026 = archives.filter((url) => url.includes('/2026/'));
    if (archives2026.length === 0) return;

    const cacheKey = profile.username.toLowerCase();
    const signature = `${archives2026.join('|')}#${games.length}#${studyReport?.gamesStudied ?? 0}`;
    const existing = recapCache.get(cacheKey);
    if (existing && existing.signature === signature) {
      setRecap(existing.data);
      setLoadingArchives(false);
      return;
    }

    let cancelled = false;
    setLoadingArchives(true);
    setArchiveProgress({ done: 0, total: archives2026.length });

    const loadAll2026 = async () => {
      const collected: ChessComGame[] = [...games];
      const batchSize = 4;
      let done = 0;

      for (let i = 0; i < archives2026.length; i += batchSize) {
        if (cancelled) return;
        const batch = archives2026.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map((url) => fetchChessComArchiveGames(url).catch(() => [] as ChessComGame[]))
        );
        if (cancelled) return;
        for (const list of results) {
          for (const g of list) {
            collected.push(g);
          }
        }
        done = Math.min(archives2026.length, i + batch.length);
        setArchiveProgress({ done, total: archives2026.length });

        const partial = compute2026RecapData(profile.username, collected, stats, studyReport);
        setRecap(partial);
      }

      if (!cancelled) {
        const finalData = compute2026RecapData(profile.username, collected, stats, studyReport);
        recapCache.set(cacheKey, { signature, data: finalData });
        setRecap(finalData);
        setLoadingArchives(false);
      }
    };

    void loadAll2026();
    return () => {
      cancelled = true;
    };
  }, [open, archives, games, profile.username, stats, studyReport]);

  // Lock body scroll while Instagram Story viewer is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const progressBarsRef = useRef<Array<HTMLDivElement | null>>([]);
  const progressFractionRef = useRef<number>(0);

  const goNextSlide = useCallback(() => {
    setSlideIdx((prev) => {
      if (prev + 1 >= TOTAL_SLIDES) {
        onClose();
        return prev;
      }
      return prev + 1;
    });
  }, [onClose]);

  const goPrevSlide = useCallback(() => {
    setSlideIdx((prev) => Math.max(0, prev - 1));
  }, []);

  // Reset active progress bar when slide changes
  useEffect(() => {
    progressFractionRef.current = 0;
    progressBarsRef.current.forEach((el, idx) => {
      if (!el) return;
      if (idx < slideIdx) {
        el.style.transform = 'scaleX(1)';
      } else {
        el.style.transform = 'scaleX(0)';
      }
    });
  }, [slideIdx, open]);

  // Zero-re-render 60fps rAF segmented Instagram Story timer
  useEffect(() => {
    if (!open || paused || holdPaused || prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      const next = progressFractionRef.current + dt / SLIDE_DURATION_MS;
      progressFractionRef.current = next;

      const activeBar = progressBarsRef.current[slideIdx];
      if (activeBar) {
        activeBar.style.transform = `scaleX(${Math.min(1, next).toFixed(4)})`;
      }

      if (next >= 1) {
        goNextSlide();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, paused, holdPaused, prefersReducedMotion, slideIdx, goNextSlide]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrevSlide();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, goNextSlide, goPrevSlide]);

  // Instagram Story Tap / Hold / Swipe gesture tracking
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    pointerId: number;
    startedOnInteractive: boolean;
  } | null>(null);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const isInteractive = Boolean(target?.closest('button, a, [data-story-interactive="true"]'));
    gestureRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      pointerId: e.pointerId,
      startedOnInteractive: isInteractive,
    };
    if (!isInteractive) {
      setHoldPaused(true);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setHoldPaused(false);
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || g.pointerId !== e.pointerId || g.startedOnInteractive) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const elapsed = performance.now() - g.startTime;

    // Horizontal swipe navigation
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goNextSlide();
      else goPrevSlide();
      return;
    }

    // Short tap (< 220ms): left 32% prev, right 68% next (standard Instagram Stories)
    if (elapsed < 220 && Math.hypot(dx, dy) < 16) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.32) goPrevSlide();
      else goNextSlide();
    }
  };

  const handleCopyRecap = async () => {
    const text = [
      `♔ ${profile.username}'s 2026 Chess Recap (Love Chess)`,
      `• Games Played in 2026: ${recap.totalGames} (${recap.wins}W-${recap.draws}D-${recap.losses}L · ${recap.winRate}% Win Rate)`,
      recap.peakRatingValue > 0
        ? `• Peak ${recap.peakRatingLabel}: ${recap.peakRatingValue}`
        : null,
      recap.peakMonthCount > 0
        ? `• Most Active Month: ${MONTH_FULL[recap.peakMonthIdx]} (${recap.peakMonthCount} games)`
        : null,
      recap.bestWin
        ? `• Best 2026 Win: vs ${recap.bestWin.opponent} (${recap.bestWin.opponentRating})`
        : null,
      recap.topWhiteOpening
        ? `• #1 White Opening: ${recap.topWhiteOpening.name} (${recap.topWhiteOpening.winRate}% W)`
        : null,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2400);
    } catch {
      // Fallback ignored
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const maxMonthly = Math.max(1, ...recap.monthlyCounts);
  const effectivePaused = paused || holdPaused;
  const ratingCards = [
    { label: 'Blitz', last: stats?.chess_blitz?.last?.rating, best: stats?.chess_blitz?.best?.rating },
    { label: 'Rapid', last: stats?.chess_rapid?.last?.rating, best: stats?.chess_rapid?.best?.rating },
    { label: 'Bullet', last: stats?.chess_bullet?.last?.rating, best: stats?.chess_bullet?.best?.rating },
    { label: 'Daily', last: stats?.chess_daily?.last?.rating, best: stats?.chess_daily?.best?.rating },
  ].filter((r) => Boolean(r.last || r.best));

  const personality = studyReport?.personality;

  const slideThemes = [
    'from-[#1C122B] via-[#131826] to-[#0B0E17]',
    'from-[#0C1D2E] via-[#101827] to-[#0A0E17]',
    'from-[#241219] via-[#141724] to-[#0A0D16]',
    'from-[#0D211A] via-[#111923] to-[#0A0E16]',
    'from-[#1B1330] via-[#131927] to-[#0B0E17]',
    'from-[#1A1328] via-[#111726] to-[#090C14]',
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.username} 2026 Instagram Story Recap`}
      className="fixed inset-0 z-[100] bg-[#07090E]/96 flex items-center justify-center sm:p-4 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Desktop Previous Arrow */}
      <button
        type="button"
        onClick={goPrevSlide}
        disabled={slideIdx === 0}
        aria-label="Previous story slide"
        className="hidden sm:inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25 text-white mr-4 transition-colors cursor-pointer disabled:cursor-default shrink-0"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      {/* Authentic 9:16 Instagram Story Card Frame */}
      <div
        onPointerDown={handleStagePointerDown}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={() => setHoldPaused(false)}
        style={{ touchAction: 'pan-y' }}
        className={`relative w-full h-[100dvh] sm:h-[min(860px,92dvh)] sm:w-auto sm:aspect-[9/16] sm:max-w-[440px] sm:rounded-[30px] overflow-hidden bg-gradient-to-b ${slideThemes[slideIdx]} border-0 sm:border sm:border-white/15 shadow-2xl flex flex-col justify-between text-white`}
      >
        {/* Subtle top IG Story Glow (pure CSS gradient, no blur filter lag) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(221,42,123,0.55) 0%, rgba(129,52,175,0.22) 48%, transparent 72%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full opacity-30"
          style={{
            background:
              'radial-gradient(circle, rgba(245,133,41,0.5) 0%, rgba(81,91,212,0.2) 48%, transparent 72%)',
          }}
        />

        {/* Instagram Top Chrome: Segmented Bars + User Story Header */}
        <div className="relative z-20 pt-[max(12px,env(safe-area-inset-top))] px-3.5 sm:px-4 space-y-3">
          {/* Segmented Progress Bars */}
          <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
            {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
              <div
                key={`seg-${idx}`}
                className="h-[3px] rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  ref={(el) => {
                    progressBarsRef.current[idx] = el;
                  }}
                  className="w-full h-full bg-white rounded-full origin-left will-change-transform"
                  style={{
                    transform: idx < slideIdx ? 'scaleX(1)' : 'scaleX(0)',
                  }}
                />
              </div>
            ))}
          </div>

          {/* Story Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-[2px] rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] shrink-0">
                <div className="p-[1.5px] rounded-full bg-[#0F131C]">
                  <PlayerAvatar
                    src={profile.avatar}
                    username={profile.username}
                    sizeClass="w-9 h-9"
                    roundedClass="rounded-full"
                    borderClass=""
                  />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-display font-black tracking-tight text-white truncate">
                    {profile.username}
                  </span>
                  {profile.title && (
                    <span className="px-1.5 py-0.5 rounded bg-[#B32E2E] text-[9px] font-mono font-black text-white shrink-0">
                      {profile.title}
                    </span>
                  )}
                  <span className="text-[11px] font-mono font-bold text-white/60 shrink-0">
                    2026
                  </span>
                </div>
                <div className="text-[11px] font-medium text-white/65 truncate">
                  {loadingArchives && archiveProgress.total > 0
                    ? `Scanning 2026 months (${archiveProgress.done}/${archiveProgress.total})…`
                    : '2026 Year Recap · Active until Jan 15'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPaused((p) => !p);
                }}
                aria-label={effectivePaused ? 'Resume story' : 'Pause story'}
                className="w-11 h-11 rounded-full inline-flex items-center justify-center text-white/90 hover:bg-white/10 transition-colors cursor-pointer"
              >
                {effectivePaused ? (
                  <Play className="w-5 h-5 fill-current" />
                ) : (
                  <Pause className="w-5 h-5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                aria-label="Close 2026 story recap"
                className="w-11 h-11 rounded-full inline-flex items-center justify-center text-white/90 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Story Slide Stage */}
        <div className="relative z-10 flex-1 min-h-0 px-5 py-3 flex flex-col justify-center overflow-y-auto no-scrollbar">
          <AnimatePresence mode="wait">
            <motion.div
              key={`slide-${slideIdx}`}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              {/* SLIDE 1: COVER */}
              {slideIdx === 0 && (
                <div className="flex flex-col items-center text-center space-y-5 py-2">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/12 border border-white/15 text-xs font-label font-extrabold tracking-wide text-[#FFD36E]">
                    <Sparkles className="w-3.5 h-3.5 text-[#F58529]" />
                    <span>2026 Chess Wrapped</span>
                  </span>

                  <div className="p-[4px] rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]">
                    <div className="p-1 rounded-full bg-[#10131C]">
                      <PlayerAvatar
                        src={profile.avatar}
                        username={profile.username}
                        sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                        roundedClass="rounded-full"
                        borderClass=""
                      />
                    </div>
                  </div>

                  <div className="space-y-2 max-w-[320px]">
                    <h2 className="text-3xl sm:text-[34px] font-display font-black tracking-tight leading-[1.08] text-white">
                      {profile.name || profile.username}
                      <span className="block text-transparent bg-clip-text bg-gradient-to-r from-[#FF9F43] via-[#FF5E99] to-[#A78BFA]">
                        in 2026
                      </span>
                    </h2>
                    <p className="text-xs sm:text-[13px] font-medium text-white/70 leading-relaxed">
                      Every match, peak rating, favorite opening, and signature win across your 2026 season.
                    </p>
                  </div>

                  {/* Quick Cover Preview Tiles */}
                  <div className="grid grid-cols-3 gap-2.5 w-full pt-2">
                    <div className="rounded-2xl bg-white/[0.08] border border-white/12 px-2.5 py-3">
                      <div className="text-xl sm:text-2xl font-display font-black tabular-nums text-white">
                        {recap.totalGames}
                      </div>
                      <div className="text-[11px] font-label font-extrabold tracking-wide text-white/75 mt-0.5">
                        2026 Games
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/[0.08] border border-white/12 px-2.5 py-3">
                      <div className="text-xl sm:text-2xl font-display font-black tabular-nums text-[#4ADE80]">
                        {recap.winRate}%
                      </div>
                      <div className="text-[11px] font-label font-extrabold tracking-wide text-white/75 mt-0.5">
                        Win Rate
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/[0.08] border border-white/12 px-2.5 py-3">
                      <div className="text-xl sm:text-2xl font-display font-black tabular-nums text-[#FFD36E]">
                        {recap.peakRatingValue > 0 ? recap.peakRatingValue : '—'}
                      </div>
                      <div className="text-[11px] font-label font-extrabold tracking-wide text-white/75 mt-0.5">
                        {recap.peakRatingLabel}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SLIDE 2: 2026 VOLUME & MONTHLY RHYTHM */}
              {slideIdx === 1 && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="text-xs font-label font-extrabold tracking-wide text-[#60A5FA]">
                      2026 Board Time
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-white">
                      {recap.totalGames > 0
                        ? `${recap.totalGames.toLocaleString()} Games in 2026`
                        : 'Ready for Your Next 2026 Match'}
                    </h2>
                    <p className="text-xs text-white/65 font-medium">
                      {recap.totalGames > 0
                        ? `Active across ${recap.activeMonthsCount} month${recap.activeMonthsCount === 1 ? '' : 's'} · Most played ${recap.favoriteTimeClass}`
                        : 'No completed 2026 Chess.com archive games found yet for this handle.'}
                    </p>
                  </div>

                  {/* W / D / L Proportion Bar */}
                  <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums">
                      <span className="text-[#4ADE80]">{recap.wins}W</span>
                      <span className="text-white/70">{recap.draws}D</span>
                      <span className="text-[#FB7185]">{recap.losses}L</span>
                    </div>
                    <div className="h-3 rounded-full bg-white/10 overflow-hidden flex">
                      {recap.totalGames > 0 ? (
                        <>
                          <div
                            className="h-full bg-[#22C55E]"
                            style={{ width: `${(recap.wins / recap.totalGames) * 100}%` }}
                          />
                          <div
                            className="h-full bg-[#94A3B8]"
                            style={{ width: `${(recap.draws / recap.totalGames) * 100}%` }}
                          />
                          <div
                            className="h-full bg-[#F43F5E]"
                            style={{ width: `${(recap.losses / recap.totalGames) * 100}%` }}
                          />
                        </>
                      ) : (
                        <div className="w-full h-full bg-white/15" />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-white/65 pt-0.5">
                      <span>Est. Moves: {recap.totalMovesPlayed.toLocaleString()}</span>
                      <span>Longest: {recap.longestGameMoves} moves</span>
                    </div>
                  </div>

                  {/* 12-Month 2026 Activity Bars */}
                  <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-display font-bold text-white/85">
                        2026 Monthly Activity
                      </span>
                      {recap.peakMonthCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F58529]/20 border border-[#F58529]/40 text-[10px] font-mono font-black text-[#FDBA74]">
                          <Flame className="w-3 h-3" />
                          <span>
                            {MONTH_FULL[recap.peakMonthIdx]} ({recap.peakMonthCount})
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-12 gap-1.5 items-end h-28 pt-2">
                      {recap.monthlyCounts.map((count, mIdx) => {
                        const isPeak = count > 0 && mIdx === recap.peakMonthIdx;
                        const scale = count > 0 ? Math.max(0.14, count / maxMonthly) : 0.06;
                        return (
                          <div key={MONTH_SHORT[mIdx]} className="flex flex-col items-center h-full justify-end gap-1.5">
                            <div className="w-full flex-1 flex items-end">
                              <div
                                className={`w-full h-full rounded-t-md origin-bottom transition-transform duration-500 ${
                                  isPeak
                                    ? 'bg-gradient-to-t from-[#F58529] to-[#DD2A7B]'
                                    : count > 0
                                      ? 'bg-[#38BDF8]/80'
                                      : 'bg-white/10'
                                }`}
                                style={{ transform: `scaleY(${scale.toFixed(3)})` }}
                                title={`${MONTH_FULL[mIdx]}: ${count} games`}
                              />
                            </div>
                            <span
                              className={`text-[9px] font-mono font-bold ${
                                isPeak ? 'text-[#FDBA74]' : 'text-white/55'
                              }`}
                            >
                              {MONTH_SHORT[mIdx][0]}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* SLIDE 3: PEAK RATINGS & BEST 2026 WIN */}
              {slideIdx === 2 && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="text-xs font-label font-extrabold tracking-wide text-[#F472B6]">
                      Ratings & Best Scalp
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-white">
                      Your 2026 Peak Form
                    </h2>
                  </div>

                  {ratingCards.length > 0 && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {ratingCards.slice(0, 4).map((rc) => (
                        <div
                          key={rc.label}
                          className="rounded-2xl bg-white/[0.08] border border-white/12 p-3 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-[11px] font-label font-extrabold tracking-wide text-white/75">
                              {rc.label}
                            </div>
                            <div className="text-xl font-display font-black tabular-nums text-white">
                              {rc.last ?? rc.best}
                            </div>
                          </div>
                          {rc.best && (
                            <div className="text-right">
                              <div className="text-[10px] font-label font-extrabold tracking-wide text-white/65">Best</div>
                              <div className="text-xs font-mono font-black tabular-nums text-[#FDE047]">
                                {rc.best}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Spotlight: Highest-Rated Opponent Defeated in 2026 */}
                  {recap.bestWin ? (
                    <div className="rounded-3xl bg-gradient-to-br from-[#F58529]/22 via-[#DD2A7B]/18 to-[#8134AF]/24 border border-white/20 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-label font-extrabold tracking-wide text-[#FDE047]">
                          <Trophy className="w-3.5 h-3.5" />
                          <span>Best Win of 2026</span>
                        </span>
                        <span className="text-[10px] font-mono font-bold text-white/70">
                          {recap.bestWin.dateLabel}
                        </span>
                      </div>

                      <div>
                        <div className="text-xl font-display font-black text-white truncate">
                          vs {recap.bestWin.opponent}
                        </div>
                        <div className="text-xs font-mono font-bold text-white/75 mt-0.5 tabular-nums">
                          Opponent {recap.bestWin.opponentRating} · Your rating {recap.bestWin.playerRating} · {recap.bestWin.timeClass}
                        </div>
                      </div>

                      {onReviewGame && recap.bestWin.game.pgn && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReviewGame(recap.bestWin!.game);
                          }}
                          className="w-full min-h-[44px] px-4 rounded-2xl bg-white text-[#111827] hover:bg-white/90 text-xs font-display font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#DD2A7B]" />
                          <span>Review This 2026 Win</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-4 text-xs text-white/75 leading-relaxed">
                      Play rated Chess.com games in 2026 to unlock your highest-rated upset spotlight right here.
                    </div>
                  )}
                </div>
              )}

              {/* SLIDE 4: TOP 2026 OPENINGS */}
              {slideIdx === 3 && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="text-xs font-label font-extrabold tracking-wide text-[#34D399]">
                      Opening Repertoire
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-white">
                      Your 2026 Signatures
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {[
                      { label: 'With White', colorDot: 'bg-white', op: recap.topWhiteOpening },
                      { label: 'With Black', colorDot: 'bg-[#111827] border border-white/50', op: recap.topBlackOpening },
                    ].map(({ label, colorDot, op }) => (
                      <div
                        key={label}
                        className="rounded-2xl bg-white/[0.08] border border-white/12 p-3 flex items-center gap-3.5"
                      >
                        {op ? (
                          <OpeningMiniBoard
                            fen={op.fen}
                            flipped={op.flipped}
                            highlightSquares={op.highlightSquares}
                            className="w-[74px] h-[74px]"
                            roundedClass="rounded-[16px]"
                          />
                        ) : (
                          <div className="w-[74px] h-[74px] rounded-[16px] bg-white/10 shrink-0 flex items-center justify-center text-white/40">
                            <Swords className="w-6 h-6" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-label font-extrabold tracking-wide text-white/75">
                            <span className={`w-2.5 h-2.5 rounded-full ${colorDot}`} />
                            <span>{label}</span>
                            {op && <span>· {op.eco}</span>}
                          </div>
                          <div className="text-sm sm:text-base font-display font-black text-white leading-snug line-clamp-2">
                            {op ? op.name : 'Play games to reveal your main line'}
                          </div>
                          {op && (
                            <div className="text-xs font-mono font-bold tabular-nums text-[#4ADE80]">
                              {op.games} game{op.games === 1 ? '' : 's'} · {op.winRate}% win rate
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SLIDE 5: PLAYSTYLE & GM MATCH */}
              {slideIdx === 4 && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="text-xs font-label font-extrabold tracking-wide text-[#C084FC]">
                      Chess DNA
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-white">
                      {personality?.archetypeTitle || `${recap.decisiveRate >= 80 ? 'Sharp' : 'Balanced'} 2026 Competitor`}
                    </h2>
                    <p className="text-xs text-white/70 leading-relaxed">
                      {personality?.summary ||
                        `You finished 2026 with a ${recap.whiteWinRate}% win rate as White and ${recap.blackWinRate}% as Black across decisive ${recap.decisiveRate}% battles.`}
                    </p>
                  </div>

                  {personality ? (
                    <>
                      <div className="rounded-2xl bg-white/[0.08] border border-white/15 p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F58529] to-[#8134AF] flex items-center justify-center shrink-0">
                            <Crown className="w-5 h-5 text-white" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-label font-extrabold tracking-wide text-white/75">
                              GM Style Twin
                            </div>
                            <div className="text-sm font-display font-black text-white truncate">
                              {personality.primaryMatch.name}
                            </div>
                          </div>
                        </div>
                        <span className="text-lg font-mono font-black tabular-nums text-[#FDE047] shrink-0">
                          {personality.primaryMatch.matchPct}%
                        </span>
                      </div>

                      <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-3.5 space-y-2.5">
                        {(
                          [
                            { label: 'Aggression', val: personality.styleMetrics.aggression, color: 'bg-[#FB7185]' },
                            { label: 'Tactics', val: personality.styleMetrics.tactics, color: 'bg-[#FBBF24]' },
                            { label: 'Precision', val: personality.styleMetrics.precision, color: 'bg-[#38BDF8]' },
                            { label: 'Endgame', val: personality.styleMetrics.endgame, color: 'bg-[#4ADE80]' },
                          ] as const
                        ).map((m) => (
                          <div key={m.label} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                              <span className="text-white/80">{m.label}</span>
                              <span className="tabular-nums text-white">{m.val}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className={`h-full rounded-full origin-left ${m.color}`}
                                style={{ width: `${Math.max(8, Math.min(100, m.val))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-2xl bg-white/[0.08] border border-white/12 p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs font-mono font-bold">
                        <span className="text-white/75">White Score Rate</span>
                        <span className="text-white tabular-nums">{recap.whiteWinRate}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-white rounded-full" style={{ width: `${recap.whiteWinRate}%` }} />
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono font-bold pt-1">
                        <span className="text-white/75">Black Score Rate</span>
                        <span className="text-[#38BDF8] tabular-nums">{recap.blackWinRate}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-[#38BDF8] rounded-full" style={{ width: `${recap.blackWinRate}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SLIDE 6: INSTAGRAM SUMMARY POSTER & SHARE */}
              {slideIdx === 5 && (
                <div className="space-y-4">
                  <div className="rounded-3xl bg-[#111722] border border-white/20 p-4 space-y-3.5 shadow-lg">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar
                          src={profile.avatar}
                          username={profile.username}
                          sizeClass="w-10 h-10"
                          roundedClass="rounded-full"
                          borderClass="border border-white/30"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-display font-black text-white truncate">
                            @{profile.username}
                          </div>
                          <div className="text-[11px] font-label font-extrabold tracking-wide text-[#FDBA74]">
                            2026 Season Card
                          </div>
                        </div>
                      </div>
                      <Award className="w-5 h-5 text-[#FDE047] shrink-0" />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-left">
                      <div className="rounded-xl bg-white/[0.06] p-2.5">
                        <div className="text-[10px] font-mono text-white/55">2026 Games</div>
                        <div className="text-lg font-display font-black tabular-nums text-white">
                          {recap.totalGames}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.06] p-2.5">
                        <div className="text-[10px] font-mono text-white/55">Win Rate</div>
                        <div className="text-lg font-display font-black tabular-nums text-[#4ADE80]">
                          {recap.winRate}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.06] p-2.5">
                        <div className="text-[10px] font-mono text-white/55">Peak Month</div>
                        <div className="text-sm font-display font-black text-[#FDBA74] truncate">
                          {recap.peakMonthCount > 0 ? MONTH_FULL[recap.peakMonthIdx] : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.06] p-2.5">
                        <div className="text-[10px] font-mono text-white/55">Best Scalp</div>
                        <div className="text-sm font-display font-black tabular-nums text-[#F472B6] truncate">
                          {recap.bestWin ? `${recap.bestWin.opponentRating}` : '—'}
                        </div>
                      </div>
                    </div>

                    {recap.topWhiteOpening && (
                      <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-white/60 shrink-0">#1 Line</span>
                        <span className="font-display font-bold text-white truncate">
                          {recap.topWhiteOpening.name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyRecap();
                      }}
                      className="min-h-[46px] px-3 rounded-2xl bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:opacity-95 text-white text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedSummary ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedSummary ? 'Copied!' : 'Copy Recap'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPaused(false);
                        setSlideIdx(0);
                      }}
                      className="min-h-[46px] px-3 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/15 text-white text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Replay Story</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Instagram Story Chrome */}
        <div className="relative z-20 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-2 flex items-center justify-between gap-3 border-t border-white/10">
          <div className="text-[11px] font-medium text-white/60 truncate">
            {effectivePaused ? 'Paused · Release or tap play' : 'Hold to pause · Tap left or right'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono font-bold tabular-nums text-white/75">
              {slideIdx + 1} / {TOTAL_SLIDES}
            </span>
          </div>
        </div>
      </div>

      {/* Desktop Next Arrow */}
      <button
        type="button"
        onClick={goNextSlide}
        aria-label={slideIdx + 1 >= TOTAL_SLIDES ? 'Finish story' : 'Next story slide'}
        className="hidden sm:inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white ml-4 transition-colors cursor-pointer shrink-0"
      >
        <ChevronRight className="w-6 h-6" />
      </button>
    </div>,
    document.body
  );
};
