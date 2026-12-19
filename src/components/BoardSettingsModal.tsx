import React from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { BoardThemeId, PieceThemeId } from '../types/chess';
import { useBoardPreferences } from '../context/BoardPreferencesContext';
import { BOARD_THEMES } from './ChessBoard';
import { ChessPiece, PIECE_THEMES } from './ChessPiece';
import { playChessSound } from '../utils/sound';

interface BoardSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BoardSettingsModal: React.FC<BoardSettingsModalProps> = ({ isOpen, onClose }) => {
  const {
    boardTheme,
    pieceTheme,
    showLegalMoves,
    soundMuted,
    setBoardTheme,
    setPieceTheme,
    setShowLegalMoves,
    toggleMuted,
  } = useBoardPreferences();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Board and Sound Settings"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-[#17232B] border-t sm:border border-[#DCE2E8] dark:border-[#2A3B47] rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[88dvh] overflow-y-auto p-5 space-y-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-[#334155] mx-auto -mt-1 mb-1" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-bold text-[#1E293B] dark:text-white">
              Board & Sound
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Saved automatically across analysis, puzzles, and play
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close board settings"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#F4F6F8] dark:bg-[#1E2C36] text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Board Colors */}
        <div className="space-y-2.5">
          <div className="text-xs font-display font-bold text-[#475569] dark:text-[#CBD5E1]">
            Board Color
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(Object.entries(BOARD_THEMES) as Array<[BoardThemeId, (typeof BOARD_THEMES)[BoardThemeId]]>).map(
              ([id, theme]) => {
                const active = boardTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBoardTheme(id)}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'border-[#1CB0F6] bg-[#E8F7FE]/70 dark:bg-[#1CB0F6]/15 ring-1 ring-[#1CB0F6]'
                        : 'border-[#DCE2E8] dark:border-[#2A3B47] bg-[#F8FAFC] dark:bg-[#131D24] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden grid grid-cols-2 grid-rows-2 border border-black/15 shrink-0">
                      <span style={{ backgroundColor: theme.light }} />
                      <span style={{ backgroundColor: theme.dark }} />
                      <span style={{ backgroundColor: theme.dark }} />
                      <span style={{ backgroundColor: theme.light }} />
                    </div>
                    <span className="text-[11px] font-semibold text-[#1E293B] dark:text-[#E2E8F0] truncate max-w-full">
                      {theme.name}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Piece Themes */}
        <div className="space-y-2.5">
          <div className="text-xs font-display font-bold text-[#475569] dark:text-[#CBD5E1]">
            Piece Style
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(Object.entries(PIECE_THEMES) as Array<[PieceThemeId, (typeof PIECE_THEMES)[PieceThemeId]]>).map(
              ([id, theme]) => {
                const active = pieceTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPieceTheme(id)}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#1CB0F6] bg-[#E8F7FE]/70 dark:bg-[#1CB0F6]/15 ring-1 ring-[#1CB0F6]'
                        : 'border-[#DCE2E8] dark:border-[#2A3B47] bg-[#F8FAFC] dark:bg-[#131D24] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center -space-x-2 shrink-0">
                      <div className="w-8 h-8">
                        <ChessPiece type="n" color="w" theme={id} />
                      </div>
                      <div className="w-8 h-8">
                        <ChessPiece type="q" color="b" theme={id} />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-display font-bold text-[#1E293B] dark:text-white truncate">
                        {theme.name}
                      </div>
                      <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {theme.description}
                      </div>
                    </div>
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-2 pt-1 border-t border-[#E8EDF2] dark:border-[#263642]">
          <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
            <div>
              <div className="text-xs font-display font-bold text-[#1E293B] dark:text-white">
                Legal Move Dots
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Show valid destination squares when selecting a piece
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showLegalMoves}
              onClick={() => setShowLegalMoves(!showLegalMoves)}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                showLegalMoves ? 'bg-[#1CB0F6]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  showLegalMoves ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </label>

          <div className="flex items-center justify-between gap-3 py-2">
            <div>
              <div className="text-xs font-display font-bold text-[#1E293B] dark:text-white">
                Board Sound Effects
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Crisp wood moves, captures, and check cues
              </div>
            </div>
            <button
              type="button"
              onClick={toggleMuted}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                soundMuted
                  ? 'border-[#DCE2E8] dark:border-[#2A3B47] bg-[#F4F6F8] dark:bg-[#131D24] text-[#64748B]'
                  : 'border-[#1CB0F6] bg-[#E8F7FE] dark:bg-[#1CB0F6]/15 text-[#0284C7] dark:text-[#38BDF8]'
              }`}
            >
              {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{soundMuted ? 'Muted' : 'On'}</span>
            </button>
          </div>

          {!soundMuted && (
            <div className="flex items-center gap-2 pt-1">
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mr-auto">
                Preview audio:
              </span>
              {(['move', 'capture', 'check'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => playChessSound(kind)}
                  className="px-2.5 py-1 rounded-lg bg-[#F4F6F8] dark:bg-[#131D24] border border-[#DCE2E8] dark:border-[#2A3B47] hover:border-[#1CB0F6] text-[11px] font-semibold capitalize text-[#1E293B] dark:text-[#E2E8F0] cursor-pointer"
                >
                  {kind}
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed pt-1 border-t border-[#E8EDF2] dark:border-[#263642]">
          Tip: Right-click squares to highlight or right-drag to draw calculation arrows (hold Shift, Alt, or Ctrl for red, blue, or amber). On phones, tap or drag pieces directly.
        </p>
      </div>
    </div>
  );
};
