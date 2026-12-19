import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Cpu,
  Flame,
  MoreHorizontal,
  Play,
  Shield,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CHESS_COM_TIME_CONTROLS, getTimeControlById } from '../constants/timeControls';
import { TrainedBotProfile } from '../services/botTrainer';

export interface FamousBotCardMeta {
  categoryLabel: string;
  filterGroup: 'world-champion' | 'grandmaster' | 'style';
  flag?: string;
  traits: string;
  peakLabel: string;
  disclaimer: string;
  accentGradient: string;
  accentIcon?: 'flame' | 'shield' | 'zap' | 'cpu';
}

const BOT_META_BY_ID: Record<string, FamousBotCardMeta> = {
  'gm-magnus-carlsen': {
    categoryLabel: 'WORLD CHAMPION',
    filterGroup: 'world-champion',
    flag: '🇳🇴',
    traits: 'UNIVERSAL · ENDGAMES',
    peakLabel: 'Peak 2845',
    disclaimer: 'Inspired by public games — not affiliated with or endorsed by Magnus Carlsen.',
    accentGradient: 'from-[#5D3D4A] via-[#3A2D33] to-[#26201D]',
  },
  'gm-viswanathan-anand': {
    categoryLabel: 'WORLD CHAMPION',
    filterGroup: 'world-champion',
    flag: '🇮🇳',
    traits: 'TACTICAL · OPENING PREP',
    peakLabel: 'Peak 2780',
    disclaimer: 'Inspired by public games — not affiliated with or endorsed by Viswanathan Anand.',
    accentGradient: 'from-[#6B4A2D] via-[#3E2F23] to-[#26201D]',
  },
  'gm-mikhail-tal': {
    categoryLabel: 'WORLD CHAMPION',
    filterGroup: 'world-champion',
    flag: '🇱🇻',
    traits: 'AGGRESSIVE · SACRIFICES',
    peakLabel: 'Peak 2705',
    disclaimer: 'Inspired by public games — not affiliated with or endorsed by the estate of Mikhail Tal.',
    accentGradient: 'from-[#6B372B] via-[#3C2520] to-[#26201D]',
  },
  'gm-hikaru-nakamura': {
    categoryLabel: 'GRANDMASTER',
    filterGroup: 'grandmaster',
    flag: '🇺🇸',
    traits: 'BLITZ · CALCULATION',
    peakLabel: 'Peak 2815',
    disclaimer: 'Inspired by public games — not affiliated with or endorsed by Hikaru Nakamura.',
    accentGradient: 'from-[#2D4B63] via-[#24323F] to-[#1E2226]',
  },
  'ashok-mohan-shrestha': {
    categoryLabel: 'CLUB FIGHTER',
    filterGroup: 'style',
    flag: '🇳🇵',
    traits: 'AGGRESSIVE · 1. E4',
    peakLabel: 'Elo',
    disclaimer: 'Trained from public Chess.com game history for club-level practice.',
    accentGradient: 'from-[#2F5943] via-[#23382D] to-[#1D241F]',
  },
  'style-crimson-gambit': {
    categoryLabel: 'STYLE BOT',
    filterGroup: 'style',
    traits: 'GAMBITS · KING HUNT',
    peakLabel: 'Elo 1780',
    disclaimer: 'Custom style bot tuned to favor sharp gambits and open attacking files.',
    accentGradient: 'from-[#7B2D26] via-[#45201C] to-[#251A18]',
    accentIcon: 'flame',
  },
  'style-iron-grinder': {
    categoryLabel: 'STYLE BOT',
    filterGroup: 'style',
    traits: 'SOLID · ENDGAME GRIND',
    peakLabel: 'Elo 1960',
    disclaimer: 'Custom style bot tuned for queen trades, structure, and endgame pressure.',
    accentGradient: 'from-[#36495E] via-[#242F3B] to-[#1B2026]',
    accentIcon: 'shield',
  },
  'style-chaos-tactician': {
    categoryLabel: 'STYLE BOT',
    filterGroup: 'style',
    traits: 'TACTICS · OPPOSITE CASTLE',
    peakLabel: 'Elo 1860',
    disclaimer: 'Custom style bot tuned for volatile sharp lines and counterattacks.',
    accentGradient: 'from-[#664C22] via-[#3A2E1A] to-[#221D15]',
    accentIcon: 'zap',
  },
};

