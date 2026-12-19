import React, { useEffect, useState } from 'react';
import { WorkspaceTab } from '../types/chess';

export type NavIconId = WorkspaceTab | 'admin';
export type UtilityIconId = 'sun' | 'moon' | 'expand' | 'collapse' | 'settings' | 'sound-on' | 'sound-off' | 'user';
export type ChannelIconId = 'general' | 'openings' | 'tactics' | 'endgames';

interface IconProps {
  className?: string;
  active?: boolean;
  /** Set true ONLY for visible desktop rail icons so offscreen/drawer icons stay lazy */
  eager?: boolean;
}

const RAIL_ICON_SRC: Record<NavIconId, string> = {
  home: '/icons/rail/home.webp',
  training: '/icons/rail/training.webp',
  review: '/icons/rail/review.webp',
  profile: '/icons/rail/profile.webp',
  puzzles: '/icons/rail/puzzles.webp',
  rush: '/icons/rail/rush.webp',
  openings: '/icons/rail/openings.webp',
  books: '/icons/rail/books.webp',
  news: '/icons/rail/news.webp',
  progress: '/icons/rail/progress.webp',
  'play-bots': '/icons/rail/play-bots.webp',
  'play-friend': '/assets/aistudio/image_42a26f39.png',
  clonebot: '/icons/rail/clonebot.webp',
  personality: '/icons/rail/personality.webp',
  fide: '/icons/rail/fide.webp',
  community: '/icons/rail/community.webp',
  tools: '/icons/rail/tools.webp',
  admin: '/icons/rail/admin.webp',
  train: '/icons/rail/tools.webp',
};

/* Minimal monoline SVG fallback glyph if a pre-rendered clay icon ever fails to load */
const MinimalNavGlyph: React.FC<{ id: NavIconId; className?: string }> = ({ id, className }) => {
  const strokeProps = {
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (id) {
    case 'home':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 10v10h14V10M4 6h3v3h3V6h4v3h3V6h3v4H4V6z" {...strokeProps} />
        </svg>
      );
    case 'training':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M7 20h10M9 20l1-4-3-2 2-6 5-3 3 3-2 5 2 7" {...strokeProps} />
        </svg>
      );
    case 'review':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 19v-6M12 19V5M19 19v-9" {...strokeProps} />
        </svg>
      );
    case 'profile':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="10" cy="8" r="3.5" {...strokeProps} />
          <path d="M4 20a6 6 0 0 1 12 0" {...strokeProps} />
          <circle cx="17.5" cy="15.5" r="2.5" {...strokeProps} />
          <path d="M19.5 17.5L21 19" {...strokeProps} />
        </svg>
      );
    case 'puzzles':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M9 5a2 2 0 1 1 4 0h5v5a2 2 0 1 1 0 4v5h-5a2 2 0 1 1-4 0H4v-5a2 2 0 1 1 0-4V5h5z" {...strokeProps} />
        </svg>
      );
    case 'rush':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" {...strokeProps} />
        </svg>
      );
    case 'openings':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 6c-2-1.5-5-2-8-1v13c3-1 6-.5 8 1m0-13c2-1.5 5-2 8-1v13c-3-1-6-.5-8 1V6z" {...strokeProps} />
        </svg>
      );
    case 'books':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5v-15zM5 20.5A2.5 2.5 0 0 0 7.5 23H19" {...strokeProps} />
        </svg>
      );
    case 'news':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="5" width="16" height="14" rx="2" {...strokeProps} />
          <path d="M8 9h8M8 13h4M8 16h4" {...strokeProps} />
        </svg>
      );
    case 'progress':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 17l5-5 4 3 7-8m0 0h-5m5 0v5" {...strokeProps} />
        </svg>
      );
    case 'play-bots':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="5" y="8" width="14" height="11" rx="3" {...strokeProps} />
          <path d="M12 4v4M9.5 13h.01M14.5 13h.01" {...strokeProps} />
        </svg>
      );
    case 'play-friend':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="8.5" cy="9" r="3" {...strokeProps} />
          <circle cx="16.5" cy="9.5" r="2.5" {...strokeProps} />
          <path d="M3.5 19.5a5 5 0 0 1 10 0M14 19.5a4 4 0 0 1 6.5-3" {...strokeProps} />
        </svg>
      );
    case 'clonebot':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="9" cy="9" r="3" {...strokeProps} />
          <circle cx="16" cy="8" r="2.5" {...strokeProps} />
          <path d="M4 20a5 5 0 0 1 10 0M15 20a4 4 0 0 1 5-3.8" {...strokeProps} />
        </svg>
      );
    case 'personality':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 18l-1-9 5 4 4-6 4 6 5-4-1 9H4z" {...strokeProps} />
        </svg>
      );
    case 'fide':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="10" r="6" {...strokeProps} />
          <path d="M8.5 15L7 21l5-2.5L17 21l-1.5-6" {...strokeProps} />
        </svg>
      );
    case 'community':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 6h16v10H9l-5 4V6z" {...strokeProps} />
        </svg>
      );
    case 'tools':
    case 'train':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M14.7 6.3a4 4 0 0 0 5 5L11 20l-4-4 8.7-8.7a4 4 0 0 0-1-1z" {...strokeProps} />
        </svg>
      );
    case 'admin':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 3l8 3v6c0 5-3.5 8.5-8 9.5C7.5 20.5 4 17 4 12V6l8-3z" {...strokeProps} />
          <path d="M9 12l2 2 4-4" {...strokeProps} />
        </svg>
      );
  }
};

