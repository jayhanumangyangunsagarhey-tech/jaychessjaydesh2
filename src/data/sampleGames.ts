import { Chess } from 'chess.js';
import { AnalyzedMove, GameMetadata, GameReviewSummary, MoveClassification } from '../types/chess';
import grandmasterGamesJson from './grandmasterGames.json';

export interface SampleGameItem {
  id: string;
  title: string;
  subtitle: string;
  pgn: string;
  gm?: string;
  white?: string;
  black?: string;
  whiteElo?: number;
  blackElo?: number;
  year?: string;
  opening?: string;
  result?: string;
}

export const SHOWCASE_START_FEN = 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6';

export const SHOWCASE_LESSON_PGN = `[Event "Tactical Lesson: Knight Sacrifice"]
[Site "LOVE CHESS Academy"]
[White "You (White)"]
[Black "Challenger"]
[WhiteElo "1650"]
[BlackElo "1620"]
[Result "1-0"]
[SetUp "1"]
[FEN "r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6"]

6. Nxf7 Kxf7 7. Qf3+ Kg8 8. Bxd5+ Be6 1-0`;

export interface ShowcaseStepScript {
  classification: MoveClassification;
  mood: 'idle' | 'hyped' | 'shocked' | 'encouraging';
  speech: string;
  cpAfter: number;
  mateAfter: number | null;
  bestUciBefore: string;
  bestUciAfter: string;
  hintSquare: string;
}

export const SHOWCASE_SCRIPTS: ShowcaseStepScript[] = [
  {
    classification: 'brilliant',
    mood: 'hyped',
    speech: 'WHOA! **Brilliant Knight sacrifice!!** You just unlocked a nasty **fork** on the Queen and Rook!',
    cpAfter: 340,
    mateAfter: null,
    bestUciBefore: 'g5f7',
    bestUciAfter: 'e8f7',
    hintSquare: 'f7',
  },
  {
    classification: 'best',
    mood: 'idle',
    speech: 'Black grabs the Knight with **Kxf7**. Now look closely—the Black King is wide open on the dark squares!',
    cpAfter: 350,
    mateAfter: null,
    bestUciBefore: 'e8f7',
    bestUciAfter: 'd1f3',
    hintSquare: 'f3',
  },
  {
    classification: 'great',
    mood: 'encouraging',
    speech: 'GREAT SHOT! **Qf3+** fires a double attack on the King and the pinned **d5 Knight**!',
    cpAfter: 460,
    mateAfter: null,
    bestUciBefore: 'd1f3',
    bestUciAfter: 'f7e6',
    hintSquare: 'd5',
  },
  {
    classification: 'blunder',
    mood: 'shocked',
    speech: 'YIKES! **Kg8?? is a fatal blunder!** Stepping back walks straight into a forced **Checkmate** net!',
    cpAfter: 9980,
    mateAfter: 2,
    bestUciBefore: 'f7e6',
    bestUciAfter: 'c4d5',
    hintSquare: 'd5',
  },
  {
    classification: 'brilliant',
    mood: 'hyped',
    speech: 'CRUSHING! **Bxd5+!!** rips open the diagonal! Black loses the Queen or faces **Checkmate** next move!',
    cpAfter: 9990,
    mateAfter: 1,
    bestUciBefore: 'c4d5',
    bestUciAfter: 'c8e6',
    hintSquare: 'e6',
  },
  {
    classification: 'mistake',
    mood: 'encouraging',
    speech: 'FINISH HIM! **Be6** blocks the check, setting up **Bxe6# Checkmate** on the next move—streak alive!',
    cpAfter: 9990,
    mateAfter: 1,
    bestUciBefore: 'd8d5',
    bestUciAfter: 'd5e6',
    hintSquare: 'e6',
  },
];

