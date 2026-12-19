import React, { useEffect, useState } from 'react';

export type MascotMood = 'idle' | 'hyped' | 'shocked' | 'encouraging';

interface BirdMascotProps {
  mood: MascotMood;
  className?: string;
}

/**
 * Original chunky "Grandmaster Frogmouth / Royal Raven" mascot:
 * Styled in midnight indigo (#3B4CCA), slate-blue (#5C7AEA), warm cream chest
 * feathers, bright golden-amber eyes, brass monocle, and a tilted golden Rook crown.
 */
export const BirdMascot: React.FC<BirdMascotProps> = ({ mood, className = '' }) => {
  const animClass =
    mood === 'hyped'
      ? 'mascot-hyped'
      : mood === 'shocked'
        ? 'mascot-shocked'
        : mood === 'encouraging'
          ? 'mascot-encouraging'
          : 'mascot-idle';

  return (
    <div
      className={`relative select-none shrink-0 ${animClass} ${className}`}
      aria-label={`Grandmaster Royal Raven Coach (${mood})`}
    >
      <svg
        viewBox="0 0 124 124"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ravenBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5C7AEA" />
            <stop offset="52%" stopColor="#3B4CCA" />
            <stop offset="100%" stopColor="#26318C" />
          </linearGradient>
          <linearGradient id="ravenChestGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF6E5" />
            <stop offset="100%" stopColor="#E6D2B0" />
          </linearGradient>
          <linearGradient id="rookCrownGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFE46B" />
            <stop offset="100%" stopColor="#FFA800" />
          </linearGradient>
        </defs>

        {/* Celebratory stars when hyped */}
        {mood === 'hyped' && (
          <g className="mascot-sparkles">
            <path d="M10 22 L13 28 L19 31 L13 34 L10 40 L7 34 L1 31 L7 28 Z" fill="#1CB0F6" />
            <path d="M110 18 L112 23 L117 25 L112 27 L110 32 L108 27 L103 25 L108 23 Z" fill="#FFC800" />
            <circle cx="22" cy="12" r="3" fill="#7C4DFF" />
            <circle cx="101" cy="40" r="2.8" fill="#1CB0F6" />
          </g>
        )}

        {/* Shock lines on blunder */}
        {mood === 'shocked' && (
          <g stroke="#FF4B4B" strokeWidth="3.2" strokeLinecap="round">
            <line x1="10" y1="24" x2="20" y2="30" />
            <line x1="6" y1="40" x2="17" y2="41" />
            <line x1="112" y1="24" x2="102" y2="30" />
            <line x1="116" y1="40" x2="105" y2="41" />
          </g>
        )}

        {/* Wagging Indigo Tail Feathers */}
        <g className="mascot-tail-wag" style={{ transformOrigin: '34px 92px' }}>
          <path
            d="M32 82 L12 96 L20 102 L34 94 Z"
            fill="#26318C"
            stroke="#161D57"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M35 88 L17 104 L26 108 L40 97 Z"
            fill="#3B4CCA"
            stroke="#161D57"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>

        {/* Left Wing */}
        <g className="mascot-wing-left" style={{ transformOrigin: '30px 68px' }}>
          <path
            d={
              mood === 'hyped'
                ? 'M30 64 C13 44, 7 27, 19 21 C28 18, 36 39, 36 60 Z'
                : mood === 'shocked'
                  ? 'M30 66 C12 56, 9 43, 19 41 C27 40, 35 53, 35 67 Z'
                  : 'M30 58 C17 64, 15 84, 24 91 C31 94, 36 81, 36 66 Z'
            }
            fill="#3B4CCA"
            stroke="#161D57"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d={
              mood === 'hyped'
                ? 'M22 33 C25 38, 28 45, 29 52'
                : 'M24 68 C22 76, 23 82, 26 86'
            }
            fill="none"
            stroke="#5C7AEA"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>

        {/* Right Wing (thumbs-up feather when encouraging, flapping when hyped) */}
        <g className="mascot-wing-right" style={{ transformOrigin: '94px 68px' }}>
          {mood === 'encouraging' ? (
            <g>
              <path
                d="M90 68 C102 60, 110 49, 104 42 C100 38, 93 45, 90 55 Z"
                fill="#3B4CCA"
                stroke="#161D57"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              {/* Wing thumbs-up feather */}
              <path
                d="M102 43 C102 32, 110 30, 111 37 C112 43, 107 47, 102 47 Z"
                fill="#5C7AEA"
                stroke="#161D57"
                strokeWidth="2.4"
              />
            </g>
          ) : (
            <path
              d={
                mood === 'hyped'
                  ? 'M94 64 C111 44, 117 27, 105 21 C96 18, 88 39, 88 60 Z'
                  : mood === 'shocked'
                    ? 'M94 66 C112 56, 115 43, 105 41 C97 40, 89 53, 89 67 Z'
                    : 'M94 58 C107 64, 109 84, 100 91 C93 94, 88 81, 88 66 Z'
              }
              fill="#3B4CCA"
              stroke="#161D57"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          )}
        </g>

        {/* Head & Chunky Round Body */}
        <g className="mascot-head" style={{ transformOrigin: '62px 66px' }}>
          {/* Crest Feathers (spike sharply up when shocked) */}
          <g className={mood === 'shocked' ? 'mascot-crest-spike' : ''}>
            <path
              d={
                mood === 'shocked'
                  ? 'M42 33 L29 10 L49 27 Z'
                  : 'M42 35 L35 21 L51 30 Z'
              }
              fill="#5C7AEA"
              stroke="#161D57"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d={
                mood === 'shocked'
                  ? 'M82 33 L95 10 L75 27 Z'
                  : 'M82 35 L89 21 L73 30 Z'
              }
              fill="#5C7AEA"
              stroke="#161D57"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d={
                mood === 'shocked'
                  ? 'M56 30 L62 8 L68 30 Z'
                  : 'M57 31 L62 19 L67 31 Z'
              }
              fill="#3B4CCA"
              stroke="#161D57"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </g>

          {/* Plump Frogmouth/Raven Torso */}
          <rect
            x="28"
            y="29"
            width="68"
            height="73"
            rx="34"
            fill="url(#ravenBodyGrad)"
            stroke="#161D57"
            strokeWidth="2.8"
          />

          {/* Slate-Blue Brow Mask */}
          <path
            d="M36 48 C36 37, 88 37, 88 48 C88 60, 76 63, 62 60 C48 63, 36 60, 36 48 Z"
            fill="#5C7AEA"
            opacity="0.72"
          />

          {/* Warm Cream Chest Feathers */}
          <path
            d="M42 68 C42 59, 82 59, 82 68 L82 84 C82 95, 42 95, 42 84 Z"
            fill="url(#ravenChestGrad)"
            stroke="#D6BE99"
            strokeWidth="1.6"
          />
          {/* Subtle Scallop Feather Tufts on Chest */}
          <path
            d="M50 75 Q54 79 58 75 M66 75 Q70 79 74 75 M58 83 Q62 87 66 83"
            fill="none"
            stroke="#C7AC82"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Bright Golden-Amber Eyes */}
          <circle cx="48" cy="51" r="13" fill="#FFB800" stroke="#161D57" strokeWidth="2.4" />
          <circle cx="76" cy="51" r="13" fill="#FFB800" stroke="#161D57" strokeWidth="2.4" />
          {/* Inner Amber Iris Glow */}
          <circle cx="48" cy="51" r="10.2" fill="#FFD54F" />
          <circle cx="76" cy="51" r="10.2" fill="#FFD54F" />

          {/* Pupils & Mood Expressions */}
          {mood === 'shocked' ? (
            <>
              <circle cx="48" cy="51" r="3.8" fill="#131F24" />
              <circle cx="76" cy="51" r="3.8" fill="#131F24" />
              <circle cx="49.5" cy="49" r="1.4" fill="#FFFFFF" />
              <circle cx="77.5" cy="49" r="1.4" fill="#FFFFFF" />
            </>
          ) : mood === 'encouraging' ? (
            <>
              <circle cx="49" cy="51" r="6.2" fill="#131F24" />
              <circle cx="51" cy="48.5" r="2.2" fill="#FFFFFF" />
              {/* Cheerful wink behind monocle */}
              <path
                d="M68 52 Q76 44 84 52"
                fill="none"
                stroke="#131F24"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </>
          ) : mood === 'hyped' ? (
            <>
              <circle cx="48" cy="51" r="6.8" fill="#131F24" />
              <circle cx="76" cy="51" r="6.8" fill="#131F24" />
              <circle cx="50.5" cy="48" r="2.6" fill="#FFFFFF" />
              <circle cx="45.2" cy="53.5" r="1.4" fill="#1CB0F6" />
              <circle cx="78.5" cy="48" r="2.6" fill="#FFFFFF" />
              <circle cx="73.2" cy="53.5" r="1.4" fill="#1CB0F6" />
            </>
          ) : (
            <g className="mascot-eyes-blink" style={{ transformOrigin: '62px 51px' }}>
              <circle cx="49" cy="51" r="6" fill="#131F24" />
              <circle cx="77" cy="51" r="6" fill="#131F24" />
              <circle cx="51" cy="48.5" r="2.1" fill="#FFFFFF" />
              <circle cx="79" cy="48.5" r="2.1" fill="#FFFFFF" />
            </g>
          )}

          {/* Brass Grandmaster Monocle over Right Eye */}
          <circle
            cx="76"
            cy="51"
            r="15"
            fill="rgba(28, 176, 246, 0.14)"
            stroke="#FFC800"
            strokeWidth="2.6"
          />
          <path d="M90 56 Q95 68 90 79" fill="none" stroke="#FFC800" strokeWidth="1.8" strokeDasharray="2.5 2.5" />

          {/* Wide Tawny Frogmouth Beak (Gasp on shocked, sturdy curved beak otherwise) */}
          {mood === 'shocked' ? (
            <ellipse cx="62" cy="65" rx="7.2" ry="6.2" fill="#FF4B4B" stroke="#7A1818" strokeWidth="2.2" />
          ) : (
            <path
              d="M52 59 Q62 56 72 59 L62 68 Z"
              fill="#FFC800"
              stroke="#9C6500"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}

          {/* Tiny Tilted Golden Rook-Shaped Crown */}
          <g transform="translate(44, 6) rotate(-8)">
            {/* Rook base */}
            <path
              d="M5 23 L31 23 L29 19 L7 19 Z"
              fill="url(#rookCrownGrad)"
              stroke="#8F5500"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Rook tower body */}
            <path
              d="M8 19 L9 10 L27 10 L28 19 Z"
              fill="url(#rookCrownGrad)"
              stroke="#8F5500"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Rook 3 battlements */}
            <path
              d="M7 10 L7 4 L12 4 L12 7 L15.5 7 L15.5 4 L20.5 4 L20.5 7 L24 7 L24 4 L29 4 L29 10 Z"
              fill="url(#rookCrownGrad)"
              stroke="#8F5500"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Center gem */}
            <circle cx="18" cy="14.5" r="2.2" fill="#7C4DFF" />
          </g>
        </g>

        {/* Sturdy Talons */}
        <path d="M46 101 L43 108 M48 101 L48 109 M50 101 L53 108" stroke="#FFC800" strokeWidth="3" strokeLinecap="round" />
        <path d="M74 101 L71 108 M76 101 L76 109 M78 101 L81 108" stroke="#FFC800" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  );
};

