import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  AnalyzedMove,
  EngineEvaluation,
  GameMetadata,
  GameReviewSummary,
  MoveClassification,
} from '../types/chess';
import { createEmptyClassificationCounts } from './classificationMeta';
import { detectOpeningFromMoves, isBookMovePrefix } from './openings';
import { stockfishEngine } from './stockfishService';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Convert centipawns / mate from White's perspective into White's Win Probability (0 - 100)
 * using the standard Lichess / Chess.com win probability logistic curve.
 */
export function evalToWhiteWinPct(cp: number, mate: number | null): number {
  if (mate !== null) {
    if (mate > 0) return 99.8;
    if (mate < 0) return 0.2;
  }
  const clamped = Math.max(-1500, Math.min(1500, cp));
  const win = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(0.2, Math.min(99.8, win));
}

export function formatEvalScore(cp: number, mate: number | null): string {
  if (mate !== null) {
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

export function uciMoveToSan(fen: string, uci: string): string {
  if (!uci || uci.length < 4) return '';
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    const move = chess.move({ from, to, promotion });
    return move ? move.san : '';
  } catch {
    return '';
  }
}

export function uciLineToSan(fen: string, pvUci: string[], maxPlies = 6): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (let i = 0; i < Math.min(pvUci.length, maxPlies); i++) {
      const uci = pvUci[i];
      if (!uci || uci.length < 4) break;
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!m) break;
      result.push(m.san);
    }
  } catch {
    // ignore partial invalid pv
  }
  return result;
}

function getMaterialBalance(chess: Chess, color: 'w' | 'b'): number {
  let own = 0;
  let opp = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      const val = PIECE_VALUES[piece.type] ?? 0;
      if (piece.color === color) own += val;
      else opp += val;
    }
  }
  return own - opp;
}

/**
 * Detects whether a move genuinely sacrifices material (leaving a piece en prise
 * or capturing into lesser value while opponent can recapture profitably).
 */
function detectMaterialSacrifice(
  fenBefore: string,
  fenAfter: string,
  toSquare: Square,
  mover: 'w' | 'b',
  movedPiece: PieceSymbol,
  capturedPiece?: PieceSymbol
): boolean {
  if (movedPiece === 'p' || movedPiece === 'k') return false;

  const beforeChess = new Chess(fenBefore);
  const afterChess = new Chess(fenAfter);
  const opponent: 'w' | 'b' = mover === 'w' ? 'b' : 'w';

  const balBefore = getMaterialBalance(beforeChess, mover);
  const balAfter = getMaterialBalance(afterChess, mover);

  // 1. Moved piece lands on a square attacked by opponent where opponent wins material if they capture
  const oppAttackers = afterChess.attackers(toSquare, opponent);
  const ownDefenders = afterChess.attackers(toSquare, mover);

  if (oppAttackers.length > 0) {
    const pieceVal = PIECE_VALUES[movedPiece];
    const capVal = capturedPiece ? PIECE_VALUES[capturedPiece] : 0;

    if (pieceVal > capVal + 1) {
      if (ownDefenders.length === 0) return true;
      for (const attSq of oppAttackers) {
        const attPiece = afterChess.get(attSq);
        if (attPiece && PIECE_VALUES[attPiece.type] < pieceVal) {
          return true;
        }
      }
      if (oppAttackers.length > ownDefenders.length && balAfter <= balBefore) {
        return true;
      }
    }
  }

  // 2. Deliberate counter-attacking sacrifice: a DIFFERENT valuable piece (>=3) becomes newly hanging after this move
  const boardAfter = afterChess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = boardAfter[r][f];
      if (!sq || sq.color !== mover || sq.type === 'p' || sq.type === 'k') continue;
      if (sq.square === toSquare || PIECE_VALUES[sq.type] < 3) continue;

      const oppAttAfter = afterChess.attackers(sq.square, opponent);
      const ownDefAfter = afterChess.attackers(sq.square, mover);
      if (oppAttAfter.length > 0 && ownDefAfter.length === 0) {
        // Must NOT have already been hanging with zero defenders before the move
        const wasHangingBefore =
          beforeChess.attackers(sq.square, opponent).length > 0 &&
          beforeChess.attackers(sq.square, mover).length === 0;
        if (!wasHangingBefore && balAfter <= balBefore) {
          return true;
        }
      }
    }
  }

  return false;
}

