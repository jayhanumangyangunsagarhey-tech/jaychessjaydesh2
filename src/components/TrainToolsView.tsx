import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeftRight,
  ArrowRight,
  Bot,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  Crown,
  Library,
  Pause,
  Play,
  Puzzle,
  Radar,
  RotateCcw,
  Sparkles,
  UserSearch,
} from 'lucide-react';
import { BoardThemeId, EngineEvaluation, TrainToolId } from '../types/chess';
import { stockfishEngine } from '../engine/stockfishService';
import { formatEvalScore, uciLineToSan, uciMoveToSan } from '../engine/moveClassifier';
import { playChessSound } from '../utils/sound';
import { ChessBoard, BoardArrow } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { PlayEngineMode } from './PlayEngineMode';
import { LoosePieceRadarDrill } from './LoosePieceRadarDrill';
import { DailyPuzzleMode } from './DailyPuzzleMode';
import { BookShelvesView } from './BookShelvesView';
import { ChessComHub } from './ChessComHub';
import { ChessPersonalityView } from './ChessPersonalityView';
import { SpeechBubbleCoach } from './BirdMascot';
import { AnnaStreamerCoach, CowOpeningSpotlight } from './CowOpeningSpotlight';
import { ScrollableDropdown } from './ScrollableDropdown';
import { StudyOpeningGuide } from './StudyOpeningGuide';

interface OpeningDrillLine {
  id: string;
  eco: string;
  name: string;
  side: 'w' | 'b';
  tagline: string;
  moves: string[];
  coachTip: string;
  stepTips?: Record<number, string>;
  xpReward?: number;
}