interface SpeechBubbleCoachProps {
  mood: MascotMood;
  message: string;
  title?: string;
}

function renderHighlightedWords(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**')) {
      const inner = seg.slice(2, -2);
      const isBlunder = inner.includes('??') || /blunder|fatal|yikes|hang/i.test(inner);
      const isBrilliant = inner.includes('!!') || /brilliant|sacrifice|crushing|checkmate|fork/i.test(inner);
      return (
        <strong
          key={i}
          className={
            isBlunder
              ? 'font-display font-black text-[#FF6B6B]'
              : isBrilliant
                ? 'font-display font-black text-[#1CB0F6]'
                : 'font-display font-black text-[#FFC800]'
          }
        >
          {inner}
        </strong>
      );
    }
    return <React.Fragment key={i}>{seg}</React.Fragment>;
  });
}

export const SpeechBubbleCoach: React.FC<SpeechBubbleCoachProps> = ({
  mood,
  message,
  title,
}) => {
  const [displayedCount, setDisplayedCount] = useState<number>(0);

  useEffect(() => {
    setDisplayedCount(0);
    if (!message) return;
    let idx = 0;
    const stepMs = message.length > 90 ? 12 : 17;
    const id = window.setInterval(() => {
      idx += 2;
      if (idx >= message.length) {
        setDisplayedCount(message.length);
        window.clearInterval(id);
      } else {
        setDisplayedCount(idx);
      }
    }, stepMs);
    return () => window.clearInterval(id);
  }, [message]);

  const cleanFull = message.replace(/\*\*/g, '');
  const isDone = displayedCount >= message.length;
  const shownText = isDone ? message : cleanFull.slice(0, Math.min(cleanFull.length, displayedCount));

  const accentBorder =
    mood === 'hyped'
      ? 'border-[#1CB0F6]'
      : mood === 'shocked'
        ? 'border-[#FF4B4B]'
        : mood === 'encouraging'
          ? 'border-[#7C4DFF]'
          : 'border-[#DCE2E8] dark:border-[#2C4250]';

  return (
    <div className="w-full max-w-full box-border overflow-hidden flex items-center gap-2.5 sm:gap-3">
      <BirdMascot mood={mood} className="w-11 h-11 sm:w-14 sm:h-14 shrink-0" />

      <div
        className={`relative flex-1 min-w-0 h-[76px] sm:h-[82px] flex flex-col justify-center rounded-2xl border-2 border-b-4 ${accentBorder} bg-white dark:bg-[#1C2B33] px-3 py-1.5 sm:px-4 sm:py-2 shadow-md transition-colors overflow-hidden`}
      >
        {/* Speech bubble pointer */}
        <span
          aria-hidden="true"
          className={`hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rotate-45 bg-white dark:bg-[#1C2B33] border-l-2 border-b-2 ${accentBorder}`}
        />

        {title && (
          <div className="text-[10.5px] sm:text-[11px] font-display font-black text-[#64748B] dark:text-[#8FB4FF] truncate mb-0.5 shrink-0">
            {title}
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col">
          <p className="my-auto w-full text-xs sm:text-[13.5px] font-bold text-[#1E293B] dark:text-[#F1F5F9] leading-snug break-words">
            {isDone ? renderHighlightedWords(shownText) : shownText}
            {!isDone && (
              <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#1CB0F6] animate-pulse rounded-xs" />
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
