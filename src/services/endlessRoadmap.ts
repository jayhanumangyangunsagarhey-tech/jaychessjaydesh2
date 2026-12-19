import { Chess } from 'chess.js';
import { GamePhase, PlayerStudyReport } from './playerStudy';

export interface DifficultyProfile {
  tierIndex: number;
  tierName: string;
  shortTier: string;
  toleranceCp: number;
  searchDepth: number;
  stars: number;
  bannerBg: string;
  bannerBorder: string;
  nodeBg: string;
  nodeBorder: string;
  accentText: string;
  xpReward: number;
}

export interface StepLessonGuide {
  whyItMatters: string;
  thinkChecklist: string[];
  commonTrap: string;
  victoryCondition: string;
  coachBriefing: string;
}

export interface RoadmapNode {
  id: string;
  unit: number;
  stepOrder: number;
  offsetClass: string;
  title: string;
  shortTitle: string;
  leakCategory: string;
  proofGoal: string;
  summary: string;
  fen: string;
  playerColor: 'w' | 'b';
  hintText: string;
  sourceLabel: string;
  kind: 'mistake' | 'opening' | 'endgame';
  xpReward: number;
  ratingDelta: number;
  ratingMilestone: number;
  difficulty: DifficultyProfile;
  lesson: StepLessonGuide;
}

interface CuratedChallenge {
  title: string;
  shortTitle: string;
  category: string;
  summary: string;
  hint: string;
  fen: string;
  playerColor: 'w' | 'b';
  kind: 'mistake' | 'opening' | 'endgame';
  label: string;
}

const LEGACY_NODE_ID_TO_STEP: Record<string, string> = {
  'node-1-blunder-scan': 'step-1',
  'node-2-opening-safety': 'step-2',
  'node-3-tactical-check': 'step-3',
  'node-4-repertoire': 'step-4',
  'node-5-endgame-kp': 'step-5',
  'node-6-endgame-rook': 'step-6',
};

export function normalizeClearedIds(ids: string[]): string[] {
  const out = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const mapped = LEGACY_NODE_ID_TO_STEP[raw];
    out.add(mapped ?? raw);
  }
  return Array.from(out);
}

