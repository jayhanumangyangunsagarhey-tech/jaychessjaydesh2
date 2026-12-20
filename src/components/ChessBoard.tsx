import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { Crown } from 'lucide-react';
import { BoardThemeId, MoveClassification, PieceThemeId } from '../types/chess';
import { useBoardPreferences } from '../context/BoardPreferencesContext';
import { ChessPiece } from './ChessPiece';
import { ClassificationBadge } from './ClassificationBadge';
import { scheduleCenterActiveBoard } from '../lib/centerActiveBoard';

const RANCH_BACKDROP_SRC = '/boards/ranch-backdrop.webp';

export const BOARD_THEMES: Record<
  BoardThemeId,
  { name: string; light: string; dark: string; highlight: string; lightCoord: string; darkCoord: string }
> = {
  ranch: {
    name: 'Ranch Stone',
    light: '#E6DDCB',
    dark: '#766651',
    highlight: 'rgba(255, 224, 112, 0.24)',
    lightCoord: '#1B4FA0',
    darkCoord: '#1B4FA0',
  },
  tournament: {
    name: 'Club Green',
    light: '#F0F2E6',
    dark: '#6F9E51',
    highlight: 'rgba(246, 214, 70, 0.56)',
    lightCoord: '#57823D',
    darkCoord: '#F0F2E6',
  },
  walnut: {
    name: 'Classic Walnut',
    light: '#F0D9B5',
    dark: '#B58863',
    highlight: 'rgba(255, 224, 96, 0.52)',
    lightCoord: '#9D6F4B',
    darkCoord: '#F0D9B5',
  },
  slate: {
    name: 'Ocean Slate',
    light: '#E8EFF5',
    dark: '#6B8BA4',
    highlight: 'rgba(255, 215, 70, 0.5)',
    lightCoord: '#527087',
    darkCoord: '#E8EFF5',
  },
  emerald: {
    name: 'Pine & Cream',
    light: '#E6F2EC',
    dark: '#468B73',
    highlight: 'rgba(255, 220, 80, 0.5)',
    lightCoord: '#346F5A',
    darkCoord: '#E6F2EC',
  },
  mahogany: {
    name: 'Mahogany',
    light: '#EEDCC2',
    dark: '#9E5A3C',
    highlight: 'rgba(255, 214, 80, 0.5)',
    lightCoord: '#80452C',
    darkCoord: '#EEDCC2',
  },
  midnight: {
    name: 'Midnight Dusk',
    light: '#CFD8E3',
    dark: '#4E6278',
    highlight: 'rgba(96, 165, 250, 0.45)',
    lightCoord: '#3B4D61',
    darkCoord: '#CFD8E3',
  },
};

export interface BoardArrow {
  from: Square;
  to: Square;
  color: string;
  opacity?: number;
}

interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  theme?: BoardThemeId;
  pieceTheme?: PieceThemeId;
  showLegalMoves?: boolean;
  interactive?: boolean;
  allowedColor?: 'w' | 'b' | 'both';
  lastMove?: { from: Square; to: Square } | null;
  classificationBadge?: { square: Square; classification: MoveClassification } | null;
  arrows?: BoardArrow[];
  onMove?: (move: { from: Square; to: Square; promotion?: PieceSymbol }) => boolean | void;
  hintSquare?: Square | null;
  replayNonce?: number;
  burstSquare?: Square | null;
  inspectMode?: boolean;
  squareHighlights?: Partial<Record<Square, 'found' | 'missed' | 'wrong'>>;
  onSquareInspect?: (sq: Square) => void;
  autoCenterOnMount?: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const RANCH_DUST_PARTICLES: Array<{ dx: number; dy: number; size: number; delay: number }> = [
  { dx: -22, dy: -16, size: 7, delay: 0 },
  { dx: 24, dy: -18, size: 6, delay: 20 },
  { dx: -28, dy: 8, size: 8, delay: 10 },
  { dx: 28, dy: 10, size: 7, delay: 30 },
  { dx: -12, dy: 22, size: 6, delay: 40 },
  { dx: 14, dy: 24, size: 5, delay: 15 },
];