function buildCoachSummary(params: {
  classification: MoveClassification;
  san: string;
  bestSan: string;
  evalBefore: EngineEvaluation;
  evalAfter: EngineEvaluation;
  color: 'w' | 'b';
  isSacrifice: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
  captured?: string;
}): string {
  const {
    classification,
    san,
    bestSan,
    evalBefore,
    evalAfter,
    color,
    isSacrifice,
    isCheck,
    isCheckmate,
    captured,
  } = params;

  const evalAfterStr = formatEvalScore(evalAfter.cp, evalAfter.mate);
  const evalBeforeStr = formatEvalScore(evalBefore.cp, evalBefore.mate);
  const sideName = color === 'w' ? 'White' : 'Black';

  if (isCheckmate) {
    return `And that is checkmate with ${san}. Clean calculation to close out the game for ${sideName}.`;
  }

  switch (classification) {
    case 'brilliant':
      return `Now that is serious chess. Playing ${san} is a calculated ${
        isSacrifice ? 'sacrifice' : 'tactical shot'
      }${isCheck ? ' with check' : ''}, opening critical lines against the opponent's king.`;
    case 'great':
      return `Strong calculation. ${san} was the single move holding this position together for ${sideName}.`;
    case 'book':
      return `${san} stays right inside established opening theory.`;
    case 'best':
      return `Clean and principled. ${san} is the strongest move in the position${
        isCheck ? ', keeping immediate pressure on the king' : captured ? ', winning key material' : ''
      }.`;
    case 'excellent':
      return `${san} is solid and disciplined, maintaining full control of the board.`;
    case 'good':
      return `${san} is a reasonable move${
        bestSan && bestSan !== san ? `, though ${bestSan} kept slightly tighter control.` : '.'
      }`;
    case 'inaccuracy':
      return `Hold on a second. ${san} lets a small edge slip away, shifting the balance from ${evalBeforeStr} to ${evalAfterStr}. ${
        bestSan ? `${bestSan} was the cleaner choice.` : ''
      }`;
    case 'mistake':
      return `Careful here — ${san} is a mistake that hands the initiative right back. ${
        bestSan ? `Next time, pause and look at ${bestSan} before committing.` : ''
      }`;
    case 'miss':
      return `You had a real chance on the board. Playing ${san} lets the opponent off the hook, whereas ${
        bestSan ? `${bestSan} would have punished the position immediately.` : 'a sharper tactic was available.'
      }`;
    case 'blunder':
      if (evalAfter.mate !== null && ((color === 'w' && evalAfter.mate < 0) || (color === 'b' && evalAfter.mate > 0))) {
        return `Slow down and check king safety first. ${san} walks straight into a forced mate. ${
          bestSan ? `${bestSan} was required to stay alive.` : ''
        }`;
      }
      return `That one hurts — ${san} is a serious blunder, swinging the game from ${evalBeforeStr} to ${evalAfterStr}. ${
        bestSan ? `Hit Retry and see if you can spot ${bestSan}.` : ''
      }`;
  }
}

export interface StudyProgressInfo {
  done: number;
  total: number;
  elapsedMs: number;
  budgetMs: number;
  phase: 'initializing' | 'sweeping' | 'deepening' | 'finalizing';
  maxDepthReached: number;
  refinedCount: number;
}

function hydrateEvalSan(fen: string, evaluation: EngineEvaluation): EngineEvaluation {
  if (evaluation.bestMoveUci) {
    evaluation.bestMoveSan = uciMoveToSan(fen, evaluation.bestMoveUci);
  }
  if (evaluation.pvUci.length > 0) {
    evaluation.pvSan = uciLineToSan(fen, evaluation.pvUci, 10);
  }
  for (const l of evaluation.lines) {
    l.bestMoveSan = uciMoveToSan(fen, l.bestMoveUci);
    l.pvSan = uciLineToSan(fen, l.pvUci, 10);
  }
  return evaluation;
}

