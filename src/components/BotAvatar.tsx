import React, { useEffect, useMemo, useState } from 'react';

export interface BotAvatarProps {
  name: string;
  src?: string | null;
  credit?: string;
  /** Size in px class preset: 56px legend header, 36px compact selector, 40px utility. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  eager?: boolean;
}

const FALLBACK_TONES = [
  'bg-[#EEF5F2] text-[#047857] border-[#D3E3DC] dark:bg-[#192823] dark:text-[#6EE7B7] dark:border-[#244238]',
  'bg-[#F1F5F9] text-[#334155] border-[#DCE3EC] dark:bg-[#1F242C] dark:text-[#CBD5E1] dark:border-[#323A46]',
  'bg-[#F2F6F8] text-[#0F766E] border-[#D8E2E7] dark:bg-[#182628] dark:text-[#5EEAD4] dark:border-[#263C3F]',
  'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] dark:bg-[#21252B] dark:text-[#E2E8F0] dark:border-[#343A44]',
];

function getInitials(name: string): string {
  const words = name
    .replace(/\bbot\b/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'LC';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Memoized bot portrait avatar:
 * - Loads local WebP portraits (e.g. /bots/<id>.webp) with decoding="async"
 * - Gracefully falls back to a calm clay-tinted initials emblem on missing src or onError
 */
export const BotAvatar: React.FC<BotAvatarProps> = React.memo(
  ({ name, src, credit, size = 'lg', className = '', eager = false }) => {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      setFailed(false);
    }, [src]);

    const sizeClass =
      size === 'sm'
        ? 'w-9 h-9 rounded-lg text-[11px]'
        : size === 'md'
          ? 'w-11 h-11 rounded-xl text-[12px]'
          : 'w-14 h-14 rounded-xl text-[15px]';

    const fallbackTone = useMemo(
      () => FALLBACK_TONES[hashName(name) % FALLBACK_TONES.length],
      [name]
    );

    const initials = useMemo(() => getInitials(name), [name]);

    if (!src || failed) {
      return (
        <div
          role="img"
          aria-label={name}
          title={credit ? `${name} — ${credit}` : name}
          className={`${sizeClass} shrink-0 border flex items-center justify-center font-semibold tracking-tight select-none ${fallbackTone} ${className}`}
        >
          <span>{initials}</span>
        </div>
      );
    }

    return (
      <img
        src={src}
        alt={name}
        title={credit ? `${name} — ${credit}` : name}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 object-cover object-top border border-[#E2E8F0] dark:border-[#33363B] bg-[#F8FAFC] dark:bg-[#191C20] select-none ${className}`}
        draggable={false}
      />
    );
  }
);

BotAvatar.displayName = 'BotAvatar';
