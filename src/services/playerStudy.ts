import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { ChessComGame } from '../types/chess';
import { detectOpeningFromMoves } from '../engine/openings';
import {
  fetchChessComArchiveGames,
  fetchChessComArchives,
  formatChessComOutcome,
} from './chessComApi';

export type GamePhase = 'Opening' | 'Middlegame' | 'Endgame';

export interface OpeningStat {
  name: string;
  eco: string;
  color: 'w' | 'b' | 'all';
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
}

export interface PhaseMistakeStats {
  phase: GamePhase;
  movesPlayed: number;
  mistakes: number;
  severeBlunders: number;
  gamesEndedHereLosses: number;
  errorRatePer100: number;
  mistakeSharePct: number;
}

export interface ImprovementTip {
  title: string;
  focus: string;
  detail: string;
}

export interface RatingSeriesByMode {
  daily: number[];
  blitz: number[];
  bullet: number[];
  rapid: number[];
}

export interface InaccuracyLossSummary {
  game: ChessComGame;
  opponent: string;
  opponentRating: number;
  playerColor: 'w' | 'b';
  openingName: string;
  openingEco: string;
  movesCount: number;
  mistakeCount: number;
  severeCount: number;
  mistakePhase: GamePhase;
  reasonSummary: string;
  endTime: number;
}

export interface RecommendedOpening {
  name: string;
  eco: string;
  side: 'White' | 'Black';
  moves: string;
  reason: string;
  keyIdea: string;
  samplePgn: string;
}

export type GrandmasterPersonalityId =
  | 'tal'
  | 'carlsen'
  | 'kasparov'
  | 'karpov'
  | 'fischer'
  | 'capablanca'
  | 'gm_self';

export interface GrandmasterMatch {
  id: GrandmasterPersonalityId;
  name: string;
  nickname: string;
  era: string;
  playStyleTag: string;
  matchPct: number;
  photoUrl: string;
  reason: string;
  signatureTraits: string[];
  coachNote: string;
  isSelfGmMatch?: boolean;
}

export interface ChessPersonalityProfile {
  archetypeTitle: string;
  archetypeBadge: string;
  summary: string;
  avgMovesPerGame: number;
  decisiveRate: number;
  styleMetrics: {
    aggression: number;
    tactics: number;
    endgame: number;
    precision: number;
  };
  primaryMatch: GrandmasterMatch;
  runnerUpMatches: GrandmasterMatch[];
}

export interface PlayerStudyReport {
  username: string;
  gamesStudied: number;
  totalArchivesAvailable: number;
  archivesScanned: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  whiteWinRate: number;
  blackWinRate: number;
  timeoutLossPct: number;
  mostPlayedWhite: OpeningStat[];
  mostPlayedBlack: OpeningStat[];
  mostPlayedOverall: OpeningStat[];
  toughestOpening: OpeningStat | null;
  bestOpening: OpeningStat | null;
  phases: Record<GamePhase, PhaseMistakeStats>;
  mostMistakePhase: GamePhase;
  highestErrorRatePhase: GamePhase;
  ratingSeries: RatingSeriesByMode;
  summaryNarrative: string;
  improvementGuide: ImprovementTip[];
  recentInaccuracyLosses: InaccuracyLossSummary[];
  recommendedOpenings: RecommendedOpening[];
  personality: ChessPersonalityProfile;
}

const PIECE_VAL: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function countMaterialForColor(chess: Chess, color: Color): { nonKingNonPawn: number; hasQueen: boolean; total: number } {
  const board = chess.board();
  let nonKingNonPawn = 0;
  let total = 0;
  let hasQueen = false;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq || sq.color !== color || sq.type === 'k') continue;
      const val = PIECE_VAL[sq.type];
      total += val;
      if (sq.type !== 'p') {
        nonKingNonPawn += val;
      }
      if (sq.type === 'q') hasQueen = true;
    }
  }
  return { nonKingNonPawn, hasQueen, total };
}

function determineGamePhase(chess: Chess, plyIndex: number): GamePhase {
  const wMat = countMaterialForColor(chess, 'w');
  const bMat = countMaterialForColor(chess, 'b');
  if ((!wMat.hasQueen && !bMat.hasQueen) || (wMat.nonKingNonPawn <= 1350 && bMat.nonKingNonPawn <= 1350)) {
    return 'Endgame';
  }
  if (plyIndex < 16) {
    return 'Opening';
  }
  return 'Middlegame';
}

function cleanChessComEcoName(ecoUrl?: string): string {
  if (!ecoUrl) return 'Unclassified Opening';
  const slug = ecoUrl.split('/openings/')[1];
  if (!slug) return 'Unclassified Opening';
  const clean = slug
    .replace(/\.\.\..*$/, '')
    .replace(/-\d+\..*$/, '')
    .replace(/-/g, ' ')
    .trim();
  return clean || 'Unclassified Opening';
}

/**
 * Fast, non-blocking check for immediate mate in one without board mutations.
 */
function hasMateInOne(chess: Chess): boolean {
  try {
    return chess.moves().some((san) => san.endsWith('#'));
  } catch {
    return false;
  }
}

/**
 * High-performance material capture gain check using isAttacked to eliminate UI thread lag.
 */
function maxImmediateCaptureGain(chess: Chess): number {
  try {
    const moves = chess.moves({ verbose: true });
    if (moves.length === 0) return 0;
    let bestGain = 0;
    const oppColor: Color = chess.turn() === 'w' ? 'b' : 'w';

    for (const m of moves) {
      if (m.san.endsWith('#')) return 2000;
      if (!m.captured) continue;
      const capturedVal = PIECE_VAL[m.captured] ?? 0;
      const promoBonus = m.promotion ? (PIECE_VAL[m.promotion as PieceSymbol] ?? 0) - 100 : 0;
      const movingVal = PIECE_VAL[m.piece] ?? 100;
      const isDefended = chess.isAttacked(m.to, oppColor);
      const netGain = isDefended ? capturedVal + promoBonus - movingVal : capturedVal + promoBonus;
      if (netGain > bestGain) bestGain = netGain;
    }
    return bestGain;
  } catch {
    return 0;
  }
}

