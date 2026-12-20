import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Globe, RefreshCw, Trophy } from 'lucide-react';
import {
  CHESS_NEWS_CATEGORIES,
  ChessNewsCategory,
  ChessNewsItem,
} from '../types/news';
import { useChessNews, useChessResultsTournaments } from '../hooks/useChessNews';
import { DURATION_FAST, DURATION_PANEL, EASE_OUT_CRISP, SPRING_CRISP } from '../lib/motionTokens';

const CATEGORY_TILE_STYLE: Record<
  ChessNewsCategory,
  { glyph: string; surface: string; ink: string; label: string }
> = {
  '2500+ Elite': {
    glyph: '♛',
    surface: 'bg-[#EEF4FC] dark:bg-[#1C2533]',
    ink: 'text-[#1D5EC9] dark:text-[#93C5FD]',
    label: '2500+ Grandmasters',
  },
  Prodigies: {
    glyph: '♞',
    surface: 'bg-[#FDF4EC] dark:bg-[#2B231C]',
    ink: 'text-[#C2410C] dark:text-[#FDBA74]',
    label: 'Chess Prodigies',
  },
  Championships: {
    glyph: '♔',
    surface: 'bg-[#F4F5F7] dark:bg-[#23272D]',
    ink: 'text-[#1E293B] dark:text-[#E2E8F0]',
    label: 'Championship Desk',
  },
  Tournaments: {
    glyph: '♖',
    surface: 'bg-[#F1F5F4] dark:bg-[#1F2625]',
    ink: 'text-[#1E3A34] dark:text-[#CBD5E1]',
    label: 'Tournament Desk',
  },
};

function formatNewsDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

interface NewsImageProps {
  src: string | null;
  alt: string;
  category: ChessNewsCategory;
  aspectClass: string;
  lead?: boolean;
}

const CATEGORY_FALLBACK_IMAGE: Record<ChessNewsCategory, string> = {
  '2500+ Elite': '/src/assets/images/news_elite_2700_1797670431642.jpg',
  Prodigies: '/src/assets/images/news_chess_prodigy_1797670433101.jpg',
  Championships: '/src/assets/images/news_super_rapid_1797670431456.jpg',
  Tournaments: '/src/assets/images/news_london_masters_1797670428293.jpg',
};

const NewsImage: React.FC<NewsImageProps> = ({
  src,
  alt,
  category,
  aspectClass,
  lead = false,
}) => {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const style = CATEGORY_TILE_STYLE[category];
  const fallbackSrc = CATEGORY_FALLBACK_IMAGE[category];
  const resolvedSrc = !src || failed ? fallbackSrc : src;

  if (fallbackFailed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative w-full ${aspectClass} ${style.surface} border border-[#E2E8F0] dark:border-[#2F3338] flex flex-col items-center justify-center p-4 text-center select-none overflow-hidden`}
      >
        <span
          aria-hidden="true"
          className={`${
            lead ? 'text-5xl sm:text-6xl' : 'text-3xl'
          } leading-none opacity-80 ${style.ink} font-editorial-display`}
        >
          {style.glyph}
        </span>
        <span
          className={`mt-2 ${
            lead ? 'text-xs' : 'text-[10.5px]'
          } font-medium tracking-wide text-[#64748B] dark:text-[#94A3B8]`}
        >
          {style.label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${aspectClass} overflow-hidden bg-[#F1F5F9] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2F3338]`}
    >
      <img
        src={resolvedSrc}
        alt={alt}
        loading={lead ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!failed && src) setFailed(true);
          else setFallbackFailed(true);
        }}
        className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.025]"
      />
    </div>
  );
};