type FilterTab = 'all' | 'world-champion' | 'grandmaster' | 'style';

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'world-champion', label: 'World Champion' },
  { id: 'grandmaster', label: 'Grandmaster' },
  { id: 'style', label: 'Style Bot' },
];

const STOCKFISH_LEVELS = [600, 800, 1000, 1200, 1400, 1600, 1800, 2200, 2600];

function getBotMeta(bot: TrainedBotProfile): FamousBotCardMeta {
  return (
    BOT_META_BY_ID[bot.id] ?? {
      categoryLabel: 'STYLE BOT',
      filterGroup: 'style',
      traits: (bot.styleCategory || 'CLASSIC').toUpperCase(),
      peakLabel: `Elo ${bot.elo}`,
      disclaimer: 'Inspired by classic chess playing styles inside LOVE CHESS.',
      accentGradient: 'from-[#3A4A3E] via-[#242B26] to-[#1B1E1B]',
      accentIcon: 'cpu',
    }
  );
}

function getTopOpeningsSummary(bot: TrainedBotProfile): string {
  const names = [
    ...(bot.topWhite?.slice(0, 1).map((o) => o[0]) ?? []),
    ...(bot.topBlack?.slice(0, 1).map((o) => o[0]) ?? []),
  ];
  return names.length > 0 ? names.join(' · ') : 'Classical repertoire';
}

interface PortraitImageProps {
  bot: TrainedBotProfile;
  meta: FamousBotCardMeta;
}