function formatOpeningDisplay(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

export interface StudyProfileOptions {
  maxGames?: number;
  signal?: AbortSignal;
  onProgress?: (label: string, percent: number) => void;
  playerMeta?: {
    title?: string;
    name?: string;
    avatar?: string;
  };
}

export async function studyChessComPlayerProfile(
  username: string,
  options: StudyProfileOptions = {}
): Promise<PlayerStudyReport> {
  const { signal, onProgress, playerMeta } = options;
  const maxGames = Math.min(100, Math.max(1, options.maxGames ?? 100));
  const clean = username.trim().toLowerCase();

  onProgress?.('Fetching last 100 games from archives...', 10);
  const archiveUrls = await fetchChessComArchives(clean);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const collectedGames: ChessComGame[] = [];
  let archivesScanned = 0;
  const maxArchivesToFetch = Math.min(archiveUrls.length, 12);

  // Fetch up to 3 archives in parallel batches to stay fast and avoid Chess.com 429 rate limits
  for (let i = 0; i < maxArchivesToFetch; i += 3) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const batchUrls = archiveUrls.slice(i, i + 3);
    const results = await Promise.all(
      batchUrls.map((url) =>
        fetchChessComArchiveGames(url).catch(() => [] as ChessComGame[])
      )
    );
    archivesScanned += batchUrls.length;
    for (const list of results) {
      collectedGames.push(...list);
    }

    const fetchPct = Math.min(55, 15 + Math.round((archivesScanned / Math.max(1, maxArchivesToFetch)) * 40));
    onProgress?.(
      `Loaded ${Math.min(collectedGames.length, maxGames)} games across ${archivesScanned} months...`,
      fetchPct
    );

    if (collectedGames.length >= maxGames) break;
  }

  const games = collectedGames
    .sort((a, b) => b.end_time - a.end_time)
    .slice(0, maxGames);

  if (games.length === 0) {
    throw new Error(`No standard chess games found for ${username}.`);
  }

  let wins = 0;
  let losses = 0;
  let draws = 0;
  let whiteGames = 0;
  let whiteWins = 0;
  let blackGames = 0;
  let blackWins = 0;
  let timeoutLosses = 0;

  type OpeningAcc = {
    name: string;
    eco: string;
    color: 'w' | 'b';
    games: number;
    wins: number;
    draws: number;
    losses: number;
  };
  const whiteOpMap = new Map<string, OpeningAcc>();
  const blackOpMap = new Map<string, OpeningAcc>();

  const phaseAcc: Record<GamePhase, { moves: number; mistakes: number; severe: number; endedLosses: number }> = {
    Opening: { moves: 0, mistakes: 0, severe: 0, endedLosses: 0 },
    Middlegame: { moves: 0, mistakes: 0, severe: 0, endedLosses: 0 },
    Endgame: { moves: 0, mistakes: 0, severe: 0, endedLosses: 0 },
  };

  let hangingPieceMistakes = 0;
  let missedTacticMistakes = 0;
  let openingTempoMistakes = 0;
  let totalFullMovesSum = 0;
  let countedMoveLengthGames = 0;
  let shortGamesCount = 0;
  let longGamesCount = 0;
  let playerCombatActions = 0;
  let playerTotalMoves = 0;

  const ratingSeriesDesc: RatingSeriesByMode = {
    daily: [],
    blitz: [],
    bullet: [],
    rapid: [],
  };

  const inaccuracyLossPool: InaccuracyLossSummary[] = [];
  const fallbackLossPool: InaccuracyLossSummary[] = [];

  for (let gIdx = 0; gIdx < games.length; gIdx++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (gIdx % 4 === 0) {
      const pct = 55 + Math.round((gIdx / games.length) * 42);
      onProgress?.(`Analyzing game ${gIdx} of ${games.length}...`, pct);
    }
    // Yield to browser event loop on every game so UI remains 60fps and completely lag-free
    await new Promise((r) => setTimeout(r, 0));

    const g = games[gIdx];
    const isWhite = g.white.username.toLowerCase() === clean;
    const selfSide = isWhite ? g.white : g.black;
    const outcome = formatChessComOutcome(selfSide.result);

    if (typeof selfSide.rating === 'number' && selfSide.rating > 0) {
      const tc = g.time_class;
      if (tc === 'daily' || tc === 'blitz' || tc === 'bullet' || tc === 'rapid') {
        ratingSeriesDesc[tc].push(selfSide.rating);
      }
    }

    if (outcome === 'Win') wins++;
    else if (outcome === 'Draw') draws++;
    else {
      losses++;
      if (selfSide.result === 'timeout') timeoutLosses++;
    }

    if (isWhite) {
      whiteGames++;
      if (outcome === 'Win') whiteWins++;
    } else {
      blackGames++;
      if (outcome === 'Win') blackWins++;
    }

    if (!g.pgn) continue;

    try {
      const parsed = new Chess();
      parsed.loadPgn(g.pgn);
      const hist = parsed.history({ verbose: true });
      const fullMovesCount = Math.ceil(hist.length / 2);
      if (fullMovesCount > 0) {
        totalFullMovesSum += fullMovesCount;
        countedMoveLengthGames += 1;
        if (fullMovesCount <= 28) shortGamesCount += 1;
        if (fullMovesCount >= 44) longGamesCount += 1;
      }
      const sans = hist.map((m) => m.san);
      const detected = detectOpeningFromMoves(sans);
      const pgnHeaders = parsed.getHeaders();
      const opName = formatOpeningDisplay(
        detected.name !== 'Unclassified Opening'
          ? detected.name
          : cleanChessComEcoName(g.eco)
      );
      const opEco = detected.eco !== 'A00' ? detected.eco : pgnHeaders.ECO || 'A00';

      const targetMap = isWhite ? whiteOpMap : blackOpMap;
      const existing = targetMap.get(opName) ?? {
        name: opName,
        eco: opEco,
        color: isWhite ? 'w' : 'b',
        games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      };
      existing.games++;
      if (outcome === 'Win') existing.wins++;
      else if (outcome === 'Draw') existing.draws++;
      else existing.losses++;
      targetMap.set(opName, existing);

      const replay = new Chess();
      const playerColor: Color = isWhite ? 'w' : 'b';
      let lastPhase: GamePhase = 'Opening';
      const earlyMovedSquares = new Map<string, number>();
      let gameMistakes = 0;
      let gameSevere = 0;
      let gameHanging = 0;
      let gameMissedTactic = 0;
      const gamePhaseMistakes: Record<GamePhase, number> = {
        Opening: 0,
        Middlegame: 0,
        Endgame: 0,
      };

      for (let ply = 0; ply < hist.length; ply++) {
        const m = hist[ply];
        const phase = determineGamePhase(replay, ply);
        lastPhase = phase;

        if (m.color === playerColor) {
          phaseAcc[phase].moves++;
          playerTotalMoves++;
          if (m.captured || m.san.includes('+') || m.san.includes('#')) {
            playerCombatActions++;
          }

          let moveMistakeWeight = 0;
          let severeFlag = false;

          // 1. Check missed mate-in-1 or missed free material before moving
          const missedMate = hasMateInOne(replay);
          const bestAvailCapture = maxImmediateCaptureGain(replay);

          // 2. Execute player's move and check if they left material hanging
          const playedGain = m.captured ? PIECE_VAL[m.captured] : 0;
          const promoGain = m.promotion ? PIECE_VAL[m.promotion as PieceSymbol] - 100 : 0;

          // Opening discipline check: moving same non-king piece repeatedly in first 14 plies without capture/check
          if (phase === 'Opening' && m.piece !== 'p' && m.piece !== 'k' && !m.captured && !m.san.includes('+')) {
            const count = (earlyMovedSquares.get(m.from) ?? 0) + 1;
            earlyMovedSquares.set(m.to, count);
            earlyMovedSquares.delete(m.from);
            if (count >= 3) {
              moveMistakeWeight += 1;
              openingTempoMistakes++;
            }
          }

          replay.move(m.san);

          const oppCaptureGain = replay.isGameOver() ? 0 : maxImmediateCaptureGain(replay);
          const netSwing = playedGain + promoGain - oppCaptureGain;

          if (netSwing <= -260) {
            moveMistakeWeight += 1;
            severeFlag = true;
            hangingPieceMistakes++;
            gameHanging++;
          } else if (netSwing <= -160) {
            moveMistakeWeight += 1;
            hangingPieceMistakes++;
            gameHanging++;
          } else if (missedMate && !replay.isCheckmate()) {
            moveMistakeWeight += 1;
            severeFlag = true;
            missedTacticMistakes++;
            gameMissedTactic++;
          } else if (bestAvailCapture >= 280 && playedGain + promoGain < 100 && !replay.isCheck()) {
            moveMistakeWeight += 1;
            missedTacticMistakes++;
            gameMissedTactic++;
          }

          if (moveMistakeWeight > 0) {
            phaseAcc[phase].mistakes += 1;
            if (severeFlag) phaseAcc[phase].severe += 1;
            gameMistakes += 1;
            if (severeFlag) gameSevere += 1;
            gamePhaseMistakes[phase] += 1;
          }
        } else {
          replay.move(m.san);
        }
      }

      if (outcome === 'Loss') {
        phaseAcc[lastPhase].endedLosses++;

        const oppSide = isWhite ? g.black : g.white;
        const dominantPhase = (['Opening', 'Middlegame', 'Endgame'] as GamePhase[])
          .slice()
          .sort((a, b) => gamePhaseMistakes[b] - gamePhaseMistakes[a])[0];
        const effectivePhase = gameMistakes > 0 ? dominantPhase : lastPhase;

        let reasonSummary = `Lost in the ${effectivePhase.toLowerCase()} — review turning-point inaccuracies in Game Review.`;
        if (gameMistakes > 0) {
          const detailParts: string[] = [];
          if (gameHanging > 0) detailParts.push(`${gameHanging} loose-piece ${gameHanging === 1 ? 'slip' : 'slips'}`);
          if (gameMissedTactic > 0) detailParts.push(`${gameMissedTactic} missed ${gameMissedTactic === 1 ? 'tactic' : 'tactics'}`);
          const extra = detailParts.length > 0 ? ` (${detailParts.join(', ')})` : '';
          reasonSummary = `${gameMistakes} ${gameMistakes === 1 ? 'inaccuracy' : 'inaccuracies'} in the ${effectivePhase.toLowerCase()}${extra}.`;
        } else if (selfSide.result === 'timeout') {
          reasonSummary = `Lost on time in the ${lastPhase.toLowerCase()} — check where time burned on critical moves.`;
        }

        const lossItem: InaccuracyLossSummary = {
          game: g,
          opponent: oppSide.username,
          opponentRating: oppSide.rating,
          playerColor: isWhite ? 'w' : 'b',
          openingName: opName,
          openingEco: opEco,
          movesCount: Math.ceil(hist.length / 2),
          mistakeCount: gameMistakes,
          severeCount: gameSevere,
          mistakePhase: effectivePhase,
          reasonSummary,
          endTime: g.end_time,
        };

        if (gameMistakes > 0 && selfSide.result !== 'timeout') {
          inaccuracyLossPool.push(lossItem);
        } else {
          fallbackLossPool.push(lossItem);
        }
      }
    } catch {
      // skip corrupted PGN
    }
  }

  const toOpeningStats = (map: Map<string, OpeningAcc>): OpeningStat[] =>
    Array.from(map.values())
      .map((o) => ({
        ...o,
        winRate: Math.round((o.wins / Math.max(1, o.games)) * 100),
      }))
      .sort((a, b) => b.games - a.games);

  const mostPlayedWhite = toOpeningStats(whiteOpMap);
  const mostPlayedBlack = toOpeningStats(blackOpMap);

  // Merge for overall top openings
  const overallAccMap = new Map<string, OpeningStat>();
  for (const op of [...mostPlayedWhite, ...mostPlayedBlack]) {
    const key = op.name;
    const prev = overallAccMap.get(key);
    if (prev) {
      const gamesTotal = prev.games + op.games;
      const winsTotal = prev.wins + op.wins;
      overallAccMap.set(key, {
        ...prev,
        color: 'all',
        games: gamesTotal,
        wins: winsTotal,
        draws: prev.draws + op.draws,
        losses: prev.losses + op.losses,
        winRate: Math.round((winsTotal / Math.max(1, gamesTotal)) * 100),
      });
    } else {
      overallAccMap.set(key, { ...op, color: 'all' });
    }
  }
  const mostPlayedOverall = Array.from(overallAccMap.values()).sort((a, b) => b.games - a.games);

  const frequentOpenings = [...mostPlayedWhite, ...mostPlayedBlack].filter((o) => o.games >= 3);
  const toughestOpening =
    frequentOpenings.length > 0
      ? frequentOpenings.slice().sort((a, b) => a.winRate - b.winRate || b.games - a.games)[0]
      : null;
  const bestOpening =
    frequentOpenings.length > 0
      ? frequentOpenings.slice().sort((a, b) => b.winRate - a.winRate || b.games - a.games)[0]
      : null;

  const totalMistakes =
    phaseAcc.Opening.mistakes + phaseAcc.Middlegame.mistakes + phaseAcc.Endgame.mistakes;

  const buildPhase = (phase: GamePhase): PhaseMistakeStats => {
    const data = phaseAcc[phase];
    return {
      phase,
      movesPlayed: data.moves,
      mistakes: data.mistakes,
      severeBlunders: data.severe,
      gamesEndedHereLosses: data.endedLosses,
      errorRatePer100:
        data.moves > 0 ? Number(((data.mistakes / data.moves) * 100).toFixed(1)) : 0,
      mistakeSharePct:
        totalMistakes > 0 ? Math.round((data.mistakes / totalMistakes) * 100) : 0,
    };
  };

  const phases: Record<GamePhase, PhaseMistakeStats> = {
    Opening: buildPhase('Opening'),
    Middlegame: buildPhase('Middlegame'),
    Endgame: buildPhase('Endgame'),
  };

  const phaseList = [phases.Opening, phases.Middlegame, phases.Endgame];
  const mostMistakePhase = phaseList
    .slice()
    .sort((a, b) => b.mistakes - a.mistakes || b.errorRatePer100 - a.errorRatePer100)[0].phase;
  const highestErrorRatePhase = phaseList
    .slice()
    .sort((a, b) => b.errorRatePer100 - a.errorRatePer100 || b.mistakes - a.mistakes)[0].phase;

  const winRate = Math.round((wins / Math.max(1, games.length)) * 100);
  const whiteWinRate = Math.round((whiteWins / Math.max(1, whiteGames)) * 100);
  const blackWinRate = Math.round((blackWins / Math.max(1, blackGames)) * 100);
  const timeoutLossPct = losses > 0 ? Math.round((timeoutLosses / losses) * 100) : 0;

  const topWhiteName = mostPlayedWhite[0]?.name || '1. e4 lines';
  const topBlackName = mostPlayedBlack[0]?.name || 'standard responses';
  const worstPhaseStats = phases[mostMistakePhase];

  // Build Coach Mark's improvement tips tailored to real findings
  const improvementGuide: ImprovementTip[] = [];

  if (mostMistakePhase === 'Opening') {
    improvementGuide.push({
      title: 'Tighten Your Opening Habits',
      focus: `${worstPhaseStats.mistakes} opening errors (${worstPhaseStats.errorRatePer100} per 100 moves)`,
      detail:
        openingTempoMistakes > 4
          ? 'Avoid moving the same minor piece multiple times before castling. Develop Knights and Bishops toward central squares, castle by move 8, and double-check pawn tension before pushing flank pawns.'
          : 'Check every undefended piece after your opponent replies in the first 8 moves. Most of your early drops happen before castling when central files open up.',
    });
  } else if (mostMistakePhase === 'Middlegame') {
    improvementGuide.push({
      title: 'Sharpen Middlegame Calculation',
      focus: `${worstPhaseStats.mistakes} middlegame errors (${worstPhaseStats.mistakeSharePct}% of total)`,
      detail:
        'Before locking in any middlegame move, scan your opponent’s checks, captures, and direct attacks on your Queen and undefended minor pieces. Slow down right after pieces are traded.',
    });
  } else {
    improvementGuide.push({
      title: 'Upgrade Endgame Technique',
      focus: `${worstPhaseStats.mistakes} endgame errors (${worstPhaseStats.errorRatePer100} per 100 moves)`,
      detail:
        'Activate your King toward the center immediately when Queens leave the board, keep Rooks behind passed pawns, and calculate pawn races cleanly before initiating trades.',
    });
  }

  if (highestErrorRatePhase !== mostMistakePhase) {
    const rateStats = phases[highestErrorRatePhase];
    improvementGuide.push({
      title: `Watch Your ${highestErrorRatePhase} Error Density`,
      focus: `${rateStats.errorRatePer100} mistakes per 100 ${highestErrorRatePhase.toLowerCase()} moves`,
      detail:
        highestErrorRatePhase === 'Endgame'
          ? 'Even though fewer moves happen in the endgame, your mistake rate spikes there. Practice Rook-and-pawn endgames and always check opposition before advancing pawns.'
          : `Your mistake frequency rises in the ${highestErrorRatePhase.toLowerCase()}. Pause for five extra seconds on critical transitions between phases.`,
    });
  }

  if (toughestOpening && toughestOpening.winRate < 50) {
    improvementGuide.push({
      title: `Shore Up ${toughestOpening.name}`,
      focus: `${toughestOpening.winRate}% win rate across ${toughestOpening.games} games as ${toughestOpening.color === 'w' ? 'White' : 'Black'}`,
      detail: `Review 3 to 5 of your losses in ${toughestOpening.name} with Coach Mark in Game Review to spot the recurring trap or structural weakness on moves 6 through 12.`,
    });
  } else if (mostPlayedOverall[0]) {
    improvementGuide.push({
      title: `Deepen ${mostPlayedOverall[0].name}`,
      focus: `Your #1 opening (${mostPlayedOverall[0].games} games, ${mostPlayedOverall[0].winRate}% wins)`,
      detail: `Since ${mostPlayedOverall[0].name} appears most often in your games, learning two deeper sidelines past move 10 will give you effortless middlegame positions.`,
    });
  }

  if (timeoutLossPct >= 18) {
    improvementGuide.push({
      title: 'Manage Clock Pressure',
      focus: `${timeoutLossPct}% of your losses ended by timeout`,
      detail:
        'Pre-play familiar opening moves quickly, then bank time for critical middlegame tactics. Consider playing with an increment like 3+2 or 10+5 while training calculation.',
    });
  } else if (hangingPieceMistakes > missedTacticMistakes) {
    improvementGuide.push({
      title: 'Eliminate Loose Pieces',
      focus: `${hangingPieceMistakes} undefended-piece or bad-trade errors detected`,
      detail:
        'Run a one-second blunder check before every click: verify that the square you move to and every piece you leave behind is protected at least as many times as it is attacked.',
    });
  } else {
    improvementGuide.push({
      title: 'Spot Free Captures & Mates',
      focus: `${missedTacticMistakes} missed winning captures or mates detected`,
      detail:
        'Look at your opponent’s last move and ask what just became undefended. Solving the Daily Puzzle before your session will sharpen your tactical radar.',
    });
  }

  const avgMovesPerGame =
    countedMoveLengthGames > 0
      ? Math.round(totalFullMovesSum / countedMoveLengthGames)
      : 32;
  const shortGamePct =
    countedMoveLengthGames > 0
      ? Math.round((shortGamesCount / countedMoveLengthGames) * 100)
      : 28;
  const longGamePct =
    countedMoveLengthGames > 0
      ? Math.round((longGamesCount / countedMoveLengthGames) * 100)
      : 25;
  const combatDensity =
    playerTotalMoves > 0 ? playerCombatActions / playerTotalMoves : 0.25;
  const overallErrorPer100 =
    playerTotalMoves > 0 ? (totalMistakes / playerTotalMoves) * 100 : 5;

  const personality = buildChessPersonality({
    username,
    gamesStudied: games.length,
    winRate,
    whiteWinRate,
    blackWinRate,
    draws,
    wins,
    losses,
    avgMovesPerGame,
    shortGamePct,
    longGamePct,
    combatDensity,
    overallErrorPer100,
    endgameErrorPer100: phases.Endgame.errorRatePer100,
    mostMistakePhase,
    mostPlayedWhite: mostPlayedWhite.slice(0, 5),
    mostPlayedBlack: mostPlayedBlack.slice(0, 5),
    playerMeta,
  });

  const summaryNarrative = `I studied the last ${games.length} games for ${username}. Overall score is ${winRate} percent wins, with ${whiteWinRate} percent as White and ${blackWinRate} percent as Black. With White you lean heavily on ${topWhiteName}, and with Black you rely on ${topBlackName}. Most of your mistakes happen in the ${mostMistakePhase}, where ${worstPhaseStats.mistakes} tactical slips occurred.`;

  const ratingSeries: RatingSeriesByMode = {
    daily: ratingSeriesDesc.daily.slice(0, 24).reverse(),
    blitz: ratingSeriesDesc.blitz.slice(0, 24).reverse(),
    bullet: ratingSeriesDesc.bullet.slice(0, 24).reverse(),
    rapid: ratingSeriesDesc.rapid.slice(0, 24).reverse(),
  };

  const recentInaccuracyLosses = [...inaccuracyLossPool, ...fallbackLossPool].slice(0, 3);

  const recommendedOpenings = buildRecommendedOpenings({
    mostPlayedWhite,
    mostPlayedBlack,
    toughestOpening,
    whiteWinRate,
    blackWinRate,
    mostMistakePhase,
  });

  onProgress?.('Study complete', 100);

  return {
    username,
    gamesStudied: games.length,
    totalArchivesAvailable: archiveUrls.length,
    archivesScanned,
    wins,
    losses,
    draws,
    winRate,
    whiteWinRate,
    blackWinRate,
    timeoutLossPct,
    mostPlayedWhite: mostPlayedWhite.slice(0, 5),
    mostPlayedBlack: mostPlayedBlack.slice(0, 5),
    mostPlayedOverall: mostPlayedOverall.slice(0, 5),
    toughestOpening,
    bestOpening,
    phases,
    mostMistakePhase,
    highestErrorRatePhase,
    ratingSeries,
    summaryNarrative,
    improvementGuide: improvementGuide.slice(0, 2),
    recentInaccuracyLosses,
    recommendedOpenings,
    personality,
  };
}

