import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const IS_VERCEL = Boolean(process.env.VERCEL);
const BASE_DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'love-chess-data')
  : path.resolve(process.cwd(), '.data');

const BOOKS_CACHE_DIR = path.join(BASE_DATA_DIR, 'books-cache');
const VALID_BOOK_ID_REGEX = /^[a-z0-9-]{2,80}$/;
const VALID_IA_ID_REGEX = /^[a-zA-Z0-9._-]{2,120}$/;

export interface FallbackChapterInput {
  number: number;
  title: string;
  subtitle: string;
  fen: string;
  diagramCaption: string;
  paragraphs: string[];
  coachTakeaway: string;
}

export interface BookPrepareInput {
  bookId: string;
  iaId?: string;
  title: string;
  author: string;
  year: string;
  pageCount: number;
  pdfUrl?: string;
  archiveUrl?: string;
  description?: string;
  fallbackChapters: FallbackChapterInput[];
}

export interface BookPageEntry {
  pageNumber: number;
  chapterTitle: string;
  isChapterStart: boolean;
  paragraphs: string[];
}

export interface BookTocEntry {
  title: string;
  pageNumber: number;
}

export interface CachedBookData {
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
  studyChapters: FallbackChapterInput[];
}

export interface BookJobStatus {
  bookId: string;
  status: 'idle' | 'downloading' | 'processing' | 'ready' | 'error';
  progress: number;
  stage: string;
  downloadedBytes: number;
  totalBytes: number;
  cached: boolean;
  error?: string;
}

const downloadJobs = new Map<string, BookJobStatus>();
const activePromises = new Map<string, Promise<void>>();

function ensureBooksDir() {
  fs.mkdirSync(BOOKS_CACHE_DIR, { recursive: true });
}

function safeBookDir(bookId: string): string | null {
  if (!VALID_BOOK_ID_REGEX.test(bookId)) return null;
  ensureBooksDir();
  const resolved = path.resolve(BOOKS_CACHE_DIR, bookId);
  if (!resolved.startsWith(BOOKS_CACHE_DIR + path.sep)) return null;
  return resolved;
}

function isAllowedArchiveUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'archive.org' || host.endsWith('.archive.org');
  } catch {
    return false;
  }
}

