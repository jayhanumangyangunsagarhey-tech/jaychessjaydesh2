import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  ExternalLink,
  HelpCircle,
  Image as ImageIcon,
  List,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Printer,
  Rows2,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { BookChapter, FreeChessBook } from '../data/freeChessBooks';
import { BoardThemeId } from '../types/chess';
import { downloadBookAsPdf } from '../utils/pdfBookGenerator';
import { ChessBoard } from './ChessBoard';
import { BookCover } from './BookCover';
import { useBookCovers } from '../hooks/useBookCovers';
import { DURATION_FAST, EASE_OUT_CRISP } from '../lib/motionTokens';

interface BookReaderModalProps {
  book: FreeChessBook | null;
  onClose: () => void;
  onBookDownloaded?: (bookId: string) => void;
  boardTheme?: BoardThemeId;
}

type PaperTheme = 'white' | 'parchment' | 'night';
type ReaderMode = 'book' | 'scans' | 'study';
type LayoutMode = 'spread' | 'single' | 'scroll';
type SidebarPanel = 'none' | 'toc' | 'bookmarks' | 'search';
type ZoomOption = 'fit' | '75' | '100' | '125' | '150';

interface BookPageEntry {
  pageNumber: number;
  chapterTitle: string;
  isChapterStart: boolean;
  paragraphs: string[];
}

interface BookTocEntry {
  title: string;
  pageNumber: number;
}

interface CachedBookData {
  bookId: string;
  iaId?: string;
  title: string;
  author: string;
  year: string;
  sourceMode: 'archive' | 'curated';
  totalPages: number;
  scanPageCount: number;
  downloadedAt: string;
  toc: BookTocEntry[];
  pages: BookPageEntry[];
  studyChapters: BookChapter[];
}

interface BookDownloadStatus {
  bookId: string;
  status: 'idle' | 'downloading' | 'processing' | 'ready' | 'error';
  progress: number;
  stage: string;
  downloadedBytes: number;
  totalBytes: number;
  cached: boolean;
  error?: string;
}

interface BookmarkEntry {
  pageNumber: number;
  label: string;
  createdAt: string;
}

const ZOOM_STEPS: ZoomOption[] = ['fit', '75', '100', '125', '150'];

const ZOOM_LABELS: Record<ZoomOption, string> = {
  fit: 'Zoom: Fit Page',
  '75': 'Zoom: 75%',
  '100': 'Zoom: 100%',
  '125': 'Zoom: 125%',
  '150': 'Zoom: 150%',
};

const ZOOM_SCALE: Record<ZoomOption, number> = {
  fit: 1,
  '75': 0.82,
  '100': 1,
  '125': 1.15,
  '150': 1.3,
};

const CHROME_AND_PAPER: Record<
  PaperTheme,
  {
    chromeBg: string;
    toolbarBorder: string;
    canvasBg: string;
    chromeText: string;
    chromeMuted: string;
    hoverBg: string;
    activeBg: string;
    pageBg: string;
    pageText: string;
    pageMuted: string;
    pageRule: string;
    panelBg: string;
    inputBg: string;
    noteBg: string;
  }