function buildRecommendedOpenings(ctx: {
  mostPlayedWhite: OpeningStat[];
  mostPlayedBlack: OpeningStat[];
  toughestOpening: OpeningStat | null;
  whiteWinRate: number;
  blackWinRate: number;
  mostMistakePhase: GamePhase;
}): RecommendedOpening[] {
  const { mostPlayedWhite, mostPlayedBlack, toughestOpening, whiteWinRate, blackWinRate, mostMistakePhase } = ctx;
  const whiteTop = mostPlayedWhite[0]?.name.toLowerCase() ?? '';
  const blackTop = mostPlayedBlack[0]?.name.toLowerCase() ?? '';

  const recs: RecommendedOpening[] = [];

  // 1. White opening recommendation tailored to style & opening weakness
  if (whiteTop.includes('london') || mostMistakePhase === 'Middlegame') {
    recs.push({
      name: 'Italian Game: Giuoco Pianissimo',
      eco: 'C54',
      side: 'White',
      moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3',
      reason:
        whiteWinRate < 50
          ? `Lift your ${whiteWinRate}% White win rate with harmonious piece development and zero early tactical liabilities.`
          : 'Great complement to your repertoire for steering into rich, controlled middlegames.',
      keyIdea: 'Protect e4 with d3, tuck Bc4 back to b3 against ...Na5, play c3 + Nbd2-f1-g3 toward the kingside.',
      samplePgn: `[Event "Coach Mark Opening Lab: Italian Giuoco Pianissimo"]
[White "White (Study Line)"]
[Black "Black (Classical)"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3 Nf6 5. O-O d6 6. c3 a6 7. Bb3 Ba7 8. Nbd2 O-O 9. Re1 *`,
    });
  } else {
    recs.push({
      name: 'London System',
      eco: 'D02',
      side: 'White',
      moves: '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3',
      reason:
        mostMistakePhase === 'Opening'
          ? 'Eliminates early opening blunders with a rock-solid pyramid structure (c3-d4-e3) against almost any Black setup.'
          : `Gives you a reliable ${whiteWinRate >= 50 ? 'high-consistency' : 'low-risk'} White weapon with clear outpost plans on e5.`,
      keyIdea: 'Plant a Knight on e5 supported by f4, keep the dark-squared Bishop outside the pawn chain, and attack on the kingside.',
      samplePgn: `[Event "Coach Mark Opening Lab: London System"]
[White "White (London)"]
[Black "Black (Solid)"]
[Result "*"]

1. d4 d5 2. Bf4 Nf6 3. e3 c5 4. c3 Nc6 5. Nd2 e6 6. Ngf3 Bd6 7. Bg3 O-O 8. Bd3 *`,
    });
  }

  // 2. Black vs 1. e4 recommendation
  if (blackTop.includes('caro') || blackTop.includes('french')) {
    recs.push({
      name: 'Sicilian Defense: Taimanov / Kan',
      eco: 'B40',
      side: 'Black',
      moves: '1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6',
      reason:
        blackWinRate < 48
          ? `Boost your ${blackWinRate}% Black score by fighting asymmetrically for the c-file without memorizing sharp Najdorf theory.`
          : 'Flexible counterattacking setup against 1. e4 that rewards good middlegame calculation.',
      keyIdea: 'Place pawns on e6 and a6, castle kingside, and counterattack White’s center with ...Qc7, ...Nf6, and ...b5.',
      samplePgn: `[Event "Coach Mark Opening Lab: Sicilian Taimanov"]
[White "White (Open)"]
[Black "Black (Taimanov)"]
[Result "*"]

1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6 5. Nc3 Qc7 6. Be3 a6 7. Qd2 Nf6 8. O-O-O Bb4 *`,
    });
  } else {
    recs.push({
      name: 'Caro-Kann Defense: Classical',
      eco: 'B18',
      side: 'Black',
      moves: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5',
      reason:
        toughestOpening && toughestOpening.color === 'b'
          ? `Designed to stabilize results after tough games in ${toughestOpening.name} (${toughestOpening.winRate}% win rate).`
          : `Trusted by Grandmasters for ${blackWinRate < 50 ? 'stopping early tactical collapses' : 'healthy endgame pawn structures'}.`,
      keyIdea: 'Develop the light-squared Bishop to f5/g6 before playing ...e6, then challenge White’s center with ...c5.',
      samplePgn: `[Event "Coach Mark Opening Lab: Caro-Kann Classical"]
[White "White (1. e4)"]
[Black "Black (Caro-Kann)"]
[Result "*"]

1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 8. h5 Bh7 *`,
    });
  }

  // 3. Black vs 1. d4 or Positional Endgame Weapon
  if (mostMistakePhase === 'Endgame' || blackTop.includes('slav') || blackTop.includes('queen')) {
    recs.push({
      name: 'Ruy Lopez: Morphy Defense',
      eco: 'C78',
      side: 'White',
      moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O',
      reason:
        mostMistakePhase === 'Endgame'
          ? 'Teaches long-term pawn tension, central space, and favorable endgame transitions.'
          : 'Classic championship opening to sharpen piece coordination and central pressure.',
      keyIdea: 'Prepare c3 + d4 while routing Nb1-d2-f1-g3, keeping strong central control.',
      samplePgn: `[Event "Coach Mark Opening Lab: Ruy Lopez"]
[White "White (Spanish)"]
[Black "Black (Morphy)"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O *`,
    });
  } else {
    recs.push({
      name: 'Slav Defense: Solid Triangle',
      eco: 'D15',
      side: 'Black',
      moves: '1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3',
      reason: 'Gives Black a rock-solid response to 1. d4 without locking in the c8 Bishop.',
      keyIdea: 'Support d5 with c6, develop ...Bf5 or capture ...dxc4 followed by ...b5, keeping harmonious pieces.',
      samplePgn: `[Event "Coach Mark Opening Lab: Slav Defense"]
[White "White (1. d4)"]
[Black "Black (Slav)"]
[Result "*"]

1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 dxc4 5. a4 Bf5 6. e3 e6 7. Bxc4 Bb4 *`,
    });
  }

  return recs;
}