const LeadStoryCard: React.FC<{ item: ChessNewsItem }> = ({ item }) => (
  <article className="group grid grid-cols-1 lg:grid-cols-[1.22fr_1fr] gap-0 rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] overflow-hidden transition-[border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#CBD5E1] dark:hover:border-[#4B5563]">
    <a
      href={item.sourceUrl}
      target="_blank"
      rel="noreferrer noopener"
      className="block min-w-0 p-3 sm:p-4 lg:pr-0"
    >
      <div className="rounded-xl overflow-hidden">
        <NewsImage
          src={item.imageUrl}
          alt={item.imageAlt}
          category={item.category}
          aspectClass="aspect-video"
          lead
        />
      </div>
    </a>

    <div className="flex flex-col justify-center p-5 sm:p-7 lg:p-8 space-y-3.5 min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
        <span className="text-[#0F172A] dark:text-[#E2E8F0] font-semibold">
          {item.category}
        </span>
        <span aria-hidden="true">·</span>
        <span>{item.sourceName}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.publishedAt} className="tabular-nums">
          {formatNewsDate(item.publishedAt)}
        </time>
      </div>

      <h3 className="font-editorial-display text-2xl sm:text-[28px] lg:text-[31px] font-bold tracking-[-0.015em] leading-[1.18] text-[#0F172A] dark:text-[#F8FAFC] [text-wrap:balance]">
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="hover:underline decoration-1 underline-offset-4"
        >
          {item.title}
        </a>
      </h3>

      <p className="text-[14.5px] sm:text-[15px] font-normal text-[#475569] dark:text-[#CBD5E1] leading-[1.62] max-w-[60ch]">
        {item.summary}
      </p>

      <div className="pt-1">
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#1D5EC9] dark:hover:text-[#93C5FD] transition-colors whitespace-nowrap"
        >
          <span>Read source</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>
    </div>
  </article>
);

const SecondaryStoryCard: React.FC<{ item: ChessNewsItem }> = ({ item }) => (
  <article className="group flex items-start gap-4 p-4 rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] transition-[border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[2px] hover:border-[#CBD5E1] dark:hover:border-[#4B5563]">
    <a
      href={item.sourceUrl}
      target="_blank"
      rel="noreferrer noopener"
      tabIndex={-1}
      aria-hidden="true"
      className="w-[104px] sm:w-[124px] shrink-0 rounded-xl overflow-hidden block"
    >
      <NewsImage
        src={item.imageUrl}
        alt={item.imageAlt}
        category={item.category}
        aspectClass="aspect-[4/3]"
      />
    </a>

    <div className="min-w-0 flex-1 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
        <span className="text-[#334155] dark:text-[#CBD5E1] font-semibold">
          {item.category}
        </span>
        <span aria-hidden="true">·</span>
        <span>{item.sourceName}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.publishedAt} className="tabular-nums">
          {formatNewsDate(item.publishedAt)}
        </time>
      </div>

      <h3 className="font-editorial-display text-[16px] sm:text-[17px] font-bold leading-[1.28] text-[#0F172A] dark:text-[#F8FAFC]">
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="hover:underline decoration-1 underline-offset-4"
        >
          {item.title}
        </a>
      </h3>

      <p className="text-[13px] font-normal text-[#475569] dark:text-[#B4B9C0] leading-[1.52] line-clamp-3">
        {item.summary}
      </p>

      <a
        href={item.sourceUrl}
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex items-center gap-1 pt-0.5 text-[12px] font-semibold text-[#0F172A] dark:text-[#E2E8F0] hover:text-[#1D5EC9] dark:hover:text-[#93C5FD] transition-colors whitespace-nowrap"
      >
        <span>Read source</span>
        <ArrowUpRight className="w-3 h-3 shrink-0" />
      </a>
    </div>
  </article>
);

