import React, { memo, useState } from 'react';
import { motion } from 'motion/react';
import natashaBaseImg from '../assets/images/natasha_base_4k_1797669116007.jpg';
import natashaHappyImg from '../assets/images/natasha_happy_4k_1797669132279.jpg';
import natashaThinkingImg from '../assets/images/natasha_thinking_4k_1797669133751.jpg';
import natashaShockedImg from '../assets/images/natasha_shocked_4k_1797669134857.jpg';
import natashaProudImg from '../assets/images/natasha_proud_4k_1797669133447.jpg';
import { usePrefersReducedMotion } from '../lib/motionTokens';

export type NatashaSimsMood = 'idle' | 'happy' | 'thinking' | 'shocked' | 'proud';

export function detectNatashaSimsMood(text: string): NatashaSimsMood {
  const lower = text.toLowerCase();

  // Chess mistakes, blunders, tactical traps, or polite non-chess refusals
  if (
    /\b(blunder|hangs|hanging|mistake|avoid|watch out|trap|dangerous|lose|losing|refuse|strictly a chess coach|don't check grammar|mismatch|oops|yikes|\?\?)\b/.test(
      lower
    )
  ) {
    return 'shocked';
  }

  // Celebratory, checkmate, exciting greetings, or enthusiastic tactical wins
  if (
    /\b(brilliant|checkmate|crushing|fantastic|awesome|winning|great find|excited|delighted|haha|congrats|welcome|!)\b/.test(
      lower
    ) &&
    (lower.includes('!') || /\b(checkmate|brilliant|fantastic|winning|crushing)\b/.test(lower))
  ) {
    return 'happy';
  }

  // Confident coaching recommendations and opening/positional mastery
  if (
    /\b(recommend|recommendation|best move|best plan|top candidate|solid|summary|principle|advantage|clean|clearly better)\b/.test(
      lower
    )
  ) {
    return 'proud';
  }

  // Deep analytical variations or calculation
  if (/\b(variation|calculate|line|depth|evaluate|depends|consider|position)\b/.test(lower)) {
    return 'thinking';
  }

  return 'idle';
}

const MOOD_PORTRAIT: Record<NatashaSimsMood, string> = {
  idle: natashaBaseImg,
  happy: natashaHappyImg,
  thinking: natashaThinkingImg,
  shocked: natashaShockedImg,
  proud: natashaProudImg,
};

const MOOD_META: Record<
  NatashaSimsMood,
  {
    label: string;
    plumbobTop: string;
    plumbobMid: string;
    plumbobBottom: string;
    ringColor: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  idle: {
    label: 'Friendly',
    plumbobTop: '#A3E635',
    plumbobMid: '#58CC02',
    plumbobBottom: '#15803D',
    ringColor: 'border-[#58CC02]/70',
    badgeBg: 'bg-[#ECFDF5] dark:bg-[#143322]',
    badgeText: 'text-[#15803D] dark:text-[#86EFAC]',
  },
  happy: {
    label: 'Playful',
    plumbobTop: '#BEF264',
    plumbobMid: '#65A30D',
    plumbobBottom: '#365314',
    ringColor: 'border-[#65A30D]/80',
    badgeBg: 'bg-[#F7FEE7] dark:bg-[#233312]',
    badgeText: 'text-[#3F6212] dark:text-[#BEF264]',
  },
  thinking: {
    label: 'Focused',
    plumbobTop: '#7DD3FC',
    plumbobMid: '#0EA5E9',
    plumbobBottom: '#0369A1',
    ringColor: 'border-[#0EA5E9]/75',
    badgeBg: 'bg-[#F0F9FF] dark:bg-[#112A3A]',
    badgeText: 'text-[#0369A1] dark:text-[#7DD3FC]',
  },
  shocked: {
    label: 'Alert!',
    plumbobTop: '#FCD34D',
    plumbobMid: '#F97316',
    plumbobBottom: '#B91C1C',
    ringColor: 'border-[#F97316]/80',
    badgeBg: 'bg-[#FFF7ED] dark:bg-[#3B1E12]',
    badgeText: 'text-[#C2410C] dark:text-[#FDBA74]',
  },
  proud: {
    label: 'Confident',
    plumbobTop: '#6EE7B7',
    plumbobMid: '#10B981',
    plumbobBottom: '#065F46',
    ringColor: 'border-[#10B981]/80',
    badgeBg: 'bg-[#ECFDF5] dark:bg-[#122D24]',
    badgeText: 'text-[#065F46] dark:text-[#6EE7B7]',
  },
};

const SimsPlumbob: React.FC<{
  mood: NatashaSimsMood;
  size?: 'xs' | 'sm' | 'md';
  animated?: boolean;
}> = ({ mood, size = 'sm', animated = true }) => {
  const palette = MOOD_META[mood];
  const dims =
    size === 'xs'
      ? 'w-2.5 h-3.5'
      : size === 'md'
        ? 'w-4 h-5.5'
        : 'w-3 h-4.5';

  return (
    <motion.svg
      viewBox="0 0 24 36"
      aria-hidden="true"
      className={`${dims} drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]`}
      animate={
        animated
          ? {
              y: [0, -3, 0],
              rotateY: [0, 18, 0, -18, 0],
            }
          : undefined
      }
      transition={
        animated
          ? {
              duration: mood === 'shocked' ? 1.3 : 2.6,
              repeat: Infinity,
              ease: 'easeInOut',
            }
          : undefined
      }
    >
      {/* Left & Right faceted Sims diamond */}
      <polygon points="12,1 22,18 12,16" fill={palette.plumbobTop} />
      <polygon points="12,1 2,18 12,16" fill={palette.plumbobMid} />
      <polygon points="12,35 22,18 12,16" fill={palette.plumbobMid} />
      <polygon points="12,35 2,18 12,16" fill={palette.plumbobBottom} />
      <polygon
        points="12,1 22,18 12,35 2,18"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </motion.svg>
  );
};

