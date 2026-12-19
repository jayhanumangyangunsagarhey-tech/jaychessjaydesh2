import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { BoardThemeId, PieceThemeId } from '../types/chess';
import { setSoundMuted } from '../utils/sound';

const STORAGE_THEME_KEY = 'gm_review_board_theme';
const STORAGE_PIECE_KEY = 'gm_review_piece_theme';
const STORAGE_LEGAL_KEY = 'gm_review_show_legal_moves';
const STORAGE_SOUND_KEY = 'gm_review_sound_muted';
const STORAGE_RANCH_DEFAULT_KEY = 'gm_review_classic_default_v2';

const VALID_BOARD_THEMES: BoardThemeId[] = [
  'tournament',
  'ranch',
  'walnut',
  'slate',
  'emerald',
  'mahogany',
  'midnight',
];

const VALID_PIECE_THEMES: PieceThemeId[] = ['classic', 'ranch', 'wood', 'neo', 'minimal'];

export interface BoardPreferencesContextValue {
  boardTheme: BoardThemeId;
  pieceTheme: PieceThemeId;
  showLegalMoves: boolean;
  soundMuted: boolean;
  setBoardTheme: (theme: BoardThemeId) => void;
  setPieceTheme: (theme: PieceThemeId) => void;
  setShowLegalMoves: (show: boolean) => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
}

const BoardPreferencesContext = createContext<BoardPreferencesContextValue>({
  boardTheme: 'tournament',
  pieceTheme: 'classic',
  showLegalMoves: true,
  soundMuted: false,
  setBoardTheme: () => {},
  setPieceTheme: () => {},
  setShowLegalMoves: () => {},
  setMuted: () => {},
  toggleMuted: () => {},
});

export const BoardPreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(() => {
    try {
      const migrated = localStorage.getItem(STORAGE_RANCH_DEFAULT_KEY);
      if (!migrated) {
        localStorage.setItem(STORAGE_RANCH_DEFAULT_KEY, '1');
        localStorage.setItem(STORAGE_THEME_KEY, 'tournament');
        localStorage.setItem(STORAGE_PIECE_KEY, 'classic');
        return 'tournament';
      }
      const saved = localStorage.getItem(STORAGE_THEME_KEY) as BoardThemeId | null;
      return saved && VALID_BOARD_THEMES.includes(saved) ? saved : 'tournament';
    } catch {
      return 'tournament';
    }
  });

  const [pieceTheme, setPieceThemeState] = useState<PieceThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PIECE_KEY) as PieceThemeId | null;
      return saved && VALID_PIECE_THEMES.includes(saved) ? saved : 'classic';
    } catch {
      return 'classic';
    }
  });

  const [showLegalMoves, setShowLegalMovesState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LEGAL_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [soundMuted, setSoundMutedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_SOUND_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setSoundMuted(soundMuted);
  }, [soundMuted]);

  const setBoardTheme = useCallback((theme: BoardThemeId) => {
    setBoardThemeState(theme);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setPieceTheme = useCallback((theme: PieceThemeId) => {
    setPieceThemeState(theme);
    try {
      localStorage.setItem(STORAGE_PIECE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setShowLegalMoves = useCallback((show: boolean) => {
    setShowLegalMovesState(show);
    try {
      localStorage.setItem(STORAGE_LEGAL_KEY, String(show));
    } catch {
      // ignore storage errors
    }
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    setSoundMutedState(muted);
    setSoundMuted(muted);
    try {
      localStorage.setItem(STORAGE_SOUND_KEY, String(muted));
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleMuted = useCallback(() => {
    setMuted(!soundMuted);
  }, [soundMuted, setMuted]);

  return (
    <BoardPreferencesContext.Provider
      value={{
        boardTheme,
        pieceTheme,
        showLegalMoves,
        soundMuted,
        setBoardTheme,
        setPieceTheme,
        setShowLegalMoves,
        setMuted,
        toggleMuted,
      }}
    >
      {children}
    </BoardPreferencesContext.Provider>
  );
};

export function useBoardPreferences(): BoardPreferencesContextValue {
  return useContext(BoardPreferencesContext);
}

export default BoardPreferencesProvider;