type CoreArchetypeId = Exclude<GrandmasterPersonalityId, 'gm_self'>;

const GRANDMASTER_ARCHETYPES: Record<
  CoreArchetypeId,
  {
    name: string;
    nickname: string;
    era: string;
    playStyleTag: string;
    photoUrl: string;
    archetypeTitle: string;
    archetypeBadge: string;
    signatureTraits: string[];
    coachNote: string;
  }
> = {
  tal: {
    name: 'Mikhail Tal',
    nickname: 'The Magician from Riga',
    era: '8th World Champion · 1960',
    playStyleTag: 'Fearless Tactician & King Attacker',
    photoUrl: '/src/assets/images/gm_mikhail_tal_1797406662750.jpg',
    archetypeTitle: 'Intuitive Sacrificial Attacker',
    archetypeBadge: 'Fireworks & Initiative',
    signatureTraits: ['Sharp Tactical Brawls', 'Fast Decisive Finishes', 'King-Side Pressure'],
    coachNote:
      'Like Tal, you thrive when positions get chaotic and pieces fly toward the enemy King rather than drifting into quiet symmetrical draws.',
  },
  kasparov: {
    name: 'Garry Kasparov',
    nickname: 'The Dynamic Beast',
    era: '13th World Champion · 1985–2000',
    playStyleTag: 'Relentless Initiative & Dynamic Mastery',
    photoUrl: '/src/assets/images/gm_garry_kasparov_1797406661241.jpg',
    archetypeTitle: 'Dynamic Initiative Crusher',
    archetypeBadge: 'Central Domination',
    signatureTraits: ['Active Piece Energy', 'Asymmetric Counterplay', 'High Win Ambition'],
    coachNote:
      'Your games mirror Kasparov’s hunger for piece activity — seizing the initiative early and turning small dynamic leads into direct attacks.',
  },
  fischer: {
    name: 'Bobby Fischer',
    nickname: 'The Classical Perfectionist',
    era: '11th World Champion · 1972',
    playStyleTag: 'Crystal-Clear Calculation & 1. e4 Precision',
    photoUrl: '/src/assets/images/gm_bobby_fischer_1797406661158.jpg',
    archetypeTitle: 'Classical Tactical Perfectionist',
    archetypeBadge: 'Sharp & Uncompromising',
    signatureTraits: ['Clean Opening Prep', 'Zero-Compromise Spirit', 'Precise Conversions'],
    coachNote:
      'Just like Fischer, you combine sound classical development with sharp calculation — avoiding passive draws and punishing slight inaccuracies.',
  },
  carlsen: {
    name: 'Magnus Carlsen',
    nickname: 'The Endgame Virtuoso',
    era: '16th World Champion · 2013–2023',
    playStyleTag: 'Universal Grinder & Endgame Squeeze',
    photoUrl: '/src/assets/images/gm_magnus_carlsen_1797406661838.jpg',
    archetypeTitle: 'Universal Endgame Grinder',
    archetypeBadge: 'Relentless Stamina',
    signatureTraits: ['Long-Game Endurance', 'Adaptable Openings', 'Endgame Conversion'],
    coachNote:
      'You share Carlsen’s signature trait: keeping tension alive deep into 40+ move battles and squeezing wins out of equal-looking endgames.',
  },
  karpov: {
    name: 'Anatoly Karpov',
    nickname: 'The Boa Constrictor',
    era: '12th World Champion · 1975–1985',
    playStyleTag: 'Positional Prophylaxis & Quiet Squeeze',
    photoUrl: '/src/assets/images/gm_anatoly_karpov_1797406662351.jpg',
    archetypeTitle: 'Positional Prophylaxis Master',
    archetypeBadge: 'Calm & Constraining',
    signatureTraits: ['Solid Pawn Structures', 'Low Error Density', 'Opponent Restriction'],
    coachNote:
      'Like Karpov, you favor sturdy, low-blunder structures that slowly shut down your opponent’s counterplay before striking cleanly.',
  },
  capablanca: {
    name: 'José Raúl Capablanca',
    nickname: 'The Chess Machine',
    era: '3rd World Champion · 1921–1927',
    playStyleTag: 'Effortless Harmony & Clean Technique',
    photoUrl: '/src/assets/images/gm_capablanca_1797406663128.jpg',
    archetypeTitle: 'Classical Endgame Stylist',
    archetypeBadge: 'Natural Simplicity',
    signatureTraits: ['Clean Trades', 'Natural Coordination', 'Calm Endgame Technique'],
    coachNote:
      'Your play recalls Capablanca’s effortless flow: sidestepping unnecessary chaos, trading down favorably, and winning smoothly in clean endgames.',
  },
};

