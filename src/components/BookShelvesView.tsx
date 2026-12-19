import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRightCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  LayoutGrid,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  BookShelfCategory,
  FREE_CHESS_BOOKS,
  FreeChessBook,
} from '../data/freeChessBooks';
import { BoardThemeId } from '../types/chess';
import { BookReaderModal } from './BookReaderModal';
import { BookCover } from './BookCover';
import { ChessBoard } from './ChessBoard';
import { useBookCovers } from '../hooks/useBookCovers';
import { useDebouncedValue, useViewportActive } from '../lib/motionTokens';

interface BookShelvesViewProps {
  boardTheme: BoardThemeId;
  embedded?: boolean;
}

const SHELF_CATEGORIES: Array<'All' | BookShelfCategory> = [
  'All',
  'Foundations & Strategy',
  'Middlegame & Tactics',
  'Openings & Classics',
];

function getBookReadMinutes(pageCount: number): number {
  return Math.max(8, Math.round(pageCount / 22));
}

function getBookGenres(book: FreeChessBook): string[] {
  const raw = [
    book.category,
    book.shelf,
    book.level,
    book.pageCount >= 400 ? 'Complete Treatise' : 'Concise Guide',
    book.iaId ? 'Original Scans' : 'Curated Edition',
    'Chess Classics',
    'Interactive Diagrams',
    'Free PDF',
  ];
  return Array.from(new Set(raw.filter(Boolean))).slice(0, 8);
}

function getBookEditionLabel(book: FreeChessBook): string {
  const yearNum = parseInt(book.year, 10);
  if (Number.isFinite(yearNum) && yearNum < 1940) return 'Timeless Classic';
  if (Number.isFinite(yearNum) && yearNum < 1980) return 'Golden Era';
  return 'Modern Study';
}

const SparkleDots = [
  { left: '16%', bottom: '18%', size: 6, delay: '0s' },
  { left: '34%', bottom: '28%', size: 5, delay: '1.1s' },
  { left: '52%', bottom: '12%', size: 7, delay: '2.2s' },
  { left: '68%', bottom: '24%', size: 5, delay: '0.6s' },
  { left: '84%', bottom: '16%', size: 6, delay: '1.7s' },
];