export async function analyzeGameWithEngine(
  pgn: string,
  options: {
    depth?: number; // 0 = unrestricted adaptive study up to studyBudgetMs; >0 = target fixed depth
    studyBudgetMs?: number;
    onProgress?: (
      completedPlies: number,
      totalPlies: number,
      latestMoves: AnalyzedMove[],
      studyInfo?: StudyProgressInfo
    ) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{
  metadata: GameMetadata;
  moves: AnalyzedMove[];
  summary: GameReviewSummary;
}> {
  const { depth = 0, studyBudgetMs = 10000, onProgress, signal } = options;
  const adaptiveStudy = depth <= 0;
  const budgetMs = adaptiveStudy ? Math.min(10000, Math.max(2500, studyBudgetMs)) : 0;
  const hardCeilingMs = Math.max(2000, budgetMs - 250);

  const chess = new Chess();
  chess.loadPgn(pgn);
  const headers = chess.getHeaders();
  const verboseHistory = chess.history({ verbose: true });

  const sans = verboseHistory.map((m) => m.san);
  const opening = detectOpeningFromMoves(sans);

  const metadata: GameMetadata = {
    id: `${headers.Site || headers.Link || Date.now()}`,
    white: {
      username: headers.White || 'White',
      rating: headers.WhiteElo ? Number(headers.WhiteElo) : undefined,
    },
    black: {
      username: headers.Black || 'Black',
      rating: headers.BlackElo ? Number(headers.BlackElo) : undefined,
    },
    result: headers.Result || '*',
    termination: headers.Termination,
    timeControl: headers.TimeControl,
    date: headers.UTCDate || headers.Date,
    event: headers.Event,
    url: headers.Link,
    pgn,
    eco: headers.ECO || opening.eco,
    openingName: opening.name,
  };

  onProgress?.(0, verboseHistory.length, [], {
    done: 0,
    total: verboseHistory.length,
    elapsedMs: 0,
    budgetMs,
    phase: 'initializing',
    maxDepthReached: 0,
    refinedCount: 0,
  });

  // Warm Stockfish & start a clean hash session before starting the study clock
  await stockfishEngine.startNewGame();
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // Build FEN sequence for all positions (custom start FEN if seeded, otherwise startpos)
  const initialFen = verboseHistory[0]?.before || headers.FEN;
  const replay = initialFen ? new Chess(initialFen) : new Chess();
  const fens: string[] = [replay.fen()];
  for (const m of verboseHistory) {
    replay.move(m.san);
    fens.push(replay.fen());
  }

  const totalPositions = fens.length;
  const isTerminalPos: boolean[] = fens.map((fen) => {
    const c = new Chess(fen);
    return (
      c.isCheckmate() ||
      c.isStalemate() ||
      c.isInsufficientMaterial() ||
      c.isThreefoldRepetition()
    );
  });
  const evaluableCount = Math.max(1, isTerminalPos.filter((t) => !t).length);

  // Allocate Pass 1 budget cleanly so every single move is scanned, leaving generous Pass 2 budget for deep verification
  const pass1Share = evaluableCount <= 40 ? 0.48 : evaluableCount <= 85 ? 0.65 : 0.86;
  const pass1PerPosMs = adaptiveStudy
    ? Math.max(35, Math.min(260, Math.floor((budgetMs * pass1Share) / evaluableCount)))
    : 0;

  const evals: EngineEvaluation[] = [];
  const studyStart = performance.now();
  let maxDepthReached = 0;

  // === PASS 1: Full-Game Unrestricted Sweep (every single position) ===
  for (let i = 0; i < totalPositions; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const posChess = new Chess(fens[i]);
    let evaluation: EngineEvaluation;

    if (posChess.isCheckmate()) {
      const winnerSign = posChess.turn() === 'w' ? -1 : 1;
      evaluation = {
        cp: winnerSign * 10000,
        mate: winnerSign * 1,
        bestMoveUci: '',
        pvUci: [],
        depth: depth > 0 ? depth : 99,
        lines: [],
        engineName: 'stockfish-19',
      };
    } else if (
      posChess.isStalemate() ||
      posChess.isInsufficientMaterial() ||
      posChess.isThreefoldRepetition()
    ) {
      evaluation = {
        cp: 0,
        mate: null,
        bestMoveUci: '',
        pvUci: [],
        depth: depth > 0 ? depth : 99,
        lines: [],
        engineName: 'stockfish-19',
      };
    } else {
      const elapsedNow = performance.now() - studyStart;
      const remainingPlies = Math.max(
        1,
        isTerminalPos.slice(i).filter((t) => !t).length
      );
      const dynamicMoveTime = adaptiveStudy
        ? Math.max(
            24,
            Math.min(
              pass1PerPosMs,
              Math.floor(Math.max(400, hardCeilingMs - elapsedNow) / remainingPlies)
            )
          )
        : undefined;

      evaluation = await stockfishEngine.analyzePosition(fens[i], {
        depth: depth > 0 ? depth : undefined,
        movetimeMs: dynamicMoveTime,
        multiPv: 3,
        signal,
      });
      maxDepthReached = Math.max(maxDepthReached, evaluation.depth || 0);
    }

    hydrateEvalSan(fens[i], evaluation);
    evals.push(evaluation);

    if (onProgress) {
      const completedMoves = Math.min(verboseHistory.length, i);
      onProgress(completedMoves, verboseHistory.length, [], {
        done: completedMoves,
        total: verboseHistory.length,
        elapsedMs: performance.now() - studyStart,
        budgetMs,
        phase: 'sweeping',
        maxDepthReached,
        refinedCount: 0,
      });
    }
    await new Promise((r) => setTimeout(r, 0));
  }

  // === PASS 2: Deep Unrestricted Tactical Verification (up to 10s ceiling) ===
  let refinedCount = 0;
  if (adaptiveStudy && performance.now() - studyStart < hardCeilingMs - 160) {
    const pass1Moves = classifyMovesSoFar(verboseHistory, fens, evals);
    const posScores = new Array<number>(totalPositions).fill(0);

    for (let mIdx = 0; mIdx < pass1Moves.length; mIdx++) {
      const m = pass1Moves[mIdx];
      let priority = m.winPctLoss * 4.5 + (m.isSacrifice ? 25 : 0);
      if (m.evalBefore.mate !== null || m.evalAfter.mate !== null) priority += 28;
      if (
        m.classification === 'blunder' ||
        m.classification === 'miss' ||
        m.classification === 'mistake' ||
        m.classification === 'brilliant' ||
        m.classification === 'great'
      ) {
        priority += 32;
      } else if (m.classification === 'inaccuracy') {
        priority += 16;
      } else if (m.cpLoss >= 8 && m.cpLoss <= 30) {
        priority += 12; // verify borderline Best/Excellent/Good calls
      }

      // Close MultiPV #1 vs #2 race deserves deeper search
      if (m.evalBefore.lines.length >= 2) {
        const gap = Math.abs(m.evalBefore.lines[0].cp - m.evalBefore.lines[1].cp);
        if (gap <= 65) priority += 18;
      }

      if (!isTerminalPos[mIdx]) posScores[mIdx] = Math.max(posScores[mIdx], priority);
      if (!isTerminalPos[mIdx + 1]) posScores[mIdx + 1] = Math.max(posScores[mIdx + 1], priority * 0.95);
    }

    // Build deepening rounds: Round 1 focuses on critical/borderline positions, Round 2+ deepens the rest until depth >= 22 or 10s expires
    const prioritizedIndices = Array.from({ length: totalPositions }, (_, idx) => idx)
      .filter((idx) => !isTerminalPos[idx])
      .sort((a, b) => posScores[b] - posScores[a] || a - b);

    const roundBudgetsMs = [360, 620, 950];
    for (let round = 0; round < roundBudgetsMs.length; round++) {
      const roundTimeMs = roundBudgetsMs[round];
      const targetSatDepth = round === 0 ? 18 : round === 1 ? 20 : 22;

      let progressedInRound = false;
      for (const posIdx of prioritizedIndices) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        const elapsed = performance.now() - studyStart;
        const timeRemaining = hardCeilingMs - elapsed;
        if (timeRemaining < 130) break;

        const currentEval = evals[posIdx];
        if (!currentEval || currentEval.depth >= targetSatDepth) continue;

        const sliceMs = Math.min(roundTimeMs, Math.max(120, Math.floor(timeRemaining * 0.72)));
        const deeper = await stockfishEngine.analyzePosition(fens[posIdx], {
          movetimeMs: sliceMs,
          multiPv: 4,
          signal,
        });

        maxDepthReached = Math.max(maxDepthReached, deeper.depth || 0);
        if (
          deeper.depth >= currentEval.depth ||
          (deeper.mate !== null && currentEval.mate === null)
        ) {
          hydrateEvalSan(fens[posIdx], deeper);
          evals[posIdx] = deeper;
        }
        refinedCount++;
        progressedInRound = true;

        onProgress?.(verboseHistory.length, verboseHistory.length, [], {
          done: verboseHistory.length,
          total: verboseHistory.length,
          elapsedMs: performance.now() - studyStart,
          budgetMs,
          phase: 'deepening',
          maxDepthReached,
          refinedCount,
        });
        await new Promise((r) => setTimeout(r, 0));
      }

      if (!progressedInRound || performance.now() - studyStart >= hardCeilingMs - 140) {
        break;
      }
    }
  }

  onProgress?.(verboseHistory.length, verboseHistory.length, [], {
    done: verboseHistory.length,
    total: verboseHistory.length,
    elapsedMs: performance.now() - studyStart,
    budgetMs,
    phase: 'finalizing',
    maxDepthReached,
    refinedCount,
  });

  const analyzedMoves = classifyMovesSoFar(verboseHistory, fens, evals);
  const usedStockfish = evals.some((e) => e.engineName === 'stockfish-19');
  const summary = buildGameSummary(
    analyzedMoves,
    metadata,
    opening,
    usedStockfish ? 'stockfish-19' : 'fallback'
  );

  return {
    metadata,
    moves: analyzedMoves,
    summary,
  };
}

function classifyMovesSoFar(
  moves: ReturnType<Chess['history'] & ((o: { verbose: true }) => any[])>,
  fens: string[],
  evals: EngineEvaluation[]
): AnalyzedMove[] {
  const result: AnalyzedMove[] = [];
  const sans = moves.map((m) => m.san);

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const evalBefore = evals[i];
    const evalAfter = evals[i + 1];
    if (!evalBefore || !evalAfter) break;

    const color = m.color as 'w' | 'b';
    const whiteWinBefore = evalToWhiteWinPct(evalBefore.cp, evalBefore.mate);
    const whiteWinAfter = evalToWhiteWinPct(evalAfter.cp, evalAfter.mate);

    const winPctBefore = color === 'w' ? whiteWinBefore : 100 - whiteWinBefore;
    const winPctAfter = color === 'w' ? whiteWinAfter : 100 - whiteWinAfter;

    const cpBeforeMover = color === 'w' ? evalBefore.cp : -evalBefore.cp;
    const cpAfterMover = color === 'w' ? evalAfter.cp : -evalAfter.cp;

    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    const isBestMove = uci === evalBefore.bestMoveUci;

    const posAfter = new Chess(fens[i + 1]);
    const isCheckmate = posAfter.isCheckmate();
    const isCheck = posAfter.isCheck();

    // If move matches MultiPV #2 from the exact same position, use the tighter same-position loss
    // when depth-to-depth horizon noise exaggerates evalAfter
    let rawWinPctLoss = Math.max(0, winPctBefore - winPctAfter);
    let rawCpLoss = Math.max(0, cpBeforeMover - cpAfterMover);

    const matchedLine = evalBefore.lines.find((l) => l.bestMoveUci === uci);
    if (matchedLine && !isBestMove) {
      const lineWinWhite = evalToWhiteWinPct(matchedLine.cp, matchedLine.mate);
      const lineWinMover = color === 'w' ? lineWinWhite : 100 - lineWinWhite;
      const lineCpMover = color === 'w' ? matchedLine.cp : -matchedLine.cp;
      const samePosWinLoss = Math.max(0, winPctBefore - lineWinMover);
      const samePosCpLoss = Math.max(0, cpBeforeMover - lineCpMover);
      rawWinPctLoss = Math.min(rawWinPctLoss, samePosWinLoss);
      rawCpLoss = Math.min(rawCpLoss, samePosCpLoss);
    }

    const isBookMove =
      rawWinPctLoss <= 3.0 &&
      rawCpLoss <= 35 &&
      isBookMovePrefix(sans.slice(0, i + 1));

    const isEngineTopEqual = isBestMove || isCheckmate || (rawWinPctLoss <= 0.65 && rawCpLoss <= 12);

    // Effective losses are zeroed for book theory, best engine moves, and tiny <=12cp horizon variance
    const winPctLoss = isBookMove || isEngineTopEqual ? 0 : rawWinPctLoss;
    const cpLoss = isBookMove || isEngineTopEqual ? 0 : rawCpLoss;

    // Move accuracy formula calibrated with 0.45% horizon-noise tolerance for accurate real-world grades
    const effectiveLoss = Math.max(0, winPctLoss - 0.45);
    const rawAcc = 103.1668 * Math.exp(-0.045 * effectiveLoss) - 3.1668;
    const accuracy =
      isBookMove || isEngineTopEqual
        ? 100
        : Math.max(0, Math.min(99.8, rawAcc));

    const isSacrifice = detectMaterialSacrifice(
      fens[i],
      fens[i + 1],
      m.to as Square,
      color,
      m.piece as PieceSymbol,
      m.captured as PieceSymbol | undefined
    );

    // MultiPV #2 gap for Great (!) move detection
    let secondMoveGapWin = 0;
    if (evalBefore.lines.length >= 2) {
      const l2 = evalBefore.lines[1];
      const l2WinWhite = evalToWhiteWinPct(l2.cp, l2.mate);
      const l2WinMover = color === 'w' ? l2WinWhite : 100 - l2WinWhite;
      secondMoveGapWin = Math.max(0, winPctAfter - l2WinMover);
    }

    const prevMove = result[i - 1];
    const oppJustErrored =
      prevMove &&
      (prevMove.classification === 'blunder' ||
        prevMove.classification === 'mistake' ||
        prevMove.classification === 'miss');

    const moverHadForcedMate =
      evalBefore.mate !== null &&
      ((color === 'w' && evalBefore.mate > 0) || (color === 'b' && evalBefore.mate < 0));
    const moverKeptForcedMate =
      evalAfter.mate !== null &&
      ((color === 'w' && evalAfter.mate > 0) || (color === 'b' && evalAfter.mate < 0));

    let classification: MoveClassification;

    // 1. Book check (studied up to 16 plies in established theory)
    if (isBookMove) {
      classification = 'book';
    }
    // 2. Brilliant (!!) — True tactical sacrifice that is the best/near-best move and creates real advantage
    else if (
      isSacrifice &&
      (isBestMove || (rawWinPctLoss <= 1.2 && rawCpLoss <= 18)) &&
      winPctAfter >= 48 &&
      (winPctBefore < 88 || moverKeptForcedMate)
    ) {
      classification = 'brilliant';
    }
    // 3. Great (!) — Only strong move in a critical tactical/defensive moment
    else if (
      (isBestMove || (rawWinPctLoss <= 1.2 && rawCpLoss <= 20)) &&
      secondMoveGapWin >= 12 &&
      winPctAfter >= 38 &&
      winPctBefore <= 90 &&
      i >= 4
    ) {
      classification = 'great';
    }
    // 4. Miss (×) — Missed mate or missed a winning punishment right after opponent errored
    // (If the move collapses from winning into losing, classify as Blunder instead)
    else if (
      (moverHadForcedMate && !moverKeptForcedMate && !isCheckmate && winPctAfter >= 42 && winPctAfter < 95) ||
      (oppJustErrored && rawWinPctLoss >= 10 && winPctBefore >= 65 && winPctAfter >= 42)
    ) {
      classification = 'miss';
    }
    // 5. Best (★)
    else if (isEngineTopEqual || (winPctLoss <= 0.65 && cpLoss <= 12)) {
      classification = 'best';
    }
    // 6. Excellent (✓)
    else if (winPctLoss <= 2.2 && cpLoss <= 35) {
      classification = 'excellent';
    }
    // 7. Good (○)
    else if (winPctLoss <= 5.0 && cpLoss <= 70) {
      classification = 'good';
    }
    // 8. Inaccuracy (?!)
    else if (winPctLoss <= 9.5 && cpLoss <= 125) {
      classification = 'inaccuracy';
    }
    // 9. Mistake (?) — or still completely crushing (>91% win) without throwing forced mate
    else if (
      (winPctLoss <= 17.0 && cpLoss <= 220) ||
      (winPctAfter >= 91 && !moverHadForcedMate)
    ) {
      classification = 'mistake';
    }
    // 10. Blunder (??)
    else {
      classification = 'blunder';
    }

    const bestSan = evalBefore.bestMoveSan || '';
    const coachSummary = buildCoachSummary({
      classification,
      san: m.san,
      bestSan,
      evalBefore,
      evalAfter,
      color,
      isSacrifice,
      isCheck,
      isCheckmate,
      captured: m.captured,
    });

    result.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color,
      san: m.san,
      uci,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      flags: m.flags,
      fenBefore: fens[i],
      fenAfter: fens[i + 1],
      evalBefore,
      evalAfter,
      winPctBefore,
      winPctAfter,
      winPctLoss,
      cpLoss,
      accuracy,
      classification,
      coachSummary,
      isSacrifice,
    });
  }

  return result;
}