> = {
  white: {
    chromeBg: 'bg-[#DCE3F5]',
    toolbarBorder: 'border-[#C5CFE6]',
    canvasBg: 'bg-[#E6ECFA]',
    chromeText: 'text-[#1E293B]',
    chromeMuted: 'text-[#475569]',
    hoverBg: 'hover:bg-white/55',
    activeBg: 'bg-white/85 text-[#0F172A] border-[#AEBBD9]',
    pageBg: 'bg-[#FFFFFF]',
    pageText: 'text-[#1F2937]',
    pageMuted: 'text-[#64748B]',
    pageRule: 'border-[#E5E7EB]',
    panelBg: 'bg-[#F4F7FD]',
    inputBg: 'bg-white border-[#B9C5DF] text-[#0F172A]',
    noteBg: 'bg-[#F5F7FC] border-[#DCE3F0]',
  },
  parchment: {
    chromeBg: 'bg-[#E9E2D4]',
    toolbarBorder: 'border-[#D4C9B4]',
    canvasBg: 'bg-[#F1ECE0]',
    chromeText: 'text-[#2B2118]',
    chromeMuted: 'text-[#6E5C49]',
    hoverBg: 'hover:bg-white/45',
    activeBg: 'bg-[#FAF5EA] text-[#2B2118] border-[#C6B699]',
    pageBg: 'bg-[#FCF7EC]',
    pageText: 'text-[#2B2118]',
    pageMuted: 'text-[#6E5C49]',
    pageRule: 'border-[#E3D6BE]',
    panelBg: 'bg-[#F6EFE2]',
    inputBg: 'bg-[#FCF7EC] border-[#C6B699] text-[#2B2118]',
    noteBg: 'bg-[#F3E9D6] border-[#D8C8AB]',
  },
  night: {
    chromeBg: 'bg-[#1B2029]',
    toolbarBorder: 'border-[#2D3542]',
    canvasBg: 'bg-[#12161D]',
    chromeText: 'text-[#E2E8F0]',
    chromeMuted: 'text-[#94A3B8]',
    hoverBg: 'hover:bg-white/10',
    activeBg: 'bg-[#2A3240] text-white border-[#434F63]',
    pageBg: 'bg-[#1F2530]',
    pageText: 'text-[#E5E7EB]',
    pageMuted: 'text-[#94A3B8]',
    pageRule: 'border-[#313A4A]',
    panelBg: 'bg-[#171C24]',
    inputBg: 'bg-[#12161D] border-[#394456] text-[#F1F5F9]',
    noteBg: 'bg-[#252C38] border-[#384354]',
  },
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function useIsWideScreen(): boolean {
  const [wide, setWide] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const onChange = () => setWide(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

export const BookReaderModal: React.FC<BookReaderModalProps> = ({
  book,
  onClose,
  onBookDownloaded,
  boardTheme = 'tournament',
}) => {
  const isWide = useIsWideScreen();
  const bookCovers = useBookCovers();
  const [downloadStatus, setDownloadStatus] = useState<BookDownloadStatus | null>(null);
  const [bookContent, setBookContent] = useState<CachedBookData | null>(null);
  const [readerMode, setReaderMode] = useState<ReaderMode>('book');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('spread');
  const [zoom, setZoom] = useState<ZoomOption>('fit');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pageIndex, setPageIndex] = useState(0); // 0-indexed page in bookContent.pages
  const [scanIndex, setScanIndex] = useState(0);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [pageInputValue, setPageInputValue] = useState('1');
  const [flipDirection, setFlipDirection] = useState<1 | -1>(1);

  const [paperTheme, setPaperTheme] = useState<PaperTheme>('white');
  const [sidebarPanel, setSidebarPanel] = useState<SidebarPanel>('none');
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>([]);
  const [pdfSaved, setPdfSaved] = useState(false);
  const [scanLoadError, setScanLoadError] = useState<Record<number, boolean>>({});

  const modalFrameRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const helpRef = useRef<HTMLDivElement | null>(null);

  // Close menus on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) {
        setHelpOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  // Track browser fullscreen exit
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Download book content when opened
  useEffect(() => {
    if (!book) {
      setDownloadStatus(null);
      setBookContent(null);
      return;
    }

    let cancelled = false;
    let pollId: number | null = null;

    setBookContent(null);
    setReaderMode('book');
    setLayoutMode('spread');
    setZoom('fit');
    setSidebarPanel('none');
    setViewMenuOpen(false);
    setHelpOpen(false);
    setSearchQuery('');
    setPdfSaved(false);
    setScanLoadError({});
    setChapterIndex(0);

    // Restore page & bookmarks from localStorage
    try {
      const savedPage = Number(localStorage.getItem(`love_chess_book_page_${book.id}`) || '0');
      setPageIndex(Number.isFinite(savedPage) && savedPage >= 0 ? savedPage : 0);
      setScanIndex(0);
      const rawBm = localStorage.getItem(`love_chess_book_bookmarks_${book.id}`);
      setBookmarks(rawBm ? (JSON.parse(rawBm) as BookmarkEntry[]) : []);
    } catch {
      setPageIndex(0);
      setScanIndex(0);
      setBookmarks([]);
    }

    setDownloadStatus({
      bookId: book.id,
      status: 'downloading',
      progress: 5,
      stage: 'Preparing reader edition...',
      downloadedBytes: 0,
      totalBytes: 0,
      cached: false,
    });

    const loadBookContent = async () => {
      const contentRes = await fetch(`/api/books/${encodeURIComponent(book.id)}/content`);
      if (!contentRes.ok) return false;
      const data = (await contentRes.json()) as CachedBookData;
      if (!cancelled) {
        setBookContent(data);
        onBookDownloaded?.(book.id);
        setPageIndex((prev) => Math.min(prev, Math.max(0, data.pages.length - 1)));
      }
      return true;
    };

    const startDownload = async () => {
      try {
        const res = await fetch('/api/books/prepare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookId: book.id,
            iaId: book.iaId,
            title: book.title,
            author: book.author,
            year: book.year,
            pageCount: book.pageCount,
            fallbackChapters: book.chapters,
          }),
        });
        if (!res.ok) throw new Error('Unable to load book');
        const initialStatus = (await res.json()) as BookDownloadStatus;
        if (cancelled) return;
        setDownloadStatus(initialStatus);

        if (initialStatus.status === 'ready') {
          await loadBookContent();
          return;
        }

        pollId = window.setInterval(async () => {
          if (cancelled) return;
          try {
            const sRes = await fetch(`/api/books/${encodeURIComponent(book.id)}/status`);
            if (!sRes.ok) return;
            const status = (await sRes.json()) as BookDownloadStatus;
            if (cancelled) return;
            setDownloadStatus(status);
            if (status.status === 'ready') {
              if (pollId !== null) window.clearInterval(pollId);
              pollId = null;
              await loadBookContent();
            } else if (status.status === 'error') {
              if (pollId !== null) window.clearInterval(pollId);
              pollId = null;
            }
          } catch {
            // Continue polling
          }
        }, 320);
      } catch (err) {
        if (!cancelled) {
          setDownloadStatus({
            bookId: book.id,
            status: 'error',
            progress: 0,
            stage: 'Download interrupted',
            downloadedBytes: 0,
            totalBytes: 0,
            cached: false,
            error: err instanceof Error ? err.message : 'Unable to download book',
          });
        }
      }
    };

    void startDownload();

    return () => {
      cancelled = true;
      if (pollId !== null) window.clearInterval(pollId);
    };
  }, [book, onBookDownloaded]);

  // Persist current reading page
  useEffect(() => {
    if (!book || !bookContent) return;
    try {
      localStorage.setItem(`love_chess_book_page_${book.id}`, String(pageIndex));
    } catch {
      // Ignore storage errors
    }
  }, [book, bookContent, pageIndex]);

  // Persist bookmarks
  useEffect(() => {
    if (!book) return;
    try {
      localStorage.setItem(`love_chess_book_bookmarks_${book.id}`, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage errors
    }
  }, [book, bookmarks]);

  // Preload adjacent scans
  useEffect(() => {
    if (!book || !bookContent || readerMode !== 'scans' || !book.iaId) return;
    const totalScans = Math.max(1, bookContent.scanPageCount || book.pageCount);
    [scanIndex + 1, scanIndex + 2].forEach((idx) => {
      if (idx < totalScans) {
        const img = new Image();
        img.src = `/api/books/${encodeURIComponent(book.id)}/scan/${idx}?iaId=${encodeURIComponent(book.iaId!)}`;
      }
    });
  }, [book, bookContent, readerMode, scanIndex]);

  const effectiveTwoPage = isWide && layoutMode === 'spread';
  const totalBookPages = bookContent?.pages.length ?? 0;
  const totalScanPages = bookContent?.scanPageCount ?? book?.pageCount ?? 1;
  const chapters = bookContent?.studyChapters ?? book?.chapters ?? [];

  // In book spread mode, Slot 0 = [Cover | Page 1], Slot 1 = [Page 2 | Page 3], etc.
  const currentDisplayPage =
    readerMode === 'book'
      ? pageIndex + 1
      : readerMode === 'scans'
        ? scanIndex + 1
        : chapterIndex + 1;

  const currentDisplayTotal =
    readerMode === 'book'
      ? Math.max(1, totalBookPages)
      : readerMode === 'scans'
        ? Math.max(1, totalScanPages)
        : Math.max(1, chapters.length);

  useEffect(() => {
    setPageInputValue(String(currentDisplayPage));
  }, [currentDisplayPage, readerMode]);

  const spreadStep = effectiveTwoPage ? 2 : 1;

  const canGoPrev = useMemo(() => {
    if (readerMode === 'book') return pageIndex > 0;
    if (readerMode === 'scans') return scanIndex > 0;
    return chapterIndex > 0;
  }, [readerMode, pageIndex, scanIndex, chapterIndex]);

  const canGoNext = useMemo(() => {
    if (readerMode === 'book') {
      if (effectiveTwoPage) {
        if (pageIndex === 0) return totalBookPages > 1;
        const leftIdx = pageIndex % 2 === 1 ? pageIndex : pageIndex - 1;
        return leftIdx + 2 < totalBookPages;
      }
      return pageIndex + 1 < totalBookPages;
    }
    if (readerMode === 'scans') return scanIndex + spreadStep < totalScanPages;
    return chapterIndex < chapters.length - 1;
  }, [
    readerMode,
    effectiveTwoPage,
    pageIndex,
    spreadStep,
    totalBookPages,
    scanIndex,
    totalScanPages,
    chapterIndex,
    chapters.length,
  ]);

  const goPrev = useCallback(() => {
    setFlipDirection(-1);
    if (readerMode === 'book') {
      if (effectiveTwoPage) {
        setPageIndex((p) => (p <= 1 ? 0 : Math.max(0, p - 2)));
      } else {
        setPageIndex((p) => Math.max(0, p - 1));
      }
    } else if (readerMode === 'scans') {
      setScanIndex((s) => Math.max(0, s - spreadStep));
    } else {
      setChapterIndex((c) => Math.max(0, c - 1));
    }
  }, [readerMode, effectiveTwoPage, spreadStep]);

  const goNext = useCallback(() => {
    setFlipDirection(1);
    if (readerMode === 'book') {
      if (effectiveTwoPage) {
        setPageIndex((p) => {
          if (p === 0) return Math.min(Math.max(0, totalBookPages - 1), 1);
          const leftIdx = p % 2 === 1 ? p : p - 1;
          return Math.min(Math.max(0, totalBookPages - 1), leftIdx + 2);
        });
      } else {
        setPageIndex((p) => Math.min(Math.max(0, totalBookPages - 1), p + 1));
      }
    } else if (readerMode === 'scans') {
      setScanIndex((s) => Math.min(Math.max(0, totalScanPages - 1), s + spreadStep));
    } else {
      setChapterIndex((c) => Math.min(Math.max(0, chapters.length - 1), c + 1));
    }
  }, [readerMode, effectiveTwoPage, spreadStep, totalBookPages, totalScanPages, chapters.length]);

  const jumpToPageNumber = useCallback(
    (rawNum: number) => {
      if (!Number.isFinite(rawNum)) return;
      const clamped = Math.max(1, Math.min(currentDisplayTotal, Math.round(rawNum)));
      setFlipDirection(clamped >= currentDisplayPage ? 1 : -1);
      if (readerMode === 'book') setPageIndex(clamped - 1);
      else if (readerMode === 'scans') setScanIndex(clamped - 1);
      else setChapterIndex(clamped - 1);
    },
    [currentDisplayPage, currentDisplayTotal, readerMode]
  );

  const toggleCurrentBookmark = useCallback(() => {
    if (!book || !bookContent) return;
    const pNum = pageIndex + 1;
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.pageNumber === pNum);
      if (exists) return prev.filter((b) => b.pageNumber !== pNum);
      const entry = bookContent.pages[pageIndex];
      return [
        ...prev,
        {
          pageNumber: pNum,
          label: entry?.chapterTitle || `Page ${pNum}`,
          createdAt: new Date().toISOString(),
        },
      ].sort((a, b) => a.pageNumber - b.pageNumber);
    });
  }, [book, bookContent, pageIndex]);

  const handleToggleFullscreen = async () => {
    const el = modalFrameRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback visual expansion toggle if Fullscreen API blocked in iframe
      setIsFullscreen((v) => !v);
    }
  };

  const handleZoomStep = (delta: -1 | 1) => {
    const idx = ZOOM_STEPS.indexOf(zoom);
    const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + delta));
    setZoom(ZOOM_STEPS[nextIdx]);
  };

  const handlePrint = () => {
    window.print();
  };

  // Search matches across book pages
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !bookContent) return [];
    const hits: Array<{ pageNumber: number; chapterTitle: string; snippet: string }> = [];
    for (const p of bookContent.pages) {
      const joined = p.paragraphs.join(' ');
      const idx = joined.toLowerCase().indexOf(q);
      if (idx >= 0) {
        const start = Math.max(0, idx - 36);
        const end = Math.min(joined.length, idx + q.length + 72);
        const snippet = `${start > 0 ? '…' : ''}${joined.slice(start, end)}${end < joined.length ? '…' : ''}`;
        hits.push({ pageNumber: p.pageNumber, chapterTitle: p.chapterTitle, snippet });
        if (hits.length >= 40) break;
      }
    }
    return hits;
  }, [searchQuery, bookContent]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!book || !bookContent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        if (viewMenuOpen) setViewMenuOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else onClose();
        return;
      }
      if (inInput) return;
      if (e.key === 'ArrowRight' && canGoNext) goNext();
      else if (e.key === 'ArrowLeft' && canGoPrev) goPrev();
      else if (e.key.toLowerCase() === 'b') toggleCurrentBookmark();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [book, bookContent, canGoNext, canGoPrev, goNext, goPrev, onClose, toggleCurrentBookmark, viewMenuOpen, helpOpen]);

  if (!book) return null;

  const ui = CHROME_AND_PAPER[paperTheme];
  const isLoadingBook = !bookContent;
  const currentZoomScale = ZOOM_SCALE[zoom];
  const isCurrentBookmarked = bookmarks.some((b) => b.pageNumber === pageIndex + 1);

  // Determine left/right pages for book spread:
  // When on pageIndex 0 in spread mode, mirror reference screenshot: [Cover Plate | Page 1 text].
  // Otherwise align to [odd | even] pair (e.g., [p.2 | p.3], [p.4 | p.5]).
  const showCoverOnLeft = effectiveTwoPage && readerMode === 'book' && pageIndex === 0;
  const spreadLeftIdx = effectiveTwoPage
    ? pageIndex === 0
      ? -1
      : pageIndex % 2 === 1
        ? pageIndex
        : pageIndex - 1
    : pageIndex;
  const spreadRightIdx = effectiveTwoPage ? (pageIndex === 0 ? 0 : spreadLeftIdx + 1) : -1;

  const leftPage = spreadLeftIdx >= 0 ? bookContent?.pages[spreadLeftIdx] ?? null : null;
  const rightPage = spreadRightIdx >= 0 ? bookContent?.pages[spreadRightIdx] ?? null : null;

  const scanLeftIndex = effectiveTwoPage ? Math.floor(scanIndex / 2) * 2 : scanIndex;
  const scanRightIndex =
    effectiveTwoPage && scanLeftIndex + 1 < totalScanPages ? scanLeftIndex + 1 : null;

  const studyChapter = chapters[chapterIndex] ?? chapters[0];

  const handleDownloadPdf = () => {
    downloadBookAsPdf(book);
    setPdfSaved(true);
    setTimeout(() => setPdfSaved(false), 2600);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartXRef.current;
    const dy = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0 && canGoNext) goNext();
      else if (dx > 0 && canGoPrev) goPrev();
    }
  };

  const activeCoverUrl = bookCovers[book.id]?.coverUrl ?? null;

  const renderCoverPlate = () => (
    <div
      className={`${ui.pageBg} p-6 sm:p-10 lg:p-12 flex items-center justify-center min-h-[540px] lg:min-h-[640px] border-b lg:border-b-0 lg:border-r ${ui.pageRule}`}
    >
      <BookCover
        slug={book.id}
        title={book.title}
        author={book.author}
        year={book.year}
        coverUrl={activeCoverUrl}
        size="lg"
        className="w-full max-w-[340px] shadow-[0_14px_34px_rgba(15,23,42,0.14)]"
      />
    </div>
  );

  const renderTextSheet = (
    page: BookPageEntry | null,
    side: 'left' | 'right' | 'single',
    showRightRule = false
  ) => {
    if (!page) {
      return (
        <div
          className={`${ui.pageBg} ${ui.pageText} p-8 sm:p-12 flex flex-col justify-center items-center min-h-[540px] lg:min-h-[640px]`}
        >
          <div className={`text-center space-y-2 ${ui.pageMuted} font-editorial-body italic`}>
            <BookOpen className="w-7 h-7 mx-auto opacity-35" />
            <p className="text-sm">End of Volume</p>
            <p className="text-xs">{book.title}</p>
          </div>
        </div>
      );
    }

    const baseTextPx =
      zoom === '150' ? 'text-[17px]' : zoom === '125' ? 'text-[15.5px]' : zoom === '75' ? 'text-[12.5px]' : 'text-[13.5px] sm:text-[14.2px]';

    return (
      <div
        className={`${ui.pageBg} ${ui.pageText} px-7 sm:px-11 lg:px-12 py-8 sm:py-10 flex flex-col justify-between min-h-[540px] lg:min-h-[640px] ${
          showRightRule ? `border-b lg:border-b-0 lg:border-r ${ui.pageRule}` : ''
        }`}
      >
        <div className="space-y-4">
          {page.isChapterStart ? (
            <div className="text-center pt-1 pb-2 space-y-1">
              <div className={`text-[11px] font-medium tracking-wide ${ui.pageMuted}`}>
                {side === 'right' && page.pageNumber === 1 ? book.title : page.chapterTitle}
              </div>
              <h3 className="font-editorial-display text-lg sm:text-[21px] font-bold leading-snug tracking-tight">
                {page.chapterTitle}
              </h3>
            </div>
          ) : (
            <div className={`flex items-center justify-between text-[11px] ${ui.pageMuted} pb-1 border-b ${ui.pageRule}`}>
              <span className="truncate">{side === 'left' ? book.title : page.chapterTitle}</span>
              <span className="font-mono tabular-nums shrink-0">{page.pageNumber}</span>
            </div>
          )}

          <div className={`space-y-3 font-editorial-body leading-[1.68] ${baseTextPx}`}>
            {page.paragraphs.map((para, idx) => (
              <p key={idx} className={idx === 0 && page.isChapterStart ? '' : 'indent-5'}>
                {para}
              </p>
            ))}
          </div>
        </div>

        <div className={`pt-5 mt-6 flex items-center justify-between text-[11px] ${ui.pageMuted}`}>
          <span className="truncate">{book.author}</span>
          <span className="font-mono tabular-nums shrink-0">
            {page.pageNumber} / {totalBookPages}
          </span>
        </div>
      </div>
    );
  };

  const renderScanSheet = (idx: number | null, showRightRule = false) => {
    if (idx === null || !book.iaId) {
      return (
        <div
          className={`${ui.pageBg} ${ui.pageMuted} p-8 flex items-center justify-center min-h-[540px] lg:min-h-[640px]`}
        >
          <span className="text-xs font-editorial-body italic">Blank page</span>
        </div>
      );
    }

    const scanUrl = `/api/books/${encodeURIComponent(book.id)}/scan/${idx}?iaId=${encodeURIComponent(book.iaId)}`;
    const failed = Boolean(scanLoadError[idx]);

    return (
      <div
        className={`${ui.pageBg} ${ui.pageText} p-4 sm:p-6 flex flex-col justify-between min-h-[540px] lg:min-h-[640px] ${
          showRightRule ? `border-b lg:border-b-0 lg:border-r ${ui.pageRule}` : ''
        }`}
      >
        <div className={`flex items-center justify-between text-[11px] ${ui.pageMuted} pb-2`}>
          <span className="truncate">{book.title}</span>
          <span className="font-mono tabular-nums">Plate {idx + 1} / {totalScanPages}</span>
        </div>
        <div className="flex-1 flex items-center justify-center overflow-hidden">
          {!failed ? (
            <img
              src={scanUrl}
              alt={`${book.title} page ${idx + 1}`}
              referrerPolicy="no-referrer"
              onError={() => setScanLoadError((prev) => ({ ...prev, [idx]: true }))}
              className="max-h-[64vh] w-auto object-contain"
            />
          ) : (
            <div className="p-6 text-center space-y-2">
              <ImageIcon className="w-7 h-7 mx-auto opacity-35" />
              <p className={`text-xs ${ui.pageMuted}`}>
                Original plate scan unavailable for page {idx + 1}.
              </p>
            </div>
          )}
        </div>
        <div className={`pt-2 flex items-center justify-between text-[11px] ${ui.pageMuted}`}>
          <span>Archive Scan</span>
          <span className="font-mono tabular-nums">p. {idx + 1}</span>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-0 sm:p-4 lg:p-6 overflow-hidden"
      onClick={onClose}
    >
      <motion.div
        ref={modalFrameRef}
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.985, y: 6 }}
        transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full flex flex-col overflow-hidden border ${ui.toolbarBorder} ${ui.chromeBg} ${ui.chromeText} shadow-[0_24px_70px_-14px_rgba(15,23,42,0.4)] ${
          isFullscreen
            ? 'h-[100dvh] max-w-none rounded-none'
            : 'h-[100dvh] sm:h-[90vh] max-w-[1260px] sm:rounded-lg'
        }`}
      >
        {/* 1. Desktop Window Title Bar */}
        <div
          className={`h-9 px-3 flex items-center justify-between gap-3 ${ui.chromeBg} border-b ${ui.toolbarBorder} select-none shrink-0`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className={`w-3.5 h-3.5 shrink-0 ${ui.chromeMuted}`} />
            <span className="text-[12px] font-medium truncate">
              LOVE CHESS Reader — [{book.title} by {book.author}]
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className={`w-8 h-7 inline-flex items-center justify-center rounded ${ui.hoverBg} cursor-pointer transition-colors`}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close reader"
              aria-label="Close book reader"
              className="w-8 h-7 inline-flex items-center justify-center rounded hover:bg-[#DC2626] hover:text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. Reader Top Action Toolbar */}
        <div
          className={`px-3 py-1.5 ${ui.chromeBg} border-b ${ui.toolbarBorder} flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] font-medium shrink-0`}
        >
          <button
            type="button"
            onClick={handleDownloadPdf}
            className={`px-2 py-1 rounded ${ui.hoverBg} inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{pdfSaved ? 'Saved PDF' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className={`px-2 py-1 rounded ${ui.hoverBg} inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>

          {/* View Dropdown */}
          <div ref={viewMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setViewMenuOpen((v) => !v)}
              className={`px-2 py-1 rounded ${ui.hoverBg} inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap`}
            >
              <span>View</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {viewMenuOpen && (
              <div
                className={`absolute left-0 top-full mt-1 z-40 w-48 rounded-md border ${ui.toolbarBorder} ${ui.pageBg} ${ui.pageText} shadow-lg p-1.5 text-[12px] space-y-1`}
              >
                <div className={`px-2 pt-1 pb-0.5 text-[10.5px] font-semibold ${ui.pageMuted}`}>
                  Content Mode
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReaderMode('book');
                    setViewMenuOpen(false);
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                    readerMode === 'book'
                      ? `${ui.activeBg} font-semibold`
                      : ui.hoverBg
                  }`}
                >
                  <span>Book Pages</span>
                  {readerMode === 'book' && <span>•</span>}
                </button>
                {book.iaId && (
                  <button
                    type="button"
                    onClick={() => {
                      setReaderMode('scans');
                      setViewMenuOpen(false);
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                      readerMode === 'scans'
                        ? `${ui.activeBg} font-semibold`
                        : ui.hoverBg
                    }`}
                  >
                    <span>Original Scans</span>
                    {readerMode === 'scans' && <span>•</span>}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMode('study');
                    setViewMenuOpen(false);
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                    readerMode === 'study'
                      ? `${ui.activeBg} font-semibold`
                      : ui.hoverBg
                  }`}
                >
                  <span>Diagrams &amp; Notes</span>
                  {readerMode === 'study' && <span>•</span>}
                </button>

                <div className={`my-1 border-t ${ui.pageRule}`} />
                <div className={`px-2 pt-0.5 pb-0.5 text-[10.5px] font-semibold ${ui.pageMuted}`}>
                  Page Tone
                </div>
                {(
                  [
                    { id: 'white', label: 'White (Default)' },
                    { id: 'parchment', label: 'Warm Paper' },
                    { id: 'night', label: 'Night' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setPaperTheme(t.id);
                      setViewMenuOpen(false);
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                      paperTheme === t.id
                        ? `${ui.activeBg} font-semibold`
                        : ui.hoverBg
                    }`}
                  >
                    <span>{t.label}</span>
                    {paperTheme === t.id && <span>•</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className={`hidden sm:inline-block h-4 w-px ${ui.toolbarBorder} border-r mx-0.5`} />

          {/* Layout Toggle Icons: Two-Page Spread / Single Page / Vertical Scroll */}
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setLayoutMode('spread')}
              title="Two-page book spread"
              aria-label="Two-page book spread"
              aria-pressed={layoutMode === 'spread'}
              className={`w-7 h-7 inline-flex items-center justify-center rounded border cursor-pointer transition-colors ${
                layoutMode === 'spread' ? ui.activeBg : `border-transparent ${ui.hoverBg}`
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('single')}
              title="Single page"
              aria-label="Single page"
              aria-pressed={layoutMode === 'single'}
              className={`w-7 h-7 inline-flex items-center justify-center rounded border cursor-pointer transition-colors ${
                layoutMode === 'single' ? ui.activeBg : `border-transparent ${ui.hoverBg}`
              }`}
            >
              <Square className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('scroll')}
              title="Continuous scroll"
              aria-label="Continuous scroll"
              aria-pressed={layoutMode === 'scroll'}
              className={`w-7 h-7 inline-flex items-center justify-center rounded border cursor-pointer transition-colors ${
                layoutMode === 'scroll' ? ui.activeBg : `border-transparent ${ui.hoverBg}`
              }`}
            >
              <Rows2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="Toggle fullscreen"
            aria-label="Toggle fullscreen"
            className={`hidden sm:inline-flex w-7 h-7 items-center justify-center rounded ${ui.hoverBg} cursor-pointer transition-colors`}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <span className={`hidden sm:inline-block h-4 w-px ${ui.toolbarBorder} border-r mx-0.5`} />

          {/* Zoom Controls */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleZoomStep(-1)}
              aria-label="Zoom out"
              disabled={zoom === ZOOM_STEPS[0]}
              className={`w-6 h-6 inline-flex items-center justify-center rounded-full border ${ui.toolbarBorder} ${ui.hoverBg} disabled:opacity-40 cursor-pointer transition-colors`}
            >
              <Minus className="w-3 h-3" />
            </button>
            <select
              value={zoom}
              onChange={(e) => setZoom(e.target.value as ZoomOption)}
              aria-label="Zoom level"
              className={`h-6 px-2 rounded border text-[11.5px] font-medium cursor-pointer focus:outline-none ${ui.inputBg}`}
            >
              {ZOOM_STEPS.map((z) => (
                <option key={z} value={z}>
                  {ZOOM_LABELS[z]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleZoomStep(1)}
              aria-label="Zoom in"
              disabled={zoom === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
              className={`w-6 h-6 inline-flex items-center justify-center rounded-full border ${ui.toolbarBorder} ${ui.hoverBg} disabled:opacity-40 cursor-pointer transition-colors`}
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Help Popover */}
          <div ref={helpRef} className="relative ml-auto">
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              className={`px-2 py-1 rounded ${ui.hoverBg} inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Help</span>
            </button>
            {helpOpen && (
              <div
                className={`absolute right-0 top-full mt-1 z-40 w-56 rounded-md border ${ui.toolbarBorder} ${ui.pageBg} ${ui.pageText} shadow-lg p-3 text-[11.5px] space-y-1.5`}
              >
                <div className={`font-semibold pb-1 border-b ${ui.pageRule}`}>
                  Keyboard Shortcuts
                </div>
                <div className="flex justify-between">
                  <span className={ui.pageMuted}>Next / Prev page</span>
                  <span className="font-mono">← / →</span>
                </div>
                <div className="flex justify-between">
                  <span className={ui.pageMuted}>Toggle bookmark</span>
                  <span className="font-mono">B</span>
                </div>
                <div className="flex justify-between">
                  <span className={ui.pageMuted}>Close reader</span>
                  <span className="font-mono">Esc</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3. Main Body: Left Icon Rail + Optional Side Drawer + Center Open Book Canvas */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Left Vertical Icon Rail (horizontal strip on narrow phones) */}
          <nav
            aria-label="Reader tools"
            className={`shrink-0 ${ui.chromeBg} border-b sm:border-b-0 sm:border-r ${ui.toolbarBorder} flex sm:flex-col items-center sm:justify-between px-2 py-1 sm:py-3 sm:px-1 sm:w-[70px] overflow-x-auto sm:overflow-visible gap-1`}
          >
            <div className="flex sm:flex-col items-center gap-1 sm:gap-2">
              {(
                [
                  { id: 'toc', label: 'TOC', icon: List },
                  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
                  { id: 'search', label: 'Search', icon: Search },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = sidebarPanel === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSidebarPanel((prev) => (prev === id ? 'none' : id))}
                    className={`sm:w-14 px-2 py-1.5 rounded border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0 ${
                      active ? ui.activeBg : `border-transparent ${ui.hoverBg}`
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[9.5px] font-medium leading-tight">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex sm:flex-col items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setReaderMode((m) => (m === 'study' ? 'book' : 'study'))}
                title="Interactive chess diagrams"
                className={`sm:w-14 px-2 py-1.5 rounded border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0 ${
                  readerMode === 'study' ? ui.activeBg : `border-transparent ${ui.hoverBg}`
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span className="text-[9.5px] font-medium leading-tight">Diagrams</span>
              </button>
              {book.iaId && (
                <button
                  type="button"
                  onClick={() => setReaderMode((m) => (m === 'scans' ? 'book' : 'scans'))}
                  title="Original archive scans"
                  className={`sm:w-14 px-2 py-1.5 rounded border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0 ${
                    readerMode === 'scans' ? ui.activeBg : `border-transparent ${ui.hoverBg}`
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-[9.5px] font-medium leading-tight">Scans</span>
                </button>
              )}
              <a
                href={book.archiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open archive source"
                className={`hidden sm:flex sm:w-14 px-2 py-1.5 rounded border border-transparent ${ui.hoverBg} flex-col items-center justify-center gap-0.5 transition-colors`}
              >
                <ExternalLink className="w-4 h-4" />
                <span className="text-[9.5px] font-medium leading-tight">Archive</span>
              </a>
            </div>
          </nav>

          {/* Collapsible Side Panel for TOC / Bookmarks / Search */}
          <AnimatePresence initial={false}>
            {sidebarPanel !== 'none' && !isLoadingBook && (
              <motion.aside
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 256, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                className={`shrink-0 ${ui.panelBg} border-r ${ui.toolbarBorder} flex flex-col overflow-hidden`}
              >
                <div className={`w-[256px] h-full flex flex-col`}>
                  <div className={`px-3 py-2.5 border-b ${ui.toolbarBorder} flex items-center justify-between`}>
                    <span className="text-[12px] font-semibold">
                      {sidebarPanel === 'toc'
                        ? 'Table of Contents'
                        : sidebarPanel === 'bookmarks'
                          ? 'Bookmarks'
                          : 'Search in Book'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSidebarPanel('none')}
                      className={`p-1 rounded ${ui.hoverBg} cursor-pointer`}
                      aria-label="Close side panel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {sidebarPanel === 'toc' && (
                    <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                      {(bookContent?.toc || []).map((entry, idx) => (
                        <button
                          key={`${entry.title}-${idx}`}
                          type="button"
                          onClick={() => {
                            setReaderMode('book');
                            jumpToPageNumber(entry.pageNumber);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded text-[12px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${ui.hoverBg}`}
                        >
                          <span className="truncate">{entry.title}</span>
                          <span className={`font-mono text-[11px] shrink-0 tabular-nums ${ui.chromeMuted}`}>
                            {entry.pageNumber}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {sidebarPanel === 'bookmarks' && (
                    <div className="flex-1 flex flex-col min-h-0 p-2 gap-2">
                      <button
                        type="button"
                        onClick={toggleCurrentBookmark}
                        className={`w-full px-3 py-2 rounded border ${ui.toolbarBorder} ${ui.pageBg} ${ui.pageText} ${ui.hoverBg} text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>
                          {isCurrentBookmarked
                            ? `Remove p. ${pageIndex + 1} bookmark`
                            : `Bookmark page ${pageIndex + 1}`}
                        </span>
                      </button>

                      <div className="flex-1 overflow-y-auto space-y-1">
                        {bookmarks.length === 0 ? (
                          <p className={`text-[11.5px] px-2 py-4 text-center ${ui.chromeMuted}`}>
                            No bookmarks yet. Press B to mark the current page.
                          </p>
                        ) : (
                          bookmarks.map((bm) => (
                            <div
                              key={bm.pageNumber}
                              className={`px-2.5 py-2 rounded flex items-center justify-between gap-2 text-[12px] ${ui.hoverBg}`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setReaderMode('book');
                                  jumpToPageNumber(bm.pageNumber);
                                }}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <div className="font-medium truncate">{bm.label}</div>
                                <div className={`text-[10.5px] font-mono tabular-nums ${ui.chromeMuted}`}>
                                  Page {bm.pageNumber}
                                </div>
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete bookmark page ${bm.pageNumber}`}
                                onClick={() =>
                                  setBookmarks((prev) =>
                                    prev.filter((item) => item.pageNumber !== bm.pageNumber)
                                  )
                                }
                                className={`p-1 rounded ${ui.chromeMuted} hover:text-red-600 cursor-pointer`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {sidebarPanel === 'search' && (
                    <div className="flex-1 flex flex-col min-h-0 p-2 gap-2">
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search text..."
                        className={`w-full px-2.5 py-1.5 rounded border text-[12px] focus:outline-none ${ui.inputBg}`}
                      />
                      <div className="flex-1 overflow-y-auto space-y-1">
                        {searchQuery.trim().length === 0 ? (
                          <p className={`text-[11.5px] px-2 py-4 text-center ${ui.chromeMuted}`}>
                            Type a keyword, opening, or player name to search pages.
                          </p>
                        ) : searchResults.length === 0 ? (
                          <p className={`text-[11.5px] px-2 py-4 text-center ${ui.chromeMuted}`}>
                            No matches found for &ldquo;{searchQuery}&rdquo;.
                          </p>
                        ) : (
                          searchResults.map((hit, idx) => (
                            <button
                              key={`${hit.pageNumber}-${idx}`}
                              type="button"
                              onClick={() => {
                                setReaderMode('book');
                                jumpToPageNumber(hit.pageNumber);
                              }}
                              className={`w-full text-left px-2.5 py-2 rounded text-[11.5px] space-y-0.5 cursor-pointer transition-colors ${ui.hoverBg}`}
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold">
                                <span className="truncate">{hit.chapterTitle}</span>
                                <span className="font-mono text-[10.5px] tabular-nums shrink-0">
                                  p. {hit.pageNumber}
                                </span>
                              </div>
                              <p className={`line-clamp-2 ${ui.chromeMuted}`}>{hit.snippet}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Center Reading Viewport */}
          <div
            className={`flex-1 min-h-0 overflow-auto ${ui.canvasBg} p-3 sm:p-5 lg:p-6`}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {isLoadingBook ? (
              <div className="h-full min-h-[420px] flex items-center justify-center">
                <div
                  className={`w-full max-w-sm rounded-lg border ${ui.toolbarBorder} ${ui.pageBg} ${ui.pageText} p-7 text-center space-y-4 shadow-sm`}
                >
                  <div className="mx-auto w-24">
                    <BookCover
                      slug={book.id}
                      title={book.title}
                      author={book.author}
                      year={book.year}
                      coverUrl={activeCoverUrl}
                      size="sm"
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-editorial-display text-lg font-bold">{book.title}</h3>
                    <p className={`text-xs ${ui.pageMuted}`}>
                      {downloadStatus?.stage || 'Loading book pages...'}
                    </p>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <motion.div
                      className="h-full bg-[#3B82F6]"
                      initial={{ width: '8%' }}
                      animate={{ width: `${Math.max(8, downloadStatus?.progress ?? 12)}%` }}
                      transition={{ duration: 0.25, ease: EASE_OUT_CRISP }}
                    />
                  </div>
                  <div className={`flex justify-between text-[11px] font-mono tabular-nums ${ui.pageMuted}`}>
                    <span>{downloadStatus?.progress ?? 10}%</span>
                    <span>
                      {downloadStatus && downloadStatus.downloadedBytes > 0
                        ? formatBytes(downloadStatus.downloadedBytes)
                        : 'Preparing'}
                    </span>
                  </div>
                  {downloadStatus?.status === 'error' && (
                    <p className="text-xs text-red-600">{downloadStatus.error}</p>
                  )}
                </div>
              </div>
            ) : (
              <div
                style={{
                  transform: currentZoomScale !== 1 ? `scale(${currentZoomScale})` : undefined,
                  transformOrigin: 'top center',
                }}
                className="mx-auto w-full max-w-[1000px] transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                {/* Continuous Scroll Layout */}
                {readerMode === 'book' && layoutMode === 'scroll' ? (
                  <div className="space-y-4 max-w-[740px] mx-auto">
                    <div className={`border ${ui.pageRule} shadow-[0_2px_10px_rgba(15,23,42,0.06)]`}>
                      {renderCoverPlate()}
                    </div>
                    {bookContent.pages.map((p) => (
                      <div
                        key={p.pageNumber}
                        className={`border ${ui.pageRule} shadow-[0_2px_10px_rgba(15,23,42,0.06)]`}
                      >
                        {renderTextSheet(p, 'single', false)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    {readerMode === 'book' && (
                      <motion.div
                        key={`book-${showCoverOnLeft ? 'cover' : spreadLeftIdx}-${effectiveTwoPage ? '2p' : '1p'}`}
                        initial={{ opacity: 0.55, x: flipDirection > 0 ? 12 : -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0.55, x: flipDirection > 0 ? -12 : 12 }}
                        transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                        className={`relative mx-auto ${
                          effectiveTwoPage ? 'grid grid-cols-1 lg:grid-cols-2 max-w-[1000px]' : 'max-w-[680px]'
                        } border ${ui.pageRule} shadow-[0_4px_20px_rgba(15,23,42,0.08)] overflow-hidden`}
                      >
                        {effectiveTwoPage && (
                          <div
                            aria-hidden="true"
                            className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-5 bg-gradient-to-r from-transparent via-black/[0.08] to-transparent z-10"
                          />
                        )}
                        {showCoverOnLeft
                          ? renderCoverPlate()
                          : renderTextSheet(leftPage, effectiveTwoPage ? 'left' : 'single', effectiveTwoPage)}
                        {effectiveTwoPage && renderTextSheet(rightPage, 'right', false)}
                      </motion.div>
                    )}

                    {readerMode === 'scans' && (
                      <motion.div
                        key={`scan-${scanLeftIndex}-${effectiveTwoPage ? '2p' : '1p'}`}
                        initial={{ opacity: 0.55, x: flipDirection > 0 ? 12 : -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0.55, x: flipDirection > 0 ? -12 : 12 }}
                        transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                        className={`relative mx-auto ${
                          effectiveTwoPage ? 'grid grid-cols-1 lg:grid-cols-2 max-w-[1000px]' : 'max-w-[680px]'
                        } border ${ui.pageRule} shadow-[0_4px_20px_rgba(15,23,42,0.08)] overflow-hidden`}
                      >
                        {effectiveTwoPage && (
                          <div
                            aria-hidden="true"
                            className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-5 bg-gradient-to-r from-transparent via-black/[0.08] to-transparent z-10"
                          />
                        )}
                        {renderScanSheet(scanLeftIndex, effectiveTwoPage)}
                        {effectiveTwoPage && renderScanSheet(scanRightIndex, false)}
                      </motion.div>
                    )}

                    {readerMode === 'study' && studyChapter && (
                      <motion.div
                        key={`study-${chapterIndex}`}
                        initial={{ opacity: 0.55, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0.55, y: -6 }}
                        transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                        className={`relative mx-auto grid grid-cols-1 lg:grid-cols-2 max-w-[1000px] border ${ui.pageRule} shadow-[0_4px_20px_rgba(15,23,42,0.08)] overflow-hidden`}
                      >
                        <div
                          aria-hidden="true"
                          className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-5 bg-gradient-to-r from-transparent via-black/[0.08] to-transparent z-10"
                        />
                        <div
                          className={`${ui.pageBg} ${ui.pageText} px-7 sm:px-10 py-8 flex flex-col justify-between min-h-[540px] border-b lg:border-b-0 lg:border-r ${ui.pageRule}`}
                        >
                          <div className="space-y-4">
                            <div className={`text-[11px] pb-2 border-b ${ui.pageRule} ${ui.pageMuted} flex justify-between`}>
                              <span className="truncate">{book.title}</span>
                              <span className="font-mono tabular-nums">
                                Chapter {studyChapter.number} / {chapters.length}
                              </span>
                            </div>
                            <div>
                              <div className={`text-xs font-editorial-body italic ${ui.pageMuted}`}>
                                {studyChapter.subtitle}
                              </div>
                              <h3 className="font-editorial-display text-xl sm:text-2xl font-bold mt-1">
                                {studyChapter.title}
                              </h3>
                            </div>
                            <div className="space-y-3 font-editorial-body text-[14.5px] leading-[1.7]">
                              {studyChapter.paragraphs.map((para, idx) => (
                                <p key={idx}>{para}</p>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div
                          className={`${ui.pageBg} ${ui.pageText} px-7 sm:px-10 py-8 flex flex-col justify-between min-h-[540px]`}
                        >
                          <div className="space-y-4">
                            <div className={`text-[11px] pb-2 border-b ${ui.pageRule} ${ui.pageMuted} flex justify-between`}>
                              <span>Diagram Plate {studyChapter.number}</span>
                              <span>{book.category}</span>
                            </div>
                            <div className={`rounded border ${ui.pageRule} p-3 max-w-[320px] mx-auto w-full`}>
                              <div className="pointer-events-none">
                                <ChessBoard fen={studyChapter.fen} theme={boardTheme} interactive={false} />
                              </div>
                              <p className={`text-xs font-editorial-body italic text-center mt-2 ${ui.pageMuted}`}>
                                {studyChapter.diagramCaption}
                              </p>
                            </div>
                            <div className={`rounded border p-4 space-y-1 ${ui.noteBg}`}>
                              <div className="text-[11.5px] font-semibold">Coach Mark&apos;s Note</div>
                              <p className="text-[12.5px] leading-relaxed">{studyChapter.coachTakeaway}</p>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4. Centered Bottom Pagination Footer Bar */}
        {!isLoadingBook && (
          <div
            className={`h-11 px-3 ${ui.chromeBg} border-t ${ui.toolbarBorder} flex items-center justify-center gap-2.5 text-[12px] shrink-0`}
          >
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={goPrev}
              aria-label="Previous page"
              className={`w-7 h-7 rounded border ${ui.toolbarBorder} inline-flex items-center justify-center ${ui.hoverBg} disabled:opacity-35 cursor-pointer disabled:cursor-default transition-colors`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                jumpToPageNumber(Number(pageInputValue));
              }}
              className="inline-flex items-center gap-2"
            >
              <span>Page</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label="Current page number"
                value={pageInputValue}
                onChange={(e) => setPageInputValue(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={() => {
                  if (pageInputValue) jumpToPageNumber(Number(pageInputValue));
                  else setPageInputValue(String(currentDisplayPage));
                }}
                className={`w-12 h-6 px-1.5 text-center rounded border text-[12px] font-mono tabular-nums focus:outline-none ${ui.inputBg}`}
              />
              <span className="tabular-nums">of {currentDisplayTotal}</span>
            </form>

            <button
              type="button"
              disabled={!canGoNext}
              onClick={goNext}
              aria-label="Next page"
              className={`w-7 h-7 rounded border ${ui.toolbarBorder} inline-flex items-center justify-center ${ui.hoverBg} disabled:opacity-35 cursor-pointer disabled:cursor-default transition-colors`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