const OPENING_LINES: OpeningDrillLine[] = [
  {
    id: 'the-cow',
    eco: 'A00',
    name: 'The Cow Opening · Signature Setup',
    side: 'w',
    tagline: 'Play 1. e3, 2. d3, then hop both knights to g3 & b3 Cow Horns!',
    moves: ['e3', 'e5', 'd3', 'd5', 'Ne2', 'Nf6', 'Ng3', 'Nc6', 'Nd2', 'Bc5', 'Nb3'],
    coachTip:
      'MOO! Start calm with **1. e3** to clear the stable for your knights—nobody sees the **Cow Horns** coming!',
    stepTips: {
      2: 'Nice **e3**! Now play **2. d3** to form the twin cow-bell pawn center.',
      4: 'Now bring the kingside knight to **Ne2**—avoiding any bishop pins while eyeing the kingside!',
      6: 'Hop that knight into the right **Cow Horn** square on **Ng3**!',
      8: 'Time for the second horn! Tuck the queenside knight onto **Nd2**.',
      10: 'Finish the iconic **Cow Horns** with **Nb3**—harassing c5 and confusing your opponent!',
    },
    xpReward: 50,
  },
  {
    id: 'fried-liver',
    eco: 'C57',
    name: 'Italian Game · Fried Liver Attack',
    side: 'w',
    tagline: 'Strike f7 early with sharp tactical pressure',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'],
    coachTip: 'Target **f7** the instant Black blocks the d-file—sacrificing the knight drags the King into the center!',
  },
  {
    id: 'london-system',
    eco: 'D02',
    name: 'London System · Solid Pyramid',
    side: 'w',
    tagline: 'Rock-solid development with e3-c3 pawn triangle',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nd2', 'c5', 'c3', 'Nc6', 'Ngf3'],
    coachTip: 'Lock in the **e3–d4–c3** pyramid and keep your dark-squared Bishop outside the pawn chain on **f4**.',
  },
  {
    id: 'queens-gambit',
    eco: 'D30',
    name: "Queen's Gambit · Central Control",
    side: 'w',
    tagline: 'Challenge Black’s center right on move two',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3'],
    coachTip: 'Use **c4** to chip away at d5 while pinning the **f6** knight with **Bg5**.',
  },
  {
    id: 'sicilian-najdorf',
    eco: 'B90',
    name: 'Sicilian Najdorf · Counterattack',
    side: 'b',
    tagline: 'Unbalanced fight for the c-file and queenside space',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    coachTip: 'Stop **Bb5+** and **Nb5** with **6...a6**, preparing flexible queenside expansion with **...b5**.',
  },
  {
    id: 'alekhine-defense',
    eco: 'B02',
    name: "Alekhine's Defense · Provocation",
    side: 'b',
    tagline: 'Lure White’s pawns forward and undermine them later',
    moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6'],
    coachTip: 'Invite White to overextend their center pawns, then chip away with **...d6** and **...Nc6**.',
  },
  {
    id: 'ruy-lopez',
    eco: 'C88',
    name: 'Ruy Lopez · Spanish Torture',
    side: 'w',
    tagline: 'Classic long-term pressure against the e5 center',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1'],
    coachTip: 'Castle early and reinforce **e4** with **Re1** before breaking open the center with **d4**.',
  },
  {
    id: 'caro-kann',
    eco: 'B18',
    name: 'Caro-Kann · Classical Mainline',
    side: 'b',
    tagline: 'Rock-solid fortress structure with active bishop on f5',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
    coachTip: 'Keep your pawn chain rock-solid with **...c6** then **...d5**, trade off on e4, and develop your bishop cleanly to **f5**.',
    xpReward: 30,
  },
  {
    id: 'french-defense',
    eco: 'C18',
    name: 'French Defense · Winawer Pin',
    side: 'b',
    tagline: 'Pin White’s c3 knight and smash the advanced center',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'],
    coachTip: 'Lock down the kingside with **e5**, then chip away at d4 with **...c5** and **...Ne7**!',
    xpReward: 35,
  },
  {
    id: 'kings-indian',
    eco: 'E97',
    name: "King's Indian · Mar del Plata",
    side: 'b',
    tagline: 'Unleash a ferocious kingside pawn avalanche against White’s King',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
    coachTip: 'Fianchetto the dark-squared bishop, castle safely, lock the center with **d5**, and reroute the knight to prepare **...f5**!',
    xpReward: 40,
  },
  {
    id: 'scandinavian',
    eco: 'B01',
    name: 'Scandinavian · Mieses-Kotroc',
    side: 'b',
    tagline: 'Directly detonate White’s e4 pawn on the very first move',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5'],
    coachTip: 'Tuck your Queen safely onto **Qa5**, develop your light-squared bishop outside the pawn chain to **f5**, and enjoy open lines.',
    xpReward: 25,
  },
  {
    id: 'evans-gambit',
    eco: 'C51',
    name: 'Evans Gambit · Romantic Attack',
    side: 'w',
    tagline: 'Sacrifice the b-pawn for rapid open files and blistering tempos',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4'],
    coachTip: 'Play **4. b4!** in the spirit of Morphy to build an unstoppable pawn center with **c3** and **d4**!',
    xpReward: 45,
  },
  {
    id: 'vienna-gambit',
    eco: 'C29',
    name: 'Vienna Gambit · Hamppe Thrust',
    side: 'w',
    tagline: 'Quiet development turning into a violent f-file breakthrough',
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Qf3'],
    coachTip: 'Disguise your intentions with **2. Nc3**, then launch **3. f4!** to seize the center and rip open the f-file.',
    xpReward: 30,
  },
  {
    id: 'english-opening',
    eco: 'A26',
    name: 'English Opening · Botvinnik System',
    side: 'w',
    tagline: 'Flank mastery controlling the central d5 square from afar',
    moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'e4', 'd6', 'Nge2'],
    coachTip: 'Lock down the critical d5 outpost with **c4** and **e4** while your bishop on **g2** exerts long-range pressure.',
    xpReward: 30,
  },
  {
    id: 'nimzo-indian',
    eco: 'E20',
    name: 'Nimzo-Indian · Rubinstein Control',
    side: 'b',
    tagline: 'Pin the c3 knight to seize total grip over the e4 square',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'],
    coachTip: 'Pin White’s **Nc3** with **...Bb4**, castle swiftly, and strike the center with **...d5**.',
    xpReward: 35,
  },
  {
    id: 'catalan-open',
    eco: 'E04',
    name: 'Catalan Opening · Fianchetto Pressure',
    side: 'w',
    tagline: 'Aim a laser bishop down the h1–a8 diagonal at Black’s queenside',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'Be7', 'O-O'],
    coachTip: 'Offer the **c4** pawn temporarily so your **Bg2** turns into an unstoppable sniper across the board.',
    xpReward: 35,
  },
  {
    id: 'grunfeld-defense',
    eco: 'D85',
    name: 'Grünfeld Defense · Dynamic Exchange',
    side: 'b',
    tagline: 'Invite a big White center only to shred it with piece pressure',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
    coachTip: 'Trade on **c3** and anchor your dragon bishop on **g7**, aiming straight at White’s d4 pawn!',
    xpReward: 40,
  },
  {
    id: 'sicilian-dragon',
    eco: 'B76',
    name: 'Sicilian Dragon · Yugoslav Fireworks',
    side: 'b',
    tagline: 'Breathe fire down the dark-squared diagonal against opposite castling',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
    coachTip: 'Fianchetto on **g7** to rule the long diagonal—your dark-squared Dragon bishop is worth a rook in the middlegame!',
    xpReward: 40,
  },
  {
    id: 'scotch-game',
    eco: 'C45',
    name: 'Scotch Game · Central Break',
    side: 'w',
    tagline: 'Crack open the center on move three for immediate active piece play',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6', 'c3'],
    coachTip: 'Challenge **e5** immediately with **3. d4**, and support your central d4 knight cleanly with **Be3** and **c3**.',
    xpReward: 30,
  },
  {
    id: 'slav-defense',
    eco: 'D15',
    name: 'Slav Defense · Rock Fortress',
    side: 'b',
    tagline: 'Guard d5 with ...c6 while keeping your c8 bishop completely free',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
    coachTip: 'Reinforce d5 with **...c6** instead of blocking your light-squared bishop—then bring it out proudly to **f5**!',
    xpReward: 30,
  },
  {
    id: 'pirc-defense',
    eco: 'B07',
    name: 'Pirc Defense · Counterattack Wedge',
    side: 'b',
    tagline: 'Stay coiled like a spring before striking back against e4–d4',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O'],
    coachTip: 'Develop quietly with **...d6**, **...Nf6**, **...g6**, and **...Bg7**, then target White’s center with **...c5** or **...e5**.',
    xpReward: 30,
  },
  {
    id: 'dutch-leningrad',
    eco: 'A87',
    name: 'Dutch Leningrad · Kingside Storm',
    side: 'b',
    tagline: 'Clamp down on e4 on move one and storm the kingside',
    moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7', 'O-O', 'O-O', 'c4', 'd6'],
    coachTip: 'Combine **...f5** with **...Bg7** and **...d6** to prepare an explosive **...e5** push!',
    xpReward: 35,
  },
  {
    id: 'kings-gambit',
    eco: 'C36',
    name: "King's Gambit · Romantic Brilliance",
    side: 'w',
    tagline: 'Throw f4 into the fire for lightning f-file and central attacks',
    moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd5', 'exd5', 'Nf6', 'Bc4', 'Nxd5'],
    coachTip: 'Deflect Black’s **e5** pawn with **2. f4!**, develop fast with **Nf3** & **Bc4**, and race to castle!',
    xpReward: 40,
  },
  {
    id: 'reti-system',
    eco: 'A09',
    name: 'Réti Opening · Hypermodern Control',
    side: 'w',
    tagline: 'Attack the center from the flanks using knights, c4, and b4',
    moves: ['Nf3', 'd5', 'c4', 'd4', 'b4', 'f6', 'e3', 'e5'],
    coachTip: 'Lure Black forward with **1. Nf3** and **2. c4**, then undermine their pawn wedge with **b4** and **e3**.',
    xpReward: 35,
  },
];

