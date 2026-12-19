import React, { useEffect, useState } from 'react';

interface PlayerAvatarProps {
  src?: string | null;
  username: string;
  alt?: string;
  sizeClass?: string;
  roundedClass?: string;
  borderClass?: string;
  fit?: 'contain' | 'cover';
  padded?: boolean;
  className?: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  const s = (input || 'chess-player').trim().toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const ANIMAL_LABELS = [
  'Emerald Owl',
  'Amber Fox',
  'Bamboo Panda',
  'Honey Bear',
  'Teal Cat',
  'Sunny Lion',
  'Mint Frog',
  'Cobalt Penguin',
];

/**
 * Renders 8 expressive flat-vector Duolingo-style illustrated animal avatars
 * whenever a player has no Chess.com profile picture.
 */
export const DuolingoAnimalAvatar: React.FC<{
  seed: string;
  className?: string;
}> = ({ seed, className = 'w-full h-full' }) => {
  const variant = hashSeed(seed) % 8;
  const label = ANIMAL_LABELS[variant];

  switch (variant) {
    // 0: Emerald Owl (Duo-inspired bright flat-vector owl)
    case 0:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#DDF4FF" />
          {/* Feather tufts */}
          <path d="M18 26 L12 13 L30 19 Z" fill="#58CC02" />
          <path d="M62 26 L68 13 L50 19 Z" fill="#58CC02" />
          {/* Body */}
          <ellipse cx="40" cy="52" rx="26" ry="28" fill="#58CC02" />
          <ellipse cx="40" cy="58" rx="16" ry="18" fill="#89E219" />
          {/* Brow / Eye mask */}
          <circle cx="29" cy="36" r="12.5" fill="#89E219" />
          <circle cx="51" cy="36" r="12.5" fill="#89E219" />
          <circle cx="29" cy="36" r="9.5" fill="#FFFFFF" />
          <circle cx="51" cy="36" r="9.5" fill="#FFFFFF" />
          <circle cx="30.5" cy="36.5" r="4.8" fill="#1E293B" />
          <circle cx="49.5" cy="36.5" r="4.8" fill="#1E293B" />
          <circle cx="32" cy="34.5" r="1.8" fill="#FFFFFF" />
          <circle cx="51" cy="34.5" r="1.8" fill="#FFFFFF" />
          {/* Beak */}
          <path d="M35 42 L45 42 L40 50 Z" fill="#FF9600" />
          {/* Cheeks */}
          <ellipse cx="20" cy="46" rx="4" ry="2.4" fill="#FF86D0" opacity="0.55" />
          <ellipse cx="60" cy="46" rx="4" ry="2.4" fill="#FF86D0" opacity="0.55" />
        </svg>
      );

    // 1: Amber Fox
    case 1:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#FFF1D6" />
          {/* Ears */}
          <path d="M16 40 L15 12 L36 25 Z" fill="#EA580C" />
          <path d="M64 40 L65 12 L44 25 Z" fill="#EA580C" />
          <path d="M19 33 L19 19 L30 26 Z" fill="#FFF7ED" />
          <path d="M61 33 L61 19 L50 26 Z" fill="#FFF7ED" />
          {/* Head */}
          <ellipse cx="40" cy="48" rx="25" ry="22" fill="#F97316" />
          {/* Cheek fur */}
          <path d="M15 49 Q27 42 40 57 Q53 42 65 49 Q62 69 40 70 Q18 69 15 49 Z" fill="#FFFFFF" />
          {/* Eyes */}
          <circle cx="29" cy="42" r="5" fill="#FFFFFF" />
          <circle cx="51" cy="42" r="5" fill="#FFFFFF" />
          <circle cx="29.5" cy="42.5" r="3.2" fill="#1E293B" />
          <circle cx="50.5" cy="42.5" r="3.2" fill="#1E293B" />
          <circle cx="30.5" cy="41" r="1.2" fill="#FFFFFF" />
          <circle cx="51.5" cy="41" r="1.2" fill="#FFFFFF" />
          {/* Nose & smile */}
          <ellipse cx="40" cy="54" rx="4.2" ry="3" fill="#1E293B" />
          <path d="M35 59 Q40 63 45 59" stroke="#1E293B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );

    // 2: Bamboo Panda
    case 2:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#E3F9D4" />
          {/* Ears */}
          <circle cx="21" cy="23" r="10.5" fill="#1E293B" />
          <circle cx="59" cy="23" r="10.5" fill="#1E293B" />
          {/* Face */}
          <ellipse cx="40" cy="47" rx="25" ry="23" fill="#FFFFFF" />
          {/* Eye patches */}
          <ellipse cx="29" cy="42" rx="8" ry="9.5" transform="rotate(-14 29 42)" fill="#1E293B" />
          <ellipse cx="51" cy="42" rx="8" ry="9.5" transform="rotate(14 51 42)" fill="#1E293B" />
          <circle cx="30" cy="41" r="3.4" fill="#FFFFFF" />
          <circle cx="50" cy="41" r="3.4" fill="#FFFFFF" />
          <circle cx="30.8" cy="41.3" r="1.7" fill="#1E293B" />
          <circle cx="49.2" cy="41.3" r="1.7" fill="#1E293B" />
          {/* Blush */}
          <ellipse cx="21" cy="52" rx="4.5" ry="2.6" fill="#FF86B4" opacity="0.65" />
          <ellipse cx="59" cy="52" rx="4.5" ry="2.6" fill="#FF86B4" opacity="0.65" />
          {/* Nose & happy smile */}
          <ellipse cx="40" cy="51" rx="4.5" ry="3" fill="#1E293B" />
          <path d="M34 56.5 Q40 61 46 56.5" stroke="#1E293B" strokeWidth="2.3" fill="none" strokeLinecap="round" />
        </svg>
      );

