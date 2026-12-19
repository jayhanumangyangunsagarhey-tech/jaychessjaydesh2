import React, { useEffect, useMemo, useState } from 'react';

export interface BookCoverProps {
  slug: string;
  title: string;
  author: string;
  year: string;
  coverUrl?: string | null;
  /** Compact mode for small shelf thumbnails; regular mode for spotlight & reader plate. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

interface CoverTintPalette {
  bg: string;
  rule: string;
  accent: string;
  title: string;
  meta: string;
}

/**
 * Calm slate/emerald editorial tints deterministically mapped from slug hash.
 * Zero neon gradients, zero stretched scans, zero micro-text spines.
 */
const EDITORIAL_TINTS: CoverTintPalette[] = [
  {
    bg: 'bg-[#F4F7F6]',
    rule: 'border-[#DCE5E2]',
    accent: 'bg-[#059669]',
    title: 'text-[#0F172A]',
    meta: 'text-[#475569]',
  },
  {
    bg: 'bg-[#F1F5F9]',
    rule: 'border-[#DCE3EC]',
    accent: 'bg-[#334155]',
    title: 'text-[#0F172A]',
    meta: 'text-[#475569]',
  },
  {
    bg: 'bg-[#EEF5F2]',
    rule: 'border-[#D3E3DC]',
    accent: 'bg-[#047857]',
    title: 'text-[#0F241C]',
    meta: 'text-[#4B6359]',
  },
  {
    bg: 'bg-[#F8FAFC]',
    rule: 'border-[#E2E8F0]',
    accent: 'bg-[#475569]',
    title: 'text-[#1E293B]',
    meta: 'text-[#64748B]',
  },
  {
    bg: 'bg-[#F2F6F8]',
    rule: 'border-[#D8E2E7]',
    accent: 'bg-[#0F766E]',
    title: 'text-[#132A2E]',
    meta: 'text-[#4A6166]',
  },
  {
    bg: 'bg-[#F5F7F4]',
    rule: 'border-[#DEE3DB]',
    accent: 'bg-[#3F6251]',
    title: 'text-[#18221D]',
    meta: 'text-[#526058]',
  },
];

function hashSlug(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i += 1) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Editorial 3:4 BookCover component:
 * - Renders local optimized WebP artwork when `coverUrl` is available.
 * - Falls back automatically on missing URL or image error to a calm hairline
 *   slate/emerald editorial cover plate keyed deterministically to the book slug.
 */
export const BookCover: React.FC<BookCoverProps> = React.memo(
  ({ slug, title, author, year, coverUrl, size = 'md', className = '' }) => {
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
      setImgFailed(false);
    }, [coverUrl]);

    const palette = useMemo(
      () => EDITORIAL_TINTS[hashSlug(slug) % EDITORIAL_TINTS.length],
      [slug]
    );

    const showImage = Boolean(coverUrl) && !imgFailed;

    if (showImage && coverUrl) {
      return (
        <div
          className={`relative aspect-[3/4] overflow-hidden rounded-[6px] border border-[#E2E8F0] dark:border-[#33363B] bg-[#F8FAFC] ${className}`}
        >
          <img
            src={coverUrl}
            alt={`${title} by ${author}`}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover select-none"
            draggable={false}
          />
        </div>
      );
    }

    const paddingClass =
      size === 'sm' ? 'p-2.5' : size === 'lg' ? 'p-6 sm:p-7' : 'p-4';
    const titleClass =
      size === 'sm'
        ? 'text-[10.5px] leading-[1.18] line-clamp-3'
        : size === 'lg'
          ? 'text-[22px] sm:text-[26px] leading-[1.14] line-clamp-4'
          : 'text-[16px] leading-[1.18] line-clamp-4';
    const authorClass =
      size === 'sm'
        ? 'text-[9px] line-clamp-1'
        : size === 'lg'
          ? 'text-[13px] line-clamp-2'
          : 'text-[11px] line-clamp-1';
    const yearClass =
      size === 'sm' ? 'text-[8.5px]' : size === 'lg' ? 'text-[11px]' : 'text-[10px]';

    return (
      <div
        role="img"
        aria-label={`${title} by ${author} (${year})`}
        className={`relative aspect-[3/4] overflow-hidden rounded-[6px] border ${palette.rule} ${palette.bg} ${paddingClass} flex flex-col justify-between text-left select-none ${className}`}
      >
        <div className="space-y-2 min-w-0">
          <span
            aria-hidden="true"
            className={`block h-[2px] ${size === 'sm' ? 'w-5' : 'w-8'} rounded-full ${palette.accent}`}
          />
          <div className={`font-mono font-medium tabular-nums ${palette.meta} ${yearClass}`}>
            {year}
          </div>
        </div>

        <div className="my-auto py-1 min-w-0">
          <div
            className={`font-editorial-display font-bold tracking-[-0.015em] ${palette.title} ${titleClass} [text-wrap:balance]`}
          >
            {title}
          </div>
        </div>

        <div className={`pt-2 border-t ${palette.rule} min-w-0`}>
          <div className={`font-medium ${palette.meta} ${authorClass}`}>
            {author}
          </div>
        </div>
      </div>
    );
  }
);

BookCover.displayName = 'BookCover';