const FEN_PRESETS = [
  {
    label: 'Starting Position',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  },
  {
    label: 'Fried Liver Sacrifice',
    fen: 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6',
  },
  {
    label: 'Lucena Rook Endgame',
    fen: '1K1k4/1P6/8/8/8/8/r7/4R3 w - - 0 1',
  },
  {
    label: 'Philidor Defense Setup',
    fen: '4r3/8/3k4/8/4P3/4K3/8/5R2 b - - 0 1',
  },
];

interface TrainToolsViewProps {
  activeTool: TrainToolId;
  onSelectTool: (tool: TrainToolId) => void;
  allowedTools?: TrainToolId[];
  hideToolSwitcher?: boolean;
  boardTheme: BoardThemeId;
  connectedUsername: string;
  challengeRequest: { username: string; nonce: number } | null;
  puzzleProgress: { solved: number; streak: number; solvedIds: number[] };
  onConnectUsername: (username: string) => void;
  onXpEarned: (xp: number) => void;
  onPuzzleProgressChange: (solved: number, streak: number, solvedIds: number[]) => void;
  onReviewPgn: (pgn: string, autoFlipUsername?: string) => void;
  onChallengePlayer: (username: string) => void;
}

const TOOL_TABS: Array<{
  id: TrainToolId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'openings', label: 'Study Opening', icon: Compass },
  { id: 'fen', label: 'FEN Analyzer', icon: Cpu },
  { id: 'elo', label: 'Elo Calculator', icon: Calculator },
  { id: 'play', label: 'Play Bots', icon: Bot },
  { id: 'radar', label: '5s Radar', icon: Radar },
  { id: 'puzzles', label: 'Puzzle Vault', icon: Puzzle },
  { id: 'books', label: 'Chess Books', icon: Library },
  { id: 'profile', label: 'Study Profile', icon: UserSearch },
  { id: 'personality', label: 'GM Personality', icon: Crown },
];

const COW_CELEBRATION_CONFETTI = [
  { left: '8%', tx: '-26px', ty: '-52px', rot: '-140deg', color: '#FFC800' },
  { left: '20%', tx: '18px', ty: '-60px', rot: '160deg', color: '#FF69B4' },
  { left: '34%', tx: '-22px', ty: '-48px', rot: '-90deg', color: '#58CC02' },
  { left: '48%', tx: '14px', ty: '-66px', rot: '130deg', color: '#1CB0F6' },
  { left: '62%', tx: '-16px', ty: '-54px', rot: '-180deg', color: '#FFC800' },
  { left: '76%', tx: '24px', ty: '-58px', rot: '195deg', color: '#FF69B4' },
  { left: '90%', tx: '-12px', ty: '-44px', rot: '-110deg', color: '#58CC02' },
];