function computeSideAccuracy(moves: AnalyzedMove[], color: 'w' | 'b'): number {
  const sideMoves = moves.filter((m) => m.color === color);
  if (sideMoves.length === 0) return 100;

  // Evaluate accuracy strictly AFTER studying book moves
  const nonBookMoves = sideMoves.filter((m) => m.classification !== 'book');
  if (nonBookMoves.length === 0) {
    return 100;
  }

  // If every post-book move played is engine-accurate (>=99.5%), return 100.0
  if (nonBookMoves.every((m) => m.accuracy >= 99.5)) {
    return 100;
  }

  let weightedSum = 0;
  let totalWeight = 0;

  for (const m of nonBookMoves) {
    // Positions near 50/50 carry higher weight than already lopsided mop-up positions
    const balance = 1 - Math.abs(m.winPctBefore - 50) / 55;
    const sharpnessWeight = Math.max(0.5, Math.min(1.3, 0.6 + balance * 0.7));
    weightedSum += m.accuracy * sharpnessWeight;
    totalWeight += sharpnessWeight;
  }

  const weightedMean = totalWeight > 0 ? weightedSum / totalWeight : 100;

  // Gentle harmonic downside sensitivity so genuine blunders/mistakes reduce accuracy without double-penalizing good play
  const floored = nonBookMoves.map((m) => Math.max(8, m.accuracy));
  const harmonicMean = floored.length / floored.reduce((acc, v) => acc + 1 / v, 0);

  const combined = weightedMean * 0.78 + harmonicMean * 0.22;
  return Number(Math.max(0, Math.min(100, combined)).toFixed(1));
}

