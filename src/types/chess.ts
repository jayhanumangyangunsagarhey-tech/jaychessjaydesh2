export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface EngineLine {
  multipv: number;
  cp: number; // Always from White's perspective
  mate: number | null; // Positive = White mates, Negative = Black mates
  depth: number;
  pvUci: string[];
  pvSan?: string[];
  bestMoveUci: string;
  bestMoveSan?: string;
}

export interface EngineEvaluation {
  cp: number; // White's perspective centipawns
  mate: number | null;
  bestMoveUci: string;
  bestMoveSan?: string;
  pvUci: string[];
  pvSan?: string[];
  depth: number;
  lines: EngineLine[];
  engineName?: 'stockfish-19' | 'fallback';
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  flags: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineEvaluation;
  evalAfter: EngineEvaluation;
  winPctBefore: number; // Mover's win probability (0-100)
  winPctAfter: number; // Mover's win probability (0-100)
  winPctLoss: number;
  cpLoss: number;
  accuracy: number;
  classification: MoveClassification;
  coachSummary: string;
  isSacrifice: boolean;
}

export interface PlayerInfo {
  username: string;
  rating?: number;
  title?: string;
  avatar?: string;
}

export interface GameMetadata {
  id: string;
  white: PlayerInfo;
  black: PlayerInfo;
  result: string;
  termination?: string;
  timeControl?: string;
  timeClass?: string;
  date?: string;
  event?: string;
  url?: string;
  pgn: string;
  eco?: string;
  openingName?: string;
}

export interface GameReviewSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstimatedElo: number;
  blackEstimatedElo: number;
  whiteCounts: Record<MoveClassification, number>;
  blackCounts: Record<MoveClassification, number>;
  openingEco: string;
  openingName: string;
  criticalMoments: number[];
  engineName?: 'stockfish-19' | 'fallback';
}

export interface ChessComProfile {
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  country?: string;
  followers?: number;
  status?: string;
  url?: string;
  joined?: number;
  last_online?: number;
}

export interface ChessComStats {
  chess_rapid?: { last?: { rating: number }; best?: { rating: number }; record?: { win: number; loss: number; draw: number } };
  chess_blitz?: { last?: { rating: number }; best?: { rating: number }; record?: { win: number; loss: number; draw: number } };
  chess_bullet?: { last?: { rating: number }; best?: { rating: number }; record?: { win: number; loss: number; draw: number } };
  chess_daily?: { last?: { rating: number }; best?: { rating: number }; record?: { win: number; loss: number; draw: number } };
  tactics?: { highest?: { rating: number } };
}

export interface ChessComGame {
  url: string;
  pgn?: string;
  time_control: string;
  end_time: number;
  rated: boolean;
  time_class: string;
  rules: string;
  fen?: string;
  eco?: string;
  white: {
    rating: number;
    result: string;
    username: string;
  };
  black: {
    rating: number;
    result: string;
    username: string;
  };
}

export interface ChessComDailyPuzzle {
  title: string;
  url: string;
  publish_time: number;
  fen: string;
  pgn: string;
  image?: string;
}

export type BoardThemeId =
  | 'ranch'
  | 'tournament'
  | 'walnut'
  | 'slate'
  | 'emerald'
  | 'mahogany'
  | 'midnight';

export type PieceThemeId = 'ranch' | 'classic' | 'wood' | 'neo' | 'minimal';

export type WorkspaceTab =
  | 'home'
  | 'training'
  | 'review'
  | 'puzzles'
  | 'rush'
  | 'openings'
  | 'books'
  | 'news'
  | 'profile'
  | 'progress'
  | 'community'
  | 'play-bots'
  | 'play-friend'
  | 'clonebot'
  | 'personality'
  | 'fide'
  | 'tools'
  | 'train'
  | 'admin';

export type TrainToolId =
  | 'openings'
  | 'fen'
  | 'elo'
  | 'play'
  | 'radar'
  | 'puzzles'
  | 'books'
  | 'profile'
  | 'personality';