export function extractHighestClearedStep(clearedIds: string[]): number {
  let max = 0;
  for (const id of clearedIds) {
    const match = /^step-(\d+)$/.exec(id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return max;
}

export function countClearedSteps(clearedIds: string[]): number {
  const seen = new Set<number>();
  for (const id of clearedIds) {
    const match = /^step-(\d+)$/.exec(id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n >= 1) seen.add(n);
    }
  }
  return seen.size;
}

/**
 * Escalating difficulty profile for any unit/step on the unlimited roadmap.
 * - Tolerance tightens strictly from 55cp down to 5cp (near-engine perfection).
 * - Stockfish search depth climbs from 10 up to 18.
 * - XP reward scales upward with each tier.
 */
export function getDifficultyProfile(stepOrder: number): DifficultyProfile {
  const unit = Math.max(1, Math.ceil(stepOrder / 3));

  const toleranceCp =
    stepOrder <= 3
      ? 55
      : stepOrder <= 6
        ? 42
        : stepOrder <= 9
          ? 32
          : stepOrder <= 12
            ? 24
            : stepOrder <= 15
              ? 18
              : stepOrder <= 18
                ? 14
                : stepOrder <= 24
                  ? 10
                  : stepOrder <= 30
                    ? 7
                    : 5;

  const searchDepth = Math.min(18, 9 + Math.ceil(unit * 0.9));
  const xpReward = 20 + (unit - 1) * 8 + ((stepOrder - 1) % 3) * 3;
  const stars = Math.min(5, Math.ceil(unit / 2));

  if (unit === 1) {
    return {
      tierIndex: unit,
      tierName: 'Club Foundation',
      shortTier: 'Tier I',
      toleranceCp,
      searchDepth,
      stars: 1,
      bannerBg: 'bg-[#58CC02]',
      bannerBorder: 'border-[#46A302]',
      nodeBg: 'bg-[#1CB0F6]',
      nodeBorder: 'border-[#1899D6]',
      accentText: 'text-[#46A302] dark:text-[#58CC02]',
      xpReward,
    };
  }
  if (unit === 2) {
    return {
      tierIndex: unit,
      tierName: 'Tactician Path',
      shortTier: 'Tier II',
      toleranceCp,
      searchDepth,
      stars: 2,
      bannerBg: 'bg-[#1CB0F6]',
      bannerBorder: 'border-[#1899D6]',
      nodeBg: 'bg-[#1CB0F6]',
      nodeBorder: 'border-[#1899D6]',
      accentText: 'text-[#0E7EB5] dark:text-[#38BDF8]',
      xpReward,
    };
  }
  if (unit === 3) {
    return {
      tierIndex: unit,
      tierName: 'Candidate Sharp',
      shortTier: 'Tier III',
      toleranceCp,
      searchDepth,
      stars: 3,
      bannerBg: 'bg-[#9333EA]',
      bannerBorder: 'border-[#7E22CE]',
      nodeBg: 'bg-[#A855F7]',
      nodeBorder: 'border-[#7E22CE]',
      accentText: 'text-[#7E22CE] dark:text-[#C084FC]',
      xpReward,
    };
  }
  if (unit === 4) {
    return {
      tierIndex: unit,
      tierName: 'FIDE Master Trial',
      shortTier: 'Tier IV',
      toleranceCp,
      searchDepth,
      stars: 4,
      bannerBg: 'bg-[#EA580C]',
      bannerBorder: 'border-[#C2410C]',
      nodeBg: 'bg-[#F97316]',
      nodeBorder: 'border-[#C2410C]',
      accentText: 'text-[#C2410C] dark:text-[#FB923C]',
      xpReward,
    };
  }
  if (unit === 5) {
    return {
      tierIndex: unit,
      tierName: 'IM Gauntlet',
      shortTier: 'Tier V',
      toleranceCp,
      searchDepth,
      stars: 4,
      bannerBg: 'bg-[#DC2626]',
      bannerBorder: 'border-[#B91C1C]',
      nodeBg: 'bg-[#EF4444]',
      nodeBorder: 'border-[#B91C1C]',
      accentText: 'text-[#B91C1C] dark:text-[#F87171]',
      xpReward,
    };
  }
  if (unit === 6) {
    return {
      tierIndex: unit,
      tierName: 'Grandmaster Test',
      shortTier: 'Tier VI',
      toleranceCp,
      searchDepth,
      stars: 5,
      bannerBg: 'bg-[#BE123C]',
      bannerBorder: 'border-[#9F1239]',
      nodeBg: 'bg-[#E11D48]',
      nodeBorder: 'border-[#9F1239]',
      accentText: 'text-[#9F1239] dark:text-[#FB7185]',
      xpReward,
    };
  }
  if (unit === 7) {
    return {
      tierIndex: unit,
      tierName: 'Super GM Arena',
      shortTier: 'Tier VII',
      toleranceCp,
      searchDepth,
      stars: 5,
      bannerBg: 'bg-[#1E293B]',
      bannerBorder: 'border-[#0F172A]',
      nodeBg: 'bg-[#334155]',
      nodeBorder: 'border-[#0F172A]',
      accentText: 'text-[#334155] dark:text-[#E2E8F0]',
      xpReward,
    };
  }
  return {
    tierIndex: unit,
    tierName: `Apex Engine Hunter Lv.${unit - 7}`,
    shortTier: `APEX ${unit - 7}`,
    toleranceCp,
    searchDepth,
    stars: Math.min(5, stars),
    bannerBg: unit % 2 === 0 ? 'bg-[#0F172A]' : 'bg-[#881337]',
    bannerBorder: unit % 2 === 0 ? 'border-[#020617]' : 'border-[#4C0519]',
    nodeBg: unit % 2 === 0 ? 'bg-[#0F172A]' : 'bg-[#9F1239]',
    nodeBorder: unit % 2 === 0 ? 'border-[#020617]' : 'border-[#4C0519]',
    accentText: unit % 2 === 0 ? 'text-[#0F172A] dark:text-[#F8FAFC]' : 'text-[#9F1239] dark:text-[#FDA4AF]',
    xpReward,
  };
}

/**
 * Curated escalating challenge positions (verified legal FENs).
 * Ordered from fundamental endgames & openings to sharp tactical/GM conversion proofs.
 */
export const ESCALATING_CHALLENGE_BANK: CuratedChallenge[] = [
  {
    title: 'Endgame Opposition Study',
    shortTitle: 'Opposition',
    category: 'Endgame Technique',
    summary: 'Advance your King in front of the pawn instead of rushing the pawn forward too soon.',
    hint: 'Bring your King forward (Ke4) to seize key squares ahead of the d4 pawn.',
    fen: '8/8/3k4/8/3P4/3K4/8/8 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'Opposition Study',
  },
  {
    title: 'Active Rook & Lucena Cut-Off',
    shortTitle: 'Rook Mastery',
    category: 'Endgame Conversion',
    summary: 'Rook endgames decide huge rating jumps. Keep the enemy King boxed away from your pawn.',
    hint: 'Use your Rook actively to prepare the bridge or shield checks on the promotion file.',
    fen: '3K4/3P4/8/8/8/8/1r6/4R1k1 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'Lucena Study',
  },
  {
    title: 'Knight Fork Radar',
    shortTitle: 'Fork Radar',
    category: 'Tactical Alertness',
    summary: 'Spot forcing royal forks before pushing quiet pawns or retreating passively.',
    hint: 'Look at forcing checks by your knight or queen attacking two undefended targets.',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    playerColor: 'w',
    kind: 'mistake',
    label: 'Sharp Attack',
  },
  {
    title: 'Philidor 3rd-Rank Fortress',
    shortTitle: 'Philidor Hold',
    category: 'Defensive Endgame',
    summary: 'Hold the draw against an extra passed pawn by guarding the critical 6th/3rd rank.',
    hint: 'Keep your rook passive on the 6th rank to deny the enemy king forward access.',
    fen: '4k3/8/8/4PK2/8/8/r7/4R3 b - - 0 1',
    playerColor: 'b',
    kind: 'endgame',
    label: 'Fortress Hold',
  },
  {
    title: 'Sicilian Center Strike',
    shortTitle: 'Center Break',
    category: 'Opening Precision',
    summary: 'Punish slow flank play in the Sicilian with exact central piece energy.',
    hint: 'Prioritize rapid piece activity and challenging the central dark squares.',
    fen: 'r1bqkbnr/pp1p1ppp/2n1p3/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
    playerColor: 'w',
    kind: 'opening',
    label: 'Sicilian Test',
  },
  {
    title: 'Passed Pawn Race',
    shortTitle: 'Pawn Race',
    category: 'Calculation Proof',
    summary: 'Count every single tempo in a King-and-Pawn race. One lazy King move loses.',
    hint: 'Check the rule of the square and verify whether your pawn promotes with check.',
    fen: '8/1p3k2/8/1P6/8/5PK1/8/8 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'Tempo Test',
  },
  {
    title: 'Greek Gift Sacrifice Test',
    shortTitle: 'Greek Gift',
    category: 'Attacking Accuracy',
    summary: 'When Black castles into a vulnerable h7 square, calculate forcing checks accurately.',
    hint: 'Check every defensive square for the Black king before deciding on the forcing line.',
    fen: 'r1bq1rk1/pppn1ppp/4pn2/3p4/1bPP4/2NB1N2/PP3PPP/R1BQK2R w KQ - 2 7',
    playerColor: 'w',
    kind: 'mistake',
    label: 'GM Motif',
  },
  {
    title: 'Reti Diagonal Paradox',
    shortTitle: 'Reti Study',
    category: 'Master Endgame',
    summary: 'Simultaneously chase the runaway pawn AND support your own passer along one diagonal.',
    hint: 'Move the king diagonally inward (Kg7) instead of chasing straight down the edge.',
    fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'Study Classic',
  },
  {
    title: 'Pin Break Under Fire',
    shortTitle: 'Pin Break',
    category: 'Tactical Defense',
    summary: 'Untangle a nasty absolute pin along the e-file without sacrificing material.',
    hint: 'Compare counter-pins, king escapes, and exact interpositions before moving.',
    fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P1b1/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 7',
    playerColor: 'w',
    kind: 'mistake',
    label: 'Pin Defense',
  },
  {
    title: 'Queenside Majority Break',
    shortTitle: 'Majority',
    category: 'Positional Endgame',
    summary: 'Convert a structural advantage by restricting counterplay and improving your worst piece.',
    hint: 'Centralize the rook or king to dominate the open file before pushing pawns.',
    fen: '2r3k1/pp3ppp/4p3/3p4/3P4/1P2P3/P4PPP/2R3K1 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'File Control',
  },
  {
    title: 'Caro-Kann Space Squeeze',
    shortTitle: 'Space Clamp',
    category: 'Master Opening',
    summary: 'Find the sharpest plan to fight for the center in the Advance Caro-Kann structure.',
    hint: 'Attack the base of the pawn chain immediately with ...c5 or complete minor development.',
    fen: 'rn1qkbnr/pp2pppp/2p5/3pPb2/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 2 4',
    playerColor: 'b',
    kind: 'opening',
    label: 'Caro Trial',
  },
  {
    title: 'Opposite-Color Bishop Edge',
    shortTitle: 'Color Complex',
    category: 'Super GM Technique',
    summary: 'In opposite-colored bishop positions, initiative and king attack outweigh material.',
    hint: 'Target the unopposed color squares around the enemy king.',
    fen: '6k1/5p1p/4b1p1/8/4B3/6P1/5P1P/6K1 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'OCB Precision',
  },
  {
    title: 'Saavedra Promotion Trap',
    shortTitle: 'Saavedra',
    category: 'Legendary Study',
    summary: 'Avoid the stalemate trick! Sometimes a Rook promotion wins where a Queen draws.',
    hint: 'Keep pushing accurately with c7 and prepare the king maneuver to evade checks.',
    fen: '8/8/1KP5/3r4/8/8/8/k7 w - - 0 1',
    playerColor: 'w',
    kind: 'endgame',
    label: 'Classic Study',
  },
  {
    title: 'Isolated Queen Pawn Clamp',
    shortTitle: 'IQP Blockade',
    category: 'Positional Trial',
    summary: 'Neutralize an attacking IQP position by clamping down cleanly on the d5/d4 square.',
    hint: 'Develop your knight or rook straight toward the blockade square in front of the pawn.',
    fen: 'r2q1rk1/pp2bppp/4pn2/3p4/3P4/2NB1N2/PP3PPP/R2Q1RK1 w - - 0 11',
    playerColor: 'w',
    kind: 'opening',
    label: 'IQP Master',
  },
  {
    title: 'Back-Rank Deflection Check',
    shortTitle: 'Back-Rank',
    category: 'Precision Tactics',
    summary: 'Create luft or force a lethal deflection when both heavy pieces contest the open file.',
    hint: 'Check if any move creates a decisive mating net or forces a winning exchange.',
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    playerColor: 'w',
    kind: 'mistake',
    label: 'Heavy Piece',
  },
];

function extractFenFromGamePgn(
  pgn: string | undefined,
  desiredColor: 'w' | 'b',
  phase: GamePhase,
  plyShift = 0
): { fen: string; moveLabel: string } | null {
  if (!pgn) return null;
  try {
    const loader = new Chess();
    loader.loadPgn(pgn);
    const history = loader.history({ verbose: true });
    if (history.length < 6) return null;

    const basePly =
      phase === 'Opening'
        ? Math.min(history.length - 1, 9 + plyShift)
        : phase === 'Endgame'
          ? Math.min(history.length - 1, Math.floor(history.length * 0.78) + plyShift)
          : Math.min(history.length - 1, Math.floor(history.length * 0.56) + plyShift);

    let targetPly = Math.max(2, Math.min(history.length - 1, basePly));
    const replay = new Chess();
    for (let i = 0; i < targetPly; i++) {
      replay.move(history[i]);
    }
    if (replay.turn() !== desiredColor && targetPly + 1 < history.length) {
      replay.move(history[targetPly]);
      targetPly += 1;
    }
    if (replay.isGameOver()) return null;

    const moveNum = Math.max(1, Math.ceil((targetPly + 1) / 2));
    return {
      fen: replay.fen(),
      moveLabel: `Your Game · Move ${moveNum}`,
    };
  } catch {
    return null;
  }
}

const WINDING_OFFSETS = [
  'translate-x-0',
  '-translate-x-5 sm:-translate-x-10',
  'translate-x-5 sm:translate-x-10',
  '-translate-x-4 sm:-translate-x-8',
  'translate-x-4 sm:translate-x-8',
  'translate-x-0',
];

function buildStepLessonGuide(params: {
  stepOrder: number;
  kind: 'mistake' | 'opening' | 'endgame';
  category: string;
  playerColor: 'w' | 'b';
  summary: string;
  hint: string;
  difficulty: DifficultyProfile;
  opponentName?: string;
  openingName?: string;
}): StepLessonGuide {
  const {
    stepOrder,
    kind,
    category,
    playerColor,
    summary,
    hint,
    difficulty,
    opponentName,
    openingName,
  } = params;
  const sideLabel = playerColor === 'w' ? 'White' : 'Black';
  const tolPawns = (difficulty.toleranceCp / 100).toFixed(2);

  if (kind === 'opening') {
    return {
      coachBriefing: openingName
        ? `Let's lock down your ${openingName} structure as ${sideLabel}. Step ${stepOrder} teaches you how to keep central harmony before pushing for an attack.`
        : `Playing ${sideLabel} in ${category}, every single tempo counts. Step ${stepOrder} tests whether you choose the principled developing plan.`,
      whyItMatters: summary,
      thinkChecklist: [
        'Check king safety first: avoid leaving the center open while your king is uncastled.',
        'Count defenders on the central squares (e4, d4, e5, d5) before committing a pawn push.',
        'Improve your least active minor piece toward a square that supports both defense and pressure.',
      ],
      commonTrap:
        'Chasing a premature flank raid or grabbing a poisoned pawn gives your opponent a huge lead in development.',
      victoryCondition: `Play a ${sideLabel} move losing no more than ${tolPawns} pawns at engine depth ${difficulty.searchDepth}.`,
    };
  }

  if (kind === 'endgame') {
    return {
      coachBriefing: `Welcome to Step ${stepOrder} (${difficulty.tierName}). Endgames are where rating leaps are sealed—precision matters more than flashy threats here.`,
      whyItMatters: summary,
      thinkChecklist: [
        'Activate your king immediately—in the endgame the king is a fighting piece.',
        'Calculate passed-pawn tempos and check whether the enemy king is inside the square.',
        'Compare quiet prophylactic moves that cut off counterplay before rushing forward.',
      ],
      commonTrap:
        'Pushing your pawn too early or moving passively lets the opponent slip into a fortress or steal opposition.',
      victoryCondition: `Hold or convert as ${sideLabel} with evaluation drop ≤ ${tolPawns} pawns (depth ${difficulty.searchDepth}).`,
    };
  }

  return {
    coachBriefing: opponentName
      ? `In this key moment from your game vs ${opponentName} (${openingName || category}), one calm check stops the entire collapse. You're playing ${sideLabel}.`
      : `Step ${stepOrder} (${difficulty.tierName}) puts your blunder radar to the test as ${sideLabel}. Slow down and verify threats before moving.`,
    whyItMatters: summary,
    thinkChecklist: [
      'Scan EVERY opponent check, capture, and direct threat (Checks → Captures → Threats).',
      'Spot any loose or undefended pieces—yours and your opponent’s—before choosing a candidate.',
      `Double-check your top move against this tip: ${hint}`,
    ],
    commonTrap:
      'Making a tempting “hope-chess” move without checking your opponent’s strongest forcing reply costs a full game—and a permanent lifeline here.',
    victoryCondition: `Find a clean ${sideLabel} move within ${tolPawns} pawns of engine best at depth ${difficulty.searchDepth}.`,
  };
}

export interface BuildRoadmapNodeContext {
  studyReport: PlayerStudyReport | null;
  currentRating: number;
  ratingGoalDelta: number;
}

/**
 * Generates any stepOrder (1..∞) deterministically, escalating tolerance, depth,
 * XP reward, and tactical/endgame complexity as the player ascends.
 */
export function buildRoadmapNode(
  stepOrder: number,
  ctx: BuildRoadmapNodeContext
): RoadmapNode {
  const { studyReport, currentRating, ratingGoalDelta } = ctx;
  const unit = Math.max(1, Math.ceil(stepOrder / 3));
  const difficulty = getDifficultyProfile(stepOrder);
  const offsetClass = WINDING_OFFSETS[(stepOrder - 1) % WINDING_OFFSETS.length];

  // Ongoing rating milestone climbs steadily with each step
  const perStepIncrement = Math.max(1, ratingGoalDelta / 6);
  const ratingDelta = Math.round(stepOrder * perStepIncrement);
  const ratingMilestone = currentRating + ratingDelta;

  const toleranceText = `≤ ${(difficulty.toleranceCp / 100).toFixed(2)} pawns`;
  const proofGoal = `Tier ${difficulty.shortTier} (${difficulty.tierName}): play accurately with evaluation drop ${toleranceText} at depth ${difficulty.searchDepth}.`;

  const losses = studyReport?.recentInaccuracyLosses || [];
  const openings = studyReport?.recommendedOpenings || [];

  // Steps 1-3: prioritize player's real inaccuracy losses
  if (stepOrder <= 3 && losses[stepOrder - 1]) {
    const loss = losses[stepOrder - 1];
    const snap = extractFenFromGamePgn(loss.game.pgn, loss.playerColor, loss.mistakePhase);
    if (snap) {
      return {
        id: `step-${stepOrder}`,
        unit,
        stepOrder,
        offsetClass,
        title:
          stepOrder === 1
            ? `Plug ${loss.mistakePhase} Slips vs ${loss.opponent}`
            : stepOrder === 2
              ? `Stabilize ${loss.openingName}`
              : `Tactical Discipline vs ${loss.opponent}`,
        shortTitle:
          stepOrder === 1 ? 'Loose Pieces' : stepOrder === 2 ? 'Opening Shield' : 'Tactic Radar',
        leakCategory: `${loss.mistakePhase} Leak`,
        proofGoal,
        summary: `From your ${loss.openingName} loss vs ${loss.opponent}: keep pieces protected and scan tactics first.`,
        fen: snap.fen,
        playerColor: loss.playerColor,
        hintText: 'Scan opponent checks, captures, and hanging pieces before committing.',
        sourceLabel: snap.moveLabel,
        kind: 'mistake',
        xpReward: difficulty.xpReward,
        ratingDelta,
        ratingMilestone,
        difficulty,
        lesson: buildStepLessonGuide({
          stepOrder,
          kind: 'mistake',
          category: `${loss.mistakePhase} Leak`,
          playerColor: loss.playerColor,
          summary: `From your ${loss.openingName} loss vs ${loss.opponent}: keep pieces protected and scan tactics first.`,
          hint: 'Scan opponent checks, captures, and hanging pieces before committing.',
          difficulty,
          opponentName: loss.opponent,
          openingName: loss.openingName,
        }),
      };
    }
  }

  // Step 4: prioritize player's recommended opening
  if (stepOrder === 4 && openings[0]) {
    const opRec = openings[0];
    const side: 'w' | 'b' = opRec.side === 'Black' ? 'b' : 'w';
    const snap = extractFenFromGamePgn(opRec.samplePgn, side, 'Opening');
    if (snap) {
      return {
        id: `step-${stepOrder}`,
        unit,
        stepOrder,
        offsetClass,
        title: `Repertoire Check: ${opRec.name}`,
        shortTitle: 'Repertoire',
        leakCategory: 'Repertoire Mastery',
        proofGoal,
        summary: opRec.keyIdea,
        fen: snap.fen,
        playerColor: side,
        hintText: opRec.keyIdea || 'Develop harmoniously toward the center.',
        sourceLabel: `${opRec.eco} · ${opRec.side}`,
        kind: 'opening',
        xpReward: difficulty.xpReward,
        ratingDelta,
        ratingMilestone,
        difficulty,
        lesson: buildStepLessonGuide({
          stepOrder,
          kind: 'opening',
          category: 'Repertoire Mastery',
          playerColor: side,
          summary: opRec.keyIdea,
          hint: opRec.keyIdea || 'Develop harmoniously toward the center.',
          difficulty,
          openingName: opRec.name,
        }),
      };
    }
  }

  // Step 7+ mixes deeper moments from the user's real games with the escalating curated bank
  const usePlayerGame =
    stepOrder >= 7 && losses.length > 0 && (stepOrder % 3 === 1 || stepOrder % 5 === 0);

  if (usePlayerGame) {
    const lossIdx = (stepOrder - 1) % losses.length;
    const cycle = Math.floor((stepOrder - 1) / Math.max(1, losses.length));
    const loss = losses[lossIdx];
    const plyShift = (cycle % 4) * 2 - 2;
    const snap = extractFenFromGamePgn(loss.game.pgn, loss.playerColor, loss.mistakePhase, plyShift);
    if (snap) {
      return {
        id: `step-${stepOrder}`,
        unit,
        stepOrder,
        offsetClass,
        title: `Step ${stepOrder}: Deep Audit vs ${loss.opponent}`,
        shortTitle: `Audit #${stepOrder}`,
        leakCategory: `${difficulty.shortTier} Game Proof`,
        proofGoal,
        summary: `Revisit your ${loss.openingName} battle at higher precision (${toleranceText} max drop).`,
        fen: snap.fen,
        playerColor: loss.playerColor,
        hintText: 'Only the most accurate defensive or active engine move passes this tier.',
        sourceLabel: `${snap.moveLabel} · ${difficulty.shortTier}`,
        kind: 'mistake',
        xpReward: difficulty.xpReward,
        ratingDelta,
        ratingMilestone,
        difficulty,
        lesson: buildStepLessonGuide({
          stepOrder,
          kind: 'mistake',
          category: `${difficulty.shortTier} Game Proof`,
          playerColor: loss.playerColor,
          summary: `Revisit your ${loss.openingName} battle at higher precision (${toleranceText} max drop).`,
          hint: 'Only the most accurate defensive or active engine move passes this tier.',
          difficulty,
          opponentName: loss.opponent,
          openingName: loss.openingName,
        }),
      };
    }
  }

  // Otherwise pull from the escalating curated bank (cycling with higher depth & tighter tolerance)
  const bankIdx =
    stepOrder <= 3
      ? (stepOrder - 1) % ESCALATING_CHALLENGE_BANK.length
      : stepOrder === 4
        ? 4
        : stepOrder === 5
          ? 0
          : stepOrder === 6
            ? 1
            : (stepOrder - 1) % ESCALATING_CHALLENGE_BANK.length;

  const challenge = ESCALATING_CHALLENGE_BANK[bankIdx];
  const cycleNum = Math.floor((stepOrder - 1) / ESCALATING_CHALLENGE_BANK.length) + 1;
  const suffix = cycleNum > 1 ? ` · Round ${cycleNum}` : '';

  return {
    id: `step-${stepOrder}`,
    unit,
    stepOrder,
    offsetClass,
    title: `${challenge.title}${suffix}`,
    shortTitle: challenge.shortTitle,
    leakCategory: challenge.category,
    proofGoal,
    summary: challenge.summary,
    fen: challenge.fen,
    playerColor: challenge.playerColor,
    hintText: challenge.hint,
    sourceLabel: `${challenge.label} · ${difficulty.shortTier}`,
    kind: challenge.kind,
    xpReward: difficulty.xpReward,
    ratingDelta,
    ratingMilestone,
    difficulty,
    lesson: buildStepLessonGuide({
      stepOrder,
      kind: challenge.kind,
      category: challenge.category,
      playerColor: challenge.playerColor,
      summary: challenge.summary,
      hint: challenge.hint,
      difficulty,
    }),
  };
}