function estimateGameElo(
  accuracy: number,
  moves: AnalyzedMove[],
  color: 'w' | 'b',
  baseRating?: number,
  opponentRating?: number
): number {
  const sideMoves = moves.filter((m) => m.color === color);
  // Evaluate Game Rating strictly AFTER studying book moves
  const nonBookMoves = sideMoves.filter((m) => m.classification !== 'book');

  if (nonBookMoves.length === 0) {
    return baseRating && baseRating > 200 ? Math.round(baseRating / 10) * 10 : 2100;
  }

  const acpl =
    nonBookMoves.reduce((sum, m) => sum + Math.min(350, Math.max(0, m.cpLoss)), 0) /
    nonBookMoves.length;

  // Near-perfect post-book play (e.g. 2+ perfect moves after book theory)
  if (acpl <= 5 && accuracy >= 99.5) {
    const cleanRating =
      nonBookMoves.length < 8
        ? 2450 + nonBookMoves.length * 45
        : 2780 + Math.min(120, (nonBookMoves.length - 8) * 5);
    return Math.max(2350, Math.min(2900, Math.round(cleanRating / 10) * 10));
  }

  // Realistic empirical ACPL + Accuracy -> performance ELO curve
  const eloFromAcpl = 2950 * Math.exp(-0.0135 * acpl);

  const accClamped = Math.max(40, Math.min(100, accuracy));
  const eloFromAcc = 350 + Math.pow((accClamped - 38) / 62, 1.95) * 2450;

  let perfElo = eloFromAcc * 0.55 + eloFromAcpl * 0.45;

  const blunderRate =
    nonBookMoves.filter((m) => m.classification === 'blunder').length /
    Math.max(1, nonBookMoves.length);
  const mistakeRate =
    nonBookMoves.filter((m) => m.classification === 'mistake').length /
    Math.max(1, nonBookMoves.length);
  perfElo -= blunderRate * 1150 + mistakeRate * 420;

  if (nonBookMoves.length < 8 && acpl > 15) {
    const ceiling = 2150 + nonBookMoves.length * 55;
    perfElo = Math.min(perfElo, ceiling);
  }

  // Subtle player/opponent context anchor only for full games (>= 8 post-book moves)
  if (nonBookMoves.length >= 8) {
    const validRatings = [baseRating, opponentRating].filter(
      (r): r is number => typeof r === 'number' && r > 200
    );
    if (validRatings.length > 0) {
      const contextAvg = validRatings.reduce((a, b) => a + b, 0) / validRatings.length;
      perfElo = perfElo * 0.9 + contextAvg * 0.1;
    }
  }

  return Math.max(400, Math.min(2900, Math.round(perfElo / 10) * 10));
}

