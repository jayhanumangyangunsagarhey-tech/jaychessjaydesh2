import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Square } from 'chess.js';
import {
  CheckCircle2,
  Flame,
  Radar,
  RefreshCw,
  Timer,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { BoardThemeId } from '../types/chess';
import {
  LoosePieceBoard,
  LoosePieceScope,
  generateLoosePieceDrillDeck,
  readRadarBestStats,
  saveRadarBestStats,
} from '../services/loosePieceService';
import { playChessSound } from '../utils/sound';
import { ChessBoard } from './ChessBoard';

interface LoosePieceRadarDrillProps {
  boardTheme: BoardThemeId;
  onXpEarned?: (xp: number) => void;
}

const ROUND_SECONDS = 5.0;
const DECK_SIZE = 12;

export const LoosePieceRadarDrill: React.FC<LoosePieceRadarDrillProps> = ({
  boardTheme,
  onXpEarned,
}) => {
  const [scope, setScope] = useState<LoosePieceScope>('both');
  const [phase, setPhase] = useState<'ready' | 'playing' | 'round-result' | 'summary'>('ready');
  const [deck, setDeck] = useState<LoosePieceBoard[]>(() => generateLoosePieceDrillDeck('both', DECK_SIZE));
  const [boardIdx, setBoardIdx] = useState(0);
  const [foundSquares, setFoundSquares] = useState<Square[]>([]);
  const [wrongSquare, setWrongSquare] = useState<Square | null>(null);
  const [burstSquare, setBurstSquare] = useState<Square | null>(null);
  const [roundOutcome, setRoundOutcome] = useState<'cleared' | 'timeout' | null>(null);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [clearedBoards, setClearedBoards] = useState(0);
  const [bestStats, setBestStats] = useState(() => readRadarBestStats());

  // GPU-only refs for zero-re-render 60fps countdown bar & clock text
  const barFillRef = useRef<HTMLDivElement | null>(null);
  const timeTextRef = useRef<HTMLSpanElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const penaltySecRef = useRef<number>(0);
  const remainingRef = useRef<number>(ROUND_SECONDS);

  const activeBoard = deck[boardIdx] ?? deck[0];

  const applyVisualTimer = useCallback((remaining: number, isPlaying: boolean, cleared: boolean) => {
    const pct = Math.max(0, Math.min(1, remaining / ROUND_SECONDS));
    const urgent = remaining <= 1.7 && isPlaying;
    if (barFillRef.current) {
      barFillRef.current.style.transform = `scaleX(${pct})`;
      barFillRef.current.style.backgroundColor = cleared
        ? '#58CC02'
        : urgent
          ? '#FF4B4B'
          : '#1CB0F6';
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `${remaining.toFixed(1)}s`;
      timeTextRef.current.style.color = urgent ? '#FF4B4B' : '';
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (wrongTimerRef.current !== null) {
      window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const startSession = useCallback(
    (nextScope: LoosePieceScope = scope) => {
      clearTimers();
      const freshDeck = generateLoosePieceDrillDeck(nextScope, DECK_SIZE);
      setDeck(freshDeck);
      setBoardIdx(0);
      setScore(0);
      setStreak(0);
      setClearedBoards(0);
      setFoundSquares([]);
      setWrongSquare(null);
      setBurstSquare(null);
      setRoundOutcome(null);
      penaltySecRef.current = 0;
      remainingRef.current = ROUND_SECONDS;
      applyVisualTimer(ROUND_SECONDS, true, false);
      setPhase('playing');
    },
    [scope, clearTimers, applyVisualTimer]
  );

  const advanceToNextBoard = useCallback(() => {
    clearTimers();
    if (boardIdx + 1 >= deck.length) {
      setPhase('summary');
      playChessSound('gameover');
      return;
    }
    setBoardIdx((i) => i + 1);
    setFoundSquares([]);
    setWrongSquare(null);
    setBurstSquare(null);
    setRoundOutcome(null);
    penaltySecRef.current = 0;
    remainingRef.current = ROUND_SECONDS;
    applyVisualTimer(ROUND_SECONDS, true, false);
    setPhase('playing');
  }, [boardIdx, deck.length, clearTimers, applyVisualTimer]);

  // Smooth 60fps requestAnimationFrame countdown updating only transform: scaleX & textContent
  // so ChessBoard NEVER re-renders during the 5-second clock tick.
  useEffect(() => {
    if (phase !== 'playing') {
      if (phase === 'ready') {
        remainingRef.current = ROUND_SECONDS;
        applyVisualTimer(ROUND_SECONDS, false, false);
      } else if (phase === 'round-result') {
        applyVisualTimer(remainingRef.current, false, roundOutcome === 'cleared');
      }
      return;
    }

    startedAtRef.current = performance.now();
    penaltySecRef.current = 0;
    remainingRef.current = ROUND_SECONDS;
    applyVisualTimer(ROUND_SECONDS, true, false);

    let lastRenderedTenths = Math.round(ROUND_SECONDS * 10);

    const tick = (now: number) => {
      const elapsedSec = (now - startedAtRef.current) / 1000 + penaltySecRef.current;
      const remaining = Math.max(0, ROUND_SECONDS - elapsedSec);
      remainingRef.current = remaining;

      const pct = Math.max(0, Math.min(1, remaining / ROUND_SECONDS));
      if (barFillRef.current) {
        barFillRef.current.style.transform = `scaleX(${pct})`;
        barFillRef.current.style.backgroundColor = remaining <= 1.7 ? '#FF4B4B' : '#1CB0F6';
      }

      const tenths = Math.ceil(remaining * 10);
      if (tenths !== lastRenderedTenths && timeTextRef.current) {
        lastRenderedTenths = tenths;
        timeTextRef.current.textContent = `${remaining.toFixed(1)}s`;
        timeTextRef.current.style.color = remaining <= 1.7 ? '#FF4B4B' : '';
      }

      if (remaining <= 0) {
        rafRef.current = null;
        if (timeTextRef.current) {
          timeTextRef.current.textContent = '0.0s';
        }
        setRoundOutcome('timeout');
        setPhase('round-result');
        setStreak(0);
        playChessSound('blunder');
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [phase, boardIdx, roundOutcome, applyVisualTimer]);

  const handleSquareInspect = useCallback(
    (sq: Square) => {
      if (phase !== 'playing' || !activeBoard) return;
      if (foundSquares.includes(sq)) return;

      const match = activeBoard.targets.find((t) => t.square === sq);
      if (match) {
        const nextFound = [...foundSquares, sq];
        setFoundSquares(nextFound);
        setWrongSquare(null);
        setBurstSquare(sq);
        playChessSound('capture');

        if (nextFound.length >= activeBoard.totalTargets) {
          if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          const speedBonus = Math.round(remainingRef.current * 25);
          const earned = 100 + speedBonus;
          const nextScore = score + earned;
          const nextStreak = streak + 1;
          setScore(nextScore);
          setStreak(nextStreak);
          setClearedBoards((c) => c + 1);
          setBestStats(saveRadarBestStats(nextScore, nextStreak));
          onXpEarned?.(15);
          setRoundOutcome('cleared');
          setPhase('round-result');
          applyVisualTimer(remainingRef.current, false, true);
          playChessSound('brilliant');

          advanceTimerRef.current = window.setTimeout(() => {
            advanceToNextBoard();
          }, 700);
        }
      } else {
        setWrongSquare(sq);
        setStreak(0);
        penaltySecRef.current += 0.8;
        const nextRem = Math.max(0.2, remainingRef.current - 0.8);
        remainingRef.current = nextRem;
        applyVisualTimer(nextRem, true, false);
        playChessSound('blunder');
        if (wrongTimerRef.current !== null) {
          window.clearTimeout(wrongTimerRef.current);
        }
        wrongTimerRef.current = window.setTimeout(() => {
          setWrongSquare((curr) => (curr === sq ? null : curr));
        }, 320);
      }
    },
    [phase, activeBoard, foundSquares, score, streak, onXpEarned, applyVisualTimer, advanceToNextBoard]
  );

  // Memoize square highlight map so ChessBoard only updates on real taps
  const squareHighlights = useMemo(() => {
    const map: Partial<Record<Square, 'found' | 'missed' | 'wrong'>> = {};
    for (const sq of foundSquares) {
      map[sq] = 'found';
    }
    if (wrongSquare) {
      map[wrongSquare] = 'wrong';
    }
    if (phase === 'round-result' && roundOutcome === 'timeout' && activeBoard) {
      for (const t of activeBoard.targets) {
        if (!foundSquares.includes(t.square)) {
          map[t.square] = 'missed';
        }
      }
    }
    return map;
  }, [foundSquares, wrongSquare, phase, roundOutcome, activeBoard]);

  return (
    <div className="max-w-[1440px] mx-auto w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px] gap-3 lg:gap-5 items-start">
      <div className="board-col w-full max-w-[min(96vw,720px)] lg:w-[min(calc(100dvh-150px),100%,720px)] lg:max-w-full lg:min-w-[400px] mx-auto space-y-2.5">
        {/* 5-Second GPU-Accelerated Countdown Bar */}
        <div className="bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] rounded-2xl px-4 py-2.5 space-y-1.5 shadow-sm">
          <div className="flex items-center justify-between gap-3 text-xs font-display font-black">
            <span className="inline-flex items-center gap-1.5 text-[#1CB0F6]">
              <Radar className="w-4 h-4 shrink-0" />
              <span>
                {activeBoard
                  ? `Find ${activeBoard.totalTargets} Undefended ${activeBoard.totalTargets === 1 ? 'Piece' : 'Pieces'}`
                  : 'Loose-Piece Radar'}
              </span>
            </span>

            <span className="inline-flex items-center gap-1 font-mono text-sm tabular-nums text-[#1E293B] dark:text-[#F1F5F9]">
              <Timer className="w-4 h-4 shrink-0" />
              <span ref={timeTextRef}>{ROUND_SECONDS.toFixed(1)}s</span>
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#E9EEF2] dark:bg-[#101920] overflow-hidden">
            <div
              ref={barFillRef}
              className="h-full w-full rounded-full origin-left will-change-transform bg-[#1CB0F6]"
              style={{ transform: 'scaleX(1)' }}
            />
          </div>
        </div>

        <div>
          <ChessBoard
            fen={activeBoard?.fen}
            theme={boardTheme}
            interactive={phase === 'playing'}
            inspectMode={true}
            squareHighlights={squareHighlights}
            burstSquare={burstSquare}
            onSquareInspect={handleSquareInspect}
          />
        </div>

        {phase === 'round-result' && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] px-4 py-3 shadow-md">
            <div className="flex items-center gap-2.5 min-w-0">
              {roundOutcome === 'cleared' ? (
                <CheckCircle2 className="w-5 h-5 text-[#58CC02] shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-[#FF4B4B] shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-sm font-display font-black text-[#1E293B] dark:text-white truncate">
                  {roundOutcome === 'cleared'
                    ? 'Board Cleared! Radar sharp!'
                    : `Time Up! Missed ${activeBoard.targets.filter((t) => !foundSquares.includes(t.square)).map((t) => t.square).join(', ')}`}
                </div>
                <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                  {roundOutcome === 'cleared'
                    ? 'Advancing to next position...'
                    : 'Amber rings highlight the undefended pieces you missed.'}
                </div>
              </div>
            </div>

            {roundOutcome === 'timeout' && (
              <button
                type="button"
                onClick={advanceToNextBoard}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1CB0F6] hover:bg-[#189FE0] border-b-4 border-[#1284BC] active:border-b-0 active:translate-y-[3px] text-white text-xs font-display font-black cursor-pointer shrink-0 transition-transform"
              >
                Next Board
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right Control & Score Card */}
      <div className="bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] border-b-4 rounded-2xl p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#E8EDF2] dark:border-[#2A3E4A] pb-3.5">
          <div>
            <h2 className="text-lg sm:text-xl font-display font-black text-[#1E293B] dark:text-[#F1F5F9]">
              Loose-Piece Radar Drill
            </h2>
            <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              5 seconds per board · tap every undefended piece before time runs out
            </p>
          </div>
          <div className="text-right font-mono font-extrabold text-xs shrink-0">
            <div className="text-[#FF9600] inline-flex items-center gap-1">
              <Flame className="w-4 h-4 fill-current" />
              <span>{streak} Streak</span>
            </div>
            <div className="text-[#58CC02] tabular-nums">{score} pts</div>
          </div>
        </div>

        {/* Scope Selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-display font-black text-[#1E293B] dark:text-[#F1F5F9]">
            Target Scope
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#E9EEF2] dark:bg-[#101920] rounded-xl">
            {(
              [
                { id: 'both', label: 'Both Sides' },
                { id: 'opponent', label: 'Opponent Only' },
                { id: 'all-with-pawns', label: 'Include Pawns' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setScope(opt.id);
                  if (phase === 'ready' || phase === 'summary') {
                    setDeck(generateLoosePieceDrillDeck(opt.id, DECK_SIZE));
                  } else {
                    startSession(opt.id);
                  }
                }}
                className={`py-2 px-2 text-xs font-display font-black rounded-lg transition-colors cursor-pointer truncate ${
                  scope === opt.id
                    ? 'bg-white dark:bg-[#233742] text-[#1CB0F6] shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Telemetry Grid */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#2A3E4A] p-2.5">
            <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">Board</div>
            <div className="text-sm font-mono font-extrabold text-[#1E293B] dark:text-white tabular-nums">
              {boardIdx + 1} / {deck.length}
            </div>
          </div>
          <div className="rounded-xl bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#2A3E4A] p-2.5">
            <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">Remaining</div>
            <div className="text-sm font-mono font-extrabold text-[#1CB0F6] tabular-nums">
              {activeBoard ? Math.max(0, activeBoard.totalTargets - foundSquares.length) : 0} left
            </div>
          </div>
          <div className="rounded-xl bg-[#F4F6F8] dark:bg-[#101920] border border-[#DCE2E8] dark:border-[#2A3E4A] p-2.5">
            <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">Best Score</div>
            <div className="text-sm font-mono font-extrabold text-[#FFC800] tabular-nums">
              {bestStats.bestScore}
            </div>
          </div>
        </div>

        {phase === 'ready' && (
          <div className="rounded-2xl bg-[#F4F6F8] dark:bg-[#101920] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] p-4 space-y-3">
            <div className="text-sm font-display font-black text-[#1E293B] dark:text-white">
              How the 5-Second Warm-Up Works
            </div>
            <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              Undefended pieces drop off! When the round starts, scan the board and tap every Knight, Bishop, Rook, or Queen that is not guarded by any friendly piece within 5.0 seconds. Wrong clicks cost 0.8s.
            </p>
            <button
              type="button"
              onClick={() => startSession(scope)}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] active:border-b-0 active:translate-y-[3px] text-white text-sm font-display font-black cursor-pointer transition-transform"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>Start 5s Radar Drill</span>
            </button>
          </div>
        )}

        {phase === 'summary' && (
          <div className="rounded-2xl bg-[#EEFAD9] dark:bg-[#58CC02]/15 border-2 border-[#B3E87E] dark:border-[#58CC02]/45 p-4 space-y-3 text-center">
            <Trophy className="w-9 h-9 text-[#FFC800] mx-auto" />
            <div>
              <div className="text-lg font-display font-black text-[#1E293B] dark:text-white">
                Warm-Up Complete · {score} pts
              </div>
              <div className="text-xs font-bold text-[#475569] dark:text-[#CBD5E1] mt-1">
                Cleared {clearedBoards} of {deck.length} boards · All-Time Best: {bestStats.bestScore} pts
              </div>
            </div>
            <button
              type="button"
              onClick={() => startSession(scope)}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] active:border-b-0 active:translate-y-[3px] text-white text-sm font-display font-black cursor-pointer transition-transform"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        )}

        {(phase === 'playing' || phase === 'round-result') && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
              {activeBoard?.sourceTitle}
            </span>
            <button
              type="button"
              onClick={() => startSession(scope)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#101920] hover:bg-[#E9EEF2] dark:hover:bg-[#1E2E39] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] border-b-3 text-xs font-display font-black text-[#1E293B] dark:text-white cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