    // 3: Honey Bear
    case 3:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#FFE6CC" />
          {/* Ears */}
          <circle cx="20" cy="24" r="10.5" fill="#B45309" />
          <circle cx="60" cy="24" r="10.5" fill="#B45309" />
          <circle cx="20" cy="24" r="5.5" fill="#FCD34D" />
          <circle cx="60" cy="24" r="5.5" fill="#FCD34D" />
          {/* Head */}
          <ellipse cx="40" cy="47" rx="25" ry="23" fill="#D97706" />
          {/* Muzzle */}
          <ellipse cx="40" cy="53" rx="12" ry="9.5" fill="#FEF3C7" />
          {/* Eyes */}
          <circle cx="28.5" cy="40" r="4.8" fill="#1E293B" />
          <circle cx="51.5" cy="40" r="4.8" fill="#1E293B" />
          <circle cx="30" cy="38.5" r="1.6" fill="#FFFFFF" />
          <circle cx="53" cy="38.5" r="1.6" fill="#FFFFFF" />
          {/* Nose & smile */}
          <ellipse cx="40" cy="50" rx="4.5" ry="3" fill="#451A03" />
          <path d="M35 55.5 Q40 59.5 45 55.5" stroke="#451A03" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );

    // 4: Teal Cat
    case 4:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#E0E7FF" />
          {/* Cat ears */}
          <path d="M17 41 L19 14 L36 27 Z" fill="#0EA5E9" />
          <path d="M63 41 L61 14 L44 27 Z" fill="#0EA5E9" />
          <path d="M21 35 L22 20 L32 28 Z" fill="#FBCFE8" />
          <path d="M59 35 L58 20 L48 28 Z" fill="#FBCFE8" />
          {/* Face */}
          <ellipse cx="40" cy="48" rx="24.5" ry="21.5" fill="#38BDF8" />
          <ellipse cx="40" cy="54" rx="11" ry="8" fill="#E0F2FE" />
          {/* Eyes */}
          <circle cx="29" cy="42" r="5.5" fill="#FFFFFF" />
          <circle cx="51" cy="42" r="5.5" fill="#FFFFFF" />
          <circle cx="29.5" cy="42.5" r="3.4" fill="#0F172A" />
          <circle cx="50.5" cy="42.5" r="3.4" fill="#0F172A" />
          <circle cx="30.8" cy="41" r="1.3" fill="#FFFFFF" />
          <circle cx="51.8" cy="41" r="1.3" fill="#FFFFFF" />
          {/* Whiskers */}
          <path d="M13 48 L24 49 M14 54 L24 53 M67 48 L56 49 M66 54 L56 53" stroke="#0369A1" strokeWidth="1.8" strokeLinecap="round" />
          {/* Nose */}
          <path d="M36.5 49.5 L43.5 49.5 L40 53.5 Z" fill="#F43F5E" />
          <path d="M35 56 Q40 60 45 56" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );

    // 5: Sunny Lion
    case 5:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#FEF3C7" />
          {/* Mane */}
          <circle cx="40" cy="44" r="29" fill="#D97706" />
          <circle cx="20" cy="24" r="8" fill="#D97706" />
          <circle cx="60" cy="24" r="8" fill="#D97706" />
          {/* Face */}
          <circle cx="40" cy="46" r="20.5" fill="#FBBF24" />
          <ellipse cx="40" cy="53" rx="10.5" ry="7.5" fill="#FEF9C3" />
          {/* Eyes */}
          <circle cx="31.5" cy="41" r="3.8" fill="#1E293B" />
          <circle cx="48.5" cy="41" r="3.8" fill="#1E293B" />
          <circle cx="32.8" cy="39.5" r="1.4" fill="#FFFFFF" />
          <circle cx="49.8" cy="39.5" r="1.4" fill="#FFFFFF" />
          {/* Nose & smile */}
          <path d="M36 49 L44 49 L40 53.5 Z" fill="#92400E" />
          <path d="M35 55.5 Q40 59 45 55.5" stroke="#78350F" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );

    // 6: Mint Frog
    case 6:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#DCFCE7" />
          {/* Eye bumps */}
          <circle cx="25" cy="28" r="11" fill="#22C55E" />
          <circle cx="55" cy="28" r="11" fill="#22C55E" />
          {/* Head */}
          <ellipse cx="40" cy="49" rx="26" ry="20" fill="#22C55E" />
          <ellipse cx="40" cy="57" rx="18" ry="11" fill="#BBF7D0" />
          {/* Eyes */}
          <circle cx="25" cy="28" r="7.5" fill="#FFFFFF" />
          <circle cx="55" cy="28" r="7.5" fill="#FFFFFF" />
          <circle cx="26" cy="28.5" r="3.8" fill="#1E293B" />
          <circle cx="54" cy="28.5" r="3.8" fill="#1E293B" />
          <circle cx="27.2" cy="27" r="1.4" fill="#FFFFFF" />
          <circle cx="55.2" cy="27" r="1.4" fill="#FFFFFF" />
          {/* Cheeks & smile */}
          <ellipse cx="21" cy="47" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.6" />
          <ellipse cx="59" cy="47" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.6" />
          <path d="M29 48 Q40 56 51 48" stroke="#14532D" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      );

    // 7: Cobalt Penguin
    default:
      return (
        <svg viewBox="0 0 80 80" className={className} role="img" aria-label={label}>
          <rect width="80" height="80" fill="#EDE9FE" />
          {/* Head */}
          <ellipse cx="40" cy="48" rx="26" ry="27" fill="#334155" />
          {/* Face heart patch */}
          <path d="M20 45 C20 30 35 28 40 36 C45 28 60 30 60 45 C60 62 50 72 40 72 C30 72 20 62 20 45 Z" fill="#FFFFFF" />
          {/* Eyes */}
          <circle cx="30" cy="41" r="4" fill="#0F172A" />
          <circle cx="50" cy="41" r="4" fill="#0F172A" />
          <circle cx="31.2" cy="39.5" r="1.4" fill="#FFFFFF" />
          <circle cx="51.2" cy="39.5" r="1.4" fill="#FFFFFF" />
          {/* Cheeks */}
          <ellipse cx="24" cy="48" rx="3.8" ry="2.2" fill="#FDA4AF" opacity="0.75" />
          <ellipse cx="56" cy="48" rx="3.8" ry="2.2" fill="#FDA4AF" opacity="0.75" />
          {/* Beak */}
          <path d="M33.5 46 Q40 43.5 46.5 46 L40 53.5 Z" fill="#F59E0B" />
        </svg>
      );
  }
};

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  src,
  username,
  alt,
  sizeClass = 'w-10 h-10',
  roundedClass = 'rounded-xl',
  borderClass = 'border-2 border-[#DCE2E8] dark:border-[#3A4854]',
  fit = 'cover',
  padded = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src, username]);

  const cleanSrc = typeof src === 'string' && src.trim().length > 0 ? src.trim() : null;

  if (cleanSrc && !imgFailed) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} ${borderClass} bg-white dark:bg-[#171E24] overflow-hidden shrink-0 flex items-center justify-center ${padded ? 'p-1' : ''} ${className}`}
      >
        <img
          src={cleanSrc}
          alt={alt || username}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full ${fit === 'contain' ? 'object-contain rounded-lg' : 'object-cover'}`}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} ${borderClass} overflow-hidden shrink-0 flex items-center justify-center shadow-xs ${className}`}
      title={`${username} · Chess Mascot`}
    >
      <DuolingoAnimalAvatar seed={username} className="w-full h-full" />
    </div>
  );
};