/* Pre-rendered local clay-3D WebP navigation icons matching the Latest Releases diorama art */
export const CustomNavIcon: React.FC<IconProps & { id: NavIconId }> = ({
  id,
  active = false,
  eager = false,
  className = 'w-[30px] h-[30px]',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [id]);

  if (failed) {
    return (
      <MinimalNavGlyph
        id={id}
        className={`${className} ${
          active
            ? 'text-[#047857] dark:text-[#34D399]'
            : 'text-[#64748B] dark:text-[#94A3B8]'
        }`}
      />
    );
  }

  return (
    <img
      src={RAIL_ICON_SRC[id] || RAIL_ICON_SRC.home}
      alt=""
      width={88}
      height={88}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${
        id === 'play-friend' ? 'object-cover object-top rounded-lg' : 'object-contain'
      } select-none pointer-events-none transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        active
          ? 'opacity-100'
          : 'opacity-[0.88] group-hover:opacity-100'
      }`}
    />
  );
};

/* Chunky flat-shaded bottom-dock utility icons (viewBox="0 0 32 32") */
export const CustomUtilityIcon: React.FC<{ id: UtilityIconId; className?: string }> = ({
  id,
  className = 'w-[22px] h-[22px]',
}) => {
  switch (id) {
    case 'sun':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="7" fill="#F59E0B" />
          <circle cx="16" cy="15.2" r="6.4" fill="#FDE047" />
          <path d="M16 3v3M16 26v3M3 16h3M26 16h3M6.8 6.8l2.1 2.1M23.1 23.1l2.1 2.1M25.2 6.8l-2.1 2.1M8.9 23.1l-2.1 2.1" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M26 19.5A10.8 10.8 0 1 1 12.5 6a8.6 8.6 0 0 0 13.5 13.5z" fill="#4338CA" />
          <path d="M25.5 18.6A10.4 10.4 0 1 1 12.8 5.8a8.4 8.4 0 0 0 12.7 12.8z" fill="#6366F1" />
          <circle cx="22.8" cy="9" r="2.2" fill="#FDE047" />
        </svg>
      );
    case 'expand':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="6" width="24" height="20" rx="5" fill="#0369A1" />
          <rect x="4" y="5" width="24" height="19" rx="5" fill="#0EA5E9" />
          <rect x="7" y="8" width="5.5" height="13" rx="2" fill="#FFFFFF" />
          <path d="M16.5 11l4.5 3.5-4.5 3.5" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'collapse':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="6" width="24" height="20" rx="5" fill="#0369A1" />
          <rect x="4" y="5" width="24" height="19" rx="5" fill="#0EA5E9" />
          <rect x="7" y="8" width="5.5" height="13" rx="2" fill="#FFFFFF" />
          <path d="M21 11l-4.5 3.5L21 18" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M13.5 3.5h5l1 3.5a9.4 9.4 0 0 1 2.2 1.2l3.4-1.2 2.5 4.3-2.6 2.3a9.3 9.3 0 0 1 0 2.8l2.6 2.3-2.5 4.3-3.4-1.2a9.4 9.4 0 0 1-2.2 1.2l-1 3.5h-5l-1-3.5a9.4 9.4 0 0 1-2.2-1.2l-3.4 1.2-2.5-4.3 2.6-2.3a9.3 9.3 0 0 1 0-2.8L4.4 11.3l2.5-4.3 3.4 1.2a9.4 9.4 0 0 1 2.2-1.2l1-3.5z" fill="#475569" />
          <path d="M13.5 2.5h5l1 3.5a9.4 9.4 0 0 1 2.2 1.2l3.4-1.2 2.5 4.3-2.6 2.3a9.3 9.3 0 0 1 0 2.8l2.6 2.3-2.5 4.3-3.4-1.2a9.4 9.4 0 0 1-2.2 1.2l-1 3.5h-5l-1-3.5a9.4 9.4 0 0 1-2.2-1.2l-3.4 1.2-2.5-4.3 2.6-2.3a9.3 9.3 0 0 1 0-2.8L4.4 10.3l2.5-4.3 3.4 1.2a9.4 9.4 0 0 1 2.2-1.2l1-3.5z" fill="#CBD5E1" />
          <circle cx="16" cy="14" r="4.6" fill="#0F172A" />
          <circle cx="16" cy="14" r="2.2" fill="#10B981" />
        </svg>
      );
    case 'sound-on':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M5 12h4.8l6.6-5.2a1.3 1.3 0 0 1 2.1 1v16.4a1.3 1.3 0 0 1-2.1 1L9.8 20H5a1.8 1.8 0 0 1-1.8-1.8v-4.4A1.8 1.8 0 0 1 5 12z" fill="#047857" />
          <path d="M5 11h4.8l6.6-5.2a1.3 1.3 0 0 1 2.1 1v16.4a1.3 1.3 0 0 1-2.1 1L9.8 19H5a1.8 1.8 0 0 1-1.8-1.8v-4.4A1.8 1.8 0 0 1 5 11z" fill="#10B981" />
          <path d="M22 11.5a5.5 5.5 0 0 1 0 7.6M25.5 8.5a10 10 0 0 1 0 13.6" stroke="#34D399" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'sound-off':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M5 12h4.8l6.6-5.2a1.3 1.3 0 0 1 2.1 1v16.4a1.3 1.3 0 0 1-2.1 1L9.8 20H5a1.8 1.8 0 0 1-1.8-1.8v-4.4A1.8 1.8 0 0 1 5 12z" fill="#991B1B" />
          <path d="M5 11h4.8l6.6-5.2a1.3 1.3 0 0 1 2.1 1v16.4a1.3 1.3 0 0 1-2.1 1L9.8 19H5a1.8 1.8 0 0 1-1.8-1.8v-4.4A1.8 1.8 0 0 1 5 11z" fill="#EF4444" />
          <path d="M22 12l6 6M28 12l-6 6" stroke="#FCA5A5" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'user':
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="10.8" r="5.5" fill="#10B981" />
          <circle cx="16" cy="10.2" r="5" fill="#FDE047" />
          <path d="M6 26.5c0-4.8 4.4-8 10-8s10 3.2 10 8V28a1.8 1.8 0 0 1-1.8 1.8H7.8A1.8 1.8 0 0 1 6 28v-1.5z" fill="#047857" />
          <path d="M6 25.5c0-4.4 4.4-7.4 10-7.4s10 3 10 7.4V27a1.8 1.8 0 0 1-1.8 1.8H7.8A1.8 1.8 0 0 1 6 27v-1.5z" fill="#10B981" />
        </svg>
      );
  }
};

/* Saturated rounded-xl Channel Badges with darker bottom edge (border-b-4) & chunky 32x32 flat-shaded SVG icon */
export const ChannelBadgeIcon: React.FC<{ id: string; size?: 'sm' | 'md' | 'lg' }> = ({
  id,
  size = 'md',
}) => {
  const meta: Record<string, { bg: string; renderGlyph: () => React.ReactNode }> = {
    general: {
      bg: 'bg-[#7C3AED] border-b-4 border-b-[#5B21B6]',
      renderGlyph: () => (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M5 7h22a2.8 2.8 0 0 1 2.8 2.8v10.4A2.8 2.8 0 0 1 27 23h-9l-5.6 4.4a.8.8 0 0 1-1.3-.6V23H5a2.8 2.8 0 0 1-2.8-2.8V9.8A2.8 2.8 0 0 1 5 7z" fill="#FFFFFF" />
          <circle cx="10.8" cy="15" r="2.2" fill="#7C3AED" />
          <circle cx="16" cy="15" r="2.2" fill="#FBBF24" />
          <circle cx="21.2" cy="15" r="2.2" fill="#7C3AED" />
        </svg>
      ),
    },
    openings: {
      bg: 'bg-[#2563EB] border-b-4 border-b-[#1E40AF]',
      renderGlyph: () => (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H13c1.6 0 2.8.8 3 2.2V25c-.6-1-1.8-1.5-3.2-1.5H6a2 2 0 0 1-2-2v-13z" fill="#FFFFFF" />
          <path d="M28 8.5A2.5 2.5 0 0 0 25.5 6H19c-1.6 0-2.8.8-3 2.2V25c.6-1 1.8-1.5 3.2-1.5H26a2 2 0 0 0 2-2v-13z" fill="#FDE047" />
          <path d="M16 8v17" stroke="#1E40AF" strokeWidth="1.8" />
        </svg>
      ),
    },
    tactics: {
      bg: 'bg-[#EF4444] border-b-4 border-b-[#B91C1C]',
      renderGlyph: () => (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M6 5h4.5l13 14.5-3.2 3.2L6 8.2V5z" fill="#FFFFFF" />
          <path d="M26 5h-4.5l-13 14.5 3.2 3.2L26 8.2V5z" fill="#FDE047" />
          <path d="M5 24.5l4.6-4.6 2.8 2.8L7.8 27.3A2 2 0 0 1 5 24.5z" fill="#FDE047" />
          <path d="M27 24.5l-4.6-4.6-2.8 2.8 4.6 4.6a2 2 0 0 0 2.8-2.8z" fill="#FFFFFF" />
        </svg>
      ),
    },
    endgames: {
      bg: 'bg-[#10B981] border-b-4 border-b-[#047857]',
      renderGlyph: () => (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M4.5 10l6 4.8L16 5.5l5.5 9.3 6-4.8-2.4 13H6.9L4.5 10z" fill="#FDE047" />
          <rect x="6.5" y="21.5" width="19" height="4.5" rx="2" fill="#FFFFFF" />
          <circle cx="16" cy="5.5" r="2" fill="#FFFFFF" />
          <circle cx="16" cy="23.8" r="1.4" fill="#EF4444" />
        </svg>
      ),
    },
  };

  const fallback = {
    bg: 'bg-[#059669] border-b-4 border-b-[#065F46]',
    renderGlyph: () => (
      <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
        <path d="M5 8h22a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 27 24h-8l-5 4v-4H5a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 5 8z" fill="#FFFFFF" />
        <circle cx="11" cy="16" r="2" fill="#059669" />
        <circle cx="16" cy="16" r="2" fill="#FDE047" />
        <circle cx="21" cy="16" r="2" fill="#059669" />
      </svg>
    ),
  };

  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : 'w-10 h-10 rounded-xl';

  const current = meta[id] || fallback;

  return (
    <div
      className={`relative ${sizeClass} ${current.bg} flex items-center justify-center shrink-0 shadow-sm`}
    >
      {current.renderGlyph()}
    </div>
  );
};