export const TrainToolsView: React.FC<TrainToolsViewProps> = ({
  activeTool,
  onSelectTool,
  allowedTools,
  hideToolSwitcher = false,
  boardTheme,
  connectedUsername,
  challengeRequest,
  puzzleProgress,
  onConnectUsername,
  onXpEarned,
  onPuzzleProgressChange,
  onReviewPgn,
  onChallengePlayer,
}) => {
  // === Openings Trainer / Study Opening state ===
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>('the-cow');
  const [openingSideFilter, setOpeningSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const filteredOpenings = useMemo(
    () =>
      openingSideFilter === 'all'
        ? OPENING_LINES
        : OPENING_LINES.filter((o) => o.side === openingSideFilter),
    [openingSideFilter]
  );
  const activeOpening =
    OPENING_LINES.find((o) => o.id === selectedOpeningId) ?? OPENING_LINES[0];
  const [openingStepIdx, setOpeningStepIdx] = useState<number>(0);
  const [openingFen, setOpeningFen] = useState<string>(() => new Chess().fen());
  const [openingLastMove, setOpeningLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [openingStatus, setOpeningStatus] = useState<'playing' | 'wrong' | 'complete'>('playing');
  const [openingNonce, setOpeningNonce] = useState(0);
  const [openingFlippedOverride, setOpeningFlippedOverride] = useState<boolean | null>(null);
  const [isOpeningPlaying, setIsOpeningPlaying] = useState<boolean>(false);
  const openingBoardRef = useRef<HTMLDivElement | null>(null);

  const visibleToolTabs = useMemo(
    () =>
      allowedTools
        ? TOOL_TABS.filter((t) => allowedTools.includes(t.id))
        : TOOL_TABS,
    [allowedTools]
  );

  const isCowOpening = activeOpening.id === 'the-cow';
  const rewardXp = activeOpening.xpReward ?? 15;

  const resetOpeningDrill = (line: OpeningDrillLine = activeOpening) => {
    setIsOpeningPlaying(false);
    setOpeningFlippedOverride(null);
    const c = new Chess();
    setOpeningLastMove(null);
    setOpeningStatus('playing');
    setOpeningNonce((n) => n + 1);

    if (line.side === 'b' && line.moves.length > 0) {
      const first = c.move(line.moves[0]);
      setOpeningFen(c.fen());
      setOpeningStepIdx(1);
      if (first) setOpeningLastMove({ from: first.from, to: first.to });
    } else {
      setOpeningFen(c.fen());
      setOpeningStepIdx(0);
    }
  };

  useEffect(() => {
    if (!isOpeningPlaying) return;
    if (openingStepIdx >= activeOpening.moves.length) {
      setIsOpeningPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setOpeningStepIdx((idx) => {
        if (idx >= activeOpening.moves.length) {
          setIsOpeningPlaying(false);
          return idx;
        }
        const nextIdx = idx + 1;
        const c = new Chess();
        let lastM: { from: Square; to: Square } | null = null;
        for (let i = 0; i < nextIdx; i++) {
          const res = c.move(activeOpening.moves[i]);
          if (res) lastM = { from: res.from, to: res.to };
        }
        setOpeningFen(c.fen());
        setOpeningLastMove(lastM);
        setOpeningNonce((n) => n + 1);
        if (nextIdx >= activeOpening.moves.length) {
          setIsOpeningPlaying(false);
          setOpeningStatus('complete');
          playChessSound(isCowOpening ? 'cowbell-win' : 'brilliant');
        } else {
          playChessSound('move');
        }
        return nextIdx;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpeningPlaying, openingStepIdx, activeOpening, isCowOpening]);

  const handleStepBackOpening = () => {
    setIsOpeningPlaying(false);
    if (openingStepIdx <= 0) return;
    const targetIdx = Math.max(0, openingStepIdx - 1);
    const c = new Chess();
    let lastM: { from: Square; to: Square } | null = null;
    for (let i = 0; i < targetIdx; i++) {
      const res = c.move(activeOpening.moves[i]);
      if (res) lastM = { from: res.from, to: res.to };
    }
    setOpeningFen(c.fen());
    setOpeningLastMove(lastM);
    setOpeningStepIdx(targetIdx);
    setOpeningStatus('playing');
    setOpeningNonce((n) => n + 1);
    playChessSound('move');
  };

  const handleStepForwardOpening = () => {
    setIsOpeningPlaying(false);
    if (openingStepIdx >= activeOpening.moves.length) {
      resetOpeningDrill(activeOpening);
      return;
    }
    const nextIdx = openingStepIdx + 1;
    const c = new Chess();
    let lastM: { from: Square; to: Square } | null = null;
    for (let i = 0; i < nextIdx; i++) {
      const res = c.move(activeOpening.moves[i]);
      if (res) lastM = { from: res.from, to: res.to };
    }
    setOpeningFen(c.fen());
    setOpeningLastMove(lastM);
    setOpeningStepIdx(nextIdx);
    setOpeningNonce((n) => n + 1);
    if (nextIdx >= activeOpening.moves.length) {
      setOpeningStatus('complete');
      playChessSound(isCowOpening ? 'cowbell-win' : 'brilliant');
      onXpEarned(rewardXp);
    } else {
      playChessSound('move');
    }
  };

  useEffect(() => {
    resetOpeningDrill(activeOpening);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOpeningId]);

  const launchCowLesson = () => {
    setShowOpeningHint(false);
    if (selectedOpeningId === 'the-cow') {
      resetOpeningDrill(OPENING_LINES[0]);
    } else {
      setSelectedOpeningId('the-cow');
    }
    playChessSound('cowbell');
    openingBoardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleOpeningMove = ({
    from,
    to,
    promotion,
  }: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }) => {
    if (openingStatus === 'complete' || openingStepIdx >= activeOpening.moves.length) {
      return false;
    }
    const c = new Chess(openingFen);
    try {
      const played = c.move({ from, to, promotion });
      if (!played) return false;

      const expectedSan = activeOpening.moves[openingStepIdx];
      if (played.san !== expectedSan) {
        playChessSound('blunder');
        setOpeningStatus('wrong');
        return false;
      }

      const nextIdx = openingStepIdx + 1;
      const completesNow = nextIdx >= activeOpening.moves.length;

      if (completesNow) {
        playChessSound(isCowOpening ? 'cowbell-win' : 'brilliant');
      } else if (isCowOpening) {
        playChessSound('cowbell');
      } else {
        playChessSound(played.captured ? 'capture' : played.san.includes('O-O') ? 'castle' : 'move');
      }

      setOpeningFen(c.fen());
      setOpeningLastMove({ from: played.from, to: played.to });
      setOpeningNonce((n) => n + 1);

      if (completesNow) {
        setOpeningStepIdx(nextIdx);
        setOpeningStatus('complete');
        onXpEarned(rewardXp);
        return true;
      }

      setOpeningStepIdx(nextIdx);
      setOpeningStatus('playing');

      const replySan = activeOpening.moves[nextIdx];
      window.setTimeout(() => {
        const replyChess = new Chess(c.fen());
        const m = replyChess.move(replySan);
        if (m) {
          setOpeningFen(replyChess.fen());
          setOpeningLastMove({ from: m.from, to: m.to });
          setOpeningStepIdx(nextIdx + 1);
          if (nextIdx + 1 >= activeOpening.moves.length) {
            setOpeningStatus('complete');
            playChessSound(isCowOpening ? 'cowbell-win' : 'brilliant');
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

  const expectedOpeningHint = useMemo<Square | null>(() => {
    if (openingStatus === 'complete' || openingStepIdx >= activeOpening.moves.length) return null;
    try {
      const c = new Chess(openingFen);
      const m = c.move(activeOpening.moves[openingStepIdx]);
      return m ? m.from : null;
    } catch {
      return null;
    }
  }, [openingFen, openingStepIdx, activeOpening, openingStatus]);

  const [showOpeningHint, setShowOpeningHint] = useState(false);

  const activeStepTip =
    activeOpening.stepTips?.[openingStepIdx] ?? activeOpening.coachTip;

  const annaLessonMessage = useMemo(() => {
    if (openingStatus === 'complete') {
      return `MOO-velous!! Full Cow Horns unlocked on g3 & b3 — your opponents won't know what hit them! (+50 XP)`;
    }
    if (openingStatus === 'wrong') {
      return `Almost! Play ${activeOpening.moves[openingStepIdx]} to keep building the Cow Horns!`;
    }
    if (openingStepIdx === 0) {
      return `Start with 1. e3! Let's get those sneaky knights ready to jump!`;
    }
    if (openingStepIdx <= 4) {
      return `Awesome pace! Build the cozy e3–d3 stable first!`;
    }
    return `Here come the Cow Horns! Hop those knights to g3 and b3!`;
  }, [openingStatus, openingStepIdx, activeOpening.moves]);

  // === FEN Analyzer state ===
  const [fenInput, setFenInput] = useState<string>(FEN_PRESETS[1].fen);
  const [boardFen, setBoardFen] = useState<string>(FEN_PRESETS[1].fen);
  const [fenFrames, setFenFrames] = useState<
    Array<{ fen: string; lastMove: { from: Square; to: Square } | null; san: string }>
  >(() => [{ fen: FEN_PRESETS[1].fen, lastMove: null, san: '' }]);
  const [fenFrameIdx, setFenFrameIdx] = useState<number>(0);
  const [fenError, setFenError] = useState<string | null>(null);
  const [fenFlipped, setFenFlipped] = useState(false);
  const [fenEval, setFenEval] = useState<EngineEvaluation | null>(null);
  const [fenAnalyzing, setFenAnalyzing] = useState(false);
  const fenAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (activeTool !== 'fen') return;
    fenAbortRef.current?.abort();
    const controller = new AbortController();
    fenAbortRef.current = controller;
    setFenAnalyzing(true);

    stockfishEngine
      .analyzePosition(boardFen, {
        depth: 14,
        multiPv: 3,
        signal: controller.signal,
        onUpdate: (ev) => {
          if (controller.signal.aborted) return;
          for (const line of ev.lines) {
            line.bestMoveSan = uciMoveToSan(boardFen, line.bestMoveUci);
            line.pvSan = uciLineToSan(boardFen, line.pvUci, 6);
          }
          ev.bestMoveSan = uciMoveToSan(boardFen, ev.bestMoveUci);
          ev.pvSan = uciLineToSan(boardFen, ev.pvUci, 6);
          setFenEval({ ...ev });
        },
      })
      .then((ev) => {
        if (controller.signal.aborted) return;
        for (const line of ev.lines) {
          line.bestMoveSan = uciMoveToSan(boardFen, line.bestMoveUci);
          line.pvSan = uciLineToSan(boardFen, line.pvUci, 6);
        }
        ev.bestMoveSan = uciMoveToSan(boardFen, ev.bestMoveUci);
        ev.pvSan = uciLineToSan(boardFen, ev.pvUci, 6);
        setFenEval(ev);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setFenAnalyzing(false);
      });

    return () => controller.abort();
  }, [activeTool, boardFen]);

  const applyFenString = (raw: string) => {
    setFenInput(raw);
    try {
      const c = new Chess(raw.trim());
      const normalized = c.fen();
      setBoardFen(normalized);
      setFenFrames([{ fen: normalized, lastMove: null, san: '' }]);
      setFenFrameIdx(0);
      setFenError(null);
    } catch {
      setFenError('Invalid FEN string — make sure all 8 ranks and turn indicator are included.');
    }
  };

  const selectFenFrameIdx = (idx: number) => {
    const clamped = Math.max(0, Math.min(fenFrames.length - 1, idx));
    const frame = fenFrames[clamped];
    if (!frame) return;
    setFenFrameIdx(clamped);
    setBoardFen(frame.fen);
    setFenInput(frame.fen);
    setFenError(null);
  };

  const handleFenBoardMove = ({
    from,
    to,
    promotion,
  }: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }) => {
    try {
      const c = new Chess(boardFen);
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      playChessSound(m.captured ? 'capture' : 'move');
      const next = c.fen();
      const nextFrames = [
        ...fenFrames.slice(0, fenFrameIdx + 1),
        { fen: next, lastMove: { from: m.from, to: m.to }, san: m.san },
      ];
      setFenFrames(nextFrames);
      setFenFrameIdx(nextFrames.length - 1);
      setBoardFen(next);
      setFenInput(next);
      setFenError(null);
      return true;
    } catch {
      return false;
    }
  };

  const fenArrows = useMemo<BoardArrow[]>(() => {
    const best = fenEval?.bestMoveUci;
    if (!best || best.length < 4) return [];
    return [
      {
        from: best.slice(0, 2) as Square,
        to: best.slice(2, 4) as Square,
        color: '#58CC02',
        opacity: 0.9,
      },
    ];
  }, [fenEval]);

  // === Inline Elo Rating Calculator state ===
  const [eloPlayer, setEloPlayer] = useState(1450);
  const [eloOpponent, setEloOpponent] = useState(1520);
  const [eloK, setEloK] = useState(20);
  const [eloOutcome, setEloOutcome] = useState<1 | 0.5 | 0>(1);

  const eloCalc = useMemo(() => {
    const expected = 1 / (1 + Math.pow(10, (eloOpponent - eloPlayer) / 400));
    const delta = Math.round(eloK * (eloOutcome - expected));
    const newRating = Math.max(100, eloPlayer + delta);
    const winExpectPct = Math.round(expected * 100);
    return { delta, newRating, winExpectPct };
  }, [eloPlayer, eloOpponent, eloK, eloOutcome]);

  return (
    <div className="max-w-[1880px] mx-auto w-full px-2 sm:px-4 py-3 sm:py-4 space-y-4 min-w-0">
      {/* Focused Tool Switcher (shown when not locked to a single top-level sidebar view) */}
      {!hideToolSwitcher && visibleToolTabs.length > 1 && (
        <div
          className={`duo-card w-full max-w-full box-border overflow-hidden p-1.5 sm:p-2 ${
            visibleToolTabs.length === 3
              ? 'grid grid-cols-3 gap-1 sm:flex sm:flex-nowrap sm:items-center sm:gap-1.5'
              : 'flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar'
          }`}
        >
          {visibleToolTabs.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            const mobileLabel =
              tool.id === 'fen'
                ? 'FEN'
                : tool.id === 'elo'
                  ? 'Elo Calc'
                  : tool.id === 'radar'
                    ? '5s Radar'
                    : tool.label;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                className={`min-h-[40px] min-w-0 inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-display font-extrabold whitespace-nowrap sm:shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'duo-btn duo-btn-cyan'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white hover:bg-[#F4F6F8] dark:hover:bg-[#131F24]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden truncate">{mobileLabel}</span>
                <span className="hidden sm:inline">{tool.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ONLY ONE Focused Tool Visible Per Screen */}
      {activeTool === 'openings' && (
        <StudyOpeningGuide
          boardTheme={boardTheme}
          onXpEarned={onXpEarned}
          onReviewPgn={onReviewPgn}
        />
      )}

      {activeTool === 'fen' && (
        <div className="max-w-[1440px] mx-auto w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px] gap-3 lg:gap-5 items-start">
          <div className="w-full max-w-[min(96vw,720px)] lg:w-[min(calc(100dvh-150px),100%,720px)] lg:max-w-full lg:min-w-[400px] mx-auto space-y-2.5">
            <div className="flex items-stretch gap-2">
              <div className="py-2 flex">
                <EvalBar
                  cp={fenEval?.cp ?? 0}
                  mate={fenEval?.mate ?? null}
                  flipped={fenFlipped}
                />
              </div>
              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={boardFen}
                  flipped={fenFlipped}
                  theme={boardTheme}
                  interactive={true}
                  allowedColor="both"
                  lastMove={fenFrames[fenFrameIdx]?.lastMove ?? null}
                  arrows={fenArrows}
                  onMove={handleFenBoardMove}
                />
              </div>
            </div>

            {/* Backward / Forward + Clickable Moves Strip for FEN Analyzer */}
            <div className="duo-card p-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => selectFenFrameIdx(fenFrameIdx - 1)}
                disabled={fenFrameIdx <= 0}
                aria-label="Previous move"
                className="duo-btn duo-btn-slate min-h-[38px] px-3 rounded-xl disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center gap-1 text-xs font-display font-extrabold"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>

              <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar px-1">
                {fenFrames.length <= 1 ? (
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] mx-auto">
                    Moves played on board appear here
                  </span>
                ) : (
                  fenFrames.slice(1).map((fr, idx) => {
                    const frameIdx = idx + 1;
                    const active = fenFrameIdx === frameIdx;
                    return (
                      <button
                        key={`${frameIdx}-${fr.san}`}
                        type="button"
                        onClick={() => selectFenFrameIdx(frameIdx)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1CB0F6] text-white'
                            : 'bg-[#F4F6F8] dark:bg-[#131F24] text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#E2E8F0] dark:hover:bg-[#233642]'
                        }`}
                      >
                        {frameIdx}. {fr.san}
                      </button>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={() => selectFenFrameIdx(fenFrameIdx + 1)}
                disabled={fenFrameIdx >= fenFrames.length - 1}
                aria-label="Next move"
                className="duo-btn duo-btn-slate min-h-[38px] px-3 rounded-xl disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center gap-1 text-xs font-display font-extrabold"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="duo-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b-2 border-[#E8EDF2] dark:border-[#2A3F4B] pb-3.5">
              <div>
                <h2 className="text-xl font-display font-extrabold text-[#1E293B] dark:text-white">
                  Live FEN Analyzer
                </h2>
                <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Test any position with local Multi-PV engine evaluation
                </p>
              </div>
              <span className="font-mono text-sm font-black px-3 py-1 rounded-xl bg-[#131F24] border-2 border-[#2A3F4B] text-[#1CB0F6] tabular-nums">
                {fenEval ? formatEvalScore(fenEval.cp, fenEval.mate) : '0.0'}
              </span>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-display font-extrabold text-[#1E293B] dark:text-white">
                FEN Position String
              </label>
              <input
                type="text"
                value={fenInput}
                onChange={(e) => applyFenString(e.target.value)}
                placeholder="Paste any valid FEN string..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-xs font-mono text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
              />
              {fenError && (
                <p className="text-xs font-bold text-[#FF4B4B]">{fenError}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                Load Famous Position Preset
              </span>
              <ScrollableDropdown
                options={FEN_PRESETS.map((preset) => ({
                  value: preset.fen,
                  label: preset.label,
                  sublabel: preset.fen.split(' ').slice(0, 2).join(' '),
                }))}
                value={
                  FEN_PRESETS.find((p) => p.fen === boardFen)?.fen ?? ''
                }
                placeholder="Choose a sample position..."
                onChange={(fen) => applyFenString(fen)}
                ariaLabel="Load FEN Preset"
                variant="compact"
              />
            </div>

            <div className="duo-card-inset p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                <span>Top Engine Lines</span>
                <span className="font-mono tabular-nums text-[#58CC02]">
                  {fenAnalyzing ? 'Calculating...' : `Depth ${fenEval?.depth ?? 14}`}
                </span>
              </div>
              <div className="space-y-1.5">
                {(fenEval?.lines ?? []).slice(0, 3).map((line) => (
                  <div
                    key={line.multipv}
                    className="flex items-center gap-2.5 text-xs font-mono py-1 border-t border-[#DCE2E8] dark:border-[#2A3F4B] first:border-t-0"
                  >
                    <span className="w-12 shrink-0 font-black tabular-nums text-[#1CB0F6]">
                      {formatEvalScore(line.cp, line.mate)}
                    </span>
                    <span className="text-[#1E293B] dark:text-[#E2E8F0] truncate">
                      {line.pvSan?.join(' ') || line.pvUci.slice(0, 5).join(' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setFenFlipped((v) => !v)}
                className="duo-btn duo-btn-slate px-4 py-2.5 rounded-xl text-xs font-display font-extrabold cursor-pointer"
              >
                Flip Board
              </button>
              <button
                type="button"
                onClick={() => onReviewPgn(`[FEN "${boardFen}"]\n[SetUp "1"]\n*`)}
                className="duo-btn duo-btn-emerald px-4 py-2.5 rounded-xl text-xs font-display font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open in Game Review</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTool === 'elo' && (
        <div className="max-w-2xl mx-auto duo-card p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-3 border-b-2 border-[#E8EDF2] dark:border-[#2A3F4B] pb-4">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F7FE] dark:bg-[#1CB0F6]/15 border-2 border-[#1CB0F6]/40 flex items-center justify-center text-[#1CB0F6]">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-display font-extrabold text-[#1E293B] dark:text-white">
                Elo Rating Calculator
              </h2>
              <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                Estimate rating changes and win expectancy before your next match
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                Your Rating
              </span>
              <input
                type="number"
                min={100}
                max={3200}
                value={eloPlayer}
                onChange={(e) => setEloPlayer(Math.max(100, Number(e.target.value) || 100))}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-base font-mono font-black tabular-nums text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                Opponent Rating
              </span>
              <input
                type="number"
                min={100}
                max={3200}
                value={eloOpponent}
                onChange={(e) => setEloOpponent(Math.max(100, Number(e.target.value) || 100))}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-base font-mono font-black tabular-nums text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                Match Outcome
              </span>
              <ScrollableDropdown
                options={[
                  { value: '1', label: 'Win (1.0)', badge: '+1 pt' },
                  { value: '0.5', label: 'Draw (0.5)', badge: '½ pt' },
                  { value: '0', label: 'Loss (0.0)', badge: '0 pt' },
                ]}
                value={String(eloOutcome)}
                onChange={(val) => setEloOutcome(Number(val) as 1 | 0.5 | 0)}
                ariaLabel="Match Outcome"
                variant="compact"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                K-Factor
              </span>
              <ScrollableDropdown
                options={[
                  { value: '40', label: 'K = 40', sublabel: 'Provisional / Juniors under 18' },
                  { value: '20', label: 'K = 20', sublabel: 'Standard Club / FIDE < 2400' },
                  { value: '10', label: 'K = 10', sublabel: 'Master / FIDE >= 2400' },
                ]}
                value={String(eloK)}
                onChange={(val) => setEloK(Number(val))}
                ariaLabel="K-Factor"
                variant="compact"
              />
            </div>
          </div>

          <div className="duo-card-inset grid grid-cols-3 gap-3 p-5 text-center">
            <div>
              <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">New Rating</div>
              <div className="text-2xl sm:text-3xl font-mono font-black tabular-nums text-[#1E293B] dark:text-white mt-1">
                {eloCalc.newRating}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">Change</div>
              <div
                className={`text-2xl sm:text-3xl font-mono font-black tabular-nums mt-1 ${
                  eloCalc.delta > 0
                    ? 'text-[#58CC02]'
                    : eloCalc.delta < 0
                      ? 'text-[#FF4B4B]'
                      : 'text-[#FFC800]'
                }`}
              >
                {eloCalc.delta >= 0 ? `+${eloCalc.delta}` : eloCalc.delta}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">Win Odds</div>
              <div className="text-2xl sm:text-3xl font-mono font-black tabular-nums text-[#FFC800] mt-1">
                {eloCalc.winExpectPct}%
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTool === 'play' && (
        <PlayEngineMode
          boardTheme={boardTheme}
          connectedUsername={connectedUsername}
          challengeRequest={challengeRequest}
          onAnalyzePlayedGame={(pgn) => onReviewPgn(pgn)}
        />
      )}

      {activeTool === 'radar' && (
        <LoosePieceRadarDrill boardTheme={boardTheme} onXpEarned={onXpEarned} />
      )}

      {activeTool === 'puzzles' && (
        <DailyPuzzleMode
          mode="vault"
          boardTheme={boardTheme}
          connectedUsername={connectedUsername}
          initialSolvedCount={puzzleProgress.solved}
          initialStreak={puzzleProgress.streak}
          initialSolvedIds={puzzleProgress.solvedIds}
          onXpEarned={onXpEarned}
          onProgressChange={onPuzzleProgressChange}
          onAnalyzePuzzlePgn={(pgn) => onReviewPgn(pgn)}
        />
      )}

      {activeTool === 'books' && <BookShelvesView boardTheme={boardTheme} />}

      {activeTool === 'profile' && (
        <ChessComHub
          connectedUsername={connectedUsername}
          boardTheme={boardTheme}
          onConnectUsername={onConnectUsername}
          onReviewChessComGame={(game) => {
            if (game.pgn) onReviewPgn(game.pgn, connectedUsername);
          }}
          onStudyPgn={(pgn) => onReviewPgn(pgn)}
          onChallengePlayer={onChallengePlayer}
        />
      )}

      {activeTool === 'personality' && (
        <ChessPersonalityView
          connectedUsername={connectedUsername}
          onConnectUsername={onConnectUsername}
        />
      )}
    </div>
  );
};
