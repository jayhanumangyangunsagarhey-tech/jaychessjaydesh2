import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { ChessComGame } from '../types/chess';
import { VaultSolutionStep } from '../data/puzzleVault';
import { detectOpeningFromMoves } from '../engine/openings';
import { stockfishEngine } from '../engine/stockfishService';
import { evalToWhiteWinPct } from '../engine/moveClassifier';
import {
  fetchChessComArchiveGames,
  fetchChessComArchives,
  formatChessComOutcome,
} from './chessComApi';

export interface BlunderPuzzle {
  id: string;
  gameUrl: string;
  opponent: string;
  opponentRating: number;
  endTime: number;
  outcome: 'Win' | 'Loss' | 'Draw';
  openingName: string;
  moveNumber: number;
  playerColor: Color;
  fenBefore: string;
  playedSan: string;
  playedUci: string;
  bestSan: string;
  bestUci: string;
  cpLoss: number;
  winPctLoss: number;
  severity: 'blunder' | 'mistake' | 'miss';
  evalBeforeText: string;
  evalAfterText: string;
  solutionMoves: VaultSolutionStep[];
  pgn: string;
}

export interface BlunderRushBundle {
  username: string;
  dateKey: string;
  gamesScanned: number;
  puzzles: BlunderPuzzle[];
  generatedAt: number;
}

const STORAGE_BLUNDER_CACHE_KEY = 'love_chess_blunder_rush_v1';
const STORAGE_BLUNDER_BEST_KEY = 'love_chess_blunder_rush_best_v1';