interface KnownGmIdentity {
  archetypeId?: CoreArchetypeId;
  name: string;
  nickname: string;
  era: string;
  playStyleTag: string;
  archetypeTitle: string;
  archetypeBadge: string;
  signatureTraits: string[];
  coachNote: string;
  fallbackAvatar: string;
}

const KNOWN_GM_BY_USERNAME: Record<string, KnownGmIdentity> = {
  magnuscarlsen: {
    archetypeId: 'carlsen',
    name: 'Magnus Carlsen',
    nickname: '16th World Champion · The GOAT',
    era: 'GM · 5× Classical World Champion',
    playStyleTag: 'Universal Endgame Virtuoso & Intuitive Squeeze',
    archetypeTitle: 'Magnus Carlsen Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Relentless Endgame Squeeze', 'Universal Openings', 'Surgical Intuition'],
    coachNote:
      'This is Magnus Carlsen himself — combining universal opening flexibility with unmatched endgame pressure that turns tiny edges into full points.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.carlsen.photoUrl,
  },
  magnus: {
    archetypeId: 'carlsen',
    name: 'Magnus Carlsen',
    nickname: '16th World Champion',
    era: 'GM · World #1',
    playStyleTag: 'Universal Endgame Virtuoso',
    archetypeTitle: 'Magnus Carlsen Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Endgame Squeeze', 'Universal Repertoire', 'Intuitive Precision'],
    coachNote:
      'This is Magnus Carlsen himself — turning slight imbalances into relentless winning pressure.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.carlsen.photoUrl,
  },
  hikaru: {
    name: 'Hikaru Nakamura',
    nickname: '5× U.S. Champion & Speed Chess Titan',
    era: 'GM · World #2 / #3 · Streamer Icon',
    playStyleTag: 'Lightning Calculation & Dynamic Defense',
    archetypeTitle: 'Hikaru Nakamura Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Blitz & Bullet Reflexes', 'Resourceful Counterplay', 'Asymmetric Tactics'],
    coachNote:
      'This is Hikaru Nakamura himself — famed for razor-sharp tactical alertness, fearless counterattacking defenses, and uncanny resourcefulness under time pressure.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.kasparov.photoUrl,
  },
  gmhikaru: {
    name: 'Hikaru Nakamura',
    nickname: '5× U.S. Champion & Speed Chess Titan',
    era: 'GM · Chess.com Legend',
    playStyleTag: 'Lightning Calculation & Dynamic Defense',
    archetypeTitle: 'Hikaru Nakamura Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Speed Calculation', 'Dynamic Counterplay', 'Endgame Swindles'],
    coachNote:
      'This is Hikaru Nakamura himself — thriving in razor-sharp positions and converting micro-chances cleanly.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.kasparov.photoUrl,
  },
  danielnaroditsky: {
    name: 'Daniel Naroditsky',
    nickname: 'The Sensei · Speedrun & Endgame Master',
    era: 'GM · U.S. Junior Champion & Commentator',
    playStyleTag: 'Crystal-Clear Positional Logic & Bullet Speed',
    archetypeTitle: 'Daniel Naroditsky Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Structural Clarity', 'Tactical Vision', 'Textbook Technique'],
    coachNote:
      'This is GM Daniel Naroditsky himself — blending deep positional principles with ruthless tactical calculation and endgame lucidity.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.fischer.photoUrl,
  },
  rebeccaharris: {
    name: 'Daniel Naroditsky',
    nickname: 'The Sensei · Speedrun & Endgame Master',
    era: 'GM · Chess Educator & Bullet Star',
    playStyleTag: 'Crystal-Clear Positional Logic & Bullet Speed',
    archetypeTitle: 'Daniel Naroditsky Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Structural Clarity', 'Tactical Vision', 'Textbook Technique'],
    coachNote:
      'This is GM Daniel Naroditsky himself — blending deep positional understanding with fast tactical accuracy.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.fischer.photoUrl,
  },
  fabianocaruana: {
    name: 'Fabiano Caruana',
    nickname: '2018 World Championship Challenger',
    era: 'GM · 2844 Peak · #2 All-Time Rating',
    playStyleTag: 'Deep Concrete Preparation & Calculation',
    archetypeTitle: 'Fabiano Caruana Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Concrete Variation Depth', 'Classical Rigor', 'Relentless Calculation'],
    coachNote:
      'This is GM Fabiano Caruana himself — known for encyclopedic opening prep and concrete move-by-move precision in critical middlegames.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.fischer.photoUrl,
  },
  firouzja2003: {
    name: 'Alireza Firouzja',
    nickname: 'Youngest 2800 Grandmaster',
    era: 'GM · Super-GM Prodigy',
    playStyleTag: 'Fearless Attacking Creativity',
    archetypeTitle: 'Alireza Firouzja Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Dynamic Sacrifices', 'Blitz Brilliancies', 'Initiative First'],
    coachNote:
      'This is GM Alireza Firouzja himself — constantly seeking active imbalances, initiative, and creative attacking combinations.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.tal.photoUrl,
  },
  gmwso: {
    name: 'Wesley So',
    nickname: '3× U.S. Champion & Fischer Random Champion',
    era: 'GM · 2822 Peak',
    playStyleTag: 'Ironclad Solidity & Surgical Precision',
    archetypeTitle: 'Wesley So Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Ultra-Low Error Rate', 'Prophylactic Defense', 'Calm Technique'],
    coachNote:
      'This is GM Wesley So himself — neutralizing opponent aggression with airtight technique before capitalizing on small errors.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.karpov.photoUrl,
  },
  anishgiri: {
    name: 'Anish Giri',
    nickname: 'Opening Theorist & Candidates Contender',
    era: 'GM · Multi-Time Dutch Champion',
    playStyleTag: 'Elite Opening Architecture & Counterpunching',
    archetypeTitle: 'Anish Giri Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Cutting-Edge Theory', 'Dynamic Neutralization', 'Sharp Counterplay'],
    coachNote:
      'This is GM Anish Giri himself — armed with deep opening blueprints and effortless defense under maximum pressure.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.karpov.photoUrl,
  },
  lachesisq: {
    name: 'Ian Nepomniachtchi',
    nickname: '2× World Championship Challenger',
    era: 'GM · 2795 Peak',
    playStyleTag: 'Lightning Intuition & Sharp Counterattacks',
    archetypeTitle: 'Ian Nepomniachtchi Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Rapid Decision Speed', 'Piece Coordination', 'Direct King Attacks'],
    coachNote:
      'This is GM Ian Nepomniachtchi himself — trusting razor-sharp intuition to unleash fast, dangerous tactical strikes.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.tal.photoUrl,
  },
  levonaronian: {
    name: 'Levon Aronian',
    nickname: '2× FIDE World Cup Champion',
    era: 'GM · 2830 Peak',
    playStyleTag: 'Artistic Dynamics & Classical Harmony',
    archetypeTitle: 'Levon Aronian Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Creative Piece Maneuvers', 'Positional Sacrifices', 'Calm Endgame Flow'],
    coachNote:
      'This is GM Levon Aronian himself — weaving harmonious piece coordination into sudden tactical breakthroughs.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.capablanca.photoUrl,
  },
  viditchess: {
    name: 'Vidit Gujrathi',
    nickname: '2023 FIDE Grand Swiss Champion',
    era: 'GM · Olympiad Gold Medalist',
    playStyleTag: 'Balanced Classical Calculation',
    archetypeTitle: 'Vidit Gujrathi Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Classical Discipline', 'Tactical Precision', 'All-Round Fighting Chess'],
    coachNote:
      'This is GM Vidit Gujrathi himself — combining disciplined classical preparation with decisive tactical blows.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.fischer.photoUrl,
  },
  nihalsarin: {
    name: 'Nihal Sarin',
    nickname: 'Bullet & Defense Prodigy',
    era: 'GM · Speed Chess Star',
    playStyleTag: 'Ice-Cold Defense & Hyper-Fast Tactics',
    archetypeTitle: 'Nihal Sarin Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Blazing Speed', 'Tenacious Defense', 'Clean Endgames'],
    coachNote:
      'This is GM Nihal Sarin himself — defending impossible positions effortlessly and out-calculating opponents on the clock.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.karpov.photoUrl,
  },
  rpragchess: {
    name: 'R. Praggnanandhaa',
    nickname: 'FIDE World Cup Finalist',
    era: 'GM · Indian Super-GM Prodigy',
    playStyleTag: 'Fearless Calculation & Endgame Resilience',
    archetypeTitle: 'Praggnanandhaa Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Steel Nerves', 'Deep Calculation', 'Endgame Fighting Spirit'],
    coachNote:
      'This is GM R. Praggnanandhaa himself — challenging the world elite with balanced universal chess and iron endgame nerves.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.carlsen.photoUrl,
  },
  gukeshdommaraju: {
    name: 'Gukesh Dommaraju',
    nickname: '18th World Chess Champion',
    era: 'GM · Youngest World Champion in History',
    playStyleTag: 'Relentless Calculation & Ambition',
    archetypeTitle: 'Gukesh D Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Deep Concrete Variations', 'Fearless Ambition', 'Marathon Stamina'],
    coachNote:
      'This is World Champion Gukesh Dommaraju himself — out-calculating opponents deep into complex middlegames and marathons.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.kasparov.photoUrl,
  },
  polish_fighter3000: {
    name: 'Jan-Krzysztof Duda',
    nickname: '2021 FIDE World Cup Champion',
    era: 'GM · Dynamic Tactical Star',
    playStyleTag: 'Explosive Tactics & Practical Pressure',
    archetypeTitle: 'Jan-Krzysztof Duda Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Practical Pressure', 'Tactical Vision', 'Speed Chess Strength'],
    coachNote:
      'This is GM Jan-Krzysztof Duda himself — constantly testing opponents with energetic, practical complications.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.kasparov.photoUrl,
  },
  lyonbeast: {
    name: 'Maxime Vachier-Lagrave',
    nickname: 'MVL · World Blitz Champion',
    era: 'GM · 2819 Peak',
    playStyleTag: 'Najdorf & Grünfeld Tactical Specialist',
    archetypeTitle: 'MVL Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Sharp Repertoire', 'Dynamic Counterattack', 'Concrete Calculation'],
    coachNote:
      'This is GM Maxime Vachier-Lagrave himself — steering into sharp asymmetric systems where tactical calculation decides the game.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.tal.photoUrl,
  },
  garrykasparov: {
    archetypeId: 'kasparov',
    name: 'Garry Kasparov',
    nickname: '13th World Champion · The Beast of Baku',
    era: 'GM · World Champion 1985–2000',
    playStyleTag: 'Relentless Initiative & Dynamic Mastery',
    archetypeTitle: 'Garry Kasparov Signature Style',
    archetypeBadge: '100% Self-Match · GM',
    signatureTraits: ['Active Piece Energy', 'Central Domination', 'Sharp Preparation'],
    coachNote:
      'This is Garry Kasparov himself — seizing the initiative from the opening and overwhelming defenders with dynamic piece energy.',
    fallbackAvatar: GRANDMASTER_ARCHETYPES.kasparov.photoUrl,
  },
};

