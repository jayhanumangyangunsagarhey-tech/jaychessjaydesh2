import React, { memo, useMemo } from 'react';
import { ChessPiece } from './ChessPiece';
import type { PieceSymbol } from 'chess.js';

interface OpeningMiniBoardProps {
  fen: string;
  flipped?: boolean;
  highlightSquares?: string[];
  className?: string;
  roundedClass?: string;
  animateLastMove?: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

type BoardCell = { type: PieceSymbol; color: 'w' | 'b' } | null;

/** Fast pure FEN parser — avoids instantiating full chess.js objects for thumbnail boards. */
function parseFenBoard(fen: string): BoardCell[] {
  const placement = fen.split(' ')[0] || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const rows = placement.split('/');
  const cells: BoardCell[] = new Array(64).fill(null);
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let f = 0;
    const row = rows[r];
    for (let i = 0; i < row.length && f < 8; i++) {
      const ch = row[i];
      if (ch >= '1' && ch <= '8') {
        f += ch.charCodeAt(0) - 48;
      } else {
        const color: 'w' | 'b' = ch === ch.toUpperCase() ? 'w' : 'b';
        const type = ch.toLowerCase() as PieceSymbol;
        cells[r * 8 + f] = { type, color };
        f++;
      }
    }
  }
  return cells;
}

/**
 * Lightweight, zero-chess.js memoized clay mini chessboard for fast 60fps rendering.
 */
export const OpeningMiniBoard: React.FC<OpeningMiniBoardProps> = memo(
  ({
    fen,
    flipped = false,
    highlightSquares = [],
    className = 'w-20 h-20',
    roundedClass = 'rounded-[18px]',
    animateLastMove = false,
  }) => {
    const targetSq = highlightSquares.length >= 2 ? highlightSquares[1] : highlightSquares[0] || '';

    const squares = useMemo(() => {
      const board = parseFenBoard(fen);
      const hlSet = highlightSquares.length > 0 ? new Set(highlightSquares) : null;
      const out: Array<{
        sq: string;
        isLight: boolean;
        piece: BoardCell;
        highlighted: boolean;
        isTarget: boolean;
      }> = [];

      for (let ri = 0; ri < 8; ri++) {
        const r = flipped ? 7 - ri : ri;
        for (let fi = 0; fi < 8; fi++) {
          const f = flipped ? 7 - fi : fi;
          const sq = `${FILES[f]}${RANKS[r]}`;
          out.push({
            sq,
            isLight: (f + r) % 2 === 0,
            piece: board[r * 8 + f],
            highlighted: hlSet ? hlSet.has(sq) : false,
            isTarget: animateLastMove && sq === targetSq,
          });
        }
      }
      return out;
    }, [fen, flipped, highlightSquares, targetSq, animateLastMove]);

    return (
      <div
        className={`relative p-1.5 ${roundedClass} bg-[#F9F6EE] dark:bg-[#252A32] border border-white/90 dark:border-[#3A414E] border-b-[4px] border-b-[#D7D1C2] dark:border-b-[#101318] shrink-0 box-border select-none ${className}`}
        aria-hidden="true"
      >
        <div className="w-full h-full grid grid-cols-8 grid-rows-8 rounded-[10px] overflow-hidden border border-[#CFC8B7] dark:border-[#14171D]">
          {squares.map(({ sq, isLight, piece, highlighted, isTarget }) => (
            <div
              key={sq}
              className="relative flex items-center justify-center"
              style={{
                backgroundColor: highlighted
                  ? isLight
                    ? '#EFE09C'
                    : '#C8B065'
                  : isLight
                    ? '#F4F0E6'
                    : '#B59B7D',
              }}
            >
              {piece && (
                <div
                  key={isTarget ? `${sq}-${fen}` : sq}
                  className={`w-[92%] h-[92%] pointer-events-none ${
                    isTarget ? 'clay-piece-pop' : ''
                  }`}
                >
                  <ChessPiece type={piece.type} color={piece.color} theme="classic" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }
);

OpeningMiniBoard.displayName = 'OpeningMiniBoard';