export function buildPreloadedShowcaseData(): {
  metadata: GameMetadata;
  moves: AnalyzedMove[];
  summary: GameReviewSummary;
} {
  const c = new Chess();
  c.loadPgn(SHOWCASE_LESSON_PGN);
  const hist = c.history({ verbose: true });

  const whiteCounts: Record<MoveClassification, number> = {
    brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0,
  };
  const blackCounts: Record<MoveClassification, number> = {
    brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0,
  };

  let prevCp = 210;
  let prevMate: number | null = null;
  const moves: AnalyzedMove[] = hist.map((m, idx) => {
    const script = SHOWCASE_SCRIPTS[idx] ?? SHOWCASE_SCRIPTS[SHOWCASE_SCRIPTS.length - 1];
    if (m.color === 'w') whiteCounts[script.classification]++;
    else blackCounts[script.classification]++;

    const item: AnalyzedMove = {
      ply: idx + 1,
      moveNumber: Math.floor(idx / 2) + 6,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion ?? ''}`,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      flags: m.flags,
      fenBefore: m.before,
      fenAfter: m.after,
      evalBefore: {
        cp: prevCp,
        mate: prevMate,
        bestMoveUci: script.bestUciBefore,
        bestMoveSan: m.san,
        pvUci: [script.bestUciBefore],
        depth: 14,
        lines: [],
        engineName: 'stockfish-19',
      },
      evalAfter: {
        cp: script.cpAfter,
        mate: script.mateAfter,
        bestMoveUci: script.bestUciAfter,
        pvUci: [script.bestUciAfter],
        depth: 14,
        lines: [],
        engineName: 'stockfish-19',
      },
      winPctBefore: m.color === 'w' ? 74 : 26,
      winPctAfter: m.color === 'w' ? 92 : 12,
      winPctLoss: script.classification === 'blunder' ? 24 : 0,
      cpLoss: script.classification === 'blunder' ? 420 : 0,
      accuracy: script.classification === 'blunder' ? 35 : 98,
      classification: script.classification,
      coachSummary: script.speech.replace(/\*\*/g, ''),
      isSacrifice: idx === 0,
    };
    prevCp = script.cpAfter;
    prevMate = script.mateAfter;
    return item;
  });

  const metadata: GameMetadata = {
    id: 'fried-liver-6move',
    white: { username: 'You (White)', rating: 1650 },
    black: { username: 'Challenger', rating: 1620 },
    result: '1-0',
    pgn: SHOWCASE_LESSON_PGN,
    openingName: 'Two Knights Defense · Fried Liver Attack',
    eco: 'C57',
  };

  const summary: GameReviewSummary = {
    whiteAccuracy: 98.4,
    blackAccuracy: 62.1,
    whiteEstimatedElo: 2150,
    blackEstimatedElo: 1280,
    whiteCounts,
    blackCounts,
    openingEco: 'C57',
    openingName: 'Two Knights Defense · Fried Liver Attack',
    criticalMoments: [1, 4, 5],
    engineName: 'stockfish-19',
  };

  return { metadata, moves, summary };
}

export const CLASSIC_MASTER_GAMES: SampleGameItem[] = [
  {
    id: 'fried-liver-6move',
    title: 'Fried Liver Sacrifice (6-Move Lesson)',
    subtitle: 'Interactive Tactical Sequence · 6 Moves · Brilliant !!',
    gm: 'Classic Masterpieces',
    white: 'You (White)',
    black: 'Challenger',
    whiteElo: 1650,
    blackElo: 1620,
    year: 'Lesson',
    opening: 'Two Knights Defense',
    result: '1-0',
    pgn: SHOWCASE_LESSON_PGN,
  },
  {
    id: 'opera-1858',
    title: 'The Opera Game (Morphy, 1858)',
    subtitle: 'Paul Morphy · Philidor Defense · 17 moves · 1-0',
    gm: 'Classic Masterpieces',
    white: 'Paul Morphy',
    black: 'Duke Karl / Count Isouard',
    whiteElo: 2650,
    blackElo: 2100,
    year: '1858',
    opening: 'Philidor Defense',
    result: '1-0',
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[WhiteElo "2650"]
[BlackElo "2100"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'byrne-fischer-1956',
    title: 'Game of the Century (Rosenwald, 1956)',
    subtitle: 'Bobby Fischer · Grünfeld Defense · 41 moves · 0-1',
    gm: 'Classic Masterpieces',
    white: 'Donald Byrne',
    black: 'Bobby Fischer',
    whiteElo: 2500,
    blackElo: 2600,
    year: '1956',
    opening: 'Grünfeld Defense',
    result: '0-1',
    pgn: `[Event "Rosenwald Memorial Tournament"]
[Site "New York USA"]
[Date "1956.10.17"]
[White "Donald Byrne"]
[Black "Bobby Fischer"]
[WhiteElo "2500"]
[BlackElo "2600"]
[Result "0-1"]

1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1`,
  },
  {
    id: 'kasparov-topalov-1999',
    title: 'Kasparov’s Immortal (Wijk aan Zee, 1999)',
    subtitle: 'Garry Kasparov · Pirc Defense · 39 moves · 1-0',
    gm: 'Classic Masterpieces',
    white: 'Garry Kasparov',
    black: 'Veselin Topalov',
    whiteElo: 2812,
    blackElo: 2700,
    year: '1999',
    opening: 'Pirc Defense',
    result: '1-0',
    pgn: `[Event "Hoogovens"]
[Site "Wijk aan Zee NED"]
[Date "1999.01.20"]
[White "Garry Kasparov"]
[Black "Veselin Topalov"]
[WhiteElo "2812"]
[BlackElo "2700"]
[Result "1-0"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 1-0`,
  },
];

export const GRANDMASTER_GAMES: SampleGameItem[] = grandmasterGamesJson as SampleGameItem[];

export const SAMPLE_GAMES: SampleGameItem[] = [
  ...CLASSIC_MASTER_GAMES,
  ...GRANDMASTER_GAMES,
];

export const GRANDMASTER_GROUPS: string[] = Array.from(
  new Set(SAMPLE_GAMES.map((g) => g.gm || 'Classic Masterpieces'))
);