function cleanOcrLine(line: string): string {
  return line
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function isNoiseLine(line: string): boolean {
  if (!line) return true;
  if (/^Digitized by (the )?Internet Archive/i.test(line)) return true;
  if (/^http:\/\/www\.archive\.org/i.test(line)) return true;
  if (/^https?:\/\/archive\.org/i.test(line)) return true;
  if (/^\d{1,4}$/.test(line)) return true;
  if (/^[•·▪▫_\-=*~]{2,}$/.test(line)) return true;
  return false;
}

function looksLikeChapterHeading(line: string): boolean {
  if (line.length < 4 || line.length > 78) return false;
  if (/^(CHAPTER|PART|BOOK|SECTION|PREFACE|INTRODUCTION|FOREWORD|APPENDIX)\b/i.test(line)) {
    return true;
  }
  if (/^(GAME|LESSON|EXERCISE|EXAMPLE)\s+[IVXLCDM0-9]+/i.test(line)) {
    return true;
  }
  if (/^[IVXLCDM]+\.\s+[A-Z]/.test(line) && line.length < 64) {
    return true;
  }
  return false;
}

function paginateTextIntoBook(
  rawText: string,
  bookTitle: string,
  fallbackChapters: FallbackChapterInput[]
): { pages: BookPageEntry[]; toc: BookTocEntry[] } {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/([a-zA-Z])-\n([a-zA-Z])/g, '$1$2');

  const blocks = normalized.split(/\n{2,}|\f/);
  const cleanedParagraphs: Array<{ text: string; heading?: boolean }> = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map(cleanOcrLine)
      .filter((l) => !isNoiseLine(l));

    if (lines.length === 0) continue;

    if (lines.length === 1 && looksLikeChapterHeading(lines[0])) {
      cleanedParagraphs.push({ text: lines[0], heading: true });
      continue;
    }

    const joined = lines.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length < 3) continue;

    if (looksLikeChapterHeading(joined)) {
      cleanedParagraphs.push({ text: joined, heading: true });
    } else {
      cleanedParagraphs.push({ text: joined, heading: false });
    }
  }

  // Fallback if OCR produced minimal paragraphs
  if (cleanedParagraphs.length < 6) {
    return buildCuratedBookPages(bookTitle, fallbackChapters);
  }

  const pages: BookPageEntry[] = [];
  const toc: BookTocEntry[] = [];
  let currentChapter = 'Front Matter';
  let currentParagraphs: string[] = [];
  let currentWords = 0;
  let pendingChapterStart = true;

  const flushPage = () => {
    if (currentParagraphs.length === 0) return;
    const pageNumber = pages.length + 1;
    pages.push({
      pageNumber,
      chapterTitle: currentChapter,
      isChapterStart: pendingChapterStart,
      paragraphs: currentParagraphs,
    });
    currentParagraphs = [];
    currentWords = 0;
    pendingChapterStart = false;
  };

  for (const item of cleanedParagraphs) {
    if (item.heading) {
      flushPage();
      currentChapter = item.text;
      pendingChapterStart = true;
      const nextPageNum = pages.length + 1;
      if (toc.length < 60 && !toc.some((t) => t.title === item.text && t.pageNumber === nextPageNum)) {
        toc.push({ title: item.text, pageNumber: nextPageNum });
      }
      continue;
    }

    // Split overly long OCR paragraphs into readable book paragraphs
    const words = item.text.split(/\s+/);
    if (words.length > 140) {
      const sentences = item.text.match(/[^.!?]+[.!?]+/g) || [item.text];
      let chunk = '';
      for (const s of sentences) {
        if ((chunk + ' ' + s).split(/\s+/).length > 95 && chunk) {
          const wCount = chunk.trim().split(/\s+/).length;
          if (currentWords + wCount > 235 && currentParagraphs.length >= 1) {
            flushPage();
          }
          currentParagraphs.push(chunk.trim());
          currentWords += wCount;
          chunk = s;
        } else {
          chunk = chunk ? `${chunk} ${s}` : s;
        }
      }
      if (chunk.trim()) {
        const wCount = chunk.trim().split(/\s+/).length;
        if (currentWords + wCount > 235 && currentParagraphs.length >= 1) {
          flushPage();
        }
        currentParagraphs.push(chunk.trim());
        currentWords += wCount;
      }
    } else {
      if (currentWords + words.length > 235 && currentParagraphs.length >= 1) {
        flushPage();
      }
      currentParagraphs.push(item.text);
      currentWords += words.length;
    }

    if (currentWords >= 200) {
      flushPage();
    }
  }

  flushPage();

  if (toc.length === 0 && pages.length > 0) {
    toc.push({ title: bookTitle, pageNumber: 1 });
  }

  return { pages, toc };
}

function buildCuratedBookPages(
  bookTitle: string,
  chapters: FallbackChapterInput[]
): { pages: BookPageEntry[]; toc: BookTocEntry[] } {
  const pages: BookPageEntry[] = [];
  const toc: BookTocEntry[] = [];

  for (const ch of chapters) {
    const startPage = pages.length + 1;
    const chapterHeading = `Chapter ${ch.number}: ${ch.title}`;
    toc.push({ title: chapterHeading, pageNumber: startPage });
    pages.push({
      pageNumber: startPage,
      chapterTitle: chapterHeading,
      isChapterStart: true,
      paragraphs: [
        ...ch.paragraphs,
        `Study Note: ${ch.coachTakeaway}`,
      ],
    });
  }

  if (pages.length === 0) {
    pages.push({
      pageNumber: 1,
      chapterTitle: bookTitle,
      isChapterStart: true,
      paragraphs: ['This volume is prepared for reading inside LOVE CHESS.'],
    });
  }

  return { pages, toc };
}

