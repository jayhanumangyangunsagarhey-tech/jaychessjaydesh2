import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { FileUp, Search, X } from 'lucide-react';
import { GRANDMASTER_GROUPS, SAMPLE_GAMES } from '../data/sampleGames';
import { LichessGameSummary, fetchLichessUserGames } from '../services/lichessApi';
import { ScrollableDropdown } from './ScrollableDropdown';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportPgn: (pgn: string, autoFlipUsername?: string) => void;
  onGoToChessComSync: (username?: string) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onImportPgn,
  onGoToChessComSync,
}) => {
  const [pgnInput, setPgnInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [lichessInput, setLichessInput] = useState('');
  const [lichessLoading, setLichessLoading] = useState(false);
  const [lichessGames, setLichessGames] = useState<LichessGameSummary[]>([]);
  const [lichessError, setLichessError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gmFilter, setGmFilter] = useState<string>('ALL');
  const [gameQuery, setGameQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(30);

  const filteredGames = useMemo(() => {
    const q = gameQuery.trim().toLowerCase();
    return SAMPLE_GAMES.filter((g) => {
      if (gmFilter !== 'ALL' && (g.gm || 'Classic Masterpieces') !== gmFilter) {
        return false;
      }
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.subtitle.toLowerCase().includes(q) ||
        (g.opening || '').toLowerCase().includes(q) ||
        (g.gm || '').toLowerCase().includes(q)
      );
    });
  }, [gmFilter, gameQuery]);

  if (!isOpen) return null;

  const validateAndImportPgn = (rawPgn: string) => {
    setError(null);
    const trimmed = rawPgn.trim();
    if (!trimmed) {
      setError('Paste a PGN or FEN string first.');
      return;
    }

    try {
      const test = new Chess();
      if (trimmed.split('/').length === 8 && !trimmed.includes('1.')) {
        test.load(trimmed);
        onImportPgn(`[FEN "${test.fen()}"]\n[SetUp "1"]\n*`);
      } else {
        test.loadPgn(trimmed);
        if (test.history().length === 0) {
          setError('No valid chess moves found in PGN.');
          return;
        }
        onImportPgn(trimmed);
      }
      onClose();
    } catch {
      setError('Invalid PGN format. Make sure standard algebraic notation (e.g. 1. e4 e5) is provided.');
    }
  };

  const handleLoadPgn = (e: React.FormEvent) => {
    e.preventDefault();
    validateAndImportPgn(pgnInput);
  };

  const handlePgnFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPgnInput(text);
    validateAndImportPgn(text);
  };

  const handleFetchLichess = async () => {
    setLichessError(null);
    setLichessLoading(true);
    try {
      const games = await fetchLichessUserGames(lichessInput, 10);
      setLichessGames(games);
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Unable to fetch Lichess games.');
    } finally {
      setLichessLoading(false);
    }
  };

  const shownGames = filteredGames.slice(0, visibleLimit);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#1C2B33] border-2 border-[#DCE2E8] dark:border-[#2B3E4A] border-b-4 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[#E8EDF2] dark:border-[#2B3E4A] bg-[#FAFBFD] dark:bg-[#16232B]">
          <h2 className="text-base font-display font-extrabold text-[#1E293B] dark:text-[#F1F5F9]">
            Import Game (Chess.com, Lichess, or PGN)
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#777777] dark:text-[#94A3B8] hover:text-[#3C3C3C] dark:hover:text-white hover:bg-[#EFEFEF] dark:hover:bg-[#233742] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Chess.com Profile */}
            <div className="space-y-2">
              <label className="block text-xs font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9]">
                Chess.com Username
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g. Hikaru..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F7F8FA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] text-sm text-[#3C3C3C] dark:text-[#F1F5F9] placeholder:text-[#AFAFAF] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1CB0F6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToChessComSync(usernameInput.trim() || undefined);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#1CB0F6] hover:bg-[#189FE0] border-b-4 border-[#1284BC] active:border-b-0 active:translate-y-[3px] text-xs font-display font-black text-white whitespace-nowrap cursor-pointer"
                >
                  Browse
                </button>
              </div>
            </div>

            {/* Lichess Profile */}
            <div className="space-y-2">
              <label className="block text-xs font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9]">
                Lichess Username
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={lichessInput}
                  onChange={(e) => setLichessInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleFetchLichess();
                    }
                  }}
                  placeholder="e.g. DrNykterstein..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F7F8FA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] text-sm text-[#3C3C3C] dark:text-[#F1F5F9] placeholder:text-[#AFAFAF] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#7C4DFF]"
                />
                <button
                  type="button"
                  onClick={handleFetchLichess}
                  disabled={lichessLoading}
                  className="px-3.5 py-2 rounded-xl bg-[#7C4DFF] hover:bg-[#6E3DF5] border-b-4 border-[#5B32D6] active:border-b-0 active:translate-y-[3px] disabled:opacity-60 text-xs font-display font-black text-white whitespace-nowrap cursor-pointer"
                >
                  {lichessLoading ? 'Loading...' : 'Fetch'}
                </button>
              </div>
            </div>
          </div>

          {lichessError && (
            <p className="text-xs font-bold text-[#FF4B4B]">{lichessError}</p>
          )}

          {lichessGames.length > 0 && (
            <div className="space-y-2 p-3 rounded-xl bg-[#131F24] border border-[#2B3E4A]">
              <div className="text-xs font-display font-black text-[#A485FF]">
                Recent Lichess Games
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {lichessGames.map((lg) => (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => {
                      onImportPgn(lg.pgn, lichessInput.trim());
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#1C2B33] hover:bg-[#233742] text-left text-xs cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-display font-bold text-white truncate">
                        {lg.whiteName} ({lg.whiteRating ?? '?'}) vs {lg.blackName} ({lg.blackRating ?? '?'})
                      </div>
                      <div className="text-[11px] text-[#94A3B8] truncate">
                        {lg.speed} · {lg.openingName || 'Standard'}
                      </div>
                    </div>
                    <span className="font-display font-black text-[#1CB0F6] shrink-0">Analyze</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleLoadPgn} className="space-y-2.5 pt-3 border-t-2 border-[#F0F0F0] dark:border-[#2B3E4A]">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9]">
                Paste PGN / FEN or Upload .pgn File
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:bg-[#E9EEF2] dark:hover:bg-[#233742] border border-[#DCE2E8] dark:border-[#2B3E4A] text-xs font-display font-black text-[#1CB0F6] cursor-pointer whitespace-nowrap">
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload .pgn</span>
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  onChange={handlePgnFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={4}
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
              placeholder={`[White "Player1"]\n[Black "Player2"]\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6...`}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] text-xs font-mono text-[#3C3C3C] dark:text-[#F1F5F9] placeholder:text-[#AFAFAF] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1CB0F6]"
            />
            {error && <p className="text-xs font-semibold text-[#C41C1C] dark:text-[#FCA5A5]">{error}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#1CB0F6] hover:bg-[#179FE0] border-b-4 border-[#1284BC] active:border-b-0 active:translate-y-[3px] text-white text-xs font-display font-black transition-all cursor-pointer"
              >
                Analyze PGN
              </button>
            </div>
          </form>

          <div className="space-y-3 pt-3 border-t-2 border-[#F0F0F0] dark:border-[#2B3E4A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9]">
                Grandmaster Game Library ({filteredGames.length.toLocaleString()} of {SAMPLE_GAMES.length.toLocaleString()} games)
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={gameQuery}
                  onChange={(e) => {
                    setGameQuery(e.target.value);
                    setVisibleLimit(30);
                  }}
                  placeholder="Search GM, opponent, opening..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#F7F8FA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] text-xs font-semibold text-[#3C3C3C] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1CB0F6]"
                />
              </div>

              <ScrollableDropdown
                options={[
                  {
                    value: 'ALL',
                    label: `All Grandmasters (${SAMPLE_GAMES.length.toLocaleString()})`,
                  },
                  ...GRANDMASTER_GROUPS.map((gm) => ({
                    value: gm,
                    label: gm,
                  })),
                ]}
                value={gmFilter}
                onChange={(val) => {
                  setGmFilter(val);
                  setVisibleLimit(30);
                }}
                ariaLabel="Filter by Grandmaster"
                variant="compact"
              />
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {shownGames.map((g) => (
                <button
                  key={g.id}
                  onClick={() => {
                    onImportPgn(g.pgn);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] dark:bg-[#131F24] hover:bg-[#E8F7FE] dark:hover:bg-[#1CB0F6]/15 border-2 border-[#E5E5E5] dark:border-[#2B3E4A] hover:border-[#90DCF9] dark:hover:border-[#1CB0F6]/45 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold text-[#3C3C3C] dark:text-[#F1F5F9] truncate">
                      {g.title}
                    </div>
                    <div className="text-xs text-[#777777] dark:text-[#94A3B8] truncate">{g.subtitle}</div>
                  </div>
                  <span className="text-xs font-display font-extrabold text-[#1CB0F6] shrink-0">Load</span>
                </button>
              ))}
              {shownGames.length === 0 && (
                <div className="py-6 text-center text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                  No Grandmaster games match your search.
                </div>
              )}
            </div>

            {filteredGames.length > visibleLimit && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((v) => v + 40)}
                  className="px-4 py-1.5 rounded-xl bg-[#F4F6F8] dark:bg-[#101920] hover:bg-[#E9EEF2] dark:hover:bg-[#223540] border-2 border-[#DCE2E8] dark:border-[#293B47] text-xs font-display font-black text-[#1CB0F6] cursor-pointer"
                >
                  Show More ({(filteredGames.length - visibleLimit).toLocaleString()} remaining)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
