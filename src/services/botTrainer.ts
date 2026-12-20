import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import ashokStudyJson from '../data/ashokStudyData.json';
import crimsonGambitPortrait from '../assets/images/crimson_gambit_bot_1797665044209.jpg';
import ironGrinderPortrait from '../assets/images/iron_grinder_bot_1797665045194.jpg';
import { stockfishEngine } from '../engine/stockfishService';
import { detectOpeningFromMoves } from '../engine/openings';
import {
  fetchChessComArchiveGames,
  fetchChessComArchives,
  fetchChessComPlayer,
} from './chessComApi';
import { fetchLichessUserGames, fetchLichessUserProfile } from './lichessApi';

export type BotSourcePlatform = 'chesscom' | 'lichess';
export type BotGamePhase = 'Opening' | 'Middlegame' | 'Endgame';

export interface BotPhaseMistakeMetrics {
  moves: number;
  mistakes: number;
  severe: number;
  errorPct: number;
  severePct: number;
}

export interface BotMistakeProfile {
  totalMovesAnalyzed: number;
  totalMistakes: number;
  overallErrorPct: number;
  severeBlunderPct: number;
  loosePiecePct: number;
  missedTacticPct: number;
  openingTempoPct: number;
  phases: Record<BotGamePhase, BotPhaseMistakeMetrics>;
  topMistakeHabit: string;
}

export interface BotStyleBias {
  aggression: number; // 0-100
  gambitHunger: number; // 0-100
  endgameGrind: number; // 0-100
  queenTradeAversion: number; // 0-100
  tacticalSharpness: number; // 0-100
}

export type BotStyleCategory = 'gambit' | 'endgame' | 'tactician' | 'personal' | 'custom';

export interface BotEngineProfile {
  styleCategory: BotStyleCategory;
  aggression: number;
  gambitHunger: number;
  endgameGrind: number;
  queenTradeAversion: number;
  tacticalSharpness: number;
  bookPositions: number;
  movetimeMs: number;
}

export interface TrainedBotProfile {
  id: string;
  /** Canonical display name matching legend contract. */
  name: string;
  botName: string;
  /** Canonical numeric rating matching legend contract. */
  elo: number;
  title?: string;
  sourceUsername: string;
  sourcePlatform?: BotSourcePlatform;
  tagline?: string;
  styleCategory?: BotStyleCategory;
  styleBias?: BotStyleBias;
  mistakeProfile?: BotMistakeProfile;
  /** Local WebP portrait path (e.g. /bots/gm-mikhail-tal.webp) or null for clay emblem fallback. */
  avatarUrl: string | null;
  /** Rights / attribution metadata attached to the portrait asset. */
  avatarCredit: string;
  /** Legacy alias kept in sync with avatarUrl for existing callers. */
  avatar?: string;
  engineProfile: BotEngineProfile;
  gamesStudied: number;
  wins: number;
  losses: number;
  draws: number;
  avgRating: number;
  captureRate: number;
  checkRate: number;
  queenTradeRate?: number;
  pawnPushRate?: number;
  kingsideCastles: number;
  queensideCastles: number;
  topWhite: Array<[string, number]>;
  topBlack: Array<[string, number]>;
  bookPositions: number;
  bookMap: Record<string, Record<string, number>>;
  moveCountsMap?: Record<string, Record<string, number>>;
  lastUpdated: string;
}

const rawStudy = ashokStudyJson as unknown as Omit<
  TrainedBotProfile,
  'id' | 'botName' | 'sourceUsername' | 'lastUpdated'
> & { totalPlayerMoves?: number };

export const ASHOK_MOHAN_SHRESTHA_BOT: TrainedBotProfile = {
  id: 'ashok-mohan-shrestha',
  name: 'Ashok Mohan Shrestha',
  botName: 'Ashok Mohan Shrestha bot',
  elo: rawStudy.avgRating,
  title: 'CLUB',
  sourceUsername: 'ashokmohan',
  tagline: 'Aggressive 1. e4 club fighter · avoids early Queen trades',
  styleCategory: 'tactician',
  styleBias: {
    aggression: 76,
    gambitHunger: 48,
    endgameGrind: 58,
    queenTradeAversion: 78,
    tacticalSharpness: 74,
  },
  avatarUrl:
    rawStudy.avatar ||
    'https://images.chesscomfiles.com/uploads/v1/user/279600117.b7256c65.200x200o.d64ab324dd56.jpg',
  avatarCredit: 'Chess.com public profile avatar (@ashokmohan)',
  avatar:
    rawStudy.avatar ||
    'https://images.chesscomfiles.com/uploads/v1/user/279600117.b7256c65.200x200o.d64ab324dd56.jpg',
  engineProfile: {
    styleCategory: 'tactician',
    aggression: 76,
    gambitHunger: 48,
    endgameGrind: 58,
    queenTradeAversion: 78,
    tacticalSharpness: 74,
    bookPositions: rawStudy.bookPositions,
    movetimeMs: 420,
  },
  gamesStudied: rawStudy.gamesStudied,
  wins: rawStudy.wins,
  losses: rawStudy.losses,
  draws: rawStudy.draws,
  avgRating: rawStudy.avgRating,
  captureRate: rawStudy.captureRate,
  checkRate: rawStudy.checkRate,
  queenTradeRate: rawStudy.queenTradeRate ?? 0.007,
  pawnPushRate: rawStudy.pawnPushRate ?? 0.215,
  kingsideCastles: rawStudy.kingsideCastles,
  queensideCastles: rawStudy.queensideCastles,
  topWhite: rawStudy.topWhite,
  topBlack: rawStudy.topBlack,
  bookPositions: rawStudy.bookPositions,
  bookMap: rawStudy.bookMap,
  lastUpdated: 'Studied from last 100 Chess.com games · newest weighted',
};

/**
 * Compiles clean SAN opening lines into a validated FEN -> UCI weight map.
 */
function buildBookFromLines(
  lines: Array<{ moves: string[]; weight: number; side?: 'w' | 'b' | 'both' }>
): Record<string, Record<string, number>> {
  const map: Record<string, Record<string, number>> = {};
  for (const line of lines) {
    const chess = new Chess();
    const targetSide = line.side ?? 'both';
    for (let ply = 0; ply < line.moves.length; ply++) {
      const san = line.moves[ply];
      const fenKey = chess.fen().split(' ').slice(0, 4).join(' ');
      const turn = chess.turn();
      try {
        const m = chess.move(san);
        if (!m) break;
        if (targetSide === 'both' || targetSide === turn) {
          const uci = `${m.from}${m.to}${m.promotion || ''}`;
          if (!map[fenKey]) map[fenKey] = {};
          map[fenKey][uci] = (map[fenKey][uci] || 0) + line.weight;
        }
      } catch {
        break;
      }
    }
  }
  return map;
}

const GAMBIT_BOOK = buildBookFromLines([
  // King's Gambit
  { moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4', 'g4', 'O-O'], weight: 120, side: 'w' },
  { moves: ['e4', 'e5', 'f4', 'exf4', 'Bc4', 'Qh4+', 'Kf1'], weight: 80, side: 'w' },
  // Smith-Morra Gambit vs Sicilian
  { moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'd6', 'Bc4'], weight: 115, side: 'w' },
  // Evans Gambit & Fried Liver
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4'], weight: 95, side: 'w' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'], weight: 90, side: 'w' },
  // Blackmar-Diemer Gambit
  { moves: ['d4', 'd5', 'e4', 'dxe4', 'Nc3', 'Nf6', 'f3'], weight: 75, side: 'w' },
  // Benko & Budapest Gambits as Black
  { moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6'], weight: 110, side: 'b' },
  { moves: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4'], weight: 95, side: 'b' },
  // Stafford & Sharp Sicilian Counter-Gambit
  { moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6'], weight: 100, side: 'b' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6'], weight: 80, side: 'b' },
]);

