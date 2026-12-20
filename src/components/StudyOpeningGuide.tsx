import React, { useEffect, useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { BoardThemeId } from '../types/chess';
import { playChessSound } from '../utils/sound';
import {
  clearActiveBoardContext,
  publishActiveBoardContext,
} from '../services/activeBoardContext';
import { BoardArrow, ChessBoard } from './ChessBoard';
import { AnnaStreamerCoach, CowOpeningSpotlight } from './CowOpeningSpotlight';
import { OpeningMiniBoard } from './OpeningMiniBoard';

export type OpeningCategory =
  | 'all'
  | 'white-e4'
  | 'white-d4'
  | 'black-e4'
  | 'black-d4'
  | 'gambits';

export interface OpeningGuideEntry {
  id: string;
  eco: string;
  name: string;
  shortTitle: string;
  side: 'w' | 'b';
  category: Exclude<OpeningCategory, 'all'>;
  tagline: string;
  moves: string[];
  previewPlies?: number;
  coachTip: string;
  stepTips?: Record<number, string>;
  xpReward?: number;
  featured?: boolean;
}

export const CHESS_OPENINGS_GUIDE: OpeningGuideEntry[] = [
  {
    id: 'the-cow',
    eco: 'A00',
    name: 'The Cow Opening · Signature Setup',
    shortTitle: 'The Cow Opening (Anna)',
    side: 'w',
    category: 'gambits',
    tagline: 'Play 1. e3, 2. d3, then hop both knights to g3 & b3 Cow Horns!',
    moves: ['e3', 'e5', 'd3', 'd5', 'Ne2', 'Nf6', 'Ng3', 'Nc6', 'Nd2', 'Bc5', 'Nb3'],
    previewPlies: 11,
    coachTip:
      'MOO! Start calm with 1. e3 to clear the stable for your knights—nobody sees the Cow Horns coming!',
    stepTips: {
      2: 'Nice e3! Now play 2. d3 to form the twin cow-bell pawn center.',
      4: 'Bring the kingside knight to Ne2—avoiding bishop pins while eyeing the kingside!',
      6: 'Hop that knight into the right Cow Horn square on Ng3!',
      8: 'Time for the second horn! Tuck the queenside knight onto Nd2.',
      10: 'Finish the iconic Cow Horns with Nb3—harassing c5 and confusing your opponent!',
    },
    xpReward: 50,
    featured: true,
  },
  {
    id: 'sicilian-defense',
    eco: 'B20',
    name: 'Sicilian Defense',
    shortTitle: 'Sicilian Defense',
    side: 'b',
    category: 'black-e4',
    tagline: 'Fight asymmetrically for the center and dominate the c-file.',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    previewPlies: 2,
    coachTip:
      'Counter 1. e4 immediately with 1... c5! You prevent an easy d4 center and create winning imbalances.',
    stepTips: {
      3: 'Prepare ...Nf6 and guard e5 firmly with ...d6.',
      5: 'Capture on d4 to open the semi-open c-file for your rook.',
      7: 'Develop with tempo—attack White’s e4 pawn via ...Nf6.',
      9: 'Play ...a6 to prevent Bb5+ and Nb5 while preparing queenside expansion with ...b5!',
    },
    xpReward: 35,
  },
  {
    id: 'french-defense',
    eco: 'C18',
    name: 'French Defense',
    shortTitle: 'French Defense',
    side: 'b',
    category: 'black-e4',
    tagline: 'Solid pawn chain counterpunching White’s central d4 pawn.',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'],
    previewPlies: 2,
    coachTip:
      'Build a resilient e6-d5 fortress and attack the base of White’s pawn chain with ...c5 and ...Nc6.',
    stepTips: {
      3: 'Challenge e4 right away with ...d5!',
      5: 'Pin the c3 knight to pressure e4 and prepare queenside play.',
      7: 'Strike immediately at d4 with ...c5!',
      9: 'Trade off the bishop to double White’s c-pawns.',
      11: 'Develop flexibly to e7 so your knight can jump to f5 or c6.',
    },
    xpReward: 35,
  },
  {
    id: 'ruy-lopez',
    eco: 'C88',
    name: 'Ruy Lopez Opening',
    shortTitle: 'Ruy Lopez Opening',
    side: 'w',
    category: 'white-e4',
    tagline: 'Timeless positional squeeze pressuring e5 from the very start.',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1'],
    previewPlies: 5,
    coachTip:
      'Apply long-term pressure to the defender of e5 with Bb5, castle swiftly, and back up e4 with Re1.',
    stepTips: {
      4: 'Pin or challenge the c6 knight with Bb5—signature Spanish tension!',
      6: 'Keep the bishop active on the a4-e8 diagonal.',
      8: 'Castle kingside early so Re1 can support your center.',
      10: 'Reinforce e4 with Re1—now you threaten Bxc6 and Nxe5!',
    },
    xpReward: 35,
  },
  {
    id: 'caro-kann',
    eco: 'B18',
    name: 'Caro-Kann Defense',
    shortTitle: 'Caro-Kann Defense',
    side: 'b',
    category: 'black-e4',
    tagline: 'Rock-solid structure with your light-squared bishop free on f5.',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
    previewPlies: 2,
    coachTip:
      'Support ...d5 with ...c6 so your c8 bishop escapes outside the pawn chain before you play ...e6.',
    stepTips: {
      3: 'Meet White’s center squarely with ...d5.',
      5: 'Release tension with ...dxe4 so your bishop opens up.',
      7: 'Bring the bishop out proudly to f5!',
      9: 'Tuck the bishop safely back on g6 along the b1-h7 diagonal.',
    },
    xpReward: 30,
  },
  {
    id: 'italian-game',
    eco: 'C53',
    name: 'Italian Game',
    shortTitle: 'Italian Game',
    side: 'w',
    category: 'white-e4',
    tagline: 'Rapid piece development targeting the vulnerable f7 square.',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4'],
    previewPlies: 5,
    coachTip:
      'Aim your bishop straight at f7 and prepare a classical pawn center with c3 and d4!',
    stepTips: {
      4: 'Develop the bishop aggressively to c4.',
      6: 'Prepare the strong central break d4 with c3.',
      8: 'Strike the center immediately with d4!',
      10: 'Recapture with cxd4 to build a textbook central duo.',
    },
    xpReward: 30,
  },
  {
    id: 'sicilian-closed',
    eco: 'B23',
    name: 'Sicilian Defense: Closed',
    shortTitle: 'Sicilian Defense: Closed',
    side: 'w',
    category: 'white-e4',
    tagline: 'Steer away from heavy theory into a thematic kingside attack.',
    moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6', 'Be3', 'e5', 'Qd2'],
    previewPlies: 3,
    coachTip:
      'Keep the center flexible with Nc3, g3, and Bg2 before expanding on the kingside with f4!',
    xpReward: 30,
  },
  {
    id: 'scandinavian',
    eco: 'B01',
    name: 'Scandinavian Defense',
    shortTitle: 'Scandinavian Defense',
    side: 'b',
    category: 'black-e4',
    tagline: 'Directly challenge White’s e4 pawn on the very first move.',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5'],
    previewPlies: 2,
    coachTip:
      'Eliminate e4 immediately with ...d5, tuck your queen to Qa5, and develop Bf5 + ...e6 smoothly.',
    xpReward: 25,
  },
  {
    id: 'pirc-defense',
    eco: 'B07',
    name: 'Pirc Defense: 2.d4 Nf6',
    shortTitle: 'Pirc Defense: 2.d4 Nf6',
    side: 'b',
    category: 'black-e4',
    tagline: 'Hypermodern fianchetto setup coiled to strike White’s center.',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O'],
    previewPlies: 4,
    coachTip:
      'Invite White forward with ...d6 and ...Nf6, then unleash your dragon bishop on g7 to target d4.',
    xpReward: 30,
  },
  {
    id: 'sicilian-alapin',
    eco: 'B22',
    name: 'Sicilian Defense: Alapin Variation',
    shortTitle: 'Sicilian Defense: Alapin Varia...',
    side: 'w',
    category: 'white-e4',
    tagline: 'Prepare a strong d4 pawn center with 2. c3 against the Sicilian.',
    moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4', 'Nf6', 'Nf3', 'Bg4', 'Be2'],
    previewPlies: 3,
    coachTip:
      'Use 2. c3 to retake on d4 with a pawn—if Black plays ...d5, seize space with d4 and rapid development.',
    xpReward: 30,
  },
  {
    id: 'kings-indian',
    eco: 'E97',
    name: "King's Indian Defense",
    shortTitle: "King's Indian Defense",
    side: 'b',
    category: 'black-d4',
    tagline: 'Once the center closes, unleash a ferocious f5 kingside attack.',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
    previewPlies: 6,
    coachTip:
      'Fianchetto on g7, castle safely, lock the center with ...e5, and reroute ...Ne7 to prepare the ...f5 storm!',
    xpReward: 40,
  },
  {
    id: 'london-system',
    eco: 'D02',
    name: 'London System',
    shortTitle: 'London System',
    side: 'w',
    category: 'white-d4',
    tagline: 'Dependable pyramid structure with your bishop active on f4.',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nd2', 'c5', 'c3', 'Nc6', 'Ngf3'],
    previewPlies: 5,
    coachTip:
      'Bring your dark-squared bishop to f4 before closing the diagonal with e3, then lock in the c3–d4–e3 pyramid.',
    xpReward: 30,
  },
  {
    id: 'queens-gambit',
    eco: 'D30',
    name: "Queen's Gambit",
    shortTitle: "Queen's Gambit",
    side: 'w',
    category: 'white-d4',
    tagline: 'Offer the c4 flank pawn to fight for total central mastery.',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3'],
    previewPlies: 3,
    coachTip:
      'Challenge Black’s d5 pawn right on move two and pin the f6 knight with Bg5.',
    xpReward: 30,
  },
  {
    id: 'fried-liver',
    eco: 'C57',
    name: 'Italian Game: Fried Liver Attack',
    shortTitle: 'Fried Liver Attack',
    side: 'w',
    category: 'gambits',
    tagline: 'Explosive knight sacrifice on f7 dragging Black’s king out.',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'],
    previewPlies: 11,
    coachTip:
      'Target f7 with Ng5 and Bc4—after ...Nxd5, detonate the position with Nxf7!!',
    xpReward: 40,
  },
  {
    id: 'scotch-game',
    eco: 'C45',
    name: 'Scotch Game',
    shortTitle: 'Scotch Game',
    side: 'w',
    category: 'white-e4',
    tagline: 'Crack open the center on move three for active open play.',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6', 'c3'],
    previewPlies: 5,
    coachTip:
      'Fight for central control early with 3. d4 and keep your centralized knight anchored with Be3 and c3.',
    xpReward: 30,
  },
  {
    id: 'evans-gambit',
    eco: 'C51',
    name: 'Evans Gambit',
    shortTitle: 'Evans Gambit',
    side: 'w',
    category: 'gambits',
    tagline: 'Romantic b4 pawn sacrifice for blazing tempo and attack.',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4'],
    previewPlies: 7,
    coachTip:
      'Deflect Black’s bishop with 4. b4! and seize the full center with c3, d4, and Qb3.',
    xpReward: 45,
  },
  {
    id: 'vienna-gambit',
    eco: 'C29',
    name: 'Vienna Gambit',
    shortTitle: 'Vienna Gambit',
    side: 'w',
    category: 'gambits',
    tagline: 'Calm 2. Nc3 opening transforming into a blistering f-file assault.',
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Qf3'],
    previewPlies: 5,
    coachTip:
      'Strike early with 3. f4! after Nc3 to rip open the f-file and outpace Black’s development.',
    xpReward: 35,
  },
  {
    id: 'kings-gambit',
    eco: 'C36',
    name: "King's Gambit",
    shortTitle: "King's Gambit",
    side: 'w',
    category: 'gambits',
    tagline: 'Pure attacking romance sacrificing f4 on move two.',
    moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd5', 'exd5', 'Nf6', 'Bc4', 'Nxd5'],
    previewPlies: 3,
    coachTip:
      'Rip away Black’s e5 anchor with 2. f4! and race to castle with blistering pressure on f7.',
    xpReward: 40,
  },
  {
    id: 'english-opening',
    eco: 'A26',
    name: 'English Opening',
    shortTitle: 'English Opening',
    side: 'w',
    category: 'gambits',
    tagline: 'Flexible flank system dominating the central d5 outpost.',
    moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'e4', 'd6', 'Nge2'],
    previewPlies: 3,
    coachTip:
      'Control d5 from the c-file and reinforce it with a laser bishop fianchettoed on g2.',
    xpReward: 30,
  },
  {
    id: 'catalan-open',
    eco: 'E04',
    name: 'Catalan Opening',
    shortTitle: 'Catalan Opening',
    side: 'w',
    category: 'white-d4',
    tagline: 'Combine Queen’s Gambit space with a fierce Bg2 fianchetto.',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'Be7', 'O-O'],
    previewPlies: 5,
    coachTip:
      'Let Black grab c4 briefly while your g2 bishop slices right down the h1-a8 diagonal.',
    xpReward: 35,
  },
  {
    id: 'nimzo-indian',
    eco: 'E20',
    name: 'Nimzo-Indian Defense',
    shortTitle: 'Nimzo-Indian Defense',
    side: 'b',
    category: 'black-d4',
    tagline: 'Pin the c3 knight to seize complete control of the e4 square.',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'],
    previewPlies: 6,
    coachTip:
      'Clamp down on e4 with ...Bb4, castle fast, and challenge White’s center with ...d5 or ...c5.',
    xpReward: 35,
  },
  {
    id: 'grunfeld-defense',
    eco: 'D85',
    name: 'Grünfeld Defense',
    shortTitle: 'Grünfeld Defense',
    side: 'b',
    category: 'black-d4',
    tagline: 'Invite a huge White center only to shred it with active pieces.',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
    previewPlies: 6,
    coachTip:
      'Swap knights on c3 and put massive pressure on White’s d4 pawn from g7 and c5.',
    xpReward: 40,
  },
  {
    id: 'slav-defense',
    eco: 'D15',
    name: 'Slav Defense',
    shortTitle: 'Slav Defense',
    side: 'b',
    category: 'black-d4',
    tagline: 'Reinforce d5 with ...c6 while keeping your c8 bishop free.',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
    previewPlies: 4,
    coachTip:
      'Solidify d5 via ...c6 so your light-squared bishop can develop cleanly to f5.',
    xpReward: 30,
  },
  {
    id: 'sicilian-dragon',
    eco: 'B76',
    name: 'Sicilian Dragon',
    shortTitle: 'Sicilian Dragon',
    side: 'b',
    category: 'black-e4',
    tagline: 'Fianchetto on g7 and breathe fire down the long diagonal.',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
    previewPlies: 10,
    coachTip:
      'Your dark-squared bishop on g7 is your star piece—pressure b2 and launch counterplay on the c-file.',
    xpReward: 40,
  },
  {
    id: 'alekhine-defense',
    eco: 'B02',
    name: "Alekhine's Defense",
    shortTitle: "Alekhine's Defense",
    side: 'b',
    category: 'black-e4',
    tagline: 'Provoke White’s pawns forward so you can undermine them later.',
    moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6'],
    previewPlies: 4,
    coachTip:
      'Lure e4-e5 and c4 forward, then tear down White’s overextended center with ...d6 and ...Nc6.',
    xpReward: 30,
  },
  {
    id: 'dutch-leningrad',
    eco: 'A87',
    name: 'Dutch Defense: Leningrad',
    shortTitle: 'Dutch Leningrad',
    side: 'b',
    category: 'black-d4',
    tagline: 'Control e4 immediately with ...f5 and storm the kingside.',
    moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7', 'O-O', 'O-O', 'c4', 'd6'],
    previewPlies: 6,
    coachTip:
      'Pair ...f5 with ...Bg7 and ...d6 to build toward an explosive ...e5 central thrust.',
    xpReward: 35,
  },
  {
    id: 'reti-system',
    eco: 'A09',
    name: 'Réti Opening',
    shortTitle: 'Réti Opening',
    side: 'w',
    category: 'gambits',
    tagline: 'Hypermodern flank attack with Nf3, c4, and dynamic b4 breaks.',
    moves: ['Nf3', 'd5', 'c4', 'd4', 'b4', 'f6', 'e3', 'e5'],
    previewPlies: 3,
    coachTip:
      'Tempt Black into overextending ...d4, then slice open the queenside with b4 and e3.',
    xpReward: 35,
  },
];