const PIECE_VAL: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function readCachedBlunderRush(username: string): BlunderRushBundle | null {
  const clean = username.trim().toLowerCase();
  if (!clean) return null;
  try {
    const raw = localStorage.getItem(STORAGE_BLUNDER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, BlunderRushBundle>;
    const entry = parsed[clean];
    if (entry && entry.dateKey === getTodayDateKey() && Array.isArray(entry.puzzles)) {
      return entry;
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export function writeCachedBlunderRush(bundle: BlunderRushBundle): void {
  const clean = bundle.username.trim().toLowerCase();
  try {
    const raw = localStorage.getItem(STORAGE_BLUNDER_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, BlunderRushBundle>) : {};
    const keys = Object.keys(parsed);
    if (keys.length >= 5) {
      delete parsed[keys[0]];
    }
    parsed[clean] = bundle;
    localStorage.setItem(STORAGE_BLUNDER_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

export function readBlunderRushBest(): { dailyDate: string; dailyBest: number; allTimeBest: number } {
  const today = getTodayDateKey();
  try {
    const raw = localStorage.getItem(STORAGE_BLUNDER_BEST_KEY);
    if (!raw) return { dailyDate: today, dailyBest: 0, allTimeBest: 0 };
    const parsed = JSON.parse(raw) as { dailyDate?: string; dailyBest?: number; allTimeBest?: number };
    const allTimeBest = typeof parsed.allTimeBest === 'number' ? parsed.allTimeBest : 0;
    const dailyBest = parsed.dailyDate === today && typeof parsed.dailyBest === 'number' ? parsed.dailyBest : 0;
    return { dailyDate: today, dailyBest, allTimeBest };
  } catch {
    return { dailyDate: today, dailyBest: 0, allTimeBest: 0 };
  }
}

export function recordBlunderRushScore(score: number): { dailyDate: string; dailyBest: number; allTimeBest: number } {
  const current = readBlunderRushBest();
  const next = {
    dailyDate: current.dailyDate,
    dailyBest: Math.max(current.dailyBest, score),
    allTimeBest: Math.max(current.allTimeBest, score),
  };
  try {
    localStorage.setItem(STORAGE_BLUNDER_BEST_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function formatEvalText(cp: number, mate: number | null): string {
  if (mate !== null) {
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }
  const val = cp / 100;
  return val >= 0 ? `+${val.toFixed(1)}` : val.toFixed(1);
}

function maxImmediateGain(chess: Chess): number {
  try {
    const moves = chess.moves({ verbose: true });
    let best = 0;
    const opp: Color = chess.turn() === 'w' ? 'b' : 'w';
    for (const m of moves) {
      if (m.san.endsWith('#')) return 2000;
      if (!m.captured) continue;
      const cap = PIECE_VAL[m.captured] ?? 0;
      const promo = m.promotion ? (PIECE_VAL[m.promotion as PieceSymbol] ?? 0) - 100 : 0;
      const mover = PIECE_VAL[m.piece] ?? 100;
      const defended = chess.isAttacked(m.to, opp);
      const gain = defended ? cap + promo - mover : cap + promo;
      if (gain > best) best = gain;
    }
    return best;
  } catch {
    return 0;
  }
}

interface CandidateBlunder {
  game: ChessComGame;
  gameIdx: number;
  opponent: string;
  opponentRating: number;
  outcome: 'Win' | 'Loss' | 'Draw';
  openingName: string;
  ply: number;
  moveNumber: number;
  playerColor: Color;
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  heuristicScore: number;
}

export async function extractBlundersFromLast20Games(
  username: string,
  options: {
    maxGames?: number;
    signal?: AbortSignal;
    onProgress?: (label: string, percent: number) => void;
  } = {}
): Promise<BlunderRushBundle> {
  const clean = username.trim().toLowerCase();
  if (!clean) {
    throw new Error('Please enter a Chess.com username.');
  }

  const maxGames = Math.min(20, Math.max(5, options.maxGames ?? 20));
  const { signal, onProgress } = options;

  onProgress?.(`Fetching last ${maxGames} games for ${username}...`, 8);
  const archiveUrls = await fetchChessComArchives(clean);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const collected: ChessComGame[] = [];
  for (let i = 0; i < Math.min(archiveUrls.length, 6); i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const batch = await fetchChessComArchiveGames(archiveUrls[i]).catch(() => [] as ChessComGame[]);
    collected.push(...batch);
    if (collected.length >= maxGames) break;
  }

  const games = collected
    .slice()
    .sort((a, b) => b.end_time - a.end_time)
    .slice(0, maxGames);

  if (games.length === 0) {
    throw new Error(`No standard Chess.com games found for "${username}".`);
  }

  onProgress?.(`Scanning ${games.length} games for tactical slips & blunders...`, 22);

  const candidates: CandidateBlunder[] = [];

  for (let gIdx = 0; gIdx < games.length; gIdx++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const g = games[gIdx];
    if (!g.pgn) continue;

    const isWhite = g.white.username.toLowerCase() === clean;
    const playerColor: Color = isWhite ? 'w' : 'b';
    const selfSide = isWhite ? g.white : g.black;
    const oppSide = isWhite ? g.black : g.white;
    const outcome = formatChessComOutcome(selfSide.result);

    try {
      const parsed = new Chess();
      parsed.loadPgn(g.pgn);
      const hist = parsed.history({ verbose: true });
      const detected = detectOpeningFromMoves(hist.map((m) => m.san));
      const ecoSlug = (g.eco || '').split('/openings/')[1]?.replace(/-/g, ' ')?.split('...')[0]?.trim();
      const openingName =
        detected.name !== 'Unclassified Opening' ? detected.name : ecoSlug || 'Standard Game';

      const replay = new Chess();
      const gameSuspects: CandidateBlunder[] = [];

      for (let ply = 0; ply < hist.length; ply++) {
        const m = hist[ply];
        if (m.color === playerColor) {
          const fenBefore = replay.fen();
          const bestAvailCapture = maxImmediateGain(replay);
          const missedMate = replay.moves().some((s) => s.endsWith('#'));
          const playedGain = m.captured ? PIECE_VAL[m.captured] : 0;
          const promoGain = m.promotion ? PIECE_VAL[m.promotion as PieceSymbol] - 100 : 0;

          replay.move(m.san);
          const fenAfter = replay.fen();
          const oppGain = replay.isGameOver() ? 0 : maxImmediateGain(replay);
          const netSwing = playedGain + promoGain - oppGain;

          let heuristicScore = 0;
          if (netSwing <= -260) heuristicScore += 95;
          else if (netSwing <= -130) heuristicScore += 65;

          if (missedMate && !replay.isCheckmate()) heuristicScore += 100;
          if (bestAvailCapture >= 260 && playedGain + promoGain < 100 && !replay.isCheck()) {
            heuristicScore += 75;
          }

          // Include middlegame/endgame turning points in losses/draws so even quiet positional blunders are caught
          if (ply >= 12 && (outcome === 'Loss' || m.captured || m.san.includes('+'))) {
            heuristicScore += outcome === 'Loss' ? 24 : 12;
          }

          if (heuristicScore >= 24) {
            gameSuspects.push({
              game: g,
              gameIdx: gIdx,
              opponent: oppSide.username,
              opponentRating: oppSide.rating,
              outcome,
              openingName,
              ply: ply + 1,
              moveNumber: Math.floor(ply / 2) + 1,
              playerColor,
              fenBefore,
              fenAfter,
              playedSan: m.san,
              playedUci: `${m.from}${m.to}${m.promotion || ''}`,
              heuristicScore,
            });
          }
        } else {
          replay.move(m.san);
        }
      }

      gameSuspects.sort((a, b) => b.heuristicScore - a.heuristicScore);
      candidates.push(...gameSuspects.slice(0, 3));
    } catch {
      // skip unparseable pgn
    }
  }

  // Sort globally: high heuristic blunders first, bounded to keep Stockfish 19 fast (~5 seconds)
  const sortedCandidates = candidates
    .sort((a, b) => b.heuristicScore - a.heuristicScore || a.gameIdx - b.gameIdx)
    .slice(0, 32);

  const puzzles: BlunderPuzzle[] = [];
  const seenFenKeys = new Set<string>();

  for (let i = 0; i < sortedCandidates.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const cand = sortedCandidates[i];
    const pct = 28 + Math.round(((i + 1) / Math.max(1, sortedCandidates.length)) * 68);
    onProgress?.(
      `Verifying mistake ${i + 1} of ${sortedCandidates.length}...`,
      pct
    );

    const fenKey = cand.fenBefore.split(' ').slice(0, 4).join(' ');
    if (seenFenKeys.has(fenKey)) continue;

    try {
      const evalBefore = await stockfishEngine.analyzePosition(cand.fenBefore, {
        depth: 8,
        multiPv: 2,
        signal,
      });

      const bestUci = evalBefore.bestMoveUci;
      if (!bestUci || bestUci.length < 4 || bestUci === cand.playedUci) {
        continue;
      }

      // Skip already hopelessly lost positions unless user missed a forced mate or saving trick
      const moverCpBefore = cand.playerColor === 'w' ? evalBefore.cp : -evalBefore.cp;
      if (moverCpBefore < -650 && evalBefore.mate === null) {
        continue;
      }

      const evalAfter = await stockfishEngine.analyzePosition(cand.fenAfter, {
        depth: 7,
        multiPv: 1,
        signal,
      });

      const moverCpAfter = cand.playerColor === 'w' ? evalAfter.cp : -evalAfter.cp;
      const cpLoss = Math.max(0, Math.round(moverCpBefore - moverCpAfter));
      const moverMateBefore =
        evalBefore.mate !== null ? (cand.playerColor === 'w' ? evalBefore.mate : -evalBefore.mate) : null;
      const moverMateAfter =
        evalAfter.mate !== null ? (cand.playerColor === 'w' ? evalAfter.mate : -evalAfter.mate) : null;
      const winBefore = evalToWhiteWinPct(moverCpBefore, moverMateBefore);
      const winAfter = evalToWhiteWinPct(moverCpAfter, moverMateAfter);
      const winPctLoss = Math.max(0, Number((winBefore - winAfter).toFixed(1)));

      const secondLine = evalBefore.lines[1];
      const secondCp = secondLine
        ? cand.playerColor === 'w'
          ? secondLine.cp
          : -secondLine.cp
        : moverCpBefore - 200;
      const bestMargin = moverCpBefore - secondCp;

      // Require clear mistake/blunder/miss with a meaningful better move
      if (winPctLoss < 6.5 && cpLoss < 115) {
        continue;
      }

      const sim = new Chess(cand.fenBefore);
      const firstMoveObj = sim.move({
        from: bestUci.slice(0, 2),
        to: bestUci.slice(2, 4),
        promotion: bestUci.length > 4 ? bestUci[4] : undefined,
      });
      if (!firstMoveObj) continue;

      const solutionMoves: VaultSolutionStep[] = [
        {
          from: firstMoveObj.from,
          to: firstMoveObj.to,
          san: firstMoveObj.san,
          promotion: firstMoveObj.promotion as PieceSymbol | undefined,
        },
      ];

      // Build up to 2-move combo (3 plies) if Stockfish PV has a sharp forcing follow-up
      if (evalBefore.pvUci.length >= 3 && !sim.isGameOver()) {
        const oppUci = evalBefore.pvUci[1];
        const followUci = evalBefore.pvUci[2];
        if (oppUci?.length >= 4 && followUci?.length >= 4) {
          try {
            const oppM = sim.move({
              from: oppUci.slice(0, 2),
              to: oppUci.slice(2, 4),
              promotion: oppUci.length > 4 ? oppUci[4] : undefined,
            });
            const followM = oppM
              ? sim.move({
                  from: followUci.slice(0, 2),
                  to: followUci.slice(2, 4),
                  promotion: followUci.length > 4 ? followUci[4] : undefined,
                })
              : null;
            if (oppM && followM && (followM.captured || sim.isCheck())) {
              solutionMoves.push({
                from: oppM.from,
                to: oppM.to,
                san: oppM.san,
                promotion: oppM.promotion as PieceSymbol | undefined,
              });
              solutionMoves.push({
                from: followM.from,
                to: followM.to,
                san: followM.san,
                promotion: followM.promotion as PieceSymbol | undefined,
              });
            }
          } catch {
            // keep clean 1-move solution
          }
        }
      }

      const severity: BlunderPuzzle['severity'] =
        winPctLoss >= 18 || cpLoss >= 280
          ? 'blunder'
          : moverCpBefore >= 180 && bestMargin >= 130 && moverCpAfter <= 40
            ? 'miss'
            : 'mistake';

      seenFenKeys.add(fenKey);
      puzzles.push({
        id: `${clean}-${cand.game.end_time}-${cand.ply}`,
        gameUrl: cand.game.url,
        opponent: cand.opponent,
        opponentRating: cand.opponentRating,
        endTime: cand.game.end_time,
        outcome: cand.outcome,
        openingName: cand.openingName,
        moveNumber: cand.moveNumber,
        playerColor: cand.playerColor,
        fenBefore: cand.fenBefore,
        playedSan: cand.playedSan,
        playedUci: cand.playedUci,
        bestSan: firstMoveObj.san,
        bestUci,
        cpLoss,
        winPctLoss,
        severity,
        evalBeforeText: formatEvalText(moverCpBefore, evalBefore.mate ? (cand.playerColor === 'w' ? evalBefore.mate : -evalBefore.mate) : null),
        evalAfterText: formatEvalText(moverCpAfter, evalAfter.mate ? (cand.playerColor === 'w' ? evalAfter.mate : -evalAfter.mate) : null),
        solutionMoves,
        pgn: cand.game.pgn || '',
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }
  }

  // Sort newest games first, and within a game chronologically
  puzzles.sort((a, b) => b.endTime - a.endTime || a.moveNumber - b.moveNumber);

  const bundle: BlunderRushBundle = {
    username: clean,
    dateKey: getTodayDateKey(),
    gamesScanned: games.length,
    puzzles,
    generatedAt: Date.now(),
  };

  writeCachedBlunderRush(bundle);
  onProgress?.('Personalized Blunder Rush ready!', 100);
  return bundle;
}