const PortraitArtwork: React.FC<PortraitImageProps> = ({ bot, meta }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(bot.avatarUrl) && !imgFailed;

  const Icon =
    meta.accentIcon === 'flame'
      ? Flame
      : meta.accentIcon === 'shield'
        ? Shield
        : meta.accentIcon === 'zap'
          ? Zap
          : Cpu;

  return (
    <div
      className={`relative aspect-[4/4.2] w-full overflow-hidden bg-gradient-to-b ${meta.accentGradient}`}
    >
      {showImage ? (
        <img
          src={bot.avatarUrl!}
          alt={bot.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.04]"
        />
      ) : (
        <div className="h-full w-full flex items-center justify-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/10 border border-white/15 shadow-inner flex items-center justify-center text-[#F3D27A]">
            <Icon className="w-9 h-9 sm:w-10 sm:h-10" strokeWidth={1.7} />
          </div>
        </div>
      )}

      {/* Rating tag */}
      <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#F2C96B] border border-[#FFE59E] text-[#281E0B] text-[10px] font-display font-extrabold tabular-nums shadow-md leading-tight">
        {bot.id === 'ashok-mohan-shrestha' ? `Elo ${bot.elo}` : meta.peakLabel}
      </span>

      {/* Measured warm contrast scrim */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#1E1A16] via-[#1E1A16]/65 to-transparent"
      />

      {/* Name overlay */}
      <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5 space-y-0.5">
        <div className="text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider text-[#F4E3B8] truncate">
          {meta.categoryLabel}
        </div>
        <div className="text-[13px] sm:text-[15px] font-display font-extrabold text-white leading-tight truncate">
          {bot.name} {meta.flag && <span aria-hidden="true">{meta.flag}</span>}
        </div>
      </div>
    </div>
  );
};

export interface FamousBotsGalleryProps {
  bots: TrainedBotProfile[];
  onPlayBot: (bot: TrainedBotProfile, color?: 'w' | 'b', timeControlId?: string) => void;
  onPlayStockfish: (elo: number, color?: 'w' | 'b', timeControlId?: string) => void;
  onOpenPlayFriend?: () => void;
}

export const FamousBotsGallery: React.FC<FamousBotsGalleryProps> = ({
  bots,
  onPlayBot,
  onPlayStockfish,
  onOpenPlayFriend,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [selectedTimeControl, setSelectedTimeControl] = useState<string>('10+0');
  const [inspectBot, setInspectBot] = useState<TrainedBotProfile | null>(null);
  const [inspectColor, setInspectColor] = useState<'w' | 'b'>('w');
  const [inspectTime, setInspectTime] = useState<string>('10+0');
  const [engineElo, setEngineElo] = useState<number>(1200);
  const [showEnginePicker, setShowEnginePicker] = useState(false);

  const orderedBots = useMemo(() => {
    const order = [
      'gm-magnus-carlsen',
      'gm-viswanathan-anand',
      'gm-mikhail-tal',
      'gm-hikaru-nakamura',
      'style-crimson-gambit',
      'style-iron-grinder',
      'style-chaos-tactician',
      'ashok-mohan-shrestha',
    ];
    return [...bots].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      if (ia === -1 && ib === -1) return b.elo - a.elo;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [bots]);

  const filteredBots = useMemo(() => {
    if (filter === 'all') return orderedBots;
    return orderedBots.filter((b) => getBotMeta(b).filterGroup === filter);
  }, [orderedBots, filter]);

  const openDetails = (bot: TrainedBotProfile) => {
    setInspectBot(bot);
    setInspectColor('w');
    setInspectTime(selectedTimeControl);
  };

  const activeTcObj = getTimeControlById(selectedTimeControl);

  return (
    <div className="max-w-[1180px] mx-auto w-full px-3 sm:px-5 pt-3 pb-24 md:pb-12">
      {/* Warm Clay Studio Container */}
      <section className="rounded-[32px] bg-[#EFE9DD] dark:bg-[#1E1B18] border border-white/90 dark:border-[#342F2A] border-b-[6px] border-b-[#D5CCB9] dark:border-b-[#110F0D] shadow-[0_24px_54px_-22px_rgba(38,28,14,0.28),inset_0_2px_0_rgba(255,255,255,0.8)] dark:shadow-[0_24px_54px_-20px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.06)] p-4 sm:p-6 space-y-5">
        {/* Top Clay Header + Play with Friend CTA */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-[#E8C062] border border-[#FCE09A] border-b-[4px] border-b-[#BA8E2B] flex items-center justify-center shadow-xs shrink-0">
                <Trophy className="w-4.5 h-4.5 text-[#362407]" aria-hidden="true" />
              </span>
              <h1 className="text-xl sm:text-2xl font-display font-black tracking-tight text-[#241E18] dark:text-[#FAF5EC]">
                Play Bots &amp; Masters
              </h1>
              <span className="text-xs font-mono font-extrabold tabular-nums text-[#8F5B14] dark:text-[#F0C86B] bg-[#FAF6ED] dark:bg-[#2B2621] border border-[#DFD5C0] dark:border-[#3E3730] px-2 py-0.5 rounded-xl">
                {filteredBots.length + (filter === 'all' ? 1 : 0)}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#63594C] dark:text-[#B9B0A2] leading-relaxed max-w-2xl">
              Challenge world champions, grandmasters, or style personalities with classic Chess.com time controls.
            </p>
          </div>

          {onOpenPlayFriend && (
            <button
              type="button"
              onClick={onOpenPlayFriend}
              className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#10B981] hover:bg-[#059669] border border-[#6EE7B7]/45 border-b-[5px] border-b-[#047857] active:translate-y-[2px] active:border-b-[2px] text-white text-xs sm:text-sm font-display font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_20px_-8px_rgba(16,185,129,0.5)] transition-all whitespace-nowrap shrink-0"
            >
              <img
                src="/assets/aistudio/image_42a26f39.png"
                alt=""
                className="w-6 h-6 rounded-full object-cover object-top border border-white/80 shrink-0"
              />
              <span>Play with a Friend</span>
            </button>
          )}
        </header>

        {/* Clay Chess.com Time Control Selector Strip */}
        <div className="rounded-[24px] bg-[#FAF6ED] dark:bg-[#26221E] border border-white/90 dark:border-[#36302B] border-b-[4px] border-b-[#DCD3C0] dark:border-b-[#13110F] p-3 sm:p-4 space-y-2.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-display font-extrabold text-[#2E261E] dark:text-[#F4ECE0]">
              <Clock className="w-3.5 h-3.5 text-[#C2781A] dark:text-[#F0C86B]" />
              <span>Time Control</span>
            </div>
            <span className="text-[11px] font-mono font-bold text-[#7B6F5F] dark:text-[#AFA494] tabular-nums">
              Selected: {activeTcObj.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {CHESS_COM_TIME_CONTROLS.map((tc) => {
              const active = selectedTimeControl === tc.id;
              return (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setSelectedTimeControl(tc.id)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-mono font-extrabold tabular-nums whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#D97724] text-white border-[#F59E42] border-b-[4px] border-b-[#9C4C0E] shadow-xs'
                      : 'bg-[#F2ECE0] dark:bg-[#1B1815] text-[#4C4338] dark:text-[#D1C7B8] border-[#DFD5C1] dark:border-[#352F29] border-b-[3px] border-b-[#CEC3AD] dark:border-b-[#100E0C] hover:border-[#C29E6B]'
                  }`}
                >
                  {tc.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tactile Clay Filter Tabs */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
          role="tablist"
          aria-label="Filter bots"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[40px] px-4 rounded-2xl text-xs font-display font-extrabold whitespace-nowrap shrink-0 cursor-pointer border transition-all ${
                  active
                    ? 'bg-[#2C251E] dark:bg-[#E8C062] text-[#FAF6ED] dark:text-[#241B08] border-[#42382F] dark:border-[#FCE09A] border-b-[4px] border-b-[#14100D] dark:border-b-[#B58927]'
                    : 'bg-[#FAF6ED] dark:bg-[#26221E] text-[#544A3D] dark:text-[#D8CFC2] border-[#DFD5C1] dark:border-[#36302B] border-b-[3px] border-b-[#CCC1AC] dark:border-b-[#12100E] hover:border-[#B5A78C]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tactile Clay 2-col Mobile / 4-col Desktop Bot Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredBots.map((bot) => {
            const meta = getBotMeta(bot);
            const openings = getTopOpeningsSummary(bot);
            return (
              <article
                key={bot.id}
                className="group rounded-[24px] bg-[#FAF6ED] dark:bg-[#26221E] border border-white/90 dark:border-[#38322C] border-b-[6px] border-b-[#D3C9B5] dark:border-b-[#12100E] shadow-[0_12px_24px_-14px_rgba(38,28,14,0.25),inset_0_2px_0_rgba(255,255,255,0.85)] dark:shadow-[0_14px_26px_-14px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden flex flex-col hover:-translate-y-0.5 transition-all"
              >
                <PortraitArtwork bot={bot} meta={meta} />

                <div className="px-3 pt-2.5 pb-3 flex flex-col flex-1 gap-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#B45309] dark:text-[#E8C062] truncate">
                    {meta.traits}
                  </div>

                  <p className="text-[11px] sm:text-xs text-[#433B31] dark:text-[#CFC6B8] font-medium leading-snug line-clamp-2">
                    {bot.tagline || 'Classic grandmaster playing style'}
                  </p>

                  <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-[#786D5F] dark:text-[#9E9486] min-w-0">
                    <BookOpen className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="truncate">{openings}</span>
                  </div>

                  <p className="text-[9.5px] leading-tight text-[#8F8475] dark:text-[#7F766A] line-clamp-2 mt-auto pt-0.5">
                    {meta.disclaimer}
                  </p>

                  <div className="flex items-center gap-1.5 pt-1.5">
                    <button
                      type="button"
                      onClick={() => onPlayBot(bot, 'w', selectedTimeControl)}
                      className="flex-1 min-h-[42px] px-2.5 rounded-xl bg-[#E8BE5E] hover:bg-[#F0C86B] border border-[#FCE19C] border-b-[4px] border-b-[#B58927] active:translate-y-[2px] active:border-b-[2px] text-[#281D06] text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                      <span>Play</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openDetails(bot)}
                      aria-label={`Details and options for ${bot.name}`}
                      className="w-10 min-h-[42px] rounded-xl bg-[#EFE9DC] dark:bg-[#1C1916] hover:bg-[#E5DEC9] dark:hover:bg-[#312B25] border border-[#DCD2BF] dark:border-[#3A332C] border-b-[4px] border-b-[#C8BCA5] dark:border-b-[#100E0C] active:translate-y-[2px] text-[#4C4337] dark:text-[#DFD7CA] inline-flex items-center justify-center shrink-0 cursor-pointer transition-all"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Stockfish Engine Card inside "All" tab */}
          {filter === 'all' && (
            <article className="group rounded-[24px] bg-[#FAF6ED] dark:bg-[#26221E] border border-white/90 dark:border-[#38322C] border-b-[6px] border-b-[#D3C9B5] dark:border-b-[#12100E] shadow-[0_12px_24px_-14px_rgba(38,28,14,0.25),inset_0_2px_0_rgba(255,255,255,0.85)] dark:shadow-[0_14px_26px_-14px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden flex flex-col hover:-translate-y-0.5 transition-all">
              <div className="relative aspect-[4/4.2] w-full overflow-hidden bg-gradient-to-b from-[#2B523F] via-[#21362C] to-[#1A211D]">
                <div className="h-full w-full flex items-center justify-center">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#F2C96B]">
                    <Cpu className="w-9 h-9 sm:w-10 sm:h-10" strokeWidth={1.7} />
                  </div>
                </div>
                <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#F2C96B] border border-[#FFE59E] text-[#281E0B] text-[10px] font-display font-extrabold tabular-nums shadow-md leading-tight">
                  Elo {engineElo}
                </span>
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#191F1B] via-[#191F1B]/65 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5 space-y-0.5">
                  <div className="text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider text-[#E7DFC7] truncate">
                    ENGINE
                  </div>
                  <div className="text-[13px] sm:text-[15px] font-display font-extrabold text-white leading-tight truncate">
                    Stockfish
                  </div>
                </div>
              </div>

              <div className="px-3 pt-2.5 pb-3 flex flex-col flex-1 gap-1.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#B45309] dark:text-[#E8C062] truncate">
                  ADJUSTABLE · 600–2600
                </div>
                <p className="text-[11px] sm:text-xs text-[#433B31] dark:text-[#CFC6B8] font-medium leading-snug line-clamp-2">
                  Pick any strength tier from Novice to Grandmaster.
                </p>
                <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-[#786D5F] dark:text-[#9E9486] min-w-0">
                  <BookOpen className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate">Full chess engine</span>
                </div>
                <p className="text-[9.5px] leading-tight text-[#8F8475] dark:text-[#7F766A] line-clamp-2 mt-auto pt-0.5">
                  Runs directly in your browser using Stockfish.
                </p>
                <div className="flex items-center gap-1.5 pt-1.5">
                  <button
                    type="button"
                    onClick={() => onPlayStockfish(engineElo, 'w', selectedTimeControl)}
                    className="flex-1 min-h-[42px] px-2.5 rounded-xl bg-[#E8BE5E] hover:bg-[#F0C86B] border border-[#FCE19C] border-b-[4px] border-b-[#B58927] active:translate-y-[2px] active:border-b-[2px] text-[#281D06] text-xs font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                    <span>Play</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEnginePicker(true)}
                    aria-label="Choose Stockfish rating"
                    className="w-10 min-h-[42px] rounded-xl bg-[#EFE9DC] dark:bg-[#1C1916] hover:bg-[#E5DEC9] dark:hover:bg-[#312B25] border border-[#DCD2BF] dark:border-[#3A332C] border-b-[4px] border-b-[#C8BCA5] dark:border-b-[#100E0C] active:translate-y-[2px] text-[#4C4337] dark:text-[#DFD7CA] inline-flex items-center justify-center shrink-0 cursor-pointer transition-all"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          )}
        </div>
      </section>

      {/* Bot details & match launch modal (Clay style) */}
      {inspectBot && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectBot(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${inspectBot.name} details`}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#FAF6ED] dark:bg-[#221E1A] border border-white/80 dark:border-[#3A332C] border-b-[6px] border-b-[#D5CCB9] dark:border-b-[#110F0D] text-[#241E18] dark:text-[#F5EFE4] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#B45309] dark:text-[#E8C062]">
                  {getBotMeta(inspectBot).categoryLabel} · Elo {inspectBot.elo}
                </div>
                <h2 className="text-lg font-display font-black truncate">
                  {inspectBot.name} {getBotMeta(inspectBot).flag}
                </h2>
                <p className="text-xs text-[#63594C] dark:text-[#B9B0A2]">{inspectBot.tagline}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectBot(null)}
                aria-label="Close bot options"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#EFE9DC] dark:bg-[#2E2924] text-[#5C5144] dark:text-[#DFD7CA] hover:bg-[#E5DEC9] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-display font-extrabold">Play as</div>
              <div className="grid grid-cols-2 gap-2">
                {(['w', 'b'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setInspectColor(c)}
                    className={`min-h-[42px] rounded-xl text-xs font-display font-extrabold border cursor-pointer transition-all ${
                      inspectColor === c
                        ? 'bg-[#E8BE5E] border-[#FCE19C] border-b-[4px] border-b-[#B58927] text-[#281D06]'
                        : 'bg-[#EFE9DC] dark:bg-[#1B1815] border-[#DCD2BF] dark:border-[#36302B] text-[#4C4337] dark:text-[#D5CCC0]'
                    }`}
                  >
                    {c === 'w' ? 'White' : 'Black'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-display font-extrabold">Time control</div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {CHESS_COM_TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setInspectTime(tc.id)}
                    className={`min-h-[38px] rounded-xl text-[11px] font-mono font-extrabold border cursor-pointer transition-all tabular-nums ${
                      inspectTime === tc.id
                        ? 'bg-[#D97724] border-[#F59E42] border-b-[3px] border-b-[#9C4C0E] text-white'
                        : 'bg-[#EFE9DC] dark:bg-[#1B1815] border-[#DCD2BF] dark:border-[#36302B] text-[#4C4337] dark:text-[#D5CCC0]'
                    }`}
                  >
                    {tc.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {inspectBot.topWhite?.length > 0 && (
              <div className="space-y-1 text-xs text-[#6E6253] dark:text-[#AFA494]">
                <span className="font-bold text-[#241E18] dark:text-[#FAF5EC]">Favorite openings:</span>{' '}
                {[...inspectBot.topWhite.slice(0, 2), ...inspectBot.topBlack.slice(0, 2)]
                  .map((o) => o[0])
                  .join(' · ')}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const chosen = inspectBot;
                setInspectBot(null);
                onPlayBot(chosen, inspectColor, inspectTime);
              }}
              className="w-full min-h-[48px] rounded-2xl bg-[#E8BE5E] hover:bg-[#F0C86B] border border-[#FCE19C] border-b-[5px] border-b-[#B58927] active:translate-y-[2px] text-[#281D06] text-sm font-display font-black inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Game vs {inspectBot.name}</span>
            </button>
          </div>
        </div>
      )}

      {/* Stockfish rating picker modal (Clay style) */}
      {showEnginePicker && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowEnginePicker(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose Stockfish strength"
            className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] bg-[#FAF6ED] dark:bg-[#221E1A] border border-white/80 dark:border-[#3A332C] border-b-[6px] border-b-[#D5CCB9] dark:border-b-[#110F0D] text-[#241E18] dark:text-[#F5EFE4] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-black">
                Stockfish Strength
              </h2>
              <button
                type="button"
                onClick={() => setShowEnginePicker(false)}
                aria-label="Close strength picker"
                className="min-h-[36px] min-w-[36px] rounded-xl bg-[#EFE9DC] dark:bg-[#2E2924] text-[#5C5144] dark:text-[#DFD7CA] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {STOCKFISH_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEngineElo(lvl)}
                  className={`min-h-[42px] rounded-xl text-xs font-mono font-extrabold border cursor-pointer tabular-nums ${
                    engineElo === lvl
                      ? 'bg-[#E8BE5E] border-[#FCE19C] border-b-[4px] border-b-[#B58927] text-[#281D06]'
                      : 'bg-[#EFE9DC] dark:bg-[#1B1815] border-[#DCD2BF] dark:border-[#36302B] text-[#4C4337] dark:text-[#D5CCC0]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowEnginePicker(false);
                onPlayStockfish(engineElo, 'w', selectedTimeControl);
              }}
              className="w-full min-h-[48px] rounded-2xl bg-[#E8BE5E] hover:bg-[#F0C86B] border border-[#FCE19C] border-b-[5px] border-b-[#B58927] active:translate-y-[2px] text-[#281D06] text-sm font-display font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Stockfish ({engineElo})</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