const ENDGAME_GRINDER_BOOK = buildBookFromLines([
  // London System & Queen's Gambit positional setups
  { moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2'], weight: 110, side: 'w' },
  { moves: ['d4', 'Nf6', 'Bf4', 'd5', 'e3', 'c5', 'c3', 'Nc6', 'Nd2'], weight: 95, side: 'w' },
  { moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2'], weight: 85, side: 'w' },
  // Ruy Lopez Berlin-style queenless grind
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8'], weight: 115, side: 'both' },
  // Caro-Kann Classical
  { moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7'], weight: 110, side: 'b' },
  // Queen's Gambit Declined Exchange
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6'], weight: 100, side: 'b' },
]);

const CHAOS_TACTICIAN_BOOK = buildBookFromLines([
  // Sicilian Dragon & Najdorf
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O'], weight: 120, side: 'both' },
  { moves: ['e4', 'c5', 'Nc3', 'Nc6', 'f4', 'g6', 'Nf3', 'Bg7', 'Bb5'], weight: 95, side: 'w' },
  // Scotch Gambit & Fried-Liver style tactics
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4', 'Bc5', 'c3', 'Nf6'], weight: 105, side: 'w' },
  // King's Indian Defense sharp f5/g5 setups
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'], weight: 115, side: 'b' },
  { moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7', 'O-O', 'O-O'], weight: 80, side: 'b' },
]);

const TAL_BOOK = buildBookFromLines([
  // Sicilian Najdorf / Rauzer / Scheveningen fireworks
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4'], weight: 140, side: 'w' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'd6', 'Bg5', 'e6', 'Qd2', 'a6', 'O-O-O'], weight: 120, side: 'w' },
  // Ruy Lopez sharp tactical lines
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3'], weight: 100, side: 'w' },
  // King's Gambit & Evans Gambit for Tal-style sacrifices
  { moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4', 'g4', 'O-O'], weight: 95, side: 'w' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4'], weight: 90, side: 'w' },
  // Tal as Black: Benoni & King's Indian & Najdorf counterattacks
  { moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6', 'e4', 'g6'], weight: 135, side: 'b' },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'], weight: 125, side: 'b' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6'], weight: 115, side: 'b' },
]);

const ANAND_BOOK = buildBookFromLines([
  // Ruy Lopez & Italian / Najdorf English Attack precision
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd6', 'h3'], weight: 130, side: 'w' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3'], weight: 135, side: 'w' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'a6'], weight: 105, side: 'w' },
  // Semi-Slav & Berlin & Petroff as Black
  { moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3', 'dxc4', 'Bxc4', 'b5'], weight: 130, side: 'b' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5'], weight: 125, side: 'b' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5'], weight: 105, side: 'b' },
]);

const HIKARU_BOOK = buildBookFromLines([
  // Sharp modern blitz/classical weapons: Italian, Giuoco Piano, Scotch, 1.b3
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6', 'c3', 'd6', 'O-O', 'a6', 'Bb3'], weight: 125, side: 'w' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'h3'], weight: 115, side: 'w' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7'], weight: 100, side: 'w' },
  { moves: ['b3', 'e5', 'Bb2', 'Nc6', 'e3', 'Nf6', 'Bb5', 'Bd6'], weight: 90, side: 'w' },
  // Black: King's Indian, Berlin, Sicilian
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'], weight: 130, side: 'b' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6', 'Nc3', 'Bg7'], weight: 110, side: 'b' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'd3', 'Bc5', 'c3', 'O-O'], weight: 120, side: 'b' },
]);

const MAGNUS_BOOK = buildBookFromLines([
  // Universal positional squeeze: London, Queen's Gambit, Catalan, Ruy Lopez
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'g3', 'Be7', 'Bg2', 'O-O', 'O-O', 'dxc4'], weight: 135, side: 'w' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'd3', 'b5', 'Bb3', 'd6'], weight: 125, side: 'w' },
  { moves: ['d4', 'Nf6', 'Bf4', 'd5', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6', 'Ngf3'], weight: 110, side: 'w' },
  { moves: ['c4', 'e5', 'g3', 'Nf6', 'Bg2', 'd5', 'cxd5', 'Nxd5', 'Nc3', 'Nb6', 'Nf3', 'Nc6'], weight: 105, side: 'w' },
  // Black: Sveshnikov, QGD, Berlin, Nimzo
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5'], weight: 135, side: 'b' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'], weight: 125, side: 'b' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Be7', 'Bf4', 'O-O', 'e3', 'c5'], weight: 115, side: 'b' },
]);