interface NatashaSimsAvatarProps {
  mood?: NatashaSimsMood;
  size?: 'launcher' | 'header' | 'answer';
  active?: boolean;
  showMoodBadge?: boolean;
  onClick?: () => void;
}

export const NatashaSimsAvatar: React.FC<NatashaSimsAvatarProps> = memo(
  ({ mood = 'idle', size = 'answer', active = true, showMoodBadge = false, onClick }) => {
    const reducedMotion = usePrefersReducedMotion();
    const [pokeNonce, setPokeNonce] = useState(0);
    const [talkStep, setTalkStep] = useState(0);
    const meta = MOOD_META[mood];
    const baseSrc = MOOD_PORTRAIT[mood];

    const animateMotion = !reducedMotion && active;

    // Brief Sims-style speaking cadence when an answer first appears (or when poked)
    React.useEffect(() => {
      if (!animateMotion || size !== 'answer' || mood === 'thinking') {
        setTalkStep(0);
        return;
      }
      setTalkStep(1);
      let count = 1;
      const timer = window.setInterval(() => {
        count += 1;
        if (count >= 7) {
          window.clearInterval(timer);
          setTalkStep(0);
          return;
        }
        setTalkStep(count);
      }, 320);
      return () => window.clearInterval(timer);
    }, [animateMotion, size, mood, pokeNonce]);

    // Keep the exact 4K mood portrait razor sharp without rapid image swapping
    const src = baseSrc;

    // Crisp integer-aligned vertical animations without blurry continuous rotation
    const frameAnimation = !animateMotion
      ? undefined
      : mood === 'happy'
        ? {
            y: [0, -3, 0, -1.5, 0],
          }
        : mood === 'thinking'
          ? {
              y: [0, -1.5, 0],
            }
          : mood === 'shocked'
            ? {
                y: [0, -2, 0],
              }
            : mood === 'proud'
              ? {
                  y: [0, -2, 0],
                }
              : {
                  y: [0, -1.5, 0],
                };

    const frameTransition =
      mood === 'shocked'
        ? { duration: 1.5, repeat: Infinity, repeatDelay: 1.8, ease: 'easeInOut' as const }
        : mood === 'happy'
          ? { duration: 2.2, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' as const }
          : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const };

    if (size === 'launcher') {
      return (
        <div className="relative w-10 h-10 rounded-full bg-white border-2 border-white/95 overflow-hidden shrink-0 shadow-xs">
          <img
            src={natashaBaseImg}
            alt="Natasha chess coach"
            decoding="async"
            className="w-full h-full object-cover object-center"
          />
        </div>
      );
    }

    if (size === 'header') {
      return (
        <div className="relative shrink-0 pt-2">
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <SimsPlumbob mood={mood} size="xs" animated={animateMotion} />
          </div>
          <motion.div
            key={`${mood}-${pokeNonce}`}
            animate={frameAnimation}
            transition={frameTransition}
            onClick={() => {
              setPokeNonce((n) => n + 1);
              onClick?.();
            }}
            className={`w-10 h-10 rounded-2xl bg-white border-2 ${meta.ringColor} overflow-hidden shadow-xs cursor-pointer`}
          >
            <img
              src={src}
              alt={`Natasha feeling ${meta.label}`}
              decoding="async"
              className="w-full h-full object-cover object-center"
            />
          </motion.div>
        </div>
      );
    }

    // Default: "answer" portrait rendered right next to Natasha's answer bubble
    return (
      <div className="flex flex-col items-center gap-1 shrink-0 pt-2.5 select-none">
        <div className="relative">
          {/* Floating Sims Plumbob above her portrait */}
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <SimsPlumbob mood={mood} size="sm" animated={animateMotion} />
          </div>

          <motion.button
            type="button"
            key={`${mood}-${pokeNonce}`}
            onClick={() => {
              setPokeNonce((n) => n + 1);
              onClick?.();
            }}
            whileTap={reducedMotion ? undefined : { scale: 0.94 }}
            animate={frameAnimation}
            transition={frameTransition}
            title={`Natasha (${meta.label}) — tap to emote`}
            aria-label={`Natasha portrait (${meta.label})`}
            className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border-2 ${meta.ringColor} border-b-[4px] overflow-hidden shadow-[0_6px_14px_-6px_rgba(15,23,42,0.22)] cursor-pointer block`}
          >
            <img
              src={src}
              alt={`Natasha (${meta.label})`}
              decoding="async"
              className="w-full h-full object-cover object-center"
            />
          </motion.button>
        </div>

        {showMoodBadge && (
          <span
            className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-display font-bold leading-none ${meta.badgeBg} ${meta.badgeText}`}
          >
            {meta.label}
          </span>
        )}
      </div>
    );
  }
);

NatashaSimsAvatar.displayName = 'NatashaSimsAvatar';
