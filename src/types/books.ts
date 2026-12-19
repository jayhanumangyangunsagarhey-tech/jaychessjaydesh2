export type BookCoverStatus = 'ready' | 'fallback' | 'pending';

export interface ChessBookManifestEntry {
  id: string;
  slug: string;
  title: string;
  author: string;
  year: string;
  coverUrl: string | null;
  coverStatus: BookCoverStatus;
}

const VALID_STATUSES = new Set<BookCoverStatus>(['ready', 'fallback', 'pending']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCAL_COVER_RE = /^\/books\/covers\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;

export function isValidBookManifestEntry(value: unknown): value is ChessBookManifestEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;

  if (typeof entry.id !== 'string' || entry.id.trim().length === 0) return false;
  if (typeof entry.slug !== 'string' || !SLUG_RE.test(entry.slug)) return false;
  if (typeof entry.title !== 'string' || entry.title.trim().length === 0) return false;
  if (typeof entry.author !== 'string' || entry.author.trim().length === 0) return false;
  if (typeof entry.year !== 'string' || !/^\d{4}$/.test(entry.year)) return false;

  if (typeof entry.coverStatus !== 'string' || !VALID_STATUSES.has(entry.coverStatus as BookCoverStatus)) {
    return false;
  }

  if (entry.coverUrl !== null) {
    if (typeof entry.coverUrl !== 'string' || !LOCAL_COVER_RE.test(entry.coverUrl)) {
      return false;
    }
  }

  if (entry.coverStatus === 'ready' && entry.coverUrl === null) {
    return false;
  }

  return true;
}

export function validateChessBooksManifest(data: unknown): {
  valid: boolean;
  items: ChessBookManifestEntry[];
  errors: string[];
} {
  const errors: string[] = [];
  if (!Array.isArray(data)) {
    return { valid: false, items: [], errors: ['Manifest root must be a JSON array.'] };
  }

  const seenSlugs = new Set<string>();
  const items: ChessBookManifestEntry[] = [];

  data.forEach((raw, idx) => {
    if (!isValidBookManifestEntry(raw)) {
      errors.push(`Invalid entry at index ${idx}.`);
      return;
    }
    if (seenSlugs.has(raw.slug)) {
      errors.push(`Duplicate slug "${raw.slug}" at index ${idx}.`);
      return;
    }
    seenSlugs.add(raw.slug);
    items.push(raw);
  });

  return {
    valid: errors.length === 0 && items.length > 0,
    items,
    errors,
  };
}