function clampScore(v: number): number {
  return Math.max(22, Math.min(98, Math.round(v)));
}

function buildChessPersonality(ctx: {
  username: string;
  gamesStudied: number;
  winRate: number;
  whiteWinRate: number;
  blackWinRate: number;
  draws: number;
  wins: number;
  losses: number;
  avgMovesPerGame: number;
  shortGamePct: number;
  longGamePct: number;
  combatDensity: number;
  overallErrorPer100: number;
  endgameErrorPer100: number;
  mostMistakePhase: GamePhase;
  mostPlayedWhite: OpeningStat[];
  mostPlayedBlack: OpeningStat[];
  playerMeta?: {
    title?: string;
    name?: string;
    avatar?: string;
  };
}): ChessPersonalityProfile {
  const topW = ctx.mostPlayedWhite[0]?.name || '1. e4';
  const topB = ctx.mostPlayedBlack[0]?.name || 'Standard Defense';
  const opText = `${ctx.mostPlayedWhite.map((o) => o.name).join(' ')} ${ctx.mostPlayedBlack.map((o) => o.name).join(' ')}`.toLowerCase();

  const aggressiveKeywords = [
    'sicilian',
    'gambit',
    "king's indian",
    'vienna',
    'scotch',
    'fried liver',
    'dragon',
    'najdorf',
    'benoni',
    'dutch',
    'alekhine',
    'italian',
    'evans',
    'trompowsky',
  ];
  const solidKeywords = [
    'caro',
    'slav',
    'london',
    "queen's gambit",
    'catalan',
    'petroff',
    'philidor',
    'english',
    'reti',
    'french',
    'nimzo',
  ];

  const aggHits = aggressiveKeywords.filter((k) => opText.includes(k)).length;
  const solidHits = solidKeywords.filter((k) => opText.includes(k)).length;
  const usesE4 =
    opText.includes('sicilian') ||
    opText.includes('italian') ||
    opText.includes('ruy') ||
    opText.includes('scotch') ||
    opText.includes('caro') ||
    opText.includes('french') ||
    opText.includes('vienna') ||
    opText.includes('e4');

  const decisiveRate = Math.round(((ctx.wins + ctx.losses) / Math.max(1, ctx.gamesStudied)) * 100);

  const aggression = clampScore(
    36 + ctx.shortGamePct * 0.6 + (ctx.combatDensity - 0.18) * 140 + aggHits * 7 - solidHits * 4
  );
  const tactics = clampScore(
    40 + (ctx.combatDensity - 0.16) * 150 + (decisiveRate - 70) * 0.65 + (ctx.mostMistakePhase === 'Middlegame' ? 8 : 0)
  );
  const endgame = clampScore(
    42 + ctx.longGamePct * 0.72 + Math.max(0, 12 - ctx.endgameErrorPer100) * 2.5 - ctx.shortGamePct * 0.2
  );
  const precision = clampScore(
    90 - ctx.overallErrorPer100 * 4.2 + (ctx.winRate - 45) * 0.35
  );

  // Compute affinity score for each of the 6 historical Grandmaster archetypes
  const affinities: Array<{ id: CoreArchetypeId; score: number }> = [
    {
      id: 'tal',
      score:
        aggression * 0.44 +
        tactics * 0.42 +
        ctx.shortGamePct * 0.35 +
        (100 - precision) * 0.12 +
        aggHits * 3,
    },
    {
      id: 'kasparov',
      score:
        aggression * 0.36 +
        tactics * 0.32 +
        precision * 0.25 +
        ctx.whiteWinRate * 0.2 +
        aggHits * 4,
    },
    {
      id: 'fischer',
      score:
        precision * 0.38 +
        decisiveRate * 0.3 +
        aggression * 0.24 +
        (usesE4 ? 9 : 0) +
        ctx.winRate * 0.16,
    },
    {
      id: 'carlsen',
      score:
        endgame * 0.44 +
        precision * 0.32 +
        ctx.longGamePct * 0.35 +
        (100 - Math.abs(ctx.whiteWinRate - ctx.blackWinRate)) * 0.14,
    },
    {
      id: 'karpov',
      score:
        precision * 0.42 +
        (100 - aggression) * 0.3 +
        endgame * 0.22 +
        solidHits * 4.5,
    },
    {
      id: 'capablanca',
      score:
        endgame * 0.4 +
        precision * 0.38 +
        (100 - tactics) * 0.2 +
        (ctx.draws / Math.max(1, ctx.gamesStudied)) * 45 +
        solidHits * 3,
    },
  ];

  affinities.sort((a, b) => b.score - a.score);
  const topScore = Math.max(1, affinities[0].score);

  const buildArchetypeMatch = (
    item: { id: CoreArchetypeId; score: number },
    rankIndex: number
  ): GrandmasterMatch => {
    const gm = GRANDMASTER_ARCHETYPES[item.id];
    const ratio = item.score / topScore;
    const rawPct =
      rankIndex === 0
        ? Math.min(96, Math.max(84, Math.round(85 + (aggression + precision) * 0.05)))
        : Math.min(91, Math.max(68, Math.round(ratio * 89)));

    const reason =
      item.id === 'tal'
        ? `Across ${ctx.gamesStudied} games, ${ctx.shortGamePct}% of battles ended by move 28 with ${decisiveRate}% decisive results and bold lines like ${topW}.`
        : item.id === 'kasparov'
          ? `The ${ctx.winRate}% win rate and dynamic choices (${topW} & ${topB}) show constant pressure for the initiative.`
          : item.id === 'fischer'
            ? `With ${decisiveRate}% decisive games and sharp choices like ${topW}, the play stays uncompromising without passive draws.`
            : item.id === 'carlsen'
              ? `Averaging ${ctx.avgMovesPerGame} moves per game with ${ctx.longGamePct}% deep endgames (${topW} & ${topB}), this style outlasts opponents in long grinds.`
              : item.id === 'karpov'
                ? `Reliance on ${topW} and ${topB} (${ctx.overallErrorPer100.toFixed(1)} slips per 100 moves) shows patient, low-risk positional control.`
                : `Smooth game flow (${ctx.avgMovesPerGame} moves avg) and calm endgame handling echo Capablanca’s classic positional harmony.`;

    return {
      id: item.id,
      name: gm.name,
      nickname: gm.nickname,
      era: gm.era,
      playStyleTag: gm.playStyleTag,
      matchPct: rawPct,
      photoUrl: gm.photoUrl,
      reason,
      signatureTraits: gm.signatureTraits,
      coachNote: gm.coachNote,
    };
  };

  // Check if the analyzed player IS a famous Grandmaster or titled GM so they resemble themselves!
  const userKey = ctx.username.trim().toLowerCase();
  const knownGm = KNOWN_GM_BY_USERNAME[userKey];
  const isTitledGm = ctx.playerMeta?.title?.toUpperCase() === 'GM';

  if (knownGm || isTitledGm) {
    const selfIdentity: KnownGmIdentity = knownGm ?? {
      name: ctx.playerMeta?.name?.trim() || ctx.username,
      nickname: 'Chess.com Grandmaster (GM)',
      era: `Titled Grandmaster · ${ctx.username}`,
      playStyleTag: 'Grandmaster Precision & Dynamic Repertoire',
      archetypeTitle: `${ctx.playerMeta?.name?.trim() || ctx.username} Signature Style`,
      archetypeBadge: '100% Self-Match · GM',
      signatureTraits: [`White: ${topW}`, `Black: ${topB}`, `${ctx.winRate}% Recent Win Rate`],
      coachNote: `As an official Chess.com Grandmaster, ${ctx.playerMeta?.name?.trim() || ctx.username}'s style is its own benchmark across ${ctx.gamesStudied} recent games.`,
      fallbackAvatar: GRANDMASTER_ARCHETYPES[affinities[0].id].photoUrl,
    };

    const selfPhoto =
      knownGm?.archetypeId
        ? GRANDMASTER_ARCHETYPES[knownGm.archetypeId].photoUrl
        : ctx.playerMeta?.avatar || selfIdentity.fallbackAvatar;

    const primaryMatch: GrandmasterMatch = {
      id: knownGm?.archetypeId ?? 'gm_self',
      name: selfIdentity.name,
      nickname: selfIdentity.nickname,
      era: selfIdentity.era,
      playStyleTag: selfIdentity.playStyleTag,
      matchPct: 100,
      photoUrl: selfPhoto,
      reason: `Across ${ctx.gamesStudied} recent games (${ctx.winRate}% win rate, ${ctx.avgMovesPerGame} avg moves), ${selfIdentity.name} leans on ${topW} as White and ${topB} as Black.`,
      signatureTraits: selfIdentity.signatureTraits,
      coachNote: selfIdentity.coachNote,
      isSelfGmMatch: true,
    };

    // Runner-ups exclude their own historical archetype ID if they are one of the 6 legends
    const otherAffinities = affinities.filter((a) => a.id !== knownGm?.archetypeId);
    const runnerUpMatches = [
      buildArchetypeMatch(otherAffinities[0], 1),
      buildArchetypeMatch(otherAffinities[1], 2),
    ];

    return {
      archetypeTitle: selfIdentity.archetypeTitle,
      archetypeBadge: selfIdentity.archetypeBadge,
      summary: `Coach Mark checked ${ctx.gamesStudied} games of Grandmaster ${selfIdentity.name}. With a ${ctx.winRate}% win rate, ${ctx.avgMovesPerGame} average moves per game, and signature systems (${topW} & ${topB}), ${selfIdentity.name} matches their own Grandmaster signature — and stylistically echoes ${runnerUpMatches[0].name} and ${runnerUpMatches[1].name}.`,
      avgMovesPerGame: ctx.avgMovesPerGame,
      decisiveRate,
      styleMetrics: {
        aggression,
        tactics,
        endgame,
        precision,
      },
      primaryMatch,
      runnerUpMatches,
    };
  }

  const primaryMatch = buildArchetypeMatch(affinities[0], 0);
  const runnerUpMatches = [
    buildArchetypeMatch(affinities[1], 1),
    buildArchetypeMatch(affinities[2], 2),
  ];
  const primaryArch = GRANDMASTER_ARCHETYPES[affinities[0].id];

  return {
    archetypeTitle: primaryArch.archetypeTitle,
    archetypeBadge: primaryArch.archetypeBadge,
    summary: `After checking ${ctx.gamesStudied} games of ${ctx.username}, Coach Mark sees an average game length of ${ctx.avgMovesPerGame} moves, ${decisiveRate}% decisive outcomes, and heavy reliance on ${topW} (White) and ${topB} (Black). Your style closest mirrors ${primaryMatch.name} at ${primaryMatch.matchPct} percent compatibility.`,
    avgMovesPerGame: ctx.avgMovesPerGame,
    decisiveRate,
    styleMetrics: {
      aggression,
      tactics,
      endgame,
      precision,
    },
    primaryMatch,
    runnerUpMatches,
  };
}