const NewsSkeleton: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="space-y-4 animate-pulse" aria-hidden="true">
    <div className="rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-4 grid grid-cols-1 lg:grid-cols-[1.22fr_1fr] gap-6">
      <div className="aspect-video rounded-xl bg-[#F1F5F9] dark:bg-[#2A2E33]" />
      <div className="flex flex-col justify-center space-y-3">
        <div className="h-3.5 w-36 rounded bg-[#E2E8F0] dark:bg-[#2F3338]" />
        <div className="h-7 w-full rounded bg-[#E2E8F0] dark:bg-[#2F3338]" />
        <div className="h-7 w-4/5 rounded bg-[#E2E8F0] dark:bg-[#2F3338]" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] dark:bg-[#2A2E33]" />
      </div>
    </div>
    {!compact && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-4 flex gap-4"
          >
            <div className="w-[120px] aspect-[4/3] rounded-xl bg-[#F1F5F9] dark:bg-[#2A2E33] shrink-0" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3 w-28 rounded bg-[#E2E8F0] dark:bg-[#2F3338]" />
              <div className="h-4 w-full rounded bg-[#E2E8F0] dark:bg-[#2F3338]" />
              <div className="h-3.5 w-4/5 rounded bg-[#F1F5F9] dark:bg-[#2A2E33]" />
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

/**
 * Compact Chess News section for the Home page.
 * Shows 1 lead story + up to 3 compact secondary stories, linking directly to /news.
 */
export const ChessNewsHomeSection: React.FC<{ onOpenNewsPage: () => void }> = ({
  onOpenNewsPage,
}) => {
  const { items, loading, error, lastUpdated } = useChessNews();

  if (!loading && (error || items.length === 0)) {
    return null;
  }

  const lead = items[0];
  const secondary = items.slice(1, 4);

  return (
    <section
      aria-labelledby="chess-news-home-heading"
      className="max-w-[1380px] mx-auto w-full px-4 sm:px-6 pb-14 sm:pb-16"
    >
      <div className="rounded-[26px] bg-[#F8FAFC] dark:bg-[#191B1E] border border-[#E2E8F0] dark:border-[#33363B] p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#2E3238] pb-4">
          <div className="space-y-1">
            <h2
              id="chess-news-home-heading"
              className="font-editorial-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Chess News
            </h2>
            <p className="text-[13px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Updated daily · Featuring 2500+ grandmasters &amp; chess prodigies
              {lastUpdated ? ` · Synced ${formatNewsDate(lastUpdated)}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenNewsPage();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#23272C] border border-[#E2E8F0] dark:border-[#3A3F45] hover:border-[#CBD5E1] dark:hover:border-[#525861] text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <span>All news</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        {loading ? (
          <NewsSkeleton compact />
        ) : (
          <div className="space-y-4">
            {lead && <LeadStoryCard item={lead} />}
            {secondary.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {secondary.map((item) => (
                  <article
                    key={item.id}
                    className="group flex flex-col justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] transition-[border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[2px] hover:border-[#CBD5E1] dark:hover:border-[#4B5563]"
                  >
                    <div className="space-y-2">
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        tabIndex={-1}
                        aria-hidden="true"
                        className="block rounded-xl overflow-hidden"
                      >
                        <NewsImage
                          src={item.imageUrl}
                          alt={item.imageAlt}
                          category={item.category}
                          aspectClass="aspect-[4/3]"
                        />
                      </a>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        <span className="text-[#334155] dark:text-[#CBD5E1] font-semibold">
                          {item.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.sourceName}</span>
                      </div>
                      <h3 className="font-editorial-display text-[17px] font-bold leading-[1.28] text-[#0F172A] dark:text-[#F8FAFC]">
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="hover:underline decoration-1 underline-offset-4"
                        >
                          {item.title}
                        </a>
                      </h3>
                      <p className="text-[13px] font-normal text-[#475569] dark:text-[#B4B9C0] leading-[1.52] line-clamp-2">
                        {item.summary}
                      </p>
                    </div>
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0F172A] dark:text-[#E2E8F0] hover:text-[#1D5EC9] dark:hover:text-[#93C5FD] transition-colors whitespace-nowrap"
                    >
                      <span>Read source</span>
                      <ArrowUpRight className="w-3 h-3 shrink-0" />
                    </a>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

/**
 * Full /news editorial page: 1 lead story + up to 9 compact secondary cards,
 * with category filtering, calm typographic fallbacks, and clean metadata.
 */
export const ChessNewsPage: React.FC = () => {
  const { items, loading, error, lastUpdated, reload } = useChessNews();
  const {
    fide: fideTournaments,
    recent: recentTournaments,
    loading: tournamentsLoading,
    reload: reloadTournaments,
  } = useChessResultsTournaments();
  const [selectedCategory, setSelectedCategory] = useState<'All' | ChessNewsCategory>('All');
  const [tournamentScope, setTournamentScope] = useState<'fide' | 'worldwide'>('fide');

  const filteredItems = useMemo(() => {
    const capped = items.slice(0, 12);
    if (selectedCategory === 'All') return capped;
    return capped.filter((item) => item.category === selectedCategory);
  }, [items, selectedCategory]);

  const lead = filteredItems[0] ?? null;
  const secondary = filteredItems.slice(1, 12);
  const displayedTournaments = useMemo(
    () => (tournamentScope === 'fide' && fideTournaments.length > 0 ? fideTournaments : recentTournaments).slice(0, 10),
    [tournamentScope, fideTournaments, recentTournaments]
  );

  return (
    <div className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-6 sm:py-9 space-y-7 min-w-0">
      {/* Editorial Masthead */}
      <header className="space-y-4 border-b border-[#E2E8F0] dark:border-[#33363B] pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Updated Daily · Chess.com News &amp; Chess-Results.com Tournaments
              {lastUpdated ? ` · Updated ${formatNewsDate(lastUpdated)}` : ''}
            </div>
            <h1 className="font-editorial-display text-3xl sm:text-5xl font-bold tracking-[-0.02em] leading-[1.08] text-[#0F172A] dark:text-[#F8FAFC] [text-wrap:balance]">
              Chess News
            </h1>
            <p className="text-[14.5px] sm:text-[15.5px] font-normal text-[#475569] dark:text-[#CBD5E1] max-w-2xl leading-relaxed">
              Fresh daily coverage from Chess.com, 2500+ grandmasters, rising chess prodigies, world championships, and live tournament results from Chess-Results.com.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              reload();
              reloadTournaments();
            }}
            disabled={loading || tournamentsLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] hover:border-[#CBD5E1] dark:hover:border-[#4B5563] text-[12.5px] font-semibold text-[#334155] dark:text-[#E2E8F0] cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || tournamentsLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Interactive Category Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter chess news by category"
          className="flex flex-wrap items-center gap-1.5 pt-1"
        >
          {(['All', ...CHESS_NEWS_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`relative px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-white dark:text-[#0F172A]'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#262A30]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="news-category-filter-pill"
                    transition={SPRING_CRISP}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-[#0F172A] dark:bg-[#F1F5F9]"
                  />
                )}
                <span className="relative z-10">{cat}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* States: Loading / Error / Empty / Stories */}
      {loading ? (
        <NewsSkeleton />
      ) : error ? (
        <div className="rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-8 text-center space-y-3">
          <h2 className="font-editorial-display text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Unable to load today&apos;s digest
          </h2>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
            {error}
          </p>
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] text-xs font-semibold cursor-pointer"
          >
            <span>Try again</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-8 text-center space-y-2">
          <h2 className="font-editorial-display text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            No stories in {selectedCategory}
          </h2>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            Choose another category to read the rest of today&apos;s digest.
          </p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedCategory}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: DURATION_PANEL, ease: EASE_OUT_CRISP }}
            className="space-y-6"
          >
            {lead && <LeadStoryCard item={lead} />}

            {secondary.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] pt-1">
                  <span>More stories</span>
                  <span className="tabular-nums">{secondary.length} items</span>
                </div>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  {secondary.map((item) => (
                    <SecondaryStoryCard key={item.id} item={item} />
                  ))}
                </motion.div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      )}
      {(selectedCategory === 'All' || selectedCategory === 'Tournaments') &&
        (tournamentsLoading || displayedTournaments.length > 0) && (
          <section
            aria-labelledby="chess-results-tournaments-heading"
            className="rounded-2xl bg-[#F8FAFC] dark:bg-[#191B1E] border border-[#E2E8F0] dark:border-[#33363B] p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#2E3238] pb-3.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#1D5EC9] dark:text-[#93C5FD]" />
                  <h2
                    id="chess-results-tournaments-heading"
                    className="font-editorial-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Live Tournaments · Chess-Results.com
                  </h2>
                </div>
                <p className="text-[12.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Real-time pairings, standings, and Swiss tables directly from Chess-Results
                </p>
              </div>

              <div className="inline-flex items-center gap-1 rounded-xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-1">
                <button
                  type="button"
                  onClick={() => setTournamentScope('fide')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                    tournamentScope === 'fide'
                      ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  <Trophy className="w-3 h-3" />
                  <span>FIDE Major</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTournamentScope('worldwide')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                    tournamentScope === 'worldwide'
                      ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  <Globe className="w-3 h-3" />
                  <span>Worldwide</span>
                </button>
              </div>
            </div>

            {tournamentsLoading && displayedTournaments.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 animate-pulse">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-[68px] rounded-xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {displayedTournaments.map((t) => (
                  <a
                    key={t.id}
                    href={t.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="group flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] hover:border-[#CBD5E1] dark:hover:border-[#4B5563] px-3.5 py-3 transition-colors min-w-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate group-hover:underline decoration-1 underline-offset-4">
                        {t.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        <span className="font-semibold text-[#1D5EC9] dark:text-[#93C5FD]">
                          {t.federation}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t.timeControlLabel}</span>
                        {t.updatedAgo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Updated {t.updatedAgo}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 shrink-0 text-[#64748B] group-hover:text-[#1D5EC9] dark:group-hover:text-[#93C5FD] transition-colors" />
                  </a>
                ))}
              </div>
            )}
          </section>
        )}
    </div>
  );
};