const CATEGORY_TABS: Array<{ id: OpeningCategory; label: string }> = [
  { id: 'all', label: 'All Openings' },
  { id: 'white-e4', label: 'White 1.e4' },
  { id: 'white-d4', label: 'White 1.d4' },
  { id: 'black-e4', label: 'Black vs 1.e4' },
  { id: 'black-d4', label: 'Black vs 1.d4' },
  { id: 'gambits', label: 'Cow, Gambits & Flank' },
];

interface FeedbackItem {
  id: number;
  kind: 'correct' | 'incorrect';
  moveSan: string;
  detail: string;
}

function getPreviewFen(moves: string[], maxPlies: number): { fen: string; highlights: string[] } {
  const c = new Chess();
  const limit = Math.min(moves.length, Math.max(1, maxPlies));
  let lastFrom = '';
  let lastTo = '';
  for (let i = 0; i < limit; i++) {
    try {
      const m = c.move(moves[i]);
      if (!m) break;
      lastFrom = m.from;
      lastTo = m.to;
    } catch {
      break;
    }
  }
  return {
    fen: c.fen(),
    highlights: lastFrom && lastTo ? [lastFrom, lastTo] : [],
  };
}

interface StudyOpeningGuideProps {
  boardTheme: BoardThemeId;
  onXpEarned: (xp: number) => void;
  onReviewPgn: (pgn: string) => void;
}