function buildGameSummary(
  moves: AnalyzedMove[],
  metadata: GameMetadata,
  opening: { eco: string; name: string },
  engineName: 'stockfish-19' | 'fallback' = 'stockfish-19'
): GameReviewSummary {
  const whiteCounts = createEmptyClassificationCounts();
  const blackCounts = createEmptyClassificationCounts();
  const criticalMoments: number[] = [];

  for (const m of moves) {
    if (m.color === 'w') whiteCounts[m.classification]++;
    else blackCounts[m.classification]++;

    if (
      m.classification === 'brilliant' ||
      m.classification === 'great' ||
      m.classification === 'miss' ||
      m.classification === 'blunder'
    ) {
      criticalMoments.push(m.ply);
    }
  }

  const whiteAccuracy = computeSideAccuracy(moves, 'w');
  const blackAccuracy = computeSideAccuracy(moves, 'b');

  return {
    whiteAccuracy,
    blackAccuracy,
    whiteEstimatedElo: estimateGameElo(
      whiteAccuracy,
      moves,
      'w',
      metadata.white.rating,
      metadata.black.rating
    ),
    blackEstimatedElo: estimateGameElo(
      blackAccuracy,
      moves,
      'b',
      metadata.black.rating,
      metadata.white.rating
    ),
    whiteCounts,
    blackCounts,
    openingEco: metadata.eco || opening.eco,
    openingName: metadata.openingName || opening.name,
    criticalMoments,
    engineName,
  };
}
