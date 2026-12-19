import React, { memo } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { TrainToolId, WorkspaceTab } from '../types/chess';
import { TactileDiorama } from './TactileDiorama';
import { DURATION_FAST, DURATION_REVEAL, EASE_OUT_CRISP } from '../lib/motionTokens';

interface FeaturePillarCardsProps {
  onNavigateTab: (tab: WorkspaceTab, trainTool?: TrainToolId) => void;
}

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: 0.055 * i,
      duration: DURATION_REVEAL,
      ease: EASE_OUT_CRISP,
    },
  }),
};

export const FeaturePillarCards: React.FC<FeaturePillarCardsProps> = memo(({ onNavigateTab }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 max-w-4xl mx-auto">
      {/* 1. Game Review Workspace — 3D Hand Moving Blue Pawn */}
      <motion.div
        custom={0}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={cardVariants}
      >
        <TactileDiorama maxTiltDeg={2} liftPx={4} className="h-full rounded-[26px] dark:rounded-[22px]">
          <button
            type="button"
            onClick={() => onNavigateTab('review')}
            className="relative w-full h-full overflow-hidden rounded-[26px] dark:rounded-[22px] bg-white dark:bg-[#282b2e] border border-white/85 dark:border-[#36393d] hover:border-[#3066FF]/55 dark:hover:border-[#38BDF8]/55 p-5 text-left space-y-3.5 transition-colors duration-200 cursor-pointer group shadow-[0_14px_30px_-16px_rgba(24,42,78,0.3)] dark:shadow-[0_10px_22px_-12px_rgba(0,0,0,0.45)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3066FF]/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className="relative w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-[22px] bg-gradient-to-br from-[#EFF6FF] via-[#DBEAFE] to-[#BFDBFE] dark:from-[#E6F0FC] dark:via-[#D4E6FA] dark:to-[#C0DAFA] border border-white/80 border-b-[5px] border-b-[#93C5FD] shadow-[0_8px_16px_-8px_rgba(59,130,246,0.36)] overflow-hidden shrink-0 flex items-center justify-center p-1 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1 group-hover:scale-[1.03]"
              >
                <img
                  src="/assets/aistudio/image_8fc83396.png"
                  alt="3D hand moving a blue chess pawn"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain scale-[1.12] mix-blend-multiply select-none pointer-events-none"
                  draggable={false}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 top-1 h-4 rounded-t-2xl bg-gradient-to-b from-white/70 to-transparent"
                />
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#E8F7FE] dark:bg-[#1CB0F6]/15 text-[11px] font-display font-extrabold text-[#0E7EB5] dark:text-[#38BDF8] opacity-90 group-hover:opacity-100 transition-opacity shrink-0">
                <span>Review</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-base font-display font-extrabold text-[#1E293B] dark:text-white group-hover:text-[#3066FF] dark:group-hover:text-[#38BDF8] transition-colors">
                Game Review Workspace
              </div>
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Full move-by-move analysis with evaluation bar, Coach Mark notes, and clear accuracy grades.
              </p>
            </div>
          </button>
        </TactileDiorama>
      </motion.div>

      {/* 2. Blunder-Only Daily Rush — 3D Falling Pawn */}
      <motion.div
        custom={1}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={cardVariants}
      >
        <TactileDiorama maxTiltDeg={2} liftPx={4} className="h-full rounded-[26px] dark:rounded-[22px]">
          <button
            type="button"
            onClick={() => onNavigateTab('rush')}
            className="relative w-full h-full overflow-hidden rounded-[26px] dark:rounded-[22px] bg-white dark:bg-[#282b2e] border border-white/85 dark:border-[#36393d] hover:border-[#EF4444]/55 dark:hover:border-[#FB7185]/55 p-5 text-left space-y-3.5 transition-colors duration-200 cursor-pointer group shadow-[0_14px_30px_-16px_rgba(24,42,78,0.3)] dark:shadow-[0_10px_22px_-12px_rgba(0,0,0,0.45)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className="relative w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-[22px] bg-gradient-to-br from-[#F8FAFC] via-[#FEE2E2] to-[#FECACA] dark:from-[#F2F4F8] dark:via-[#F8DCE0] dark:to-[#F2C6CC] border border-white/80 border-b-[5px] border-b-[#FCA5A5] shadow-[0_8px_16px_-8px_rgba(239,68,68,0.32)] overflow-hidden shrink-0 flex items-center justify-center p-1 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1 group-hover:scale-[1.03]"
              >
                <img
                  src="/assets/aistudio/image_08b2e779.png"
                  alt="3D falling chess pawn representing a blunder"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain scale-[1.08] mix-blend-multiply select-none pointer-events-none"
                  draggable={false}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 top-1 h-4 rounded-t-2xl bg-gradient-to-b from-white/70 to-transparent"
                />
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FFECEC] dark:bg-[#FF4B4B]/15 text-[11px] font-display font-extrabold text-[#C41C1C] dark:text-[#FF7878] opacity-90 group-hover:opacity-100 transition-opacity shrink-0">
                <span>3-Min Rush</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-base font-display font-extrabold text-[#1E293B] dark:text-white group-hover:text-[#EF4444] dark:group-hover:text-[#FF7878] transition-colors">
                Blunder-Only Daily Rush
              </div>
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Automatically extract mistakes from your last 20 games and turn them into a focused 3-minute, 3-life puzzle rush.
              </p>
            </div>
          </button>
        </TactileDiorama>
      </motion.div>

      {/* 3. Study Openings — 3D Purple Queen & Knight on Mini Chessboard */}
      <motion.div
        custom={2}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={cardVariants}
      >
        <TactileDiorama maxTiltDeg={2} liftPx={4} className="h-full rounded-[26px] dark:rounded-[22px]">
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
            onClick={() => onNavigateTab('openings', 'openings')}
            className="relative w-full h-full overflow-hidden rounded-[26px] dark:rounded-[22px] bg-white dark:bg-[#282b2e] border border-white/85 dark:border-[#36393d] hover:border-[#7C3AED]/55 dark:hover:border-[#A78BFA]/55 p-5 text-left space-y-3.5 transition-colors duration-200 cursor-pointer group shadow-[0_14px_30px_-16px_rgba(24,42,78,0.3)] dark:shadow-[0_10px_22px_-12px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className="relative w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-[22px] bg-gradient-to-br from-[#F5F3FF] via-[#EDE9FE] to-[#DDD6FE] dark:from-[#F2EEFC] dark:via-[#E5DDF9] dark:to-[#D5C9F6] border border-white/80 border-b-[5px] border-b-[#C4B5FD] shadow-[0_8px_16px_-8px_rgba(124,58,237,0.34)] overflow-hidden shrink-0 flex items-center justify-center p-0.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1 group-hover:scale-[1.03]"
              >
                <img
                  src="/assets/aistudio/image_1602e661.png"
                  alt="3D purple queen and knight floating over a chessboard"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain scale-[1.16] translate-x-[3%] translate-y-[1%] mix-blend-multiply select-none pointer-events-none"
                  draggable={false}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 top-1 h-4 rounded-t-2xl bg-gradient-to-b from-white/70 to-transparent"
                />
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F3E8FF] dark:bg-[#8B5CF6]/15 text-[11px] font-display font-extrabold text-[#6D28D9] dark:text-[#C4B5FD] opacity-90 group-hover:opacity-100 transition-opacity shrink-0">
                <span>Drill</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-base font-display font-extrabold text-[#1E293B] dark:text-white group-hover:text-[#7C3AED] dark:group-hover:text-[#C4B5FD] transition-colors">
                Study Openings
              </div>
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Drill opening lines move-by-move with animated coaches, Cow Opening spotlight, and interactive theory feedback.
              </p>
            </div>
          </motion.button>
        </TactileDiorama>
      </motion.div>
    </div>
  );
});

FeaturePillarCards.displayName = 'FeaturePillarCards';
