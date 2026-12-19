import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { SAMPLE_GAMES } from '../data/sampleGames';
import { TOTAL_VAULT_PUZZLES, getPuzzleById } from '../data/puzzleVault';

export interface LoosePieceTarget {
  square: Square;
  type: PieceSymbol;
  color: Color;
  name: string;
}

export interface LoosePieceBoard {
  id: string;
  fen: string;
  sourceTitle: string;
  targets: LoosePieceTarget[];
  totalTargets: number;
}

export type LoosePieceScope = 'both' | 'opponent' | 'all-with-pawns';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

/**
 * Returns every undefended piece matching the selected scope on a board.
 * Uses chess.js isAttacked(square, piece.color) to check whether any friendly piece guards it.
 */
export function findLoosePieces(
  fen: string,
  scope: LoosePieceScope = 'both'
): LoosePieceTarget[] {
  const chess = new Chess(fen);
  const turn = chess.turn();
  const targets: LoosePieceTarget[] = [];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${RANKS[r]}` as Square;
      const piece = chess.get(sq);
      if (!piece || piece.type === 'k') continue;
      if (scope !== 'all-with-pawns' && piece.type === 'p') continue;
      if (scope === 'opponent' && piece.color === turn) continue;

      const isDefended = chess.isAttacked(sq, piece.color);
      if (!isDefended) {
        targets.push({
          square: sq,
          type: piece.type,
          color: piece.color,
          name: `${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}`,
        });
      }
    }
  }

  return targets;
}

// Pre-build a rich pool of realistic middlegame/tactical positions from sample GM games and Vault
let cachedPositions: Array<{ fen: string; title: string }> | null = null;

function buildPositionPool(): Array<{ fen: string; title: string }> {
  if (cachedPositions) return cachedPositions;
  const pool: Array<{ fen: string; title: string }> = [];
  const seen = new Set<string>();

  for (const game of SAMPLE_GAMES) {
    try {
      const c = new Chess();
      c.loadPgn(game.pgn);
      const hist = c.history({ verbose: true });
      const replay = new Chess();
      for (let i = 0; i < hist.length; i++) {
        replay.move(hist[i].san);
        if (i >= 14 && i <= hist.length - 4 && i % 4 === 0) {
          const fen = replay.fen();
          const key = fen.split(' ')[0];
          if (!seen.has(key)) {
            seen.add(key);
            pool.push({ fen, title: game.title });
          }
        }
      }
    } catch {
      // skip invalid sample
    }
  }

  // Mix in puzzle vault positions across skill ranges
  for (let i = 1; i <= Math.min(TOTAL_VAULT_PUZZLES, 220); i += 3) {
    try {
      const p = getPuzzleById(i * 111 % TOTAL_VAULT_PUZZLES + 1);
      const key = p.fen.split(' ')[0];
      if (!seen.has(key)) {
        seen.add(key);
        pool.push({ fen: p.fen, title: p.title });
      }
    } catch {
      // skip
    }
  }

  cachedPositions = pool;
  return pool;
}

export function generateLoosePieceDrillDeck(
  scope: LoosePieceScope = 'both',
  count = 16
): LoosePieceBoard[] {
  const pool = buildPositionPool().slice();
  // Shuffle Fisher-Yates
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const deck: LoosePieceBoard[] = [];
  const maxTargets = scope === 'all-with-pawns' ? 6 : 4;

  for (let i = 0; i < pool.length && deck.length < count; i++) {
    const item = pool[i];
    const targets = findLoosePieces(item.fen, scope);
    if (targets.length >= 1 && targets.length <= maxTargets) {
      deck.push({
        id: `radar-${Date.now()}-${deck.length}`,
        fen: item.fen,
        sourceTitle: item.title,
        targets,
        totalTargets: targets.length,
      });
    }
  }

  return deck;
}

const STORAGE_RADAR_BEST_KEY = 'love_chess_loose_piece_best_v1';

export function readRadarBestStats(): { bestScore: number; bestStreak: number } {
  try {
    const raw = localStorage.getItem(STORAGE_RADAR_BEST_KEY);
    if (!raw) return { bestScore: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw) as { bestScore?: number; bestStreak?: number };
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
    };
  } catch {
    return { bestScore: 0, bestStreak: 0 };
  }
}

export function saveRadarBestStats(score: number, streak: number): { bestScore: number; bestStreak: number } {
  const prev = readRadarBestStats();
  const next = {
    bestScore: Math.max(prev.bestScore, score),
    bestStreak: Math.max(prev.bestStreak, streak),
  };
  try {
    localStorage.setItem(STORAGE_RADAR_BEST_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