async function fetchWithTimeout(url: string, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'LOVE-CHESS-Library/1.0',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export function getBookJobStatus(bookId: string): BookJobStatus {
  const dir = safeBookDir(bookId);
  if (!dir) {
    return {
      bookId,
      status: 'error',
      progress: 0,
      stage: 'Invalid book ID',
      downloadedBytes: 0,
      totalBytes: 0,
      cached: false,
      error: 'Invalid book ID',
    };
  }

  const bookJsonPath = path.join(dir, 'book.json');
  if (fs.existsSync(bookJsonPath)) {
    const existing = downloadJobs.get(bookId);
    return (
      existing && existing.status === 'ready'
        ? existing
        : {
            bookId,
            status: 'ready',
            progress: 100,
            stage: 'Book downloaded & ready',
            downloadedBytes: fs.statSync(bookJsonPath).size,
            totalBytes: fs.statSync(bookJsonPath).size,
            cached: true,
          }
    );
  }

  return (
    downloadJobs.get(bookId) || {
      bookId,
      status: 'idle',
      progress: 0,
      stage: 'Waiting to start download...',
      downloadedBytes: 0,
      totalBytes: 0,
      cached: false,
    }
  );
}

export function getCachedBookData(bookId: string): CachedBookData | null {
  const dir = safeBookDir(bookId);
  if (!dir) return null;
  const bookJsonPath = path.join(dir, 'book.json');
  if (!fs.existsSync(bookJsonPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(bookJsonPath, 'utf-8')) as CachedBookData;
  } catch {
    return null;
  }
}

export async function startBookPrepare(input: BookPrepareInput): Promise<BookJobStatus> {
  const dir = safeBookDir(input.bookId);
  if (!dir) {
    return {
      bookId: input.bookId,
      status: 'error',
      progress: 0,
      stage: 'Invalid book identifier',
      downloadedBytes: 0,
      totalBytes: 0,
      cached: false,
      error: 'Invalid book identifier',
    };
  }

  const bookJsonPath = path.join(dir, 'book.json');
  if (fs.existsSync(bookJsonPath)) {
    const size = fs.statSync(bookJsonPath).size;
    const readyStatus: BookJobStatus = {
      bookId: input.bookId,
      status: 'ready',
      progress: 100,
      stage: 'Loaded from website library',
      downloadedBytes: size,
      totalBytes: size,
      cached: true,
    };
    downloadJobs.set(input.bookId, readyStatus);
    return readyStatus;
  }

  if (activePromises.has(input.bookId)) {
    return getBookJobStatus(input.bookId);
  }

  const initial: BookJobStatus = {
    bookId: input.bookId,
    status: 'downloading',
    progress: 6,
    stage: 'Connecting to book archive...',
    downloadedBytes: 0,
    totalBytes: 0,
    cached: false,
  };
  downloadJobs.set(input.bookId, initial);

  const jobPromise = (async () => {
    fs.mkdirSync(dir, { recursive: true });
    let sourceMode: 'archive' | 'curated' = 'curated';
    let pages: BookPageEntry[] = [];
    let toc: BookTocEntry[] = [];
    let scanPageCount = input.pageCount || 120;

    try {
      const iaId = input.iaId && VALID_IA_ID_REGEX.test(input.iaId) ? input.iaId : null;
      if (iaId) {
        downloadJobs.set(input.bookId, {
          bookId: input.bookId,
          status: 'downloading',
          progress: 14,
          stage: 'Fetching edition catalog & page count...',
          downloadedBytes: 0,
          totalBytes: 0,
          cached: false,
        });

        const metaUrl = `https://archive.org/metadata/${encodeURIComponent(iaId)}`;
        const metaRes = await fetchWithTimeout(metaUrl, 12000);
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as {
            d1?: string;
            d2?: string;
            dir?: string;
            metadata?: { imagecount?: string | number };
            files?: Array<{ name: string; format?: string; size?: string | number }>;
          };

          const imageCountRaw = Number(meta?.metadata?.imagecount);
          if (Number.isFinite(imageCountRaw) && imageCountRaw > 10) {
            scanPageCount = imageCountRaw;
          }

          const files = Array.isArray(meta?.files) ? meta.files : [];
          const txtFile =
            files.find((f) => f.name.endsWith('_djvu.txt')) ||
            files.find((f) => f.format === 'DjVuTXT');

          if (txtFile?.name) {
            const totalSize = Number(txtFile.size) || 0;
            const mirrorHost = meta.d1 || meta.d2;
            const directUrl =
              mirrorHost && meta.dir
                ? `https://${mirrorHost}${meta.dir}/${encodeURIComponent(txtFile.name)}`
                : null;
            const fallbackUrl = `https://archive.org/download/${encodeURIComponent(iaId)}/${encodeURIComponent(txtFile.name)}`;
            const candidateUrls = [directUrl, fallbackUrl].filter(
              (u): u is string => Boolean(u && isAllowedArchiveUrl(u))
            );

            for (const txtUrl of candidateUrls) {
              downloadJobs.set(input.bookId, {
                bookId: input.bookId,
                status: 'downloading',
                progress: 22,
                stage: 'Downloading full book to website...',
                downloadedBytes: 0,
                totalBytes: totalSize,
                cached: false,
              });

              try {
                const txtRes = await fetchWithTimeout(txtUrl, 30000);
                const ct = (txtRes.headers.get('content-type') || '').toLowerCase();
                if (!txtRes.ok || !txtRes.body || ct.includes('text/html')) {
                  continue;
                }

                const reader = txtRes.body.getReader();
                const chunks: Uint8Array[] = [];
                let received = 0;

                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value) {
                    chunks.push(value);
                    received += value.byteLength;
                    const ratio =
                      totalSize > 0
                        ? Math.min(1, received / totalSize)
                        : Math.min(0.95, received / 260_000);
                    downloadJobs.set(input.bookId, {
                      bookId: input.bookId,
                      status: 'downloading',
                      progress: Math.round(22 + ratio * 56),
                      stage: 'Downloading full book to website...',
                      downloadedBytes: received,
                      totalBytes: totalSize || received,
                      cached: false,
                    });
                  }
                }

                const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
                const rawText = combined.toString('utf-8');
                if (rawText.length < 1500) {
                  continue;
                }

                downloadJobs.set(input.bookId, {
                  bookId: input.bookId,
                  status: 'processing',
                  progress: 84,
                  stage: 'Typesetting pages & binding book spread...',
                  downloadedBytes: received,
                  totalBytes: totalSize || received,
                  cached: false,
                });

                const paginated = paginateTextIntoBook(
                  rawText,
                  input.title,
                  input.fallbackChapters
                );
                pages = paginated.pages;
                toc = paginated.toc;
                sourceMode = 'archive';

                // Pre-cache first two page scan thumbnails for instant Scanned Book view
                downloadJobs.set(input.bookId, {
                  bookId: input.bookId,
                  status: 'processing',
                  progress: 93,
                  stage: 'Preparing illustrated page scans...',
                  downloadedBytes: received,
                  totalBytes: totalSize || received,
                  cached: false,
                });

                await Promise.allSettled([
                  getOrFetchBookScan(input.bookId, iaId, 0),
                  getOrFetchBookScan(input.bookId, iaId, 1),
                ]);
                break;
              } catch {
                continue;
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[Books] Falling back to curated study edition for ${input.bookId}:`, err);
    }

    if (pages.length === 0) {
      const curated = buildCuratedBookPages(input.title, input.fallbackChapters);
      pages = curated.pages;
      toc = curated.toc;
      sourceMode = 'curated';
    }

    const bookData: CachedBookData = {
      bookId: input.bookId,
      iaId: input.iaId,
      title: input.title,
      author: input.author,
      year: input.year,
      sourceMode,
      totalPages: pages.length,
      scanPageCount,
      downloadedAt: new Date().toISOString(),
      toc,
      pages,
      studyChapters: input.fallbackChapters,
    };

    const jsonPayload = JSON.stringify(bookData);
    await fs.promises.writeFile(bookJsonPath, jsonPayload, 'utf-8');

    const prev = downloadJobs.get(input.bookId);
    downloadJobs.set(input.bookId, {
      bookId: input.bookId,
      status: 'ready',
      progress: 100,
      stage: 'Book ready to read!',
      downloadedBytes: prev?.downloadedBytes || Buffer.byteLength(jsonPayload),
      totalBytes: prev?.totalBytes || Buffer.byteLength(jsonPayload),
      cached: false,
    });
  })()
    .catch((err) => {
      downloadJobs.set(input.bookId, {
        bookId: input.bookId,
        status: 'error',
        progress: 0,
        stage: 'Failed to prepare book',
        downloadedBytes: 0,
        totalBytes: 0,
        cached: false,
        error: err instanceof Error ? err.message : 'Download error',
      });
    })
    .finally(() => {
      activePromises.delete(input.bookId);
    });

  activePromises.set(input.bookId, jobPromise);
  return getBookJobStatus(input.bookId);
}

export async function getOrFetchBookScan(
  bookId: string,
  iaId: string,
  pageIndex: number
): Promise<Buffer | null> {
  const dir = safeBookDir(bookId);
  if (!dir || !VALID_IA_ID_REGEX.test(iaId)) return null;
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex > 2000) return null;

  const scansDir = path.join(dir, 'scans');
  fs.mkdirSync(scansDir, { recursive: true });
  const scanPath = path.join(scansDir, `n${pageIndex}.jpg`);
  if (!scanPath.startsWith(scansDir + path.sep)) return null;

  if (fs.existsSync(scanPath)) {
    try {
      return await fs.promises.readFile(scanPath);
    } catch {
      // fall through
    }
  }

  const scanUrl = `https://archive.org/download/${encodeURIComponent(iaId)}/page/n${pageIndex}_w900.jpg`;
  if (!isAllowedArchiveUrl(scanUrl)) return null;

  try {
    const res = await fetchWithTimeout(scanUrl, 15000);
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    const buffer = Buffer.from(ab);
    if (buffer.byteLength < 500) return null;
    await fs.promises.writeFile(scanPath, buffer);
    return buffer;
  } catch {
    return null;
  }
}