const RanchPaddockRail: React.FC<{ variant: 'white' | 'dark' | 'red' }> = ({ variant }) => {
  const railColor =
    variant === 'white'
      ? '#F7F5EE'
      : variant === 'dark'
        ? '#5A3A22'
        : '#DC342A';
  const railEdge =
    variant === 'white'
      ? '#B9B4A6'
      : variant === 'dark'
        ? '#311E10'
        : '#7E1510';
  const postTop =
    variant === 'white'
      ? '#FFFFFF'
      : variant === 'dark'
        ? '#7B5030'
        : '#FF6B61';

  return (
    <div
      className="animate-ranch-rail-pop absolute inset-[1px] pointer-events-none z-20"
      aria-hidden="true"
    >
      {/* Top / Bottom / Left / Right horizontal paddock rails */}
      <span
        className="absolute top-[6%] left-[8%] right-[8%] h-[7%] rounded-full"
        style={{ backgroundColor: railColor, boxShadow: `0 2px 0 ${railEdge}, 0 2px 3px rgba(0,0,0,0.32)` }}
      />
      <span
        className="absolute bottom-[6%] left-[8%] right-[8%] h-[7%] rounded-full"
        style={{ backgroundColor: railColor, boxShadow: `0 2px 0 ${railEdge}, 0 2px 3px rgba(0,0,0,0.32)` }}
      />
      <span
        className="absolute left-[6%] top-[8%] bottom-[8%] w-[7%] rounded-full"
        style={{ backgroundColor: railColor, boxShadow: `1.5px 0 0 ${railEdge}, 0 2px 3px rgba(0,0,0,0.32)` }}
      />
      <span
        className="absolute right-[6%] top-[8%] bottom-[8%] w-[7%] rounded-full"
        style={{ backgroundColor: railColor, boxShadow: `1.5px 0 0 ${railEdge}, 0 2px 3px rgba(0,0,0,0.32)` }}
      />
      {/* Four chunky corner fence posts */}
      {[
        'top-[1%] left-[1%]',
        'top-[1%] right-[1%]',
        'bottom-[1%] left-[1%]',
        'bottom-[1%] right-[1%]',
      ].map((pos) => (
        <span
          key={pos}
          className={`absolute ${pos} w-[13%] h-[13%] rounded-[3px]`}
          style={{
            background: `linear-gradient(145deg, ${postTop} 0%, ${railColor} 70%)`,
            boxShadow: `0 2px 0 ${railEdge}, 0 2px 3px rgba(0,0,0,0.38)`,
          }}
        />
      ))}
    </div>
  );
};

const CONFETTI_PARTICLES: Array<{ tx: number; ty: number; rot: number; color: string; shape: 'star' | 'rect' }> = [
  { tx: -42, ty: -44, rot: -140, color: '#1CB0F6', shape: 'star' },
  { tx: 40, ty: -46, rot: 160, color: '#58CC02', shape: 'rect' },
  { tx: -52, ty: -10, rot: -95, color: '#FFC800', shape: 'star' },
  { tx: 54, ty: -14, rot: 110, color: '#FF4B4B', shape: 'rect' },
  { tx: -22, ty: -56, rot: -190, color: '#FFC800', shape: 'rect' },
  { tx: 22, ty: -56, rot: 210, color: '#1CB0F6', shape: 'star' },
  { tx: -34, ty: 32, rot: -120, color: '#58CC02', shape: 'rect' },
  { tx: 36, ty: 30, rot: 145, color: '#FFC800', shape: 'star' },
  { tx: 0, ty: -62, rot: 90, color: '#26C2A3', shape: 'star' },
  { tx: 0, ty: 44, rot: -75, color: '#1CB0F6', shape: 'rect' },
];

function squareToCoords(sq: Square, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function squareGridPos(sq: Square, flipped: boolean): { col: number; row: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  return {
    col: flipped ? 7 - fileIdx : fileIdx,
    row: flipped ? 7 - rankIdx : rankIdx,
  };
}

function getRightClickColor(e: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }): string {
  if (e.shiftKey) return 'rgba(239, 68, 68, 0.78)';
  if (e.altKey) return 'rgba(59, 130, 246, 0.78)';
  if (e.ctrlKey || e.metaKey) return 'rgba(245, 158, 11, 0.8)';
  return 'rgba(34, 197, 94, 0.78)';
}

function isKnightMove(from: Square, to: Square): boolean {
  const df = Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0]));
  const dr = Math.abs(RANKS.indexOf(from[1]) - RANKS.indexOf(to[1]));
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
}

interface DragGhostState {
  from: Square;
  piece: { type: PieceSymbol; color: Color };
  initialX: number;
  initialY: number;
  isTouch: boolean;
  squareSize: number;
}