export const STYLE_MIMIC_BOTS: TrainedBotProfile[] = [
  {
    id: 'gm-mikhail-tal',
    name: 'Mikhail Tal',
    botName: 'Mikhail Tal',
    elo: 2705,
    title: 'GM',
    sourceUsername: 'mikhail_tal',
    tagline: 'Fearless Magician from Riga · sacrifices & King hunts',
    styleCategory: 'gambit',
    avatarUrl: '/bots/gm-mikhail-tal.webp',
    avatarCredit: 'Archival press portrait via Wikimedia Commons (CC0 / Public Domain)',
    avatar: '/bots/gm-mikhail-tal.webp',
    styleBias: {
      aggression: 99,
      gambitHunger: 98,
      endgameGrind: 35,
      queenTradeAversion: 96,
      tacticalSharpness: 100,
    },
    engineProfile: {
      styleCategory: 'gambit',
      aggression: 99,
      gambitHunger: 98,
      endgameGrind: 35,
      queenTradeAversion: 96,
      tacticalSharpness: 100,
      bookPositions: Object.keys(TAL_BOOK).length,
      movetimeMs: 450,
    },
    gamesStudied: 2450,
    wins: 1380,
    losses: 312,
    draws: 758,
    avgRating: 2705,
    captureRate: 0.34,
    checkRate: 0.19,
    queenTradeRate: 0.004,
    pawnPushRate: 0.28,
    kingsideCastles: 1180,
    queensideCastles: 620,
    topWhite: [
      ['Sicilian Najdorf', 64],
      ['Ruy Lopez', 46],
      ["King's Gambit", 28],
    ],
    topBlack: [
      ['Modern Benoni', 58],
      ["King's Indian Defense", 52],
      ['Sicilian Defense', 49],
    ],
    bookPositions: Object.keys(TAL_BOOK).length,
    bookMap: TAL_BOOK,
    lastUpdated: '8th World Champion · Super-Aggressive Attacker',
  },
  {
    id: 'gm-viswanathan-anand',
    name: 'Viswanathan Anand',
    botName: 'Viswanathan Anand',
    elo: 2780,
    title: 'GM',
    sourceUsername: 'viswanathan_anand',
    tagline: 'Razor-sharp opening prep & blazing tactical intuition',
    styleCategory: 'tactician',
    avatarUrl: '/bots/gm-viswanathan-anand.webp',
    avatarCredit: 'Wikimedia Commons editorial portrait (CC BY-SA)',
    avatar: '/bots/gm-viswanathan-anand.webp',
    styleBias: {
      aggression: 86,
      gambitHunger: 70,
      endgameGrind: 80,
      queenTradeAversion: 66,
      tacticalSharpness: 96,
    },
    engineProfile: {
      styleCategory: 'tactician',
      aggression: 86,
      gambitHunger: 70,
      endgameGrind: 80,
      queenTradeAversion: 66,
      tacticalSharpness: 96,
      bookPositions: Object.keys(ANAND_BOOK).length,
      movetimeMs: 450,
    },
    gamesStudied: 3120,
    wins: 1490,
    losses: 380,
    draws: 1250,
    avgRating: 2780,
    captureRate: 0.27,
    checkRate: 0.11,
    queenTradeRate: 0.015,
    pawnPushRate: 0.22,
    kingsideCastles: 2150,
    queensideCastles: 490,
    topWhite: [
      ['Sicilian English Attack', 62],
      ['Ruy Lopez', 56],
      ['Italian Game', 42],
    ],
    topBlack: [
      ['Semi-Slav Defense', 59],
      ['Berlin Defense', 48],
      ['Petroff Defense', 39],
    ],
    bookPositions: Object.keys(ANAND_BOOK).length,
    bookMap: ANAND_BOOK,
    lastUpdated: '15th World Champion · Tactical Genius',
  },
  {
    id: 'gm-hikaru-nakamura',
    name: 'Hikaru Nakamura',
    botName: 'Hikaru Nakamura',
    elo: 2815,
    title: 'GM',
    sourceUsername: 'hikaru',
    tagline: 'Blitz speed demon · fearless traps & sharp calculation',
    styleCategory: 'tactician',
    avatarUrl: '/bots/gm-hikaru-nakamura.webp',
    avatarCredit: 'Wikimedia Commons editorial portrait (CC BY-SA)',
    avatar: '/bots/gm-hikaru-nakamura.webp',
    styleBias: {
      aggression: 88,
      gambitHunger: 68,
      endgameGrind: 92,
      queenTradeAversion: 60,
      tacticalSharpness: 98,
    },
    engineProfile: {
      styleCategory: 'tactician',
      aggression: 88,
      gambitHunger: 68,
      endgameGrind: 92,
      queenTradeAversion: 60,
      tacticalSharpness: 98,
      bookPositions: Object.keys(HIKARU_BOOK).length,
      movetimeMs: 420,
    },
    gamesStudied: 4800,
    wins: 2890,
    losses: 590,
    draws: 1320,
    avgRating: 2815,
    captureRate: 0.28,
    checkRate: 0.13,
    queenTradeRate: 0.018,
    pawnPushRate: 0.23,
    kingsideCastles: 2980,
    queensideCastles: 710,
    topWhite: [
      ['Italian Game', 58],
      ['Scotch Game', 44],
      ['Larsen 1. b3', 32],
    ],
    topBlack: [
      ["King's Indian Defense", 64],
      ['Sicilian Accelerated Dragon', 49],
      ['Berlin Defense', 45],
    ],
    bookPositions: Object.keys(HIKARU_BOOK).length,
    bookMap: HIKARU_BOOK,
    lastUpdated: '5× US Champion · Speed & Tactics Phenom',
  },
  {
    id: 'gm-magnus-carlsen',
    name: 'Magnus Carlsen',
    botName: 'Magnus Carlsen',
    elo: 2845,
    title: 'GM',
    sourceUsername: 'magnus_carlsen',
    tagline: 'Endgame wizard & universal positional squeeze',
    styleCategory: 'endgame',
    avatarUrl: '/bots/gm-magnus-carlsen.webp',
    avatarCredit: 'Wikimedia Commons editorial portrait (CC BY-SA)',
    avatar: '/bots/gm-magnus-carlsen.webp',
    styleBias: {
      aggression: 70,
      gambitHunger: 35,
      endgameGrind: 99,
      queenTradeAversion: 42,
      tacticalSharpness: 95,
    },
    engineProfile: {
      styleCategory: 'endgame',
      aggression: 70,
      gambitHunger: 35,
      endgameGrind: 99,
      queenTradeAversion: 42,
      tacticalSharpness: 95,
      bookPositions: Object.keys(MAGNUS_BOOK).length,
      movetimeMs: 480,
    },
    gamesStudied: 3900,
    wins: 2140,
    losses: 310,
    draws: 1450,
    avgRating: 2845,
    captureRate: 0.24,
    checkRate: 0.08,
    queenTradeRate: 0.028,
    pawnPushRate: 0.20,
    kingsideCastles: 2740,
    queensideCastles: 460,
    topWhite: [
      ['Catalan Opening', 61],
      ['Ruy Lopez', 55],
      ['London System', 41],
    ],
    topBlack: [
      ['Sicilian Sveshnikov', 58],
      ['Nimzo-Indian', 51],
      ["Queen's Gambit Declined", 47],
    ],
    bookPositions: Object.keys(MAGNUS_BOOK).length,
    bookMap: MAGNUS_BOOK,
    lastUpdated: '16th World Champion · Endgame Master',
  },
  {
    id: 'style-crimson-gambit',
    name: 'Crimson Gambit',
    botName: 'Crimson Gambit',
    elo: 1780,
    title: 'BOT',
    sourceUsername: 'gambit_style',
    tagline: 'Trades pawns for open files & aggressive King hunts',
    styleCategory: 'gambit',
    avatarUrl: crimsonGambitPortrait,
    avatarCredit: 'Love Chess Studio Portrait',
    styleBias: {
      aggression: 95,
      gambitHunger: 96,
      endgameGrind: 22,
      queenTradeAversion: 90,
      tacticalSharpness: 92,
    },
    engineProfile: {
      styleCategory: 'gambit',
      aggression: 95,
      gambitHunger: 96,
      endgameGrind: 22,
      queenTradeAversion: 90,
      tacticalSharpness: 92,
      bookPositions: Object.keys(GAMBIT_BOOK).length,
      movetimeMs: 380,
    },
    gamesStudied: 250,
    wins: 148,
    losses: 84,
    draws: 18,
    avgRating: 1780,
    captureRate: 0.29,
    checkRate: 0.14,
    queenTradeRate: 0.004,
    pawnPushRate: 0.27,
    kingsideCastles: 110,
    queensideCastles: 98,
    topWhite: [
      ["King's Gambit", 42],
      ['Smith-Morra Gambit', 31],
      ['Evans Gambit', 27],
    ],
    topBlack: [
      ['Benko Gambit', 38],
      ['Budapest Gambit', 29],
      ['Stafford Counter', 24],
    ],
    bookPositions: Object.keys(GAMBIT_BOOK).length,
    bookMap: GAMBIT_BOOK,
    lastUpdated: 'Human Style Archetype · Gambit Attacker',
  },
  {
    id: 'style-iron-grinder',
    name: 'Iron Grinder',
    botName: 'Iron Grinder',
    elo: 1960,
    title: 'BOT',
    sourceUsername: 'endgame_grinder',
    tagline: 'Swaps Queens cleanly & squeezes endgame micro-edges',
    styleCategory: 'endgame',
    avatarUrl: ironGrinderPortrait,
    avatarCredit: 'Love Chess Studio Portrait',
    styleBias: {
      aggression: 30,
      gambitHunger: 8,
      endgameGrind: 96,
      queenTradeAversion: 12,
      tacticalSharpness: 68,
    },
    engineProfile: {
      styleCategory: 'endgame',
      aggression: 30,
      gambitHunger: 8,
      endgameGrind: 96,
      queenTradeAversion: 12,
      tacticalSharpness: 68,
      bookPositions: Object.keys(ENDGAME_GRINDER_BOOK).length,
      movetimeMs: 420,
    },
    gamesStudied: 300,
    wins: 162,
    losses: 54,
    draws: 84,
    avgRating: 1960,
    captureRate: 0.21,
    checkRate: 0.05,
    queenTradeRate: 0.042,
    pawnPushRate: 0.18,
    kingsideCastles: 245,
    queensideCastles: 18,
    topWhite: [
      ['London System', 58],
      ['Ruy Lopez Berlin', 44],
      ['English Opening', 32],
    ],
    topBlack: [
      ['Caro-Kann Classical', 61],
      ['Berlin Defense', 47],
      ["Queen's Gambit Declined", 39],
    ],
    bookPositions: Object.keys(ENDGAME_GRINDER_BOOK).length,
    bookMap: ENDGAME_GRINDER_BOOK,
    lastUpdated: 'Human Style Archetype · Solid Endgame Grinder',
  },
  {
    id: 'style-chaos-tactician',
    name: 'Chaos Tactician',
    botName: 'Chaos Tactician',
    elo: 1860,
    title: 'BOT',
    sourceUsername: 'sharp_tactician',
    tagline: 'Opposite-side castling brawler in sharp lines',
    styleCategory: 'tactician',
    avatarUrl: null,
    avatarCredit: 'Love Chess clay emblem fallback',
    styleBias: {
      aggression: 84,
      gambitHunger: 62,
      endgameGrind: 52,
      queenTradeAversion: 72,
      tacticalSharpness: 95,
    },
    engineProfile: {
      styleCategory: 'tactician',
      aggression: 84,
      gambitHunger: 62,
      endgameGrind: 52,
      queenTradeAversion: 72,
      tacticalSharpness: 95,
      bookPositions: Object.keys(CHAOS_TACTICIAN_BOOK).length,
      movetimeMs: 400,
    },
    gamesStudied: 220,
    wins: 128,
    losses: 69,
    draws: 23,
    avgRating: 1860,
    captureRate: 0.26,
    checkRate: 0.11,
    queenTradeRate: 0.011,
    pawnPushRate: 0.23,
    kingsideCastles: 96,
    queensideCastles: 88,
    topWhite: [
      ['Scotch Gambit', 41],
      ['Grand Prix Attack', 36],
      ['Yugoslav Attack', 28],
    ],
    topBlack: [
      ['Sicilian Dragon', 52],
      ["King's Indian Defense", 44],
      ['Leningrad Dutch', 21],
    ],
    bookPositions: Object.keys(CHAOS_TACTICIAN_BOOK).length,
    bookMap: CHAOS_TACTICIAN_BOOK,
    lastUpdated: 'Human Style Archetype · Sharp Counter-Attacker',
  },
];