export const BookShelvesView: React.FC<BookShelvesViewProps> = ({
  boardTheme,
  embedded = false,
}) => {
  const [selectedShelf, setSelectedShelf] = useState<'All' | BookShelfCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 180);
  const [activeBook, setActiveBook] = useState<FreeChessBook | null>(null);
  const [downloadedBookIds, setDownloadedBookIds] = useState<Record<string, boolean>>({});
  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const libraryGridRef = useRef<HTMLDivElement | null>(null);
  const { ref: heroBannerRef, inView: heroBannerInView } = useViewportActive<HTMLDivElement>();
  const bookCovers = useBookCovers();

  const booksOver80Pages = useMemo(
    () => FREE_CHESS_BOOKS.filter((b) => b.pageCount > 80),
    []
  );

  const [featuredBookId, setFeaturedBookId] = useState<string>(
    () => booksOver80Pages[0]?.id ?? ''
  );
  const [previewChapterIdx, setPreviewChapterIdx] = useState(0);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('love_chess_downloaded_books') || '{}');
      if (saved && typeof saved === 'object') {
        setDownloadedBookIds(saved as Record<string, boolean>);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleBookDownloaded = useCallback((bookId: string) => {
    setDownloadedBookIds((prev) => {
      const next = { ...prev, [bookId]: true };
      try {
        localStorage.setItem('love_chess_downloaded_books', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const filteredBooks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return booksOver80Pages.filter((book) => {
      if (selectedShelf !== 'All' && book.shelf !== selectedShelf) return false;
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.category.toLowerCase().includes(q) ||
        book.shelf.toLowerCase().includes(q) ||
        book.description.toLowerCase().includes(q)
      );
    });
  }, [booksOver80Pages, selectedShelf, debouncedSearch]);

  const featuredBook = useMemo(() => {
    return (
      booksOver80Pages.find((b) => b.id === featuredBookId) ||
      filteredBooks[0] ||
      booksOver80Pages[0] ||
      null
    );
  }, [booksOver80Pages, featuredBookId, filteredBooks]);

  useEffect(() => {
    setPreviewChapterIdx(0);
  }, [featuredBook?.id]);

  const handleSelectFeaturedBook = useCallback((book: FreeChessBook, scrollUp = false) => {
    setFeaturedBookId(book.id);
    setPreviewChapterIdx(0);
    if (scrollUp && spotlightRef.current) {
      spotlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const previewChapters = featuredBook?.chapters ?? [];
  const activeChapter = previewChapters[previewChapterIdx] ?? previewChapters[0] ?? null;
  const featuredGenres = featuredBook ? getBookGenres(featuredBook) : [];
  const isFeaturedDownloaded = featuredBook ? Boolean(downloadedBookIds[featuredBook.id]) : false;

  // Quick picks for the animated reading hero floating cards
  const floatingPickA = booksOver80Pages[0] ?? null;
  const floatingPickB = booksOver80Pages[1] ?? null;

  return (
    <section
      aria-label="Chess Library and Reader"
      className={
        embedded
          ? 'pt-6 mt-6 border-t border-[#DCE2E8] dark:border-white/10'
          : 'max-w-[1360px] mx-auto w-full px-3 sm:px-6 py-4 sm:py-6'
      }
    >
      {/* Editorial Brieflane-Inspired Shell: Dark Hero Stage + Crisp White Reading Sheet */}
      <div
        ref={spotlightRef}
        className="rounded-[28px] bg-[#161719] border border-black/10 dark:border-white/[0.08] shadow-[0_32px_90px_-30px_rgba(0,0,0,0.55)] overflow-hidden"
      >
        {/* Subtle top ambient radial sheen */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/4 w-[520px] h-[340px] rounded-full bg-white/[0.04] blur-3xl"
          />

          {/* Top Editorial Bar (matching Brieflane header) */}
          <header className="relative z-10 px-5 sm:px-8 lg:px-12 pt-5 pb-4 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setSelectedShelf('All');
                setSearchQuery('');
              }}
              className="flex items-center gap-2.5 text-white cursor-pointer group shrink-0"
            >
              <svg
                width="26"
                height="22"
                viewBox="0 0 26 22"
                fill="none"
                aria-hidden="true"
                className="transition-transform group-hover:scale-105"
              >
                <rect x="2" y="2" width="16" height="4.5" rx="2.2" fill="#FFFFFF" />
                <rect x="5" y="8.75" width="19" height="4.5" rx="2.2" fill="#FFFFFF" fillOpacity="0.9" />
                <rect x="2" y="15.5" width="15" height="4.5" rx="2.2" fill="#FFFFFF" fillOpacity="0.72" />
              </svg>
              <span className="font-display text-[19px] font-black tracking-tight">
                LoveChess Books
              </span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchQuery.trim() && filteredBooks[0]) {
                  handleSelectFeaturedBook(filteredBooks[0], false);
                  libraryGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className="relative flex-1 min-w-[220px] max-w-md mx-auto sm:mx-0"
            >
              <LayoutGrid className="w-4 h-4 text-[#9ca3af] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by author, genre or title"
                aria-label="Search chess books by author, genre or title"
                className="w-full h-10 pl-10 pr-10 rounded-full bg-white/[0.08] hover:bg-white/[0.11] focus:bg-white/[0.12] border border-white/[0.08] focus:border-white/25 text-xs sm:text-[13px] font-medium text-white placeholder:text-[#9ca3af] focus:outline-none transition-colors"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#9ca3af] hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              ) : (
                <Search className="w-3.5 h-3.5 text-[#71717a] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </form>

            <button
              type="button"
              onClick={() => libraryGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-bold text-[#e5e7eb] transition-colors cursor-pointer shrink-0 tabular-nums"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              <span>{booksOver80Pages.length} Volumes</span>
            </button>
          </header>

          {/* Animated Reading Room Showcase Banner (user artwork image_c6e48e16.png) */}
          <div ref={heroBannerRef} data-in-view={heroBannerInView ? 'true' : 'false'} className="relative z-10 px-5 sm:px-8 lg:px-12 pb-8">
            <div className="relative h-[190px] sm:h-[230px] lg:h-[255px] rounded-[22px] overflow-hidden border border-white/[0.09] bg-[#2a231c] shadow-[0_24px_50px_-20px_rgba(0,0,0,0.6)]">
              <img
                src="/assets/aistudio/image_c6e48e16.png"
                alt="Illustrated reader surrounded by floating classic books"
                decoding="async"
                className="w-full h-full object-cover object-[50%_38%] animate-book-hero-drift select-none pointer-events-none"
                draggable={false}
              />

              {/* Subtle warm breathing lamp glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_48%_32%,rgba(255,244,214,0.34),transparent_52%)] animate-book-glow"
              />

              {/* Floating golden page dust particles */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {SparkleDots.map((dot, idx) => (
                  <span
                    key={idx}
                    style={{
                      left: dot.left,
                      bottom: dot.bottom,
                      width: dot.size,
                      height: dot.size,
                      animationDelay: dot.delay,
                    }}
                    className="absolute rounded-full bg-amber-100/90 shadow-[0_0_10px_rgba(253,230,138,0.85)] animate-book-sparkle"
                  />
                ))}
              </div>

              {/* Floating interactive classic picks framing the scene edges */}
              {floatingPickA && (
                <button
                  type="button"
                  onClick={() => handleSelectFeaturedBook(floatingPickA, false)}
                  className="hidden md:flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#161719]/80 hover:bg-[#161719]/95 border border-white/15 shadow-lg text-left absolute left-5 top-5 animate-book-card-a cursor-pointer transition-colors max-w-[210px]"
                >
                  <span className="text-lg leading-none text-amber-300 shrink-0">
                    {floatingPickA.coverMotif || '♔'}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-white truncate">
                      {floatingPickA.title}
                    </span>
                    <span className="block text-[10px] text-[#cbd5e1] truncate">
                      {floatingPickA.pageCount} pages · {floatingPickA.year}
                    </span>
                  </span>
                </button>
              )}

              {floatingPickB && (
                <button
                  type="button"
                  onClick={() => handleSelectFeaturedBook(floatingPickB, false)}
                  className="hidden md:flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#161719]/80 hover:bg-[#161719]/95 border border-white/15 shadow-lg text-left absolute right-5 top-6 animate-book-card-b cursor-pointer transition-colors max-w-[210px]"
                >
                  <span className="text-lg leading-none text-emerald-300 shrink-0">
                    {floatingPickB.coverMotif || '♘'}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-white truncate">
                      {floatingPickB.title}
                    </span>
                    <span className="block text-[10px] text-[#cbd5e1] truncate">
                      {floatingPickB.pageCount} pages · {floatingPickB.year}
                    </span>
                  </span>
                </button>
              )}

              {/* Bottom editorial caption gradient */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#161719]/90 via-[#161719]/45 to-transparent" />
              <div className="absolute inset-x-5 sm:inset-x-6 bottom-3.5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div className="text-xs font-label font-extrabold tracking-wide text-amber-300">
                    Animated Reading Room
                  </div>
                  <p className="font-editorial-display text-lg sm:text-xl font-bold text-white drop-shadow-sm">
                    Classic Chess Volumes, Typeset to Read
                  </p>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/90 bg-black/40 border border-white/15 px-3 py-1 rounded-full">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  <span>Full pages, scans &amp; diagrams</span>
                </span>
              </div>
            </div>
          </div>

          {/* Featured Book Spotlight (Brieflane Dark Two-Column Layout) */}
          {featuredBook && (
            <div className="relative z-10 px-5 sm:px-8 lg:px-12 pb-12 sm:pb-16 grid grid-cols-1 md:grid-cols-[290px_minmax(0,1fr)] lg:grid-cols-[330px_minmax(0,1fr)] gap-8 lg:gap-14 items-center">
              {/* Left Cover Pedestal */}
              <motion.button
                key={featuredBook.id}
                type="button"
                initial={{ opacity: 0.7, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => setActiveBook(featuredBook)}
                aria-label={`Open ${featuredBook.title} reader`}
                className="group relative aspect-[4/4.6] w-full max-w-[330px] mx-auto rounded-[22px] bg-[#242628] border border-white/[0.06] overflow-hidden flex items-center justify-center p-8 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
              >
                {/* Decorative soft circular spotlight arcs matching Brieflane */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-white/[0.04]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-28 -left-20 w-72 h-72 rounded-full bg-white/[0.03]"
                />

                {/* Editorial 3:4 Book Cover */}
                <div className="relative w-[184px] sm:w-[206px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <BookCover
                    slug={featuredBook.id}
                    title={featuredBook.title}
                    author={featuredBook.author}
                    year={featuredBook.year}
                    coverUrl={bookCovers[featuredBook.id]?.coverUrl ?? null}
                    size="lg"
                    className="w-full shadow-[0_22px_40px_-14px_rgba(0,0,0,0.65)]"
                  />
                </div>
              </motion.button>

              {/* Right Details Column */}
              <motion.div
                key={`meta-${featuredBook.id}`}
                initial={{ opacity: 0.65, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5 text-white min-w-0"
              >
                <div className="space-y-2">
                  <div className="text-sm font-medium text-[#9ca3af] tracking-wide">
                    {featuredBook.author}
                  </div>
                  <h2 className="font-editorial-display text-3xl sm:text-4xl lg:text-[48px] font-bold leading-[1.06] tracking-[-0.02em] text-white">
                    {featuredBook.title}
                  </h2>
                </div>

                {/* Metadata Badges */}
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/[0.06] text-[#e5e7eb] tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#d1d5db]" />
                    <span>
                      {getBookReadMinutes(featuredBook.pageCount)} min digest · {featuredBook.pageCount} pages
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/[0.06] text-[#e5e7eb]">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    <span>{getBookEditionLabel(featuredBook)}</span>
                    <span className="text-[#9ca3af] font-normal">({featuredBook.year})</span>
                  </span>

                  {isFeaturedDownloaded && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Downloaded</span>
                    </span>
                  )}
                </div>

                {/* Genres Pills */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#9ca3af]">Genres &amp; Topics</div>
                  <div className="flex flex-wrap gap-2">
                    {featuredGenres.map((genre) => (
                      <span
                        key={genre}
                        className="px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/[0.06] text-[12px] font-medium text-[#d1d5db]"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Primary White CTA & Secondary Actions */}
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveBook(featuredBook)}
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-full bg-white hover:bg-[#f3f4f6] text-[#141416] text-[13.5px] font-display font-bold shadow-[0_8px_24px_rgba(255,255,255,0.14)] transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>
                      {isFeaturedDownloaded
                        ? 'Open Book Reader'
                        : `Read Full Book (${featuredBook.pageCount}p)`}
                    </span>
                  </button>

                  <a
                    href={featuredBook.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-white text-[13px] font-bold transition-colors whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4" />
                    <span>PDF</span>
                  </a>

                  <a
                    href={featuredBook.archiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 py-2.5 rounded-full text-[#9ca3af] hover:text-white text-[13px] font-semibold transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Archive</span>
                  </a>
                </div>
              </motion.div>
            </div>
          )}
        </div>

        {/* Crisp White Rounded-Top Editorial Reading Sheet (matching Brieflane bottom sheet) */}
        <div className="relative z-20 bg-white text-[#18181b] rounded-t-[32px] px-5 sm:px-8 lg:px-12 pt-10 pb-12 space-y-12">
          {/* Table of Contents + Editorial Serif Reading Area */}
          {featuredBook && activeChapter && (
            <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8 lg:gap-12 items-start">
              {/* Left Sticky Table of Contents */}
              <aside className="lg:sticky lg:top-6 bg-[#fafafa] border border-[#ececee] rounded-2xl p-5 space-y-3.5">
                <div className="text-[13px] font-display font-bold text-[#111827] tracking-tight">
                  Table of Contents
                </div>

                <nav aria-label="Book chapter outline" className="space-y-1">
                  {previewChapters.map((ch, idx) => {
                    const isActive = idx === previewChapterIdx;
                    return (
                      <button
                        key={`${featuredBook.id}-ch-${ch.number}`}
                        type="button"
                        onClick={() => setPreviewChapterIdx(idx)}
                        className={`w-full text-left flex items-start gap-2 px-2 py-1.5 rounded-lg text-[13px] leading-snug transition-colors cursor-pointer ${
                          isActive
                            ? 'text-[#111827] font-bold bg-white shadow-xs border border-[#e5e7eb]'
                            : 'text-[#71717a] hover:text-[#18181b] hover:bg-black/[0.03] font-medium'
                        }`}
                      >
                        {isActive && (
                          <ArrowRightCircle className="w-4 h-4 text-[#111827] shrink-0 mt-0.5 fill-[#111827] stroke-white" />
                        )}
                        <span className="min-w-0">
                          {ch.number}. {ch.title}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setActiveBook(featuredBook)}
                    className="w-full text-left flex items-center gap-2 px-2 pt-2.5 mt-2 border-t border-[#e5e7eb] text-[12.5px] font-bold text-[#18181b] hover:underline cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Read all {featuredBook.pageCount} pages →</span>
                  </button>
                </nav>
              </aside>

              {/* Right Editorial Prose + Interactive Diagram */}
              <motion.article
                key={`${featuredBook.id}-preview-${activeChapter.number}`}
                initial={{ opacity: 0.6, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-[760px] space-y-6"
              >
                {/* Big editorial serif lead paragraph matching Brieflane */}
                <p className="font-editorial-body text-[21px] sm:text-[25px] leading-[1.55] font-medium text-[#111827] tracking-[-0.01em]">
                  {activeChapter.paragraphs[0] || featuredBook.description}
                </p>

                {/* Chapter Title Subhead */}
                <div className="pt-1 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#e5e7eb] pb-3">
                  <h3 className="font-editorial-display text-xl sm:text-2xl font-bold text-[#18181b]">
                    {activeChapter.number}. {activeChapter.title}
                  </h3>
                  <span className="text-xs font-mono font-semibold text-[#71717a]">
                    {activeChapter.subtitle}
                  </span>
                </div>

                {/* Body Prose */}
                <div className="space-y-4 font-editorial-body text-[16.5px] sm:text-[17.5px] leading-[1.82] text-[#27272a]">
                  {activeChapter.paragraphs.slice(1).map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                  <p className="text-[#52525b]">{featuredBook.description}</p>
                </div>

                {/* Embedded Diagram Plate + Coach Takeaway */}
                <div className="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-5 items-center bg-[#f8f7f4] border border-[#e7e5e0] rounded-2xl p-4 sm:p-5">
                  <div className="w-full max-w-[240px] mx-auto rounded-lg overflow-hidden shadow-sm pointer-events-none border border-[#d6d3cb]">
                    <ChessBoard fen={activeChapter.fen} theme={boardTheme} interactive={false} />
                  </div>
                  <div className="space-y-2.5">
                    <div className="text-xs font-label font-extrabold tracking-wide text-[#71717a]">
                      Diagram Plate {activeChapter.number}
                    </div>
                    <p className="font-editorial-body italic text-[14px] leading-relaxed text-[#3f3f46]">
                      {activeChapter.diagramCaption}
                    </p>
                    <div className="pt-2 border-t border-[#e5e3dc]">
                      <div className="text-[11px] font-display font-extrabold uppercase tracking-wider text-[#15803d] mb-1">
                        Key Takeaway
                      </div>
                      <p className="text-[13.5px] font-medium leading-relaxed text-[#18181b]">
                        {activeChapter.coachTakeaway}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Chapter Navigation Footer */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={previewChapterIdx <= 0}
                      onClick={() => setPreviewChapterIdx((p) => Math.max(0, p - 1))}
                      className="inline-flex items-center gap-1 h-10 px-4 rounded-full bg-[#f4f4f5] hover:bg-[#e4e4e7] disabled:opacity-40 text-xs font-bold text-[#18181b] transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={previewChapterIdx >= previewChapters.length - 1}
                      onClick={() =>
                        setPreviewChapterIdx((p) => Math.min(previewChapters.length - 1, p + 1))
                      }
                      className="inline-flex items-center gap-1 h-10 px-4 rounded-full bg-[#f4f4f5] hover:bg-[#e4e4e7] disabled:opacity-40 text-xs font-bold text-[#18181b] transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <span>Next Chapter</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveBook(featuredBook)}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#161719] hover:bg-[#27272a] text-white text-xs font-display font-bold transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Open Full Page Reader</span>
                  </button>
                </div>
              </motion.article>
            </div>
          )}

          {/* Full Library Shelves Grid */}
          <div
            ref={libraryGridRef}
            className="pt-10 border-t border-[#e5e7eb] space-y-6 scroll-mt-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-label font-extrabold tracking-wide text-[#71717a]">
                  Complete Collection · {filteredBooks.length} of {booksOver80Pages.length} Volumes
                </div>
                <h3 className="font-editorial-display text-2xl sm:text-3xl font-bold text-[#111827] tracking-tight">
                  Browse the Library
                </h3>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 p-1 bg-[#f4f4f5] rounded-full overflow-x-auto max-w-full">
                {SHELF_CATEGORIES.map((cat) => {
                  const active = selectedShelf === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedShelf(cat)}
                      className={`h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#161719] text-white shadow-xs'
                          : 'text-[#52525b] hover:text-[#111827]'
                      }`}
                    >
                      {cat === 'All' ? 'All Books' : cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredBooks.length === 0 ? (
              <div className="bg-[#fafafa] border border-[#e5e7eb] rounded-2xl p-10 text-center space-y-2">
                <p className="font-editorial-display text-lg font-bold text-[#18181b]">
                  No books match &ldquo;{searchQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedShelf('All');
                  }}
                  className="text-xs font-bold text-[#2563eb] hover:underline cursor-pointer"
                >
                  Reset filters and show all {booksOver80Pages.length} volumes
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredBooks.map((book) => {
                  const isSelected = featuredBook?.id === book.id;
                  const isDownloaded = Boolean(downloadedBookIds[book.id]);
                  return (
                    <article
                      key={book.id}
                      onClick={() => handleSelectFeaturedBook(book, true)}
                      className={`group rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                        isSelected
                          ? 'bg-[#f8f9fb] border-[#161719] shadow-sm'
                          : 'bg-white border-[#e5e7eb] hover:border-[#a1a1aa] hover:shadow-md'
                      }`}
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        {/* Editorial 3:4 Book Thumbnail */}
                        <div className="w-[82px] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5">
                          <BookCover
                            slug={book.id}
                            title={book.title}
                            author={book.author}
                            year={book.year}
                            coverUrl={bookCovers[book.id]?.coverUrl ?? null}
                            size="sm"
                            className="w-full"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono font-semibold text-[#71717a] tabular-nums">
                            <span>{book.category}</span>
                            <span>·</span>
                            <span>{book.pageCount}p</span>
                            {isDownloaded && (
                              <>
                                <span>·</span>
                                <span className="text-[#15803d] inline-flex items-center gap-0.5">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Saved
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="font-editorial-display text-[17px] font-bold text-[#111827] leading-snug line-clamp-2 group-hover:text-black">
                            {book.title}
                          </h4>
                          <div className="text-xs font-semibold text-[#52525b] truncate">
                            {book.author}
                          </div>
                          <p className="text-xs text-[#71717a] line-clamp-2 leading-relaxed">
                            {book.description}
                          </p>
                        </div>
                      </div>

                      <div
                        className="pt-3 border-t border-[#f0f0f2] flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveBook(book)}
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full bg-[#161719] hover:bg-[#27272a] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>{isDownloaded ? 'Open Book' : 'Read Book'}</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <a
                            href={book.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-9 px-3 rounded-full bg-[#f4f4f5] hover:bg-[#e4e4e7] text-[#18181b] text-xs font-bold transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </a>
                          <a
                            href={book.archiveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-9 px-3 rounded-full text-[#52525b] hover:bg-[#f4f4f5] text-xs font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Source</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <BookReaderModal
        book={activeBook}
        onClose={() => setActiveBook(null)}
        onBookDownloaded={handleBookDownloaded}
        boardTheme={boardTheme}
      />
    </section>
  );
};
