export type ChessNewsCategory =
  | '2500+ Elite'
  | 'Prodigies'
  | 'Championships'
  | 'Tournaments'
  | 'Ratings & Policy'
  | 'Culture';

export const CHESS_NEWS_CATEGORIES: ChessNewsCategory[] = [
  '2500+ Elite',
  'Prodigies',
  'Championships',
  'Tournaments',
  'Ratings & Policy',
  'Culture',
];

export interface ChessNewsItem {
  id: string;
  title: string;
  category: ChessNewsCategory;
  summary: string;
  imageUrl: string | null;
  imageAlt: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
}

const VALID_CATEGORY_SET = new Set<string>(CHESS_NEWS_CATEGORIES);

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isSafeHttpUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeLocalNewsImage(val: unknown): boolean {
  if (val === null) return true;
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (/^\/news\/[a-zA-Z0-9._-]+\.(?:webp|jpg|jpeg|png)$/i.test(trimmed)) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+\.(?:webp|jpg|jpeg|png)$/i.test(trimmed)) return true;
  return isSafeHttpUrl(trimmed);
}

/**
 * Validates the chess-news.json payload against the strict digest contract:
 * - Array of 1..12 items (1 lead + up to 11 secondary)
 * - Unique IDs, valid categories, concise summary, safe URLs, valid ISO date
 */
export function validateChessNewsList(data: unknown): {
  valid: boolean;
  items: ChessNewsItem[];
  errors: string[];
} {
  const errors: string[] = [];
  if (!Array.isArray(data)) {
    return { valid: false, items: [], errors: ['Digest root must be a JSON array.'] };
  }
  if (data.length === 0) {
    return { valid: false, items: [], errors: ['Digest array must contain at least 1 story.'] };
  }
  if (data.length > 12) {
    errors.push(`Digest exceeds maximum of 12 stories (received ${data.length}).`);
  }

  const seenIds = new Set<string>();
  const validItems: ChessNewsItem[] = [];

  data.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      errors.push(`Item [${idx}] must be an object.`);
      return;
    }
    const item = raw as Record<string, unknown>;
    if (!isNonEmptyString(item.id)) errors.push(`Item [${idx}] missing id.`);
    else if (seenIds.has(item.id)) errors.push(`Item [${idx}] duplicate id "${item.id}".`);
    else seenIds.add(item.id);

    if (!isNonEmptyString(item.title)) errors.push(`Item [${idx}] missing title.`);
    if (typeof item.category !== 'string' || !VALID_CATEGORY_SET.has(item.category)) {
      errors.push(`Item [${idx}] has invalid category "${String(item.category)}".`);
    }
    if (!isNonEmptyString(item.summary)) errors.push(`Item [${idx}] missing summary.`);
    if (!isSafeLocalNewsImage(item.imageUrl)) {
      errors.push(`Item [${idx}] imageUrl must be null or /news/<file>.webp.`);
    }
    if (!isNonEmptyString(item.imageAlt)) errors.push(`Item [${idx}] missing imageAlt.`);
    if (!isNonEmptyString(item.sourceName)) errors.push(`Item [${idx}] missing sourceName.`);
    if (!isSafeHttpUrl(item.sourceUrl)) errors.push(`Item [${idx}] has invalid sourceUrl.`);
    if (
      !isNonEmptyString(item.publishedAt) ||
      Number.isNaN(Date.parse(item.publishedAt))
    ) {
      errors.push(`Item [${idx}] has invalid ISO publishedAt date.`);
    }

    if (
      isNonEmptyString(item.id) &&
      isNonEmptyString(item.title) &&
      typeof item.category === 'string' &&
      VALID_CATEGORY_SET.has(item.category) &&
      isNonEmptyString(item.summary) &&
      isSafeLocalNewsImage(item.imageUrl) &&
      isNonEmptyString(item.imageAlt) &&
      isNonEmptyString(item.sourceName) &&
      isSafeHttpUrl(item.sourceUrl) &&
      isNonEmptyString(item.publishedAt) &&
      !Number.isNaN(Date.parse(item.publishedAt))
    ) {
      validItems.push({
        id: item.id.trim(),
        title: item.title.trim(),
        category: item.category as ChessNewsCategory,
        summary: item.summary.trim(),
        imageUrl: item.imageUrl === null ? null : (item.imageUrl as string).trim(),
        imageAlt: item.imageAlt.trim(),
        sourceName: item.sourceName.trim(),
        sourceUrl: item.sourceUrl.trim(),
        publishedAt: new Date(item.publishedAt).toISOString(),
      });
    }
  });

  return {
    valid: errors.length === 0 && validItems.length > 0,
    items: validItems,
    errors,
  };
}