export function createCustomStyleBot(config: {
  name?: string;
  elo: number;
  aggression: number;
  gambitHunger: number;
  endgameGrind: number;
  queenTradeAversion: number;
}): TrainedBotProfile {
  const { elo, aggression, gambitHunger, endgameGrind, queenTradeAversion } = config;
  const bookMap =
    gambitHunger >= 65
      ? GAMBIT_BOOK
      : endgameGrind >= 65
        ? ENDGAME_GRINDER_BOOK
        : CHAOS_TACTICIAN_BOOK;

  const styleLabel =
    gambitHunger >= 70
      ? 'Configured Gambit Firebrand'
      : endgameGrind >= 70
        ? 'Configured Positional Grinder'
        : aggression >= 65
          ? 'Configured Attacking Tactician'
          : 'Balanced Club Mimic';

  const resolvedName = config.name?.trim() || 'Custom Style Bot';
  const styleCategory: BotStyleCategory = 'custom';
  const tacticalSharpness = Math.round((aggression + 70) / 2);

  return {
    id: 'style-custom-lab',
    name: resolvedName,
    botName: resolvedName,
    elo,
    title: 'LAB',
    sourceUsername: 'custom_mimic',
    tagline: `${styleLabel} · ${elo} ELO`,
    styleCategory,
    avatarUrl: null,
    avatarCredit: 'Love Chess clay emblem fallback',
    styleBias: {
      aggression,
      gambitHunger,
      endgameGrind,
      queenTradeAversion,
      tacticalSharpness,
    },
    engineProfile: {
      styleCategory,
      aggression,
      gambitHunger,
      endgameGrind,
      queenTradeAversion,
      tacticalSharpness,
      bookPositions: Object.keys(bookMap).length,
      movetimeMs: 400,
    },
    gamesStudied: 100,
    wins: 54,
    losses: 31,
    draws: 15,
    avgRating: elo,
    captureRate: Number((0.18 + aggression * 0.0014).toFixed(3)),
    checkRate: Number((0.04 + aggression * 0.001).toFixed(3)),
    queenTradeRate: Number((0.045 - queenTradeAversion * 0.0004).toFixed(4)),
    pawnPushRate: Number((0.17 + aggression * 0.001).toFixed(3)),
    kingsideCastles: aggression >= 70 ? 45 : 85,
    queensideCastles: aggression >= 70 ? 40 : 12,
    topWhite:
      gambitHunger >= 65
        ? [["King's Gambit", 40], ['Smith-Morra', 30]]
        : endgameGrind >= 65
          ? [['London System', 45], ['Ruy Lopez', 35]]
          : [['Scotch Game', 40], ['Italian Game', 35]],
    topBlack:
      gambitHunger >= 65
        ? [['Benko Gambit', 35], ['Budapest', 25]]
        : endgameGrind >= 65
          ? [['Caro-Kann', 45], ['QGD', 35]]
          : [['Sicilian Defense', 42], ["King's Indian", 30]],
    bookPositions: Object.keys(bookMap).length,
    bookMap,
    lastUpdated: `Configured live · ${elo} ELO`,
  };
}

const PIECE_VAL: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function determineBotGamePhase(chess: Chess, plyIndex: number): BotGamePhase {
  if (plyIndex < 16) return 'Opening';
  if (isEndgameBoard(chess)) return 'Endgame';
  return 'Middlegame';
}

function hasImmediateMate(chess: Chess): boolean {
  const moves = chess.moves();
  for (let i = 0; i < moves.length; i++) {
    if (moves[i].endsWith('#')) return true;
  }
  return false;
}

function maxCaptureSwing(chess: Chess, color: Color): number {
  let best = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece || piece.color !== color) continue;
      const sq = `${String.fromCharCode(97 + f)}${8 - r}` as Square;
      const opp: Color = color === 'w' ? 'b' : 'w';
      if (chess.isAttacked(sq, opp)) {
        const val = PIECE_VAL[piece.type] || 0;
        if (!chess.isAttacked(sq, color)) {
          if (val > best) best = val;
        } else if (val >= 500 && val * 0.45 > best) {
          best = Math.round(val * 0.45);
        }
      }
    }
  }
  return best;
}

function emptyPhaseMetrics(): BotPhaseMistakeMetrics {
  return { moves: 0, mistakes: 0, severe: 0, errorPct: 0, severePct: 0 };
}