export const StudyOpeningGuide: React.FC<StudyOpeningGuideProps> = ({
  boardTheme,
  onXpEarned,
  onReviewPgn,
}) => {
  const [viewMode, setViewMode] = useState<'catalog' | 'lesson'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<OpeningCategory>('all');
  const [selectedId, setSelectedId] = useState<string>('the-cow');

  // Lesson playback state
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [maxReachedIdx, setMaxReachedIdx] = useState<number>(0);
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [status, setStatus] = useState<'playing' | 'complete'>('playing');
  const [replayNonce, setReplayNonce] = useState(0);
  const [flippedOverride, setFlippedOverride] = useState<boolean | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [feedbackLog, setFeedbackLog] = useState<FeedbackItem[]>([]);
  const [completedIds, setCompletedIds] = useState<Record<string, boolean>>({});

  const activeOpening = useMemo(
    () => CHESS_OPENINGS_GUIDE.find((o) => o.id === selectedId) ?? CHESS_OPENINGS_GUIDE[0],
    [selectedId]
  );

  const isCow = activeOpening.id === 'the-cow';
  const rewardXp = activeOpening.xpReward ?? 30;

  const filteredOpenings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CHESS_OPENINGS_GUIDE.filter((o) => {
      if (category !== 'all' && o.category !== category) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.shortTitle.toLowerCase().includes(q) ||
        o.eco.toLowerCase().includes(q) ||
        o.tagline.toLowerCase().includes(q)
      );
    });
  }, [category, searchQuery]);

  const previewMap = useMemo(() => {
    const map: Record<string, { fen: string; highlights: string[] }> = {};
    for (const o of CHESS_OPENINGS_GUIDE) {
      map[o.id] = getPreviewFen(o.moves, o.previewPlies ?? 4);
    }
    return map;
  }, []);

  const resetLesson = (line: OpeningGuideEntry = activeOpening) => {
    setIsAutoPlaying(false);
    setFlippedOverride(null);
    setShowHint(false);
    setFeedbackLog([]);
    setStatus('playing');
    setLastMove(null);
    setReplayNonce((n) => n + 1);

    const c = new Chess();
    if (line.side === 'b' && line.moves.length > 0) {
      const first = c.move(line.moves[0]);
      setFen(c.fen());
      setStepIdx(1);
      setMaxReachedIdx(1);
      if (first) setLastMove({ from: first.from, to: first.to });
    } else {
      setFen(c.fen());
      setStepIdx(0);
      setMaxReachedIdx(0);
    }
  };

  const openLesson = (openingId: string) => {
    const target = CHESS_OPENINGS_GUIDE.find((o) => o.id === openingId) ?? CHESS_OPENINGS_GUIDE[0];
    setSelectedId(target.id);
    resetLesson(target);
    setViewMode('lesson');
    if (target.id === 'the-cow') playChessSound('cowbell');
  };

  useEffect(() => {
    if (viewMode !== 'lesson') {
      clearActiveBoardContext('study-openings');
      return;
    }
    const playedSans = activeOpening.moves.slice(0, stepIdx);
    publishActiveBoardContext({
      sourceKey: 'study-openings',
      fen,
      movesSan: playedSans,
      lastMoveSan: playedSans[playedSans.length - 1],
      contextLabel: `Study Openings · ${activeOpening.shortTitle}`,
      openingName: `${activeOpening.name} (${activeOpening.eco})`,
      playerColor: activeOpening.side,
    });
  }, [viewMode, fen, stepIdx, activeOpening]);

  useEffect(() => {
    return () => clearActiveBoardContext('study-openings');
  }, []);

  useEffect(() => {
    if (!isAutoPlaying || viewMode !== 'lesson') return;
    if (stepIdx >= activeOpening.moves.length) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStepIdx((idx) => {
        if (idx >= activeOpening.moves.length) {
          setIsAutoPlaying(false);
          return idx;
        }
        const nextIdx = idx + 1;
        const c = new Chess();
        let lastM: { from: Square; to: Square } | null = null;
        for (let i = 0; i < nextIdx; i++) {
          const res = c.move(activeOpening.moves[i]);
          if (res) lastM = { from: res.from, to: res.to };
        }
        setFen(c.fen());
        setLastMove(lastM);
        setReplayNonce((n) => n + 1);
        if (nextIdx >= activeOpening.moves.length) {
          setIsAutoPlaying(false);
          setStatus('complete');
          setCompletedIds((prev) => ({ ...prev, [activeOpening.id]: true }));
          playChessSound(isCow ? 'cowbell-win' : 'brilliant');
        } else {
          playChessSound('move');
        }
        setMaxReachedIdx((m) => Math.max(m, nextIdx));
        return nextIdx;
      });
    }, 950);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, stepIdx, activeOpening, viewMode, isCow]);

  const stepToIndex = (targetIdx: number) => {
    setIsAutoPlaying(false);
    setShowHint(false);
    const clamped = Math.max(0, Math.min(activeOpening.moves.length, targetIdx));
    const c = new Chess();
    let lastM: { from: Square; to: Square } | null = null;
    for (let i = 0; i < clamped; i++) {
      const m = c.move(activeOpening.moves[i]);
      if (m) lastM = { from: m.from, to: m.to };
    }
    setFen(c.fen());
    setLastMove(lastM);
    setStepIdx(clamped);
    setMaxReachedIdx((m) => Math.max(m, clamped));
    setReplayNonce((n) => n + 1);
    if (clamped >= activeOpening.moves.length) {
      setStatus('complete');
      setCompletedIds((prev) => ({ ...prev, [activeOpening.id]: true }));
    } else {
      setStatus('playing');
    }
    playChessSound('move');
  };

  const handleLessonMove = ({
    from,
    to,
    promotion,
  }: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }) => {
    if (status === 'complete' || stepIdx >= activeOpening.moves.length) return false;
    const c = new Chess(fen);
    try {
      const played = c.move({ from, to, promotion });
      if (!played) return false;

      const expectedSan = activeOpening.moves[stepIdx];
      if (played.san !== expectedSan) {
        playChessSound('blunder');
        setFeedbackLog((prev) => [
          {
            id: Date.now() + Math.random(),
            kind: 'incorrect',
            moveSan: played.san,
            detail: `Not the mainline move here. Try a stronger developing move (${showHint ? expectedSan : 'tap Hint if stuck'}).`,
          },
          ...prev.slice(0, 3),
        ]);
        return false;
      }

      const nextIdx = stepIdx + 1;
      const completesNow = nextIdx >= activeOpening.moves.length;
      setShowHint(false);

      if (completesNow) {
        playChessSound(isCow ? 'cowbell-win' : 'brilliant');
        onXpEarned(rewardXp);
        setCompletedIds((prev) => ({ ...prev, [activeOpening.id]: true }));
      } else if (isCow) {
        playChessSound('cowbell');
      } else {
        playChessSound(played.captured ? 'capture' : played.san.includes('O-O') ? 'castle' : 'move');
      }

      setFen(c.fen());
      setLastMove({ from: played.from, to: played.to });
      setReplayNonce((n) => n + 1);

      const nextTip =
        activeOpening.stepTips?.[nextIdx + 1] ??
        (completesNow
          ? isCow
            ? `MOO-velous! Full Cow Horns unlocked on g3 & b3 (+${rewardXp} XP)!`
            : `Line complete! You mastered ${activeOpening.shortTitle} (+${rewardXp} XP)!`
          : 'Great choice! Keep developing according to the plan.');

      setFeedbackLog((prev) => [
        {
          id: Date.now() + Math.random(),
          kind: 'correct',
          moveSan: played.san,
          detail: nextTip,
        },
        ...prev.slice(0, 3),
      ]);

      if (completesNow) {
        setStepIdx(nextIdx);
        setMaxReachedIdx((m) => Math.max(m, nextIdx));
        setStatus('complete');
        return true;
      }

      setStepIdx(nextIdx);
      setMaxReachedIdx((m) => Math.max(m, nextIdx));

      // Auto-play opponent reply smoothly
      const replySan = activeOpening.moves[nextIdx];
      window.setTimeout(() => {
        const replyChess = new Chess(c.fen());
        const m = replyChess.move(replySan);
        if (m) {
          setFen(replyChess.fen());
          setLastMove({ from: m.from, to: m.to });
          setStepIdx(nextIdx + 1);
          setMaxReachedIdx((mx) => Math.max(mx, nextIdx + 1));
          setReplayNonce((n) => n + 1);
          if (nextIdx + 1 >= activeOpening.moves.length) {
            setStatus('complete');
            setCompletedIds((prev) => ({ ...prev, [activeOpening.id]: true }));
            playChessSound(isCow ? 'cowbell-win' : 'brilliant');
            onXpEarned(rewardXp);
          } else {
            playChessSound(m.captured ? 'capture' : 'move');
          }
        }
      }, 320);

      return true;
    } catch {
      return false;
    }
  };

  const hintMoveData = useMemo<{ from: Square; to: Square; san: string } | null>(() => {
    if (status === 'complete' || stepIdx >= activeOpening.moves.length) return null;
    try {
      const c = new Chess(fen);
      const m = c.move(activeOpening.moves[stepIdx]);
      if (!m) return null;
      return { from: m.from as Square, to: m.to as Square, san: m.san };
    } catch {
      return null;
    }
  }, [fen, stepIdx, activeOpening, status]);

  const hintArrows = useMemo<BoardArrow[]>(() => {
    if (!showHint || !hintMoveData) return [];
    return [{ from: hintMoveData.from, to: hintMoveData.to, color: '#58CC02', opacity: 0.92 }];
  }, [showHint, hintMoveData]);

  const nextOpening = useMemo(() => {
    const idx = CHESS_OPENINGS_GUIDE.findIndex((o) => o.id === activeOpening.id);
    return CHESS_OPENINGS_GUIDE[(idx + 1) % CHESS_OPENINGS_GUIDE.length];
  }, [activeOpening.id]);

  // User move count progress for the circular badge (e.g. 3/5)
  const playerTotalMoves = useMemo(
    () =>
      activeOpening.moves.filter((_, idx) =>
        activeOpening.side === 'w' ? idx % 2 === 0 : idx % 2 === 1
      ).length,
    [activeOpening]
  );

  const playerCompletedMoves = useMemo(
    () =>
      activeOpening.moves
        .slice(0, stepIdx)
        .filter((_, idx) => (activeOpening.side === 'w' ? idx % 2 === 0 : idx % 2 === 1)).length,
    [activeOpening, stepIdx]
  );

  const activeStepTip = activeOpening.stepTips?.[stepIdx] ?? activeOpening.coachTip;

  // ==========================
  // CATALOG VIEW (Reference 2)
  // ==========================
  if (viewMode === 'catalog') {
    return (
      <div className="max-w-[1320px] mx-auto w-full space-y-5">
        {/* Featured Main Attraction: Anna Cramling's Cow Opening */}
        <CowOpeningSpotlight
          isActiveLesson={false}
          onStartCowLesson={() => openLesson('the-cow')}
        />

        {/* Header + Search + Category Filter Tabs */}
        <div className="bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#0E7EB5] dark:text-[#38BDF8]" />
                <h2 className="text-xl sm:text-2xl font-display font-black text-[#1E293B] dark:text-white tracking-tight">
                  Complete Chess Openings Guide
                </h2>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Click any board to launch an interactive coach-guided lesson · {CHESS_OPENINGS_GUIDE.length} openings
              </p>
            </div>

            <div className="relative w-full sm:w-72 shrink-0">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Sicilian, Ruy Lopez, Cow..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] text-xs font-bold text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0E7EB5] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-display font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0E7EB5] dark:bg-[#38BDF8] text-white dark:text-[#0B1720] shadow-xs'
                      : 'bg-[#F4F6F8] dark:bg-[#131F24] text-[#475569] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Visual Mini-Board Grid matching Reference Image 2 */}
        {filteredOpenings.length === 0 ? (
          <div className="bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] rounded-2xl p-10 text-center space-y-2">
            <p className="text-base font-display font-black text-[#1E293B] dark:text-white">
              No openings matched “{searchQuery}”
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategory('all');
              }}
              className="text-xs font-display font-extrabold text-[#0E7EB5] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              Show all {CHESS_OPENINGS_GUIDE.length} openings
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-x-5 gap-y-6">
            {filteredOpenings.map((opening) => {
              const preview = previewMap[opening.id];
              const isCompleted = Boolean(completedIds[opening.id]);
              return (
                <button
                  key={opening.id}
                  type="button"
                  onClick={() => openLesson(opening.id)}
                  className="group text-left flex flex-col gap-2 cursor-pointer focus:outline-none min-w-0"
                >
                  <div
                    className={`relative rounded-xl overflow-hidden transition-transform duration-150 group-hover:-translate-y-0.5 ${
                      opening.featured
                        ? 'ring-2 ring-[#FFC800] ring-offset-2 ring-offset-white dark:ring-offset-[#131F24]'
                        : 'group-hover:ring-2 group-hover:ring-[#0E7EB5] dark:group-hover:ring-[#38BDF8] group-hover:ring-offset-2 group-hover:ring-offset-white dark:group-hover:ring-offset-[#131F24]'
                    }`}
                  >
                    <OpeningMiniBoard
                      fen={preview?.fen ?? new Chess().fen()}
                      flipped={opening.side === 'b'}
                      highlightSquares={preview?.highlights ?? []}
                      className="w-full aspect-square rounded-xl border-[#D5C3AA] dark:border-[#3A3835]"
                    />

                    {opening.featured && (
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFC800] text-[#1E293B] text-[10px] font-display font-black shadow-sm">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>MAIN</span>
                      </span>
                    )}

                    {isCompleted && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#58CC02] text-white flex items-center justify-center shadow-sm">
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 px-0.5 min-w-0">
                    <div className="text-[14px] font-display font-bold text-[#0E7EB5] dark:text-[#38BDF8] group-hover:underline truncate leading-snug">
                      {opening.shortTitle}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      <span>{opening.eco}</span>
                      <span>·</span>
                      <span>{opening.side === 'w' ? 'White' : 'Black'}</span>
                      {opening.xpReward && (
                        <>
                          <span>·</span>
                          <span className="text-[#D97706] dark:text-[#FFC800]">+{opening.xpReward} XP</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ==========================
  // INTERACTIVE LESSON VIEW (Reference 1 — Chess.com style)
  // ==========================
  const isBlackToMove = new Chess(fen).turn() === 'b';
  const flipped = flippedOverride !== null ? flippedOverride : activeOpening.side === 'b';

  return (
    <div className="max-w-[1260px] mx-auto w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-4 items-start">
      {/* Left: Chess.com-sized Playable Board */}
      <div className="board-col w-full max-w-[min(96vw,720px)] lg:w-[min(calc(100dvh-120px),100%,720px)] lg:max-w-full lg:min-w-[400px] mx-auto space-y-2.5 lg:space-y-0">
        {/* Mobile header bar above board so Back & Title frame the board in the middle */}
        <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white dark:bg-[#262522] border border-[#DCE2E8] dark:border-[#3A3835] shadow-xs">
          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              setViewMode('catalog');
            }}
            className="inline-flex items-center gap-1 text-xs font-display font-bold text-[#475569] dark:text-[#C5C3BE] cursor-pointer shrink-0"
            aria-label="Back to Openings Guide"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Openings</span>
          </button>
          <span className="text-xs font-display font-extrabold text-[#1E293B] dark:text-[#F1F0EC] truncate">
            {activeOpening.shortTitle}
          </span>
          <span className="text-xs font-mono font-bold tabular-nums text-[#58CC02] shrink-0">
            {Math.min(playerCompletedMoves, playerTotalMoves)}/{playerTotalMoves}
          </span>
        </div>

        <div className="relative w-full aspect-square">
          <ChessBoard
            fen={fen}
            flipped={flipped}
            theme={boardTheme}
            interactive={status !== 'complete'}
            autoCenterOnMount={true}
            allowedColor={activeOpening.side}
            lastMove={lastMove}
            arrows={hintArrows}
            hintSquare={showHint ? hintMoveData?.from ?? null : null}
            classificationBadge={
              status === 'complete' && lastMove
                ? { square: lastMove.to, classification: 'brilliant' }
                : null
            }
            burstSquare={isCow && status === 'complete' ? lastMove?.to ?? 'b3' : null}
            replayNonce={replayNonce}
            onMove={handleLessonMove}
          />
        </div>

        {/* Backward / Forward + Clickable Moves Strip directly below chessboard */}
        <div className="rounded-xl bg-white dark:bg-[#262522] border border-[#DCE2E8] dark:border-[#3A3835] p-2 space-y-1.5 shadow-xs lg:mt-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepToIndex(stepIdx - 1)}
              disabled={stepIdx === 0}
              aria-label="Previous move"
              className="min-h-[36px] px-3 rounded-lg bg-[#F1F5F9] dark:bg-[#312F2C] hover:bg-[#E2E8F0] dark:hover:bg-[#3C3935] text-xs font-display font-bold text-[#1E293B] dark:text-[#F1F0EC] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev</span>
            </button>

            <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar px-1">
              {maxReachedIdx === 0 && !completedIds[activeOpening.id] ? (
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#9E9B95] mx-auto">
                  Played moves appear here
                </span>
              ) : (
                activeOpening.moves
                  .slice(0, completedIds[activeOpening.id] ? activeOpening.moves.length : maxReachedIdx)
                  .map((san, idx) => {
                    const targetPly = idx + 1;
                    const active = stepIdx === targetPly;
                    return (
                      <button
                        key={`${targetPly}-${san}`}
                        type="button"
                        onClick={() => stepToIndex(targetPly)}
                        className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#81B64C] text-white'
                            : 'bg-[#F1F5F9] dark:bg-[#312F2C] text-[#334155] dark:text-[#DDDAD4] hover:bg-[#E2E8F0] dark:hover:bg-[#3D3A36]'
                        }`}
                      >
                        {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                        {san}
                      </button>
                    );
                  })
              )}
            </div>

            <button
              type="button"
              onClick={() => stepToIndex(stepIdx + 1)}
              disabled={stepIdx >= activeOpening.moves.length}
              aria-label="Next move"
              className="min-h-[36px] px-3 rounded-lg bg-[#F1F5F9] dark:bg-[#312F2C] hover:bg-[#E2E8F0] dark:hover:bg-[#3C3935] text-xs font-display font-bold text-[#1E293B] dark:text-[#F1F0EC] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Chess.com Guided Lesson Panel */}
      <aside className="w-full bg-white dark:bg-[#262522] border border-[#DCE2E8] dark:border-[#3A3835] rounded-xl shadow-lg overflow-hidden flex flex-col lg:min-h-[min(calc(100dvh-120px),720px)]">
        {/* Top Bar: Back arrow, Book + Lesson Title, Progress Check */}
        <header className="px-4 py-3 border-b border-[#E8EDF2] dark:border-[#3A3835] bg-[#F8FAFC] dark:bg-[#1F1E1B] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              setViewMode('catalog');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-display font-bold text-[#475569] dark:text-[#C5C3BE] hover:text-[#1E293B] dark:hover:text-white cursor-pointer shrink-0"
            aria-label="Back to Openings Guide"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
            <BookOpen className="w-4 h-4 text-[#0E7EB5] dark:text-[#8A8883] shrink-0" />
            <h2 className="text-sm font-display font-extrabold text-[#1E293B] dark:text-[#F1F0EC] truncate">
              Learn {activeOpening.shortTitle}
            </h2>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#475569] dark:text-[#C5C3BE] shrink-0 tabular-nums">
            <CheckCircle2
              className={`w-4 h-4 ${
                status === 'complete' ? 'text-[#58CC02]' : 'text-[#94A3B8] dark:text-[#6E6C67]'
              }`}
            />
            <span>
              {Math.min(playerCompletedMoves, playerTotalMoves)}/{playerTotalMoves}
            </span>
          </div>
        </header>

        {/* Scrollable Coach & Move Feedback Area */}
        <div className="flex-1 p-4 space-y-3 overflow-y-auto">
          {/* Coach Avatar + Turn Speech Bubble */}
          <div className="flex items-start gap-3">
            {isCow ? (
              <AnnaStreamerCoach
                mood={status === 'complete' ? 'celebrate' : 'hype'}
                className="w-16 h-16 shrink-0"
              />
            ) : (
              <img
                src="/assets/coach_mark.jpg"
                alt="Chess Coach"
                className="w-16 h-16 rounded-xl object-cover object-top border-2 border-[#DCE2E8] dark:border-[#3A3835] shrink-0 bg-[#F1F5F9]"
              />
            )}

            <div className="relative flex-1 min-w-0 rounded-xl bg-[#F1F5F9] dark:bg-[#312F2C] border border-[#E2E8F0] dark:border-[#42403C] px-3.5 py-3 shadow-xs">
              <span
                aria-hidden="true"
                className="hidden sm:block absolute -left-1.5 top-4 w-3 h-3 rotate-45 bg-[#F1F5F9] dark:bg-[#312F2C] border-l border-b border-[#E2E8F0] dark:border-[#42403C]"
              />
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`w-3.5 h-3.5 rounded-xs border shrink-0 ${
                    isBlackToMove
                      ? 'bg-[#262522] border-[#94A3B8]'
                      : 'bg-white border-[#94A3B8]'
                  }`}
                />
                <span className="text-sm font-display font-black text-[#1E293B] dark:text-white">
                  {status === 'complete'
                    ? 'Lesson Complete!'
                    : isBlackToMove
                      ? 'Black to Move'
                      : 'White to Move'}
                </span>
              </div>
              <p className="text-[13px] font-medium text-[#334155] dark:text-[#DDDAD4] leading-relaxed">
                {status === 'complete'
                  ? isCow
                    ? `MOO-velous! You locked in both Cow Horns on g3 & b3 (+${rewardXp} XP). Ready to surprise your next opponent?`
                    : `Awesome work! You completed ${activeOpening.name} (+${rewardXp} XP).`
                  : activeStepTip}
              </p>
            </div>
          </div>

          {/* Stacked Move Feedback Bubbles (Red Incorrect / Green Correct) */}
          <div className="space-y-2.5 pl-0 sm:pl-3">
            {feedbackLog.map((item) =>
              item.kind === 'incorrect' ? (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#FEF2F2] dark:bg-[#34322F] border border-[#FECACA] dark:border-[#4B3535] px-4 py-3 space-y-1"
                >
                  <div className="flex items-center gap-2 text-sm font-display font-black text-[#DC2626] dark:text-[#F87171]">
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>{item.moveSan} is incorrect</span>
                  </div>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#D1CFC9] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ) : (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#F0FDF4] dark:bg-[#34322F] border border-[#BBF7D0] dark:border-[#3A4D38] px-4 py-3 space-y-1"
                >
                  <div className="flex items-center gap-2 text-sm font-display font-black text-[#16A34A] dark:text-[#81B64C]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{item.moveSan} is correct</span>
                  </div>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#D1CFC9] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              )
            )}
          </div>
        </div>

        {/* Bottom Controls matching Reference Image 1 */}
        <div className="p-4 pt-3 border-t border-[#E8EDF2] dark:border-[#3A3835] bg-[#F8FAFC] dark:bg-[#1F1E1B] space-y-3 shrink-0">
          {status === 'complete' ? (
            <button
              type="button"
              onClick={() => openLesson(nextOpening.id)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#81B64C] hover:bg-[#73A542] text-white text-sm font-display font-black inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Next: {nextOpening.shortTitle}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#E2E8F0] hover:bg-[#CBD5E1] dark:bg-[#363431] dark:hover:bg-[#413E3A] text-[#1E293B] dark:text-white text-sm font-display font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Lightbulb className={`w-4 h-4 ${showHint ? 'text-[#FFC800] fill-[#FFC800]' : 'text-[#FFC800]'}`} />
              <span>{showHint && hintMoveData ? `Play ${hintMoveData.san}` : 'Hint'}</span>
            </button>
          )}

          {/* Compact Utility Row */}
          <div className="flex items-center justify-between gap-2 text-xs font-display font-bold text-[#475569] dark:text-[#C5C3BE]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => resetLesson(activeOpening)}
                title="Reset opening"
                className="p-2 rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#363431] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setFlippedOverride((prev) =>
                    prev === null ? !(activeOpening.side === 'b') : !prev
                  )
                }
                title="Flip board"
                className="p-2 rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#363431] cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsAutoPlaying((p) => !p)}
                title={isAutoPlaying ? 'Pause auto-play' : 'Auto-play line'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#363431] cursor-pointer"
              >
                {isAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isAutoPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const pgn = new Chess();
                  activeOpening.moves.forEach((m) => pgn.move(m));
                  onReviewPgn(pgn.pgn());
                }}
                title="Open in Game Review"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#363431] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Review</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepToIndex(stepIdx - 1)}
                disabled={stepIdx === 0}
                aria-label="Previous move"
                className="p-2 rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#363431] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepToIndex(stepIdx + 1)}
                disabled={stepIdx >= activeOpening.moves.length}
                aria-label="Next move"
                className="p-2 rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#363431] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              setViewMode('catalog');
            }}
            className="w-full py-2 rounded-lg border border-[#DCE2E8] dark:border-[#3A3835] bg-white dark:bg-[#2C2A27] hover:bg-[#F1F5F9] dark:hover:bg-[#363431] text-xs font-display font-bold text-[#0E7EB5] dark:text-[#38BDF8] cursor-pointer"
          >
            Browse All {CHESS_OPENINGS_GUIDE.length} Openings
          </button>
        </div>
      </aside>
    </div>
  );
};
