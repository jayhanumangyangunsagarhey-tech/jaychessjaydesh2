import React, { Suspense, memo, useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowRight,
  FileUp,
  Search,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { fetchChessComArchiveGames, fetchChessComArchives } from '../services/chessComApi';
import { fetchLichessUserGames } from '../services/lichessApi';
import { SAMPLE_GAMES } from '../data/sampleGames';
import { BoardThemeId, TrainToolId, WorkspaceTab } from '../types/chess';
import { BirdMascot } from './BirdMascot';
import { FeaturePillarCards } from './FeaturePillarCards';
import { LoveChessHeroShowcase } from './LoveChessHeroShowcase';

const OpeningSliderShowcase = React.lazy(() =>
  import('./OpeningSliderShowcase').then((m) => ({ default: m.OpeningSliderShowcase }))
);
const PlatformReleasesSection = React.lazy(() =>
  import('./PlatformReleasesSection').then((m) => ({ default: m.PlatformReleasesSection }))
);
const ChessNewsHomeSection = React.lazy(() =>
  import('./ChessNewsView').then((m) => ({ default: m.ChessNewsHomeSection }))
);
const EditorialFooter = React.lazy(() =>
  import('./EditorialFooter').then((m) => ({ default: m.EditorialFooter }))
);

interface HomeAnalyzeViewProps {
  connectedUsername: string;
  boardTheme: BoardThemeId;
  onStartReviewPgn: (pgn: string, autoFlipUsername?: string) => void;
  onConnectUsername: (username: string) => void;
  onNavigateTab: (tab: WorkspaceTab, trainTool?: TrainToolId) => void;
  onOpenImportModal: () => void;
  onOpenEloCalculator: () => void;
}

export const HomeAnalyzeView: React.FC<HomeAnalyzeViewProps> = memo(({
  connectedUsername,
  onStartReviewPgn,
  onConnectUsername,
  onNavigateTab,
  onOpenImportModal,
  onOpenEloCalculator,
}) => {
  const [sourceType, setSourceType] = useState<'chesscom' | 'lichess' | 'pgn'>(() =>
    connectedUsername.toLowerCase().startsWith('lichess:') ? 'lichess' : 'chesscom'
  );
  const [handleInput, setHandleInput] = useState(() => {
    const raw = (connectedUsername || '').trim();
    if (!raw) return 'Hikaru';
    return raw.toLowerCase().startsWith('lichess:') ? raw.slice(8).trim() : raw;
  });
  const [pgnInput, setPgnInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = (connectedUsername || '').trim();
    if (!raw) return;
    if (raw.toLowerCase().startsWith('lichess:')) {
      setSourceType('lichess');
      setHandleInput(raw.slice(8).trim());
    } else {
      setSourceType((prev) => (prev === 'pgn' ? 'pgn' : 'chesscom'));
      setHandleInput(raw);
    }
  }, [connectedUsername]);

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (sourceType === 'pgn') {
      const trimmed = pgnInput.trim();
      if (!trimmed) {
        setError('Paste a PGN or FEN position first, or upload a .pgn file.');
        return;
      }
      try {
        const test = new Chess();
        if (trimmed.split('/').length === 8 && !trimmed.includes('1.')) {
          test.load(trimmed);
          onStartReviewPgn(`[FEN "${test.fen()}"]\n[SetUp "1"]\n*`);
        } else {
          test.loadPgn(trimmed);
          if (test.history().length === 0) {
            setError('No valid moves found in PGN.');
            return;
          }
          onStartReviewPgn(trimmed);
        }
      } catch {
        setError('Invalid PGN or FEN format.');
      }
      return;
    }

    const clean = handleInput.trim();
    if (!clean) {
      setError('Enter a Chess.com or Lichess username first.');
      return;
    }

    setLoading(true);
    try {
      if (sourceType === 'chesscom') {
        const archives = await fetchChessComArchives(clean);
        if (archives.length === 0) {
          throw new Error(`No public games found for ${clean} on Chess.com.`);
        }
        const games = await fetchChessComArchiveGames(archives[0]);
        const withPgn = games.filter((g) => Boolean(g.pgn));
        if (withPgn.length === 0) {
          throw new Error(`No PGN games found for ${clean}.`);
        }
        onConnectUsername(clean);
        const latest = withPgn[withPgn.length - 1];
        if (latest?.pgn) {
          onStartReviewPgn(latest.pgn, clean);
        }
      } else {
        const games = await fetchLichessUserGames(clean, 5);
        if (!games.length || !games[0].pgn) {
          throw new Error(`No recent public games found for ${clean} on Lichess.`);
        }
        onConnectUsername(`lichess:${clean}`);
        onStartReviewPgn(games[0].pgn, clean);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch games right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setSourceType('pgn');
    setPgnInput(text);
    setError(null);
    try {
      const c = new Chess();
      c.loadPgn(text);
      if (c.history().length > 0) {
        onStartReviewPgn(text);
      }
    } catch {
      setError('Uploaded file could not be parsed as valid PGN.');
    }
  };

  const quickImportPlayer = async (platform: 'chesscom' | 'lichess', username: string) => {
    setSourceType(platform);
    setHandleInput(username);
    setError(null);
    setLoading(true);
    try {
      if (platform === 'chesscom') {
        const archives = await fetchChessComArchives(username);
        if (archives.length === 0) throw new Error('No games found.');
        const games = await fetchChessComArchiveGames(archives[0]);
        const latest = games.filter((g) => Boolean(g.pgn)).pop();
        if (!latest?.pgn) throw new Error('No PGN found.');
        onConnectUsername(username);
        onStartReviewPgn(latest.pgn, username);
      } else {
        const games = await fetchLichessUserGames(username, 3);
        if (!games[0]?.pgn) throw new Error('No games found.');
        onConnectUsername(`lichess:${username}`);
        onStartReviewPgn(games[0].pgn, username);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample player.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col" data-no-board-autocenter="true">
      {/* Hero Import Section + Animated Morphy Opera Game Showcase */}
      <section className="max-w-[1440px] mx-auto w-full px-3 sm:px-6 pt-6 sm:pt-10 pb-12 sm:pb-16 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-[0.88fr_1.12fr] gap-6 lg:gap-8 items-center">
          <div className="space-y-6 min-w-0">
            <div className="text-center lg:text-left space-y-4">
              <div className="inline-flex items-center justify-center">
                <BirdMascot mood="encouraging" className="w-18 h-18 sm:w-20 sm:h-20" />
              </div>

              <h1 className="chessarama-heading text-3xl sm:text-5xl font-display font-extrabold tracking-tight leading-[1.1] [text-wrap:balance]">
                Review Every Move.{' '}
                <span className="text-[#FFE066] dark:text-[#1CB0F6]">Crush Every Blunder</span>
                <span className="inline-block w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#EF4444] dark:hidden ml-1.5 align-baseline shadow-[0_2px_0_rgba(127,29,29,0.5)]" />
                <span className="hidden dark:inline text-[#1CB0F6]">.</span>
              </h1>

              <p className="text-sm sm:text-base font-semibold text-white/92 dark:text-[#A1A6AC] max-w-xl mx-auto lg:mx-0 leading-relaxed drop-shadow-[0_1px_2px_rgba(24,42,78,0.28)] dark:drop-shadow-none">
                Analyze full games right in your browser, drill blunders from your recent matches, and study openings at your own pace.
              </p>
            </div>

            {/* Hero Username / PGN Import Bar */}
            <div className="duo-card w-full box-border overflow-hidden p-4 sm:p-6 space-y-4">
          {/* Platform Segmented Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] max-w-full min-w-0">
              {(
                [
                  { id: 'chesscom', label: 'Chess.com', activeCls: 'duo-btn duo-btn-cyan' },
                  { id: 'lichess', label: 'Lichess', activeCls: 'duo-btn duo-btn-violet' },
                  { id: 'pgn', label: 'PGN / FEN', activeCls: 'duo-btn duo-btn-emerald' },
                ] as const
              ).map((tab) => {
                const active = sourceType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSourceType(tab.id);
                      setError(null);
                    }}
                    className={`min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl text-xs font-display font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? tab.activeCls
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <label className="duo-btn duo-btn-slate inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-display font-extrabold cursor-pointer whitespace-nowrap">
                <FileUp className="w-3.5 h-3.5 text-[#1CB0F6]" />
                <span>Upload .pgn</span>
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={onOpenImportModal}
                className="duo-btn duo-btn-slate inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-display font-extrabold cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5 text-[#7C4DFF]" />
                <span>GM Library</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleAnalyzeSubmit} className="space-y-3">
            {sourceType === 'pgn' ? (
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={pgnInput}
                  onChange={(e) => setPgnInput(e.target.value)}
                  placeholder={`Paste PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6 3. Bc4...) or a custom FEN string`}
                  className="w-full px-4 py-3 rounded-2xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-xs sm:text-sm font-mono text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1CB0F6]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="duo-btn duo-btn-emerald min-h-[46px] px-6 py-2.5 rounded-2xl text-sm font-display font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Analyze Position in Review</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <User className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                    placeholder={
                      sourceType === 'chesscom'
                        ? 'Enter your Chess.com username (e.g. Hikaru)...'
                        : 'Enter your Lichess username (e.g. DrNykterstein)...'
                    }
                    aria-label="Username to analyze"
                    className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-full bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-sm font-bold text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1CB0F6]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="relative overflow-hidden duo-btn duo-btn-emerald min-h-[48px] px-7 py-2.5 rounded-full text-sm font-display font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
                >
                  {loading && (
                    <span
                      aria-hidden="true"
                      className="animate-btn-shimmer pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                    />
                  )}
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{loading ? 'Loading Game...' : 'Analyze Latest Game'}</span>
                </button>
              </div>
            )}
          </form>

          {error && (
            <div className="rounded-xl bg-[#FFECEC] dark:bg-[#FF4B4B]/15 border-2 border-[#FFA6A6] dark:border-[#FF4B4B]/45 px-4 py-2.5 text-xs font-bold text-[#C41C1C] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          {/* Quick-Pick Sample Players & Masterpieces */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span className="font-extrabold">Try instant review:</span>
            <button
              type="button"
              onClick={() => void quickImportPlayer('chesscom', 'Hikaru')}
              disabled={loading}
              className="px-3 py-1 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:border-[#1CB0F6] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] font-display font-extrabold text-[#1CB0F6] cursor-pointer transition-colors"
            >
              Hikaru (Chess.com)
            </button>
            <button
              type="button"
              onClick={() => void quickImportPlayer('lichess', 'DrNykterstein')}
              disabled={loading}
              className="px-3 py-1 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:border-[#7C4DFF] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] font-display font-extrabold text-[#7C4DFF] dark:text-[#A485FF] cursor-pointer transition-colors"
            >
              DrNykterstein (Lichess)
            </button>
            <button
              type="button"
              onClick={() => {
                if (SAMPLE_GAMES[0]?.pgn) onStartReviewPgn(SAMPLE_GAMES[0].pgn);
              }}
              className="px-3 py-1 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:border-[#58CC02] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] font-display font-extrabold text-[#58CC02] cursor-pointer transition-colors"
            >
              {SAMPLE_GAMES[0]?.title || 'Morphy Opera Game'}
            </button>
          </div>
        </div>

            {/* Play with a Friend Direct Invite CTA */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('play-friend')}
                className="w-full sm:w-auto min-h-[50px] px-6 py-2.5 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#F3EBDC] dark:hover:bg-[#312B25] border-2 border-[#D4C9B6] dark:border-[#423A31] border-b-[5px] border-b-[#BFB29A] dark:border-b-[#161310] active:border-b-0 active:translate-y-[3px] text-sm font-display font-black text-[#26211B] dark:text-[#FAF6ED] inline-flex items-center justify-center gap-2.5 shadow-md cursor-pointer transition-all"
              >
                <img
                  src="/assets/aistudio/image_42a26f39.png"
                  alt=""
                  className="w-7 h-7 rounded-full object-cover object-top border border-[#D4C9B6] shrink-0"
                />
                <span>Play with a Friend</span>
                <ArrowRight className="w-4 h-4 text-[#059669] shrink-0" />
              </button>
            </div>
          </div>

          <div className="w-full min-w-0">
            <LoveChessHeroShowcase />
          </div>
        </div>

        {/* Dedicated Animated 3-Pillar Feature Destinations */}
        <FeaturePillarCards onNavigateTab={onNavigateTab} />
      </section>

      {/* Clay-Style Animated Chess Opening Slider */}
      <div className="contain-below-fold">
        <Suspense fallback={<div className="h-[360px]" aria-hidden="true" />}>
          <OpeningSliderShowcase
            onOpenOpenings={() => {
              onNavigateTab('openings', 'openings');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </Suspense>
      </div>

      {/* Animated Platform Releases Showcase (Android, Microsoft Store, macOS) */}
      <div className="contain-below-fold">
        <Suspense fallback={<div className="h-[460px]" aria-hidden="true" />}>
          <PlatformReleasesSection />
        </Suspense>
      </div>

      {/* Daily Chess News Digest (Natasha AI) */}
      <div className="contain-below-fold">
        <Suspense fallback={<div className="h-[420px]" aria-hidden="true" />}>
          <ChessNewsHomeSection onOpenNewsPage={() => onNavigateTab('news')} />
        </Suspense>
      </div>

      {/* Editorial Overview & FAQ Footer exclusively on Home (/) */}
      <div className="contain-below-fold">
        <Suspense fallback={null}>
          <EditorialFooter
            onAnalyzeClick={() => {
              onNavigateTab('review');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenOpeningsTrainer={() => {
              onNavigateTab('openings', 'openings');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenEloCalculator={onOpenEloCalculator}
            onOpenPuzzles={() => {
              onNavigateTab('rush');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onQuickImportClick={onOpenImportModal}
          />
        </Suspense>
      </div>
    </div>
  );
});

HomeAnalyzeView.displayName = 'HomeAnalyzeView';