interface NormalizedStudiedGame {
  isWhite: boolean;
  resultCode: 'win' | 'loss' | 'draw';
  rating?: number;
  openingFallback: string;
  pgn: string;
}

export async function studyPlayerProfileForBot(
  username: string,
  platform: BotSourcePlatform = 'chesscom',
  botName?: string,
  maxGames = 100
): Promise<TrainedBotProfile> {
  const cleanRaw = username.trim();
  if (!cleanRaw) {
    throw new Error(`Please enter a ${platform === 'lichess' ? 'Lichess' : 'Chess.com'} username.`);
  }
  const clean = cleanRaw.toLowerCase();
  const displayTitleName = botName?.trim() || `${cleanRaw} Clone`;

  let canonicalUsername = cleanRaw;
  let resolvedAvatarUrl: string | null = null;
  let fallbackRating = 1550;
  const studiedGames: NormalizedStudiedGame[] = [];

  if (platform === 'lichess') {
    const [profile, lichessGames] = await Promise.all([
      fetchLichessUserProfile(cleanRaw),
      fetchLichessUserGames(cleanRaw, maxGames),
    ]);
    canonicalUsername = profile.username || cleanRaw;
    fallbackRating =
      profile.rapidRating ||
      profile.blitzRating ||
      profile.classicalRating ||
      profile.bulletRating ||
      1550;

    for (const g of lichessGames.slice(0, maxGames)) {
      const isWhite = g.whiteName.toLowerCase() === clean;
      studiedGames.push({
        isWhite,
        resultCode: g.resultCode ?? 'draw',
        rating: isWhite ? g.whiteRating : g.blackRating,
        openingFallback: g.openingName || 'Standard',
        pgn: g.pgn,
      });
    }
  } else {
    const [{ profile, stats }, archiveUrls] = await Promise.all([
      fetchChessComPlayer(clean),
      fetchChessComArchives(clean),
    ]);
    canonicalUsername = profile.username || cleanRaw;
    resolvedAvatarUrl = profile.avatar || null;
    fallbackRating =
      stats.chess_rapid?.last?.rating ||
      stats.chess_blitz?.last?.rating ||
      stats.chess_bullet?.last?.rating ||
      1550;

    const rawGames: Awaited<ReturnType<typeof fetchChessComArchiveGames>> = [];
    for (const url of archiveUrls) {
      const batch = await fetchChessComArchiveGames(url);
      rawGames.push(...batch);
      if (rawGames.length >= maxGames) break;
    }

    const sorted = rawGames
      .slice()
      .sort((a, b) => b.end_time - a.end_time)
      .slice(0, maxGames);

    for (const g of sorted) {
      if (!g.pgn) continue;
      const isWhite = g.white.username.toLowerCase() === clean;
      const self = isWhite ? g.white : g.black;
      const res = self.result;
      const resultCode: 'win' | 'loss' | 'draw' =
        res === 'win'
          ? 'win'
          : ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(res)
            ? 'draw'
            : 'loss';

      const opFallback =
        (g.eco || '').split('/openings/')[1]?.replace(/-/g, ' ')?.split('...')[0] || 'Standard';

      studiedGames.push({
        isWhite,
        resultCode,
        rating: self.rating,
        openingFallback: opFallback,
        pgn: g.pgn,
      });
    }
  }

  if (studiedGames.length === 0) {
    throw new Error(
      `No standard chess games found for "${canonicalUsername}" on ${
        platform === 'lichess' ? 'Lichess' : 'Chess.com'
      }.`
    );
  }

  let wins = 0;
  let losses = 0;
  let draws = 0;
  let weightedMoves = 0;
  let weightedCaptures = 0;
  let weightedChecks = 0;
  let weightedQueenTrades = 0;
  let weightedPawnPushes = 0;
  let weightedEarlyGambitPushes = 0;
  let weightedLongGames = 0;
  let totalWeightGames = 0;
  let kingsideCastles = 0;
  let queensideCastles = 0;
  let ratingWeightedSum = 0;
  let ratingWeightTotal = 0;

  let totalMovesAnalyzed = 0;
  let totalMistakes = 0;
  let severeBlunders = 0;
  let loosePieceMistakes = 0;
  let missedTacticMistakes = 0;
  let openingTempoMistakes = 0;

  const phaseCounters: Record<BotGamePhase, BotPhaseMistakeMetrics> = {
    Opening: emptyPhaseMetrics(),
    Middlegame: emptyPhaseMetrics(),
    Endgame: emptyPhaseMetrics(),
  };

  const whiteOpenings: Record<string, number> = {};
  const blackOpenings: Record<string, number> = {};
  const bookMap: Record<string, Record<string, number>> = {};
  const moveCountsMap: Record<string, Record<string, number>> = {};

  for (let idx = 0; idx < studiedGames.length; idx++) {
    // Keep UI thread smooth while analyzing up to 100 full PGNs
    if (idx > 0 && idx % 4 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    const g = studiedGames[idx];
    const recencyW = Math.max(0.28, Math.exp(-idx / 32));
    const bookPoints = Math.max(28, Math.round(recencyW * 100));

    if (g.resultCode === 'win') wins++;
    else if (g.resultCode === 'draw') draws++;
    else losses++;

    if (g.rating) {
      ratingWeightedSum += g.rating * recencyW;
      ratingWeightTotal += recencyW;
    }

    try {
      const c = new Chess();
      c.loadPgn(g.pgn);
      const hist = c.history({ verbose: true });
      const sans = hist.map((h) => h.san);
      const detectedOp = detectOpeningFromMoves(sans);
      const opName =
        detectedOp.name && detectedOp.name !== 'Unclassified Opening'
          ? detectedOp.name
          : g.openingFallback || 'Standard';

      if (g.isWhite) whiteOpenings[opName] = (whiteOpenings[opName] || 0) + recencyW;
      else blackOpenings[opName] = (blackOpenings[opName] || 0) + recencyW;

      const fullMoves = Math.ceil(hist.length / 2);
      totalWeightGames += recencyW;
      if (fullMoves >= 40) weightedLongGames += recencyW;

      const replay = new Chess();

      for (let i = 0; i < hist.length; i++) {
        const m = hist[i];
        const isTargetMove = (g.isWhite && m.color === 'w') || (!g.isWhite && m.color === 'b');

        if (isTargetMove) {
          const targetColor: Color = m.color;
          const phase = determineBotGamePhase(replay, i);
          phaseCounters[phase].moves++;
          totalMovesAnalyzed++;

          weightedMoves += recencyW;
          if (m.captured) weightedCaptures += recencyW;
          if (m.piece === 'q' && m.captured === 'q') weightedQueenTrades += recencyW;
          if (m.piece === 'p' && !m.captured) weightedPawnPushes += recencyW;
          if (i < 12 && m.piece === 'p' && ['f4', 'f5', 'b4', 'b5', 'g4', 'g5', 'c4'].includes(m.to)) {
            weightedEarlyGambitPushes += recencyW;
          }
          if (m.san.includes('+') || m.san.includes('#')) weightedChecks += recencyW;
          if (m.san === 'O-O') kingsideCastles++;
          if (m.san === 'O-O-O') queensideCastles++;

          // Record exact 1-on-1 move counts and recency-weighted book up to 64 plies (32 full moves)
          if (i < 64) {
            const fenKey = replay.fen().split(' ').slice(0, 4).join(' ');
            const uci = `${m.from}${m.to}${m.promotion || ''}`;
            if (!bookMap[fenKey]) bookMap[fenKey] = {};
            bookMap[fenKey][uci] = (bookMap[fenKey][uci] || 0) + bookPoints;

            if (!moveCountsMap[fenKey]) moveCountsMap[fenKey] = {};
            moveCountsMap[fenKey][uci] = (moveCountsMap[fenKey][uci] || 0) + 1;
          }

          // Fast tactical / mistake profiling directly on the position before & after target player's move
          const hadMateBefore = hasImmediateMate(replay);
          const oppHadLooseBefore =
            m.captured || replay.isCheck()
              ? 0
              : maxCaptureSwing(replay, targetColor === 'w' ? 'b' : 'w');

          replay.move(m.san);

          const oppSwingAfter = maxCaptureSwing(replay, targetColor);
          const capturedVal = m.captured ? PIECE_VAL[m.captured] : 0;

          let isMistake = false;
          let isSevere = false;

          if (hadMateBefore && !replay.isCheckmate()) {
            isMistake = true;
            isSevere = true;
            missedTacticMistakes++;
          } else if (oppSwingAfter >= 300 && oppSwingAfter - capturedVal >= 180) {
            isMistake = true;
            isSevere = oppSwingAfter - capturedVal >= 450;
            loosePieceMistakes++;
          } else if (!m.captured && oppHadLooseBefore >= 320 && !replay.isCheck()) {
            isMistake = true;
            isSevere = oppHadLooseBefore >= 500;
            missedTacticMistakes++;
          } else if (
            phase === 'Opening' &&
            i >= 2 &&
            i <= 14 &&
            m.piece === 'q' &&
            !m.captured &&
            !replay.isCheck()
          ) {
            isMistake = true;
            openingTempoMistakes++;
          }

          if (isMistake) {
            totalMistakes++;
            phaseCounters[phase].mistakes++;
            if (isSevere) {
              severeBlunders++;
              phaseCounters[phase].severe++;
            }
          }
        } else {
          replay.move(m.san);
        }
      }
    } catch {
      // skip unparseable pgn
    }
  }

  (['Opening', 'Middlegame', 'Endgame'] as BotGamePhase[]).forEach((phase) => {
    const p = phaseCounters[phase];
    p.errorPct = p.moves > 0 ? Number(((p.mistakes / p.moves) * 100).toFixed(1)) : 0;
    p.severePct = p.moves > 0 ? Number(((p.severe / p.moves) * 100).toFixed(1)) : 0;
  });

  const overallErrorPct =
    totalMovesAnalyzed > 0 ? Number(((totalMistakes / totalMovesAnalyzed) * 100).toFixed(1)) : 0;
  const severeBlunderPct =
    totalMovesAnalyzed > 0 ? Number(((severeBlunders / totalMovesAnalyzed) * 100).toFixed(1)) : 0;
  const mistakeDenom = Math.max(1, totalMistakes);
  const loosePiecePct = Math.round((loosePieceMistakes / mistakeDenom) * 100);
  const missedTacticPct = Math.round((missedTacticMistakes / mistakeDenom) * 100);
  const openingTempoPct = Math.max(0, 100 - loosePiecePct - missedTacticPct);

  const highestPhase = (['Opening', 'Middlegame', 'Endgame'] as BotGamePhase[])
    .slice()
    .sort((a, b) => phaseCounters[b].errorPct - phaseCounters[a].errorPct)[0];

  const topHabitCause =
    loosePiecePct >= missedTacticPct && loosePiecePct >= openingTempoPct
      ? 'hanging or undefended pieces'
      : missedTacticPct >= openingTempoPct
        ? 'missed captures & tactical forks'
        : 'early queen / tempo slips';

  const topMistakeHabit =
    totalMistakes > 0
      ? `Most slips in ${highestPhase.toLowerCase()} (${phaseCounters[highestPhase].errorPct}%) · ${topHabitCause}`
      : 'Very disciplined play · rare tactical slips';

  const mistakeProfile: BotMistakeProfile = {
    totalMovesAnalyzed,
    totalMistakes,
    overallErrorPct,
    severeBlunderPct,
    loosePiecePct,
    missedTacticPct,
    openingTempoPct,
    phases: phaseCounters,
    topMistakeHabit,
  };

  const topWhite = Object.entries(whiteOpenings)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => [k, Math.round(v)] as [string, number]);
  const topBlack = Object.entries(blackOpenings)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => [k, Math.round(v)] as [string, number]);

  const computedAvg =
    Math.round(ratingWeightedSum / Math.max(0.01, ratingWeightTotal)) || fallbackRating;

  const captureRate = Number((weightedCaptures / Math.max(1, weightedMoves)).toFixed(3));
  const checkRate = Number((weightedChecks / Math.max(1, weightedMoves)).toFixed(3));
  const queenTradeRate = Number((weightedQueenTrades / Math.max(1, weightedMoves)).toFixed(4));
  const pawnPushRate = Number((weightedPawnPushes / Math.max(1, weightedMoves)).toFixed(3));
  const longGameRatio = totalWeightGames > 0 ? weightedLongGames / totalWeightGames : 0.3;
  const gambitRatio = totalWeightGames > 0 ? weightedEarlyGambitPushes / totalWeightGames : 0.2;

  const aggression = Math.max(18, Math.min(96, Math.round(captureRate * 165 + checkRate * 260 + 18)));
  const gambitHunger = Math.max(10, Math.min(95, Math.round(gambitRatio * 48 + captureRate * 95)));
  const endgameGrind = Math.max(20, Math.min(96, Math.round(longGameRatio * 110 + queenTradeRate * 950 + 20)));
  const queenTradeAversion = Math.max(10, Math.min(95, Math.round(100 - queenTradeRate * 2200)));

  const styleSummary =
    aggression >= 70
      ? 'Tactical attacker'
      : endgameGrind >= 68
        ? 'Endgame grinder'
        : 'Balanced all-rounder';

  const tacticalSharpness = Math.min(96, Math.round(aggression * 0.7 + checkRate * 240));
  const bookPositions = Object.keys(bookMap).length;
  const platformLabel = platform === 'lichess' ? 'Lichess' : 'Chess.com';

  return {
    id: `custom-${platform}-${clean}`,
    name: displayTitleName,
    botName: displayTitleName,
    elo: computedAvg,
    title: 'CLONE',
    sourceUsername: canonicalUsername,
    sourcePlatform: platform,
    tagline: `1-on-1 ${platformLabel} clone of @${canonicalUsername} (${studiedGames.length} games) · ${styleSummary}`,
    styleCategory: 'personal',
    styleBias: {
      aggression,
      gambitHunger,
      endgameGrind,
      queenTradeAversion,
      tacticalSharpness,
    },
    mistakeProfile,
    avatarUrl: resolvedAvatarUrl,
    avatarCredit: resolvedAvatarUrl
      ? `${platformLabel} public profile avatar (@${canonicalUsername})`
      : 'Love Chess clay emblem fallback',
    avatar: resolvedAvatarUrl ?? undefined,
    engineProfile: {
      styleCategory: 'personal',
      aggression,
      gambitHunger,
      endgameGrind,
      queenTradeAversion,
      tacticalSharpness,
      bookPositions,
      movetimeMs: 420,
    },
    gamesStudied: studiedGames.length,
    wins,
    losses,
    draws,
    avgRating: computedAvg,
    captureRate,
    checkRate,
    queenTradeRate,
    pawnPushRate,
    kingsideCastles,
    queensideCastles,
    topWhite,
    topBlack,
    bookPositions,
    bookMap,
    moveCountsMap,
    lastUpdated: `Synced ${studiedGames.length} ${platformLabel} games · 1-on-1 move & mistake model`,
  };
}

