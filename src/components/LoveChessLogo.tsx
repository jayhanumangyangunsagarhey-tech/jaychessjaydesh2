import React from 'react';

interface WhiteKnightLogoProps {
  size?: 'sm' | 'lg';
}

export const WhiteKnightLogo: React.FC<WhiteKnightLogoProps> = ({ size = 'sm' }) => {
  const boxCls =
    size === 'lg'
      ? 'w-24 h-24 rounded-3xl p-3 border-2 border-[#DCE2E8] shadow-[0_14px_30px_-8px_rgba(15,23,42,0.22)]'
      : 'w-10 h-10 rounded-xl p-1 border-2 border-[#DCE2E8] shadow-sm';

  return (
    <div
      className={`love-chess-logo-box bg-white flex items-center justify-center shrink-0 select-none ${boxCls}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full love-chess-knight-svg">
        {/* Pedestal shadow & sculpted white base */}
        <ellipse cx="32" cy="56.5" rx="18" ry="2.6" fill="#CBD5E1" opacity="0.65" />
        <path
          d="M15 54.5C15 51.5 18 49.5 21 49.5H45C48 49.5 51 51.5 51 54.5V56H15V54.5Z"
          fill="#FFFFFF"
          stroke="#1E293B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M19 49.5L21 45H45L47 49.5H19Z"
          fill="#F1F5F9"
          stroke="#1E293B"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {/* Sculpted Knight Neck, Mane & Head */}
        <path
          d="M23 45C22.8 36 30 33.5 29.8 25.2C27.4 26.8 23.6 29.5 19.8 31.2C17.2 32.3 14.5 31.5 13.8 28.8C13.2 26.7 15.2 24.4 17.1 21.8C19.2 18.8 21.6 15.2 22.8 12.8C22.4 10.6 23.5 8.1 25.4 6.8C26.4 8.6 27.6 9.8 28.6 10.5C30.4 7.9 33.2 6.8 35.1 7.3C35.3 9.2 34.9 10.8 34.4 11.9C44.5 13.8 50.8 23.4 48.2 45H23Z"
          fill="#FFFFFF"
          stroke="#1E293B"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Detailed inner mane shading & anatomical contours */}
        <path
          d="M35.2 13.8C42.2 16 46.8 23.8 45.2 43.2H41.4C42.4 27 38.6 18.5 33.6 15.4L35.2 13.8Z"
          fill="#E2E8F0"
        />
        <path
          d="M36 16.5C39.8 18.8 43 24.6 43.3 33.5M38.2 21.2C40.5 23.4 42.1 27.5 42.2 32.5"
          fill="none"
          stroke="#64748B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Forehead crest & cheek muscle line */}
        <path
          d="M24.2 15.4C26.8 14.6 29.4 15.4 30.8 17.5"
          fill="none"
          stroke="#475569"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M20.2 26.6C24.2 25.4 27.8 22.8 30.2 20.6"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Eye & Nostril */}
        <circle cx="24.2" cy="18.2" r="1.55" fill="#1E293B" />
        <circle cx="23.8" cy="17.8" r="0.45" fill="#FFFFFF" />
        <ellipse cx="16.6" cy="27.3" rx="1.25" ry="0.85" transform="rotate(-24 16.6 27.3)" fill="#1E293B" />
        {/* Mouth line */}
        <path
          d="M15.6 29.6C17.2 29.9 19 29.2 20.3 28.1"
          fill="none"
          stroke="#1E293B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Collar groove */}
        <path
          d="M22.2 42.6H46.2"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
