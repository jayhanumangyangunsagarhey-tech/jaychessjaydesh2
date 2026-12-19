import React from 'react';
import { PlayerInfo } from '../types/chess';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayerBannerProps {
  player: PlayerInfo;
  color: 'w' | 'b';
  isTurn?: boolean;
  accuracy?: number;
  capturedPieces?: string[];
  clockText?: string;
}

const PIECE_UNICODE: Record<string, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
};

export const PlayerBanner: React.FC<PlayerBannerProps> = ({
  player,
  color,
  isTurn = false,
  accuracy,
  capturedPieces = [],
  clockText,
}) => {
  return (
    <div className="flex items-center justify-between gap-3 px-1.5 py-0.5 min-h-[36px] shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <PlayerAvatar
          src={player.avatar}
          username={player.username}
          sizeClass="w-8 h-8"
          roundedClass="rounded-xl"
          borderClass={
            color === 'w'
              ? 'border-2 border-[#E5E5E5] dark:border-[#2B3E4A]'
              : 'border-2 border-[#2B2B2B] dark:border-[#2B3E4A]'
          }
          fit="contain"
        />

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-display font-bold text-[#3C3C3C] dark:text-[#F1F5F9] truncate">
            {player.title && (
              <span className="text-[11px] font-mono font-extrabold text-[#FF9600] shrink-0">
                {player.title}
              </span>
            )}
            <span className="truncate">{player.username}</span>
            {player.rating && (
              <span className="text-xs font-mono font-semibold text-[#777777] dark:text-[#94A3B8] tabular-nums shrink-0">
                ({player.rating})
              </span>
            )}
          </div>

          {capturedPieces.length > 0 && (
            <div className="flex items-center gap-0.5 text-xs text-[#777777] dark:text-[#94A3B8] leading-none mt-0.5">
              {capturedPieces.map((p, i) => (
                <span key={`${p}-${i}`}>{PIECE_UNICODE[p] || ''}</span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {typeof accuracy === 'number' && (
          <div className="text-right">
            <span className="text-[11px] font-semibold text-[#777777] dark:text-[#94A3B8] mr-1.5">
              Accuracy
            </span>
            <span
              className={`font-mono text-sm font-extrabold tabular-nums ${
                accuracy >= 85
                  ? 'text-[#58CC02]'
                  : accuracy >= 70
                    ? 'text-[#1CB0F6]'
                    : 'text-[#FF9600]'
              }`}
            >
              {accuracy.toFixed(1)}%
            </span>
          </div>
        )}

        {clockText && (
          <div
            className={`min-w-[80px] text-center px-3.5 py-1.5 rounded-xl font-mono text-sm sm:text-base font-extrabold tracking-tight tabular-nums border border-b-[3px] shadow-xs ${
              isTurn
                ? 'bg-[#2B2926] dark:bg-[#F5F2EA] text-white dark:text-[#1B1917] border-[#423E39] border-b-[#11100E] dark:border-[#FFFDF8] dark:border-b-[#C7C0B0]'
                : 'bg-[#E9E4D8] dark:bg-[#23211E] text-[#6A6356] dark:text-[#8E877B] border-[#DAD3C4] border-b-[#C4BCA9] dark:border-[#34302A] dark:border-b-[#141210]'
            }`}
          >
            {clockText}
          </div>
        )}
      </div>
    </div>
  );
};