export async function studyChessComPlayerForBot(
  username: string,
  botName = 'Your Style Clone',
  maxGames = 100
): Promise<TrainedBotProfile> {
  return studyPlayerProfileForBot(username, 'chesscom', botName, maxGames);
}

function isEndgameBoard(chess: Chess): boolean {
  const board = chess.board();
  let queens = 0;
  let minorsAndRooks = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq || sq.type === 'k' || sq.type === 'p') continue;
      if (sq.type === 'q') queens++;
      else minorsAndRooks++;
    }
  }
  return queens === 0 || minorsAndRooks <= 4;
}

function squareCentrality(sq: Square): number {
  const file = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]) - 1;
  const df = Math.abs(file - 3.5);
  const dr = Math.abs(rank - 3.5);
  return 7 - (df + dr);
}

/**
 * Picks a move for any style-mimic or 1-on-1 personal clone bot:
 * 1. Exact position book lookup: deep 35-move exact distribution matching for personal clones,
 *    and style book for curated legends.
 * 2. Out of book: MultiPV engine evaluation calibrated against the player's measured
 *    phase mistake rate (Opening / Middlegame / Endgame), mistake type, and StyleBias.
 */
export async function getTrainedBotMove(
  fen: string,
  bot: TrainedBotProfile
): Promise<{ uci: string; fromBook: boolean; reason: string }> {
  const chess = new Chess(fen);
  const fullMoveNum = Number(fen.split(' ')[5] || '1');
  const maxBookFullMoves =
    bot.styleCategory === 'personal'
      ? 35
      : bot.avgRating < 1100
        ? 3
        : bot.avgRating < 1350
          ? 5
          : bot.avgRating < 1650
            ? 8
            : 14;

  const fenKey = fen.split(' ').slice(0, 4).join(' ');
  const bookCandidates = fullMoveNum <= maxBookFullMoves ? bot.bookMap[fenKey] : undefined;

  if (bookCandidates) {
    const legalUcis = new Set(
      chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion || ''}`)
    );

    const validEntries = Object.entries(bookCandidates).filter(([uci]) => legalUcis.has(uci));
    if (validEntries.length > 0) {
      const totalWeight = validEntries.reduce((sum, [, count]) => sum + count, 0);
      let roll = Math.random() * totalWeight;
      let picked = validEntries[0][0];
      for (const [uci, count] of validEntries) {
        roll -= count;
        if (roll <= 0) {
          picked = uci;
          break;
        }
      }
      const exactCount = bot.moveCountsMap?.[fenKey]?.[picked];
      const bookLabel =
        bot.styleCategory === 'personal'
          ? exactCount && exactCount > 0
            ? `Exact @${bot.sourceUsername} move (${exactCount}× in real games)`
            : `@${bot.sourceUsername} 1-on-1 repertoire`
          : `${bot.botName} style repertoire`;
      return { uci: picked, fromBook: true, reason: bookLabel };
    }
  }

  const rating = bot.avgRating || bot.elo || 1400;
  const movetimeMs =
    rating >= 2600
      ? 550
      : rating >= 2100
        ? 480
        : rating >= 1750
          ? 420
          : undefined;
  const searchDepth =
    rating < 850
      ? 2
      : rating < 1100
        ? 3
        : rating < 1350
          ? 4
          : rating < 1550
            ? 5
            : rating < 1750
              ? 6
              : 10;
  const searchMultiPv = rating >= 2500 ? 4 : rating >= 1800 ? 6 : 10;

  const evalResult = await stockfishEngine.analyzePosition(fen, {
    ...(movetimeMs ? { movetimeMs } : { depth: searchDepth }),
    multiPv: searchMultiPv,
  });

  const turn = chess.turn();
  // Ensure lines are strictly sorted by mover-perspective score descending
  const rawLines = evalResult.lines
    .slice()
    .sort((a, b) => {
      const aCp = turn === 'w' ? a.cp : -a.cp;
      const bCp = turn === 'w' ? b.cp : -b.cp;
      return bCp - aCp;
    });

  if (rawLines.length === 0) {
    const fallback = await stockfishEngine.getBotMove(fen, {
      elo: rating,
      movetimeMs: 450,
    });
    return { uci: fallback, fromBook: false, reason: 'Engine move' };
  }

  const topLine = rawLines[0];
  const topCp = turn === 'w' ? topLine.cp : -topLine.cp;
  const topMateForMover = topLine.mate !== null ? (turn === 'w' ? topLine.mate : -topLine.mate) : null;

  // Forced immediate mate-in-1/2 handling scaled by Elo
  if (topMateForMover !== null && topMateForMover > 0) {
    const mateFindChance =
      rating >= 2100
        ? 0.995
        : rating >= 1650
          ? 0.97
          : rating >= 1300
            ? 0.90
            : rating >= 1000
              ? 0.78
              : 0.56;
    if (topMateForMover === 1 ? Math.random() < mateFindChance : rating >= 1500 || Math.random() < mateFindChance * 0.85) {
      return {
        uci: topLine.bestMoveUci || evalResult.bestMoveUci,
        fromBook: false,
        reason: 'Tactical finish',
      };
    }
  }

  const bias: BotStyleBias = bot.styleBias ?? {
    aggression: Math.round(bot.captureRate * 160 + bot.checkRate * 250),
    gambitHunger: 45,
    endgameGrind: 55,
    queenTradeAversion: (bot.queenTradeRate ?? 0.01) < 0.012 ? 80 : 30,
    tacticalSharpness: 70,
  };

  const plyApprox = Math.max(0, (fullMoveNum - 1) * 2 + (turn === 'b' ? 1 : 0));
  const phase = determineBotGamePhase(chess, plyApprox);
  const measuredPhase = bot.mistakeProfile?.phases?.[phase];

  // Elo-anchored slip band so 1-ply PGN heuristics never drag a 2000 Elo clone down to 900 strength
  const eloSlipBounds =
    rating >= 2600
      ? { base: 0.004, min: 0.0, max: 0.01 }
      : rating >= 2100
        ? { base: 0.012, min: 0.005, max: 0.025 }
        : rating >= 1800
          ? { base: 0.024, min: 0.012, max: 0.045 }
          : rating >= 1550
            ? { base: 0.042, min: 0.025, max: 0.075 }
            : rating >= 1300
              ? { base: 0.075, min: 0.045, max: 0.12 }
              : rating >= 1050
                ? { base: 0.12, min: 0.08, max: 0.18 }
                : { base: 0.20, min: 0.13, max: 0.28 };

  const calibratedSlipChance = measuredPhase
    ? Math.max(
        eloSlipBounds.min,
        Math.min(eloSlipBounds.max, (measuredPhase.errorPct / 100) * 0.45 + eloSlipBounds.base * 0.55)
      )
    : eloSlipBounds.base;

  // Never deliberately throw away an easy mate-in-1/2 at >= 1300 Elo
  const allowSlip = !(topMateForMover !== null && topMateForMover > 0 && topMateForMover <= 2 && rating >= 1300);

  if (allowSlip && Math.random() < calibratedSlipChance && rawLines.length > 2) {
    const isSevereRoll =
      rating < 1600 &&
      (measuredPhase
        ? Math.random() < Math.min(0.45, measuredPhase.severePct / Math.max(1, measuredPhase.errorPct))
        : rating < 1100);
    const minGap = rating >= 2100 ? 45 : rating >= 1650 ? 70 : isSevereRoll ? 150 : 85;
    const maxGap = rating >= 2100 ? 110 : rating >= 1650 ? 155 : isSevereRoll ? 360 : 210;

    const slipPool = rawLines.filter((l, i) => {
      const moverCp = turn === 'w' ? l.cp : -l.cp;
      const moverMate = l.mate !== null ? (turn === 'w' ? l.mate : -l.mate) : null;
      const avoidsSelfMate1 = rating < 900 || moverMate !== -1;
      const gap = topCp - moverCp;
      return i > 0 && avoidsSelfMate1 && gap >= minGap && gap <= maxGap;
    });
    if (slipPool.length > 0) {
      const picked = slipPool[Math.floor(Math.random() * slipPool.length)];
      const slipReason =
        bot.styleCategory === 'personal' && bot.mistakeProfile
          ? phase === 'Opening'
            ? `Mirrors @${bot.sourceUsername} opening tempo habit`
            : phase === 'Endgame'
              ? `Mirrors @${bot.sourceUsername} endgame inaccuracy`
              : bot.mistakeProfile.loosePiecePct >= bot.mistakeProfile.missedTacticPct
                ? `Mirrors @${bot.sourceUsername} middlegame loose-piece slip`
                : `Mirrors @${bot.sourceUsername} tactical blindspot`
          : 'Natural human inaccuracy';
      return {
        uci: picked.bestMoveUci || evalResult.bestMoveUci,
        fromBook: false,
        reason: slipReason,
      };
    }
  }

  // Tight Elo-scaled tolerance so Grandmasters (2700+) stay razor-sharp while lower tiers mix realistic choices
  const baseTolerance =
    rating >= 2600
      ? 22
      : rating >= 2100
        ? 34
        : rating >= 1800
          ? 52
          : rating >= 1550
            ? 74
            : rating >= 1300
              ? 110
              : rating >= 1050
                ? 160
                : 245;
  const gambitPadding =
    rating >= 2500 ? Math.round(bias.gambitHunger * 0.12) : Math.round(bias.gambitHunger * 0.24);
  const tolerance = baseTolerance + gambitPadding;

  const viable = rawLines.filter((l) => {
    const moverCp = turn === 'w' ? l.cp : -l.cp;
    const moverMate = l.mate !== null ? (turn === 'w' ? l.mate : -l.mate) : null;
    if (topMateForMover !== null) {
      return moverMate === topMateForMover;
    }
    if (moverMate !== null && moverMate < 0) return false;
    return topCp - moverCp <= tolerance;
  });

  if (viable.length <= 1) {
    return {
      uci: topLine.bestMoveUci || evalResult.bestMoveUci,
      fromBook: false,
      reason: 'Only clean engine move',
    };
  }

  const inEndgame = isEndgameBoard(chess);
  const prefersKingsideCastle = bot.kingsideCastles >= bot.queensideCastles * 1.6;
  const prefersQueensideCastle = bot.queensideCastles > bot.kingsideCastles;
  const avoidsQueenTrades = bias.queenTradeAversion >= 60;
  const seeksQueenTrades = bias.endgameGrind >= 70 && bias.queenTradeAversion <= 35;
  const tempCp =
    rating >= 2600
      ? 16
      : rating >= 2100
        ? 24
        : rating >= 1800
          ? 32
          : rating >= 1550
            ? 44
            : rating >= 1300
              ? 60
              : rating >= 1050
                ? 86
                : 128;

  const scored = viable.map((l, idx) => {
    const moverCp = turn === 'w' ? l.cp : -l.cp;
    const evalGap = Math.max(0, topCp - moverCp);
    const topAnchor = idx === 0 ? (rating >= 2200 ? 1.55 : rating >= 1600 ? 1.3 : 1.05) : 1.0;
    const baseWeight = Math.exp(-evalGap / tempCp) * topAnchor;
    let styleMultiplier = 1.0;

    let reasonTag =
      bot.styleCategory === 'personal'
        ? idx === 0
          ? `@${bot.sourceUsername} best style fit`
          : `@${bot.sourceUsername} style alternative`
        : idx === 0
          ? 'Best positional fit'
          : 'Style alternative';
    const uci = l.bestMoveUci;

    if (uci && uci.length >= 4) {
      try {
        const clone = new Chess(fen);
        const m = clone.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (m) {
          const oppAttackedAfter = clone.isCheck();
          const rankNum = Number(m.to[1]);
          const forwardIntoEnemy = turn === 'w' ? rankNum >= 5 : rankNum <= 4;

          // Multiplicative style modifiers preserve objective Elo strength while picking style-aligned equals
          if (bias.aggression >= 65) {
            if (oppAttackedAfter) {
              styleMultiplier += 0.22;
              reasonTag = 'Aggressive check · king pressure';
            }
            if (m.captured && m.piece !== 'q') {
              styleMultiplier += 0.14;
              reasonTag = 'Combat capture bias';
            }
            if (m.piece === 'p' && !m.captured && forwardIntoEnemy) {
              styleMultiplier += 0.12;
              reasonTag = 'Space-grabbing pawn storm';
            }
          }

          if (
            bias.gambitHunger >= 70 &&
            m.piece === 'p' &&
            ['f', 'g', 'b', 'c', 'e', 'd'].includes(m.to[0]) &&
            evalGap > 10 &&
            evalGap <= tolerance
          ) {
            styleMultiplier += 0.20;
            reasonTag = 'Gambit initiative';
          }

          // Castling preference
          if (m.san === 'O-O-O' && (bias.aggression >= 75 || prefersQueensideCastle)) {
            styleMultiplier += 0.20;
            reasonTag = prefersQueensideCastle
              ? 'Matches player queenside castle habit'
              : 'Sharp opposite-side castle';
          } else if (m.san === 'O-O' && prefersKingsideCastle) {
            styleMultiplier += 0.16;
          }

          // Queen trade preference
          if (m.piece === 'q' && m.captured === 'q') {
            if (avoidsQueenTrades) {
              styleMultiplier *= 0.65;
            } else if (seeksQueenTrades) {
              styleMultiplier += 0.30;
              reasonTag = 'Endgame grinder · traded Queens';
            }
          }

          // Endgame Grinder logic
          if (bias.endgameGrind >= 65 && inEndgame) {
            if (m.piece === 'k' && squareCentrality(m.to) > squareCentrality(m.from)) {
              styleMultiplier += 0.24;
              reasonTag = 'Endgame grinder · activated King';
            }
            if (m.piece === 'p' && !m.captured) {
              styleMultiplier += 0.16;
              reasonTag = 'Endgame grinder · pushed passed pawn';
            }
            if (m.captured && !avoidsQueenTrades) {
              styleMultiplier += 0.12;
              reasonTag = 'Simplified toward winning ending';
            }
          }
        }
      } catch {
        // ignore
      }
    }
    return { uci, weight: baseWeight * styleMultiplier, reasonTag };
  });

  const sumW = scored.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * sumW;
  for (const item of scored) {
    r -= item.weight;
    if (r <= 0) return { uci: item.uci, fromBook: false, reason: item.reasonTag };
  }

  return { uci: evalResult.bestMoveUci, fromBook: false, reason: 'Engine choice' };
}