export const ChessBoard: React.FC<ChessBoardProps> = React.memo(({
  fen,
  flipped = false,
  theme,
  pieceTheme,
  showLegalMoves,
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  classificationBadge = null,
  arrows = [],
  onMove,
  hintSquare = null,
  replayNonce = 0,
  burstSquare = null,
  inspectMode = false,
  squareHighlights,
  onSquareInspect,
  autoCenterOnMount = false,
}) => {
  const prefs = useBoardPreferences();
  const activeBoardTheme = theme ?? prefs.boardTheme;
  const activePieceTheme = pieceTheme ?? prefs.pieceTheme;
  const legalHighlightsEnabled = showLegalMoves ?? prefs.showLegalMoves;

  const boardRootRef = useRef<HTMLDivElement | null>(null);
  const didAutoCenterRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    if (!interactive && !autoCenterOnMount) return;
    if (didAutoCenterRef.current) return;
    didAutoCenterRef.current = true;
    scheduleCenterActiveBoard({ target: boardRootRef.current });
  }, [interactive, autoCenterOnMount]);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragState, setDragState] = useState<DragGhostState | null>(null);
  const [hoverSquare, setHoverSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: 'w' | 'b';
  } | null>(null);

  // User right-click calculation annotations (arrows + square highlights)
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<Partial<Record<Square, string>>>({});
  const [previewArrow, setPreviewArrow] = useState<BoardArrow | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const hoverSquareRef = useRef<Square | null>(null);
  const pointerSessionRef = useRef<{
    pointerId: number;
    from: Square;
    startX: number;
    startY: number;
    isTouch: boolean;
    dragging: boolean;
    canDrag: boolean;
    wasAlreadySelected: boolean;
    piece: { type: PieceSymbol; color: Color } | null;
    squareSize: number;
  } | null>(null);

  const rightSessionRef = useRef<{
    pointerId: number;
    from: Square;
    color: string;
  } | null>(null);

  const palette = BOARD_THEMES[activeBoardTheme] ?? BOARD_THEMES.tournament;

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  // Clear temporary selection/drag/user drawings when position changes
  useEffect(() => {
    setSelectedSquare(null);
    setDragState(null);
    setHoverSquare(null);
    hoverSquareRef.current = null;
    setUserArrows([]);
    setUserHighlights({});
    setPreviewArrow(null);
    pointerSessionRef.current = null;
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
  }, [fen]);

  // Escape key clears calculation arrows & selection
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSquare(null);
        setUserArrows([]);
        setUserHighlights({});
        setPreviewArrow(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeSourceSquare = dragState?.from || selectedSquare;

  const legalMovesFromSelected = useMemo(() => {
    if (!activeSourceSquare || !interactive || inspectMode) return new Map<Square, boolean>();
    const moves = chess.moves({ square: activeSourceSquare, verbose: true });
    const map = new Map<Square, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, activeSourceSquare, interactive, inspectMode]);

  const inCheckSquare = useMemo(() => {
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    const kingSquares = chess.findPiece({ type: 'k', color: turn });
    return kingSquares[0] ?? null;
  }, [chess]);

  const isCheckmate = chess.isCheckmate();

  const winningKingSquare = useMemo(() => {
    if (!isCheckmate) return null;
    const winningColor = chess.turn() === 'w' ? 'b' : 'w';
    const kingSquares = chess.findPiece({ type: 'k', color: winningColor });
    return kingSquares[0] ?? null;
  }, [chess, isCheckmate]);

  const [checkmateShaking, setCheckmateShaking] = useState(false);

  useEffect(() => {
    if (!isCheckmate) {
      setCheckmateShaking(false);
      return;
    }
    setCheckmateShaking(false);
    const raf = window.requestAnimationFrame(() => setCheckmateShaking(true));
    const timer = window.setTimeout(() => setCheckmateShaking(false), 450);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [isCheckmate, fen, replayNonce]);

  const isRanch = activeBoardTheme === 'ranch';

  const glideVector = useMemo(() => {
    if (!lastMove) return { dx: '0%', dy: '0%', tilt: '0deg' };
    const fromPos = squareGridPos(lastMove.from, flipped);
    const toPos = squareGridPos(lastMove.to, flipped);
    const stepPct = isRanch ? 108 / 0.92 : 100 / 0.86;
    const dxCol = fromPos.col - toPos.col;
    const tilt = dxCol === 0 ? '0deg' : dxCol > 0 ? '-6deg' : '6deg';
    return {
      dx: `${dxCol * stepPct}%`,
      dy: `${(fromPos.row - toPos.row) * stepPct}%`,
      tilt,
    };
  }, [lastMove, flipped, isRanch]);

  const activeBurstSquare: Square | null =
    burstSquare ||
    (classificationBadge &&
    (classificationBadge.classification === 'brilliant' ||
      classificationBadge.classification === 'great')
      ? classificationBadge.square
      : null);

  const canSelectSquare = useCallback(
    (sq: Square): boolean => {
      if (!interactive || inspectMode) return false;
      const piece = chess.get(sq);
      if (!piece) return false;
      if (piece.color !== chess.turn()) return false;
      if (allowedColor !== 'both' && piece.color !== allowedColor) return false;
      return true;
    },
    [interactive, inspectMode, chess, allowedColor]
  );

  const attemptMove = useCallback(
    (from: Square, to: Square): boolean => {
      if (!interactive || inspectMode || !onMove) return false;
      const moves = chess.moves({ square: from, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      const needsPromotion = matching.some((m) => m.isPromotion());
      if (needsPromotion) {
        const piece = chess.get(from);
        setPendingPromotion({ from, to, color: piece?.color || chess.turn() });
        setSelectedSquare(null);
        return true;
      }

      onMove({ from, to });
      setSelectedSquare(null);
      return true;
    },
    [interactive, inspectMode, onMove, chess]
  );

  const getSquareFromPoint = useCallback(
    (clientX: number, clientY: number): { sq: Square | null; squareSize: number } => {
      const el = gridRef.current;
      if (!el) return { sq: null, squareSize: 48 };
      const rect = el.getBoundingClientRect();
      const squareSize = rect.width / 8;
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return { sq: null, squareSize };
      }
      const col = Math.min(7, Math.max(0, Math.floor((clientX - rect.left) / squareSize)));
      const row = Math.min(7, Math.max(0, Math.floor((clientY - rect.top) / (rect.height / 8))));
      const file = flipped ? FILES[7 - col] : FILES[col];
      const rank = flipped ? RANKS[7 - row] : RANKS[row];
      return { sq: `${file}${rank}` as Square, squareSize };
    },
    [flipped]
  );

  const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const { sq, squareSize } = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    // Right-click (button 2): start calculation highlight or arrow
    if (e.button === 2) {
      e.preventDefault();
      rightSessionRef.current = {
        pointerId: e.pointerId,
        from: sq,
        color: getRightClickColor(e),
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failures
      }
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Clear user calculation annotations on left click/tap
    if (userArrows.length > 0) setUserArrows([]);
    if (Object.keys(userHighlights).length > 0) setUserHighlights({});

    if (inspectMode) {
      pointerSessionRef.current = {
        pointerId: e.pointerId,
        from: sq,
        startX: e.clientX,
        startY: e.clientY,
        isTouch: e.pointerType === 'touch',
        dragging: false,
        canDrag: false,
        wasAlreadySelected: false,
        piece: null,
        squareSize,
      };
      return;
    }

    if (!interactive) return;

    const piece = chess.get(sq) ?? null;
    const canDrag = canSelectSquare(sq);
    const wasAlreadySelected = selectedSquare === sq;

    // Immediately show selection & legal dots on touch/press of a movable piece
    // unless tapping a legal destination square for an already-selected piece
    if (canDrag && !(selectedSquare && legalMovesFromSelected.has(sq))) {
      setSelectedSquare(sq);
    }

    pointerSessionRef.current = {
      pointerId: e.pointerId,
      from: sq,
      startX: e.clientX,
      startY: e.clientY,
      isTouch: e.pointerType === 'touch',
      dragging: false,
      canDrag,
      wasAlreadySelected,
      piece: canDrag && piece ? { type: piece.type, color: piece.color } : null,
      squareSize,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures
    }
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightSessionRef.current && rightSessionRef.current.pointerId === e.pointerId) {
      const { sq } = getSquareFromPoint(e.clientX, e.clientY);
      const rs = rightSessionRef.current;
      if (sq && sq !== rs.from) {
        setPreviewArrow({ from: rs.from, to: sq, color: rs.color, opacity: 0.72 });
      } else {
        setPreviewArrow(null);
      }
      return;
    }

    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    if (!session.canDrag || !session.piece) return;

    const dist = Math.hypot(e.clientX - session.startX, e.clientY - session.startY);
    if (!session.dragging && dist > 6) {
      session.dragging = true;
      setDragState({
        from: session.from,
        piece: session.piece,
        initialX: e.clientX,
        initialY: e.clientY,
        isTouch: session.isTouch,
        squareSize: session.squareSize,
      });
    }

    if (session.dragging) {
      const { sq } = getSquareFromPoint(e.clientX, e.clientY);
      if (hoverSquareRef.current !== sq) {
        hoverSquareRef.current = sq;
        setHoverSquare(sq);
      }

      const cx = e.clientX;
      const cy = e.clientY;
      const touchOffset = session.isTouch ? -26 : 0;
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
      }
      dragRafRef.current = requestAnimationFrame(() => {
        const ghost = dragGhostRef.current;
        if (ghost) {
          ghost.style.transform = `translate3d(${cx}px, ${cy + touchOffset}px, 0) translate(-50%, -50%)`;
        }
      });
    }
  };

  const handleGridPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightSessionRef.current && rightSessionRef.current.pointerId === e.pointerId) {
      const rs = rightSessionRef.current;
      rightSessionRef.current = null;
      setPreviewArrow(null);

      const { sq } = getSquareFromPoint(e.clientX, e.clientY);
      if (!sq || sq === rs.from) {
        setUserHighlights((prev) => {
          const next = { ...prev };
          if (next[rs.from] === rs.color) {
            delete next[rs.from];
          } else {
            next[rs.from] = rs.color;
          }
          return next;
        });
      } else {
        setUserArrows((prev) => {
          const existsIdx = prev.findIndex(
            (a) => a.from === rs.from && a.to === sq && a.color === rs.color
          );
          if (existsIdx >= 0) {
            return prev.filter((_, idx) => idx !== existsIdx);
          }
          return [...prev, { from: rs.from, to: sq, color: rs.color, opacity: 0.88 }];
        });
      }
      return;
    }

    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    pointerSessionRef.current = null;

    const { sq } = getSquareFromPoint(e.clientX, e.clientY);

    if (inspectMode) {
      if (interactive && sq && sq === session.from) {
        onSquareInspect?.(sq);
      }
      return;
    }

    if (session.dragging) {
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      hoverSquareRef.current = null;
      setDragState(null);
      setHoverSquare(null);
      if (sq && sq !== session.from) {
        attemptMove(session.from, sq);
      }
      return;
    }

    // Tap / Click handling
    if (!interactive || !sq) return;

    if (selectedSquare && selectedSquare !== sq && legalMovesFromSelected.has(sq)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    if (session.wasAlreadySelected && sq === session.from) {
      setSelectedSquare(null);
      return;
    }

    if (canSelectSquare(sq)) {
      setSelectedSquare(sq);
    } else if (!legalMovesFromSelected.has(sq)) {
      setSelectedSquare(null);
    }
  };

  const handleGridPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightSessionRef.current?.pointerId === e.pointerId) {
      rightSessionRef.current = null;
      setPreviewArrow(null);
    }
    if (pointerSessionRef.current?.pointerId === e.pointerId) {
      pointerSessionRef.current = null;
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      hoverSquareRef.current = null;
      setDragState(null);
      setHoverSquare(null);
    }
  };

  const combinedArrows = useMemo(() => {
    const list = [...arrows, ...userArrows];
    if (previewArrow) list.push(previewArrow);
    return list;
  }, [arrows, userArrows, previewArrow]);

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;

  return (
    <div
      ref={boardRootRef}
      data-chessboard-root="true"
      data-chessboard-interactive={interactive ? 'true' : 'false'}
      data-chessboard-primary={interactive || autoCenterOnMount ? 'true' : 'false'}
      className={
        isRanch
          ? `ranch-board-outer relative select-none w-full rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_20px_42px_-14px_rgba(68,46,18,0.45)] ring-2 ring-[#C7AE83]/70 box-border ${
              checkmateShaking ? 'animate-checkmate-shake' : ''
            }`
          : `chess-board relative select-none w-full rounded-[16px] sm:rounded-[20px] p-2 sm:p-3 bg-gradient-to-b from-[#312E2A] to-[#22201D] dark:from-[#262320] dark:to-[#171513] border border-[#47433D] border-b-[6px] border-b-[#151311] shadow-[0_24px_50px_-14px_rgba(16,14,12,0.58),inset_0_1px_0_rgba(255,255,255,0.14)] box-border ${
              checkmateShaking ? 'animate-checkmate-shake' : ''
            }`
      }
      style={
        isRanch
          ? {
              background: 'linear-gradient(155deg, #e5c384 0%, #d4a660 55%, #b68443 100%)',
            }
          : undefined
      }
    >
      {/* Sunlit Farmyard Diorama Backdrop (with warm sandy gradient fallback above) */}
      {isRanch && (
        <>
          <img
            src={RANCH_BACKDROP_SRC}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
          {/* Subtle animated dappled canopy sunlight drift */}
          <div
            aria-hidden="true"
            className="animate-ranch-canopy absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at 16% 18%, rgba(39,58,22,0.55) 0%, transparent 42%), radial-gradient(ellipse at 84% 78%, rgba(255,244,196,0.45) 0%, transparent 46%)',
            }}
          />
        </>
      )}

      <div
        className={
          isRanch
            ? 'relative z-10 w-full aspect-square p-[5.5%] sm:p-[6%] flex items-center justify-center'
            : 'relative w-full'
        }
      >
        <div
          className={
            isRanch
              ? 'relative w-full h-full grid grid-cols-[clamp(18px,5.2%,30px)_1fr] grid-rows-[1fr_clamp(18px,5.2%,30px)] gap-[1.5%]'
              : 'relative w-full'
          }
        >
          {/* Left royal-blue rank arrow badges (Ranch theme) */}
          {isRanch && (
            <div className="grid grid-rows-8 gap-[3px] sm:gap-[4px] py-[1px]" aria-hidden="true">
              {displayRanks.map((rank) => (
                <div key={`rank-${rank}`} className="flex items-center justify-end pr-[1px]">
                  <span className="ranch-coord-rank w-full h-[76%] flex items-center justify-center pr-[18%] text-white font-display font-extrabold text-[clamp(9px,1.9vw,13px)] leading-none tabular-nums">
                    {rank}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div
            ref={gridRef}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={handleGridPointerDown}
            onPointerMove={handleGridPointerMove}
            onPointerUp={handleGridPointerUp}
            onPointerCancel={handleGridPointerCancel}
            style={{ touchAction: interactive ? 'none' : 'auto' }}
            className={
              isRanch
                ? 'relative w-full h-full aspect-square overflow-visible'
                : 'relative w-full aspect-square rounded-[6px] sm:rounded-[8px] overflow-hidden ring-2 ring-[#161412]/85 shadow-[inset_0_2px_6px_rgba(0,0,0,0.35)]'
            }
          >
            <div
              className={
                isRanch
                  ? 'grid grid-cols-8 grid-rows-8 w-full h-full gap-[3px] sm:gap-[4px]'
                  : 'grid grid-cols-8 grid-rows-8 w-full h-full'
              }
            >
              {displayRanks.map((rank, rowIdx) =>
                displayFiles.map((file, colIdx) => {
                  const sq = `${file}${rank}` as Square;
                  const fileIdx = FILES.indexOf(file);
                  const rankIdx = RANKS.indexOf(rank);
                  const isLight = (fileIdx + rankIdx) % 2 === 0;
                  const bgColor = isLight ? palette.light : palette.dark;
                  const coordColor = isLight ? palette.lightCoord : palette.darkCoord;

                  const piece = chess.get(sq);
                  const isBeingDragged = dragState?.from === sq;
                  const isSelected = !inspectMode && selectedSquare === sq;
                  const isLastMove = lastMove && (lastMove.from === sq || lastMove.to === sq);
                  const isLandedSquare = lastMove?.to === sq;
                  const isLegalTarget = legalHighlightsEnabled && legalMovesFromSelected.has(sq);
                  const isCaptureTarget = legalHighlightsEnabled && legalMovesFromSelected.get(sq) === true;
                  const isDragHoverTarget =
                    Boolean(dragState) && hoverSquare === sq && legalMovesFromSelected.has(sq);
                  const isKingInCheck = inCheckSquare === sq;
                  const isWinningKing = winningKingSquare === sq;
                  const isHint = hintSquare === sq;
                  const inspectState = squareHighlights?.[sq];
                  const userSqHighlight = userHighlights[sq];
                  const isBurstSquare = activeBurstSquare === sq;

                  const showBadge =
                    classificationBadge && classificationBadge.square === sq
                      ? classificationBadge.classification
                      : null;

                  const tileClass = isRanch
                    ? `${isLight ? 'ranch-tile-light' : 'ranch-tile-dark'} ${
                        interactive ? 'ranch-tile-interactive' : ''
                      } ${isLandedSquare ? 'animate-ranch-tile-thump' : ''}`
                    : '';

                  return (
                    <div
                      key={isRanch && isLandedSquare ? `sq-land-${sq}-${lastMove.from}-${replayNonce}` : sq}
                      data-square={sq}
                      className={`relative min-w-0 min-h-0 flex items-center justify-center cursor-pointer ${
                        isRanch ? `overflow-visible ${tileClass}` : 'overflow-hidden'
                      }`}
                      style={isRanch ? undefined : { backgroundColor: bgColor }}
                    >
                      {!isRanch && (isLastMove || isSelected) && (
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            backgroundColor: isSelected ? 'rgba(247, 236, 108, 0.72)' : palette.highlight,
                          }}
                        />
                      )}

                      {isRanch && isSelected && <RanchPaddockRail variant="white" />}
                      {isRanch && !isSelected && isLastMove && (
                        <RanchPaddockRail
                          key={`rail-${sq}-${lastMove.from}-${lastMove.to}-${replayNonce}`}
                          variant="dark"
                        />
                      )}
                      {isRanch && isKingInCheck && <RanchPaddockRail variant="red" />}

                      {userSqHighlight && (
                        <div
                          className="absolute inset-0 pointer-events-none z-5 rounded-[inherit]"
                          style={{ backgroundColor: userSqHighlight }}
                        />
                      )}

                      {isDragHoverTarget && (
                        <div className="absolute inset-0 pointer-events-none z-15 rounded-[inherit] ring-4 ring-inset ring-white/80 bg-white/15" />
                      )}

                      {isLandedSquare && !isRanch && (
                        <div
                          key={`ripple-${sq}-${lastMove.from}-${replayNonce}`}
                          className="animate-square-ripple absolute inset-1 rounded-lg border-[3px] border-[#FFC800]/75 pointer-events-none z-5"
                        />
                      )}

                      {isLandedSquare && isRanch && (
                        <div
                          key={`dust-${sq}-${lastMove.from}-${lastMove.to}-${replayNonce}`}
                          className="absolute inset-0 pointer-events-none z-15 overflow-visible"
                          aria-hidden="true"
                        >
                          <div className="animate-ranch-dust-ring absolute inset-[6%] rounded-full border-[3px] border-[#F8E7BF]/85" />
                          {RANCH_DUST_PARTICLES.map((d, idx) => (
                            <span
                              key={idx}
                              className="animate-ranch-dust absolute left-1/2 top-[72%] rounded-full bg-[#F5E1B8]"
                              style={
                                {
                                  width: `${d.size}px`,
                                  height: `${d.size}px`,
                                  '--dx': `${d.dx}px`,
                                  '--dy': `${d.dy}px`,
                                  animationDelay: `${d.delay}ms`,
                                } as React.CSSProperties
                              }
                            />
                          ))}
                        </div>
                      )}

                      {isHint && (
                        <div className="animate-pulse absolute inset-0 pointer-events-none rounded-[inherit] ring-4 ring-inset ring-[#1CB0F6] z-20" />
                      )}

                      {inspectState === 'found' && (
                        <div className="animate-badge-pop absolute inset-0.5 rounded-lg ring-4 ring-inset ring-[#58CC02] bg-[#58CC02]/25 pointer-events-none z-20" />
                      )}
                      {inspectState === 'missed' && (
                        <div className="animate-badge-pop absolute inset-0.5 rounded-lg ring-4 ring-inset ring-[#FFC800] bg-[#FFC800]/28 pointer-events-none z-20" />
                      )}
                      {inspectState === 'wrong' && (
                        <div className="absolute inset-0.5 rounded-lg ring-4 ring-inset ring-[#FF4B4B] bg-[#FF4B4B]/30 pointer-events-none z-20" />
                      )}

                      {isKingInCheck && (
                        <div
                          className="absolute inset-0 pointer-events-none rounded-[inherit]"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(255,75,75,0.82) 0%, rgba(255,75,75,0.28) 58%, transparent 78%)',
                          }}
                        />
                      )}

                      {isWinningKing && (
                        <div
                          className="absolute inset-0 pointer-events-none rounded-[inherit]"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(255,200,0,0.68) 0%, rgba(255,200,0,0.22) 60%, transparent 78%)',
                          }}
                        />
                      )}

                      {!isRanch && colIdx === 0 && (
                        <span
                          className="absolute top-[2px] left-[3px] text-[10px] sm:text-[12px] font-extrabold leading-none pointer-events-none select-none font-sans tracking-tight"
                          style={{ color: coordColor }}
                        >
                          {rank}
                        </span>
                      )}

                      {!isRanch && rowIdx === 7 && (
                        <span
                          className="absolute bottom-[2px] right-[3px] text-[10px] sm:text-[12px] font-extrabold leading-none pointer-events-none select-none font-sans tracking-tight"
                          style={{ color: coordColor }}
                        >
                          {file}
                        </span>
                      )}

                      {piece && (
                        <div
                          key={isLandedSquare ? `land-${sq}-${lastMove.from}-${lastMove.to}-${replayNonce}` : sq}
                          style={
                            isLandedSquare
                              ? ({
                                  '--glide-dx': glideVector.dx,
                                  '--glide-dy': glideVector.dy,
                                  '--hop-tilt': glideVector.tilt,
                                } as React.CSSProperties)
                              : undefined
                          }
                          className={`relative z-25 pointer-events-none ${
                            isRanch ? 'w-[92%] h-[96%] -mt-[8%]' : 'w-[86%] h-[86%]'
                          } ${
                            isBeingDragged
                              ? 'opacity-0'
                              : isLandedSquare
                                ? isRanch
                                  ? 'animate-ranch-hop'
                                  : 'animate-piece-glide'
                                : ''
                          }`}
                        >
                          <ChessPiece type={piece.type} color={piece.color} theme={activePieceTheme} />
                        </div>
                      )}

                      {isBurstSquare && (
                        <div
                          key={`confetti-${sq}-${replayNonce}-${classificationBadge?.classification ?? 'burst'}`}
                          className="absolute inset-0 pointer-events-none z-40 overflow-visible"
                        >
                          {CONFETTI_PARTICLES.map((p, idx) => (
                            <span
                              key={idx}
                              className="animate-confetti-burst absolute left-1/2 top-1/2 block"
                              style={
                                {
                                  '--tx': `${p.tx}px`,
                                  '--ty': `${p.ty}px`,
                                  '--rot': `${p.rot}deg`,
                                  animationDelay: `${idx * 18}ms`,
                                } as React.CSSProperties
                              }
                            >
                              {p.shape === 'star' ? (
                                <svg width="11" height="11" viewBox="0 0 12 12">
                                  <path
                                    d="M6 0L7.7 4.1L12 4.6L8.8 7.5L9.7 12L6 9.8L2.3 12L3.2 7.5L0 4.6L4.3 4.1Z"
                                    fill={p.color}
                                  />
                                </svg>
                              ) : (
                                <span
                                  className="block w-2 h-2 rounded-[2px]"
                                  style={{ backgroundColor: p.color }}
                                />
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {isLegalTarget && !isCaptureTarget && (
                        <div
                          className={
                            isRanch
                              ? 'absolute z-30 w-[30%] h-[30%] rounded-full bg-[#FFFDF5]/85 ring-2 ring-[#1B4FA0]/65 shadow-sm pointer-events-none transition-transform duration-150'
                              : 'absolute z-20 w-[28%] h-[28%] rounded-full bg-black/22 pointer-events-none transition-transform duration-150'
                          }
                        />
                      )}
                      {isLegalTarget && isCaptureTarget && (
                        <div
                          className={
                            isRanch
                              ? 'absolute z-30 inset-[5%] rounded-full border-[4px] border-[#DC342A]/85 shadow-sm pointer-events-none transition-transform duration-150'
                              : 'absolute z-20 inset-[6%] rounded-full border-[5px] border-black/25 pointer-events-none transition-transform duration-150'
                          }
                        />
                      )}

                      {showBadge && (
                        <div
                          key={`badge-${sq}-${showBadge}-${replayNonce}`}
                          className="animate-badge-pop absolute top-0.5 right-0.5 z-35 pointer-events-none"
                        >
                          <ClassificationBadge
                            classification={showBadge}
                            size="sm"
                            className="rounded-full ring-2 ring-white shadow-md"
                          />
                        </div>
                      )}

                      {isWinningKing && (
                        <div
                          className={`animate-badge-pop absolute ${
                            showBadge ? 'bottom-0.5 right-0.5' : 'top-0.5 right-0.5'
                          } z-35 pointer-events-none w-[36%] h-[36%] min-w-[20px] min-h-[20px] max-w-[30px] max-h-[30px] rounded-full bg-[#FFC800] border-2 border-white shadow-md flex items-center justify-center`}
                          title="Checkmate Winner"
                        >
                          <Crown className="w-[65%] h-[65%] text-[#7A4B00] fill-[#FFF3B0]" />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

        {combinedArrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="animate-arrow-fade absolute inset-0 w-full h-full pointer-events-none z-20"
          >
            <defs>
              {combinedArrows.map((arrow, idx) => (
                <marker
                  key={`marker-${idx}`}
                  id={`arrowhead-${idx}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.3"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 3.6 2, 0 4" fill={arrow.color} />
                </marker>
              ))}
            </defs>
            {combinedArrows.map((arrow, idx) => {
              const p1 = squareToCoords(arrow.from, flipped);
              const p2 = squareToCoords(arrow.to, flipped);

              if (isKnightMove(arrow.from, arrow.to)) {
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const elbow =
                  Math.abs(dx) > Math.abs(dy) ? { x: p2.x, y: p1.y } : { x: p1.x, y: p2.y };
                const sdx = elbow.x - p1.x;
                const sdy = elbow.y - p1.y;
                const slen = Math.hypot(sdx, sdy) || 1;
                const startX = p1.x + (sdx / slen) * 16;
                const startY = p1.y + (sdy / slen) * 16;
                const edx = p2.x - elbow.x;
                const edy = p2.y - elbow.y;
                const elen = Math.hypot(edx, edy) || 1;
                const endX = p2.x - (edx / elen) * 18;
                const endY = p2.y - (edy / elen) * 18;

                return (
                  <polyline
                    key={`${arrow.from}-${arrow.to}-${idx}`}
                    points={`${startX},${startY} ${elbow.x},${elbow.y} ${endX},${endY}`}
                    fill="none"
                    stroke={arrow.color}
                    strokeWidth="15"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={arrow.opacity ?? 0.88}
                    markerEnd={`url(#arrowhead-${idx})`}
                  />
                );
              }

              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const len = Math.hypot(dx, dy) || 1;
              const startX = p1.x + (dx / len) * 18;
              const startY = p1.y + (dy / len) * 18;
              const endX = p2.x - (dx / len) * 20;
              const endY = p2.y - (dy / len) * 20;

              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={startX}
                  y1={startY}
                  x2={endX}
                  y2={endY}
                  stroke={arrow.color}
                  strokeWidth="15"
                  strokeLinecap="round"
                  opacity={arrow.opacity ?? 0.88}
                  markerEnd={`url(#arrowhead-${idx})`}
                />
              );
            })}
          </svg>
        )}

        {pendingPromotion && (
          <div
            className="absolute inset-0 z-40 bg-black/45 flex items-center justify-center"
            onClick={() => setPendingPromotion(null)}
          >
            <div
              className="bg-white dark:bg-[#1B2B34] border border-[#DCE2E8] dark:border-[#2B3E4A] rounded-2xl p-3 flex items-center gap-2 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    onMove?.({
                      from: pendingPromotion.from,
                      to: pendingPromotion.to,
                      promotion: promo,
                    });
                    setPendingPromotion(null);
                  }}
                  className="w-14 h-14 p-1.5 rounded-xl bg-[#F7F8FA] dark:bg-[#131F24] hover:bg-[#EEFAD9] dark:hover:bg-[#58CC02]/20 border border-[#DCE2E8] dark:border-[#2B3E4A] active:scale-95 transition-all cursor-pointer"
                  aria-label={`Promote to ${promo.toUpperCase()}`}
                >
                  <ChessPiece type={promo} color={pendingPromotion.color} theme={activePieceTheme} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

          {/* Bottom royal-blue file arrow badges (Ranch theme) */}
          {isRanch && (
            <>
              <div aria-hidden="true" />
              <div className="grid grid-cols-8 gap-[3px] sm:gap-[4px] px-[1px]" aria-hidden="true">
                {displayFiles.map((file) => (
                  <div key={`file-${file}`} className="flex items-start justify-center pt-[1px]">
                    <span className="ranch-coord-file w-[76%] h-full flex items-center justify-center pt-[18%] text-white font-display font-extrabold text-[clamp(9px,1.9vw,13px)] leading-none uppercase">
                      {file}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Floating dragged piece ghost (GPU translate3d, zero React re-render during pointermove) */}
      {dragState && (
        <div
          ref={dragGhostRef}
          aria-hidden="true"
          className="fixed left-0 top-0 pointer-events-none z-50 will-change-transform"
          style={{
            width: dragState.squareSize * (dragState.isTouch ? 1.18 : 0.96),
            height: dragState.squareSize * (dragState.isTouch ? 1.18 : 0.96),
            transform: `translate3d(${dragState.initialX}px, ${
              dragState.initialY + (dragState.isTouch ? -26 : 0)
            }px, 0) translate(-50%, -50%)`,
          }}
        >
          <ChessPiece
            type={dragState.piece.type}
            color={dragState.piece.color}
            theme={activePieceTheme}
          />
        </div>
      )}
    </div>
  );
});
