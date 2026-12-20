import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Flag, RotateCcw, Search, Sparkles, UserCheck } from 'lucide-react';
import { BotSourcePlatform, TrainedBotProfile } from '../services/botTrainer';
import { EASE_OUT_CRISP } from '../lib/motionTokens';
import { ScrollableDropdown } from './ScrollableDropdown';
import { BotAvatar } from './BotAvatar';

export type OpponentMode = 'mimic' | 'personal' | 'ashok' | 'stockfish';

export interface MovePair {
  num: number;
  w?: string;
  b?: string;
}

export interface CustomStyleConfig {
  elo: number;
  aggression: number;
  gambitHunger: number;
  endgameGrind: number;
  queenTradeAversion: number;
}

interface StyleMetersProps {
  aggression: number;
  gambitHunger: number;
  endgameGrind: number;
  queenTradeAversion: number;
}

/**
 * Memoized uniform emerald hairline style breakdown so clock ticks and board
 * moves never re-render static percentage meters.
 */
export const StyleMeters: React.FC<StyleMetersProps> = React.memo(
  ({ aggression, gambitHunger, endgameGrind, queenTradeAversion }) => {
    const rows = useMemo(
      () => [
        { label: 'Aggression', value: aggression },
        { label: 'Gambits', value: gambitHunger },
        { label: 'Endgame Grind', value: endgameGrind },
        { label: 'Keep Queens', value: queenTradeAversion },
      ],
      [aggression, gambitHunger, endgameGrind, queenTradeAversion]
    );

    return (
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-1">
        {rows.map((r) => (
          <div key={r.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                {r.label}
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9] shrink-0">
                {r.value}%
              </span>
            </div>
            <div className="h-1 rounded-full bg-[#E2E8F0] dark:bg-[#2E3238] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#059669] dark:bg-[#10B981] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left"
                style={{ transform: `scaleX(${Math.max(0, Math.min(100, r.value)) / 100})` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }
);
StyleMeters.displayName = 'StyleMeters';

interface RepertoireBreakdownProps {
  topWhite: Array<[string, number]>;
  topBlack: Array<[string, number]>;
  whiteFallback?: string;
  blackFallback?: string;
}

/**
 * Memoized wrap-safe White/Black opening repertoire chips.
 */
export const RepertoireBreakdown: React.FC<RepertoireBreakdownProps> = React.memo(
  ({ topWhite, topBlack, whiteFallback = '1. e4', blackFallback = "Alekhine's Defense" }) => {
    const whiteItems = useMemo(
      () => (topWhite.length > 0 ? topWhite.map((o) => o[0]) : [whiteFallback]),
      [topWhite, whiteFallback]
    );
    const blackItems = useMemo(
      () => (topBlack.length > 0 ? topBlack.map((o) => o[0]) : [blackFallback]),
      [topBlack, blackFallback]
    );

    return (
      <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#2E3238]">
        {[
          { label: 'White', items: whiteItems },
          { label: 'Black', items: blackItems },
        ].map((row) => (
          <div key={row.label} className="flex items-start gap-2 min-w-0">
            <span className="w-10 shrink-0 pt-0.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {row.label}
            </span>
            <div className="flex flex-wrap gap-1 min-w-0 flex-1">
              {row.items.map((opening) => (
                <span
                  key={opening}
                  className="inline-flex items-center px-2 py-0.5 rounded-md bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] leading-tight"
                >
                  {opening}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
);
RepertoireBreakdown.displayName = 'RepertoireBreakdown';

interface LegendOpponentHeaderProps {
  eyebrow: string;
  name: string;
  title?: string;
  elo?: number;
  tagline: string;
  avatarUrl: string | null;
  avatarCredit?: string;
  playerColor: 'w' | 'b';
  isPersonalLocked: boolean;
  onNewMatch: () => void;
}

/**
 * Memoized "Play vs Legend" opponent header with a single crisp 56px portrait.
 * Isolated from move history, clock ticks, and gameStatus so portraits never
 * re-render during gameplay.
 */
export const LegendOpponentHeader: React.FC<LegendOpponentHeaderProps> = React.memo(
  ({
    eyebrow,
    name,
    title,
    elo,
    tagline,
    avatarUrl,
    avatarCredit,
    playerColor,
    isPersonalLocked,
    onNewMatch,
  }) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#94A3B8] truncate">
          {eyebrow}
        </span>

        <button
          type="button"
          onClick={onNewMatch}
          disabled={isPersonalLocked}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#059669] hover:bg-[#047857] disabled:bg-[#E2E8F0] disabled:text-[#64748B] dark:disabled:bg-[#2E3238] dark:disabled:text-[#94A3B8] text-white text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default shrink-0 focus:outline-none focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-emerald-500/50"
        >
          <RotateCcw className="w-3 h-3" />
          <span>New Match</span>
        </button>
      </div>

      <div className="flex items-center gap-3 min-w-0">
        <BotAvatar name={name} src={avatarUrl} credit={avatarCredit} size="lg" eager />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {title && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#2A2E35] border border-[#E2E8F0] dark:border-[#3D424B] text-[10px] font-semibold tracking-wide text-[#475569] dark:text-[#CBD5E1] leading-none shrink-0">
                {title}
              </span>
            )}
            <h2 className="text-[16px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate leading-tight">
              {name}
            </h2>
            {typeof elo === 'number' && (
              <span className="ml-auto text-[12.5px] font-mono font-semibold tabular-nums text-[#047857] dark:text-[#34D399] shrink-0">
                {elo}
              </span>
            )}
          </div>

          <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate leading-snug">
            {tagline}
          </p>

          <div className="flex items-center gap-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1]">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full border shrink-0 ${
                  playerColor === 'w'
                    ? 'bg-white border-[#94A3B8]'
                    : 'bg-[#1E293B] border-[#64748B]'
                }`}
              />
              <span>Playing as {playerColor === 'w' ? 'White' : 'Black'}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
);
LegendOpponentHeader.displayName = 'LegendOpponentHeader';

interface BotSelectorItemProps {
  bot: TrainedBotProfile;
  isSelected: boolean;
  onSelect: (bot: TrainedBotProfile) => void;
}

/**
 * Memoized compact 2-column GM bot selector item with 36px BotAvatar and
 * calm emerald/slate active state.
 */
export const BotSelectorItem: React.FC<BotSelectorItemProps> = React.memo(
  ({ bot, isSelected, onSelect }) => {
    const shortName = bot.name.split(' ').slice(-1)[0];
    return (
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={() => onSelect(bot)}
        className={`group flex items-center gap-2 p-2 rounded-xl border text-left transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] cursor-pointer min-w-0 focus:outline-none focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-emerald-500/45 ${
          isSelected
            ? 'bg-[rgba(16,185,129,0.08)] dark:bg-[rgba(16,185,129,0.14)] border-[#10B981]/45'
            : 'bg-[#F8FAFC] dark:bg-[#191C20] border-[#E2E8F0] dark:border-[#2E3238] hover:bg-white dark:hover:bg-[#25292E] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
        }`}
      >
        <BotAvatar name={bot.name} src={bot.avatarUrl} credit={bot.avatarCredit} size="sm" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-tight truncate">
            {shortName}
          </div>
          <div className="flex items-center gap-1 text-[11px] leading-tight">
            <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">
              {bot.title || 'GM'}
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#475569]">
              ·
            </span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                isSelected
                  ? 'text-[#047857] dark:text-[#34D399]'
                  : 'text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              {bot.elo}
            </span>
          </div>
        </div>
      </button>
    );
  }
);
BotSelectorItem.displayName = 'BotSelectorItem';

interface MoveListPanelProps {
  moveCount: number;
  movePairs: MovePair[];
  isPersonalLocked: boolean;
  currentPly?: number;
  onSelectPly?: (ply: number) => void;
}

/**
 * Memoized move notation list — only updates when a new half-move is played or selected ply changes.
 */
export const MoveListPanel: React.FC<MoveListPanelProps> = React.memo(
  ({ moveCount, movePairs, isPersonalLocked, currentPly, onSelectPly }) => (
    <div className="bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] rounded-xl overflow-hidden">
      <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-[#2E3238] bg-white dark:bg-[#202327] flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          Moves Played
        </span>
        <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
          {moveCount > 0 ? `${Math.ceil(moveCount / 2)} moves` : '0'}
        </span>
      </div>
      <div className="h-36 overflow-y-auto divide-y divide-[#E2E8F0]/70 dark:divide-[#2E3238]/70">
        {movePairs.length === 0 ? (
          <div className="h-full px-4 flex items-center justify-center text-center text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            {isPersonalLocked
              ? 'Study your profile first to begin playing'
              : 'Make your first move on the board'}
          </div>
        ) : (
          movePairs.map((pair) => {
            const wPly = pair.num * 2 - 1;
            const bPly = pair.num * 2;
            const wActive = currentPly === wPly;
            const bActive = currentPly === bPly;
            return (
              <div
                key={pair.num}
                className="grid grid-cols-[40px_1fr_1fr] items-center px-2.5 py-1 text-[12px] font-mono font-medium text-[#0F172A] dark:text-[#E2E8F0]"
              >
                <span className="text-[#64748B] dark:text-[#94A3B8] tabular-nums pl-0.5">
                  {pair.num}.
                </span>
                {pair.w ? (
                  <button
                    type="button"
                    onClick={() => onSelectPly?.(wPly)}
                    className={`text-left px-2 py-0.5 rounded-md transition-colors cursor-pointer truncate ${
                      wActive
                        ? 'bg-[#059669]/15 dark:bg-[#10B981]/25 text-[#047857] dark:text-[#34D399] font-bold'
                        : 'hover:bg-[#E2E8F0]/70 dark:hover:bg-[#2A2E35]'
                    }`}
                  >
                    {pair.w}
                  </button>
                ) : (
                  <span />
                )}
                {pair.b ? (
                  <button
                    type="button"
                    onClick={() => onSelectPly?.(bPly)}
                    className={`text-left px-2 py-0.5 rounded-md transition-colors cursor-pointer truncate ${
                      bActive
                        ? 'bg-[#059669]/15 dark:bg-[#10B981]/25 text-[#047857] dark:text-[#34D399] font-bold'
                        : 'hover:bg-[#E2E8F0]/70 dark:hover:bg-[#2A2E35]'
                    }`}
                  >
                    {pair.b}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  )
);
MoveListPanel.displayName = 'MoveListPanel';

interface BotSelectorStripProps {
  bots: TrainedBotProfile[];
  selectedStyleId: string;
  onSelectBot: (bot: TrainedBotProfile) => void;
}

const BotSelectorStrip: React.FC<BotSelectorStripProps> = React.memo(
  ({ bots, selectedStyleId, onSelectBot }) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          Grandmaster Bots
        </span>
        <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">
          Select to play
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {bots.map((gm) => (
          <BotSelectorItem
            key={gm.id}
            bot={gm}
            isSelected={selectedStyleId === gm.id}
            onSelect={onSelectBot}
          />
        ))}
      </div>
    </div>
  )
);
BotSelectorStrip.displayName = 'BotSelectorStrip';

export interface MatchSidebarProps {
  activeBotName: string;
  activeBotTitle?: string;
  activeBotElo?: number;
  activeBotTagline: string;
  activeBotAvatarUrl: string | null;
  activeBotAvatarCredit?: string;
  playerColor: 'w' | 'b';
  botUsedBook: boolean;
  gameStatus: string;
  isPersonalLocked: boolean;
  modeScope: 'all' | 'bots-only' | 'clone-only';
  opponentMode: OpponentMode;
  portraitBots: TrainedBotProfile[];
  selectedStyleId: string;
  styleDropdownOptions: Array<{
    value: string;
    label: string;
    sublabel?: string;
    badge?: string;
  }>;
  engineTierOptions: Array<{
    value: string;
    label: string;
    badge?: string;
  }>;
  customStyleConfig: CustomStyleConfig;
  activeMimicBot: TrainedBotProfile;
  ashokBot: TrainedBotProfile;
  personalBot: TrainedBotProfile | null;
  personalPlatform: BotSourcePlatform;
  personalUsername: string;
  isStudyingPersonal: boolean;
  personalStudyError: string | null;
  botElo: number;
  moveCount: number;
  movePairs: MovePair[];
  currentPly?: number;
  onSelectPly?: (ply: number) => void;
  gameOverReason: string | null;
  onNewMatch: () => void;
  onSelectMode: (mode: OpponentMode) => void;
  onSelectPortraitBot: (bot: TrainedBotProfile) => void;
  onChangeStyleDropdown: (val: string) => void;
  onChangeCustomStyle: (key: keyof CustomStyleConfig, value: number) => void;
  onChangePersonalPlatform: (platform: BotSourcePlatform) => void;
  onChangePersonalUsername: (val: string) => void;
  onBuildPersonalBot: (e: React.FormEvent) => void;
  onChangeEngineLevel: (val: string) => void;
  onResign: () => void;
  onReview: () => void;
}

/**
 * Isolated, memoized Match Sidebar panel so 1-second clock ticks in
 * PlayEngineMode do not re-render bot cards, style meters, repertoire chips,
 * dropdowns, or move history.
 */
export const MatchSidebar: React.FC<MatchSidebarProps> = React.memo(
  ({
    activeBotName,
    activeBotTitle,
    activeBotElo,
    activeBotTagline,
    activeBotAvatarUrl,
    activeBotAvatarCredit,
    playerColor,
    botUsedBook,
    gameStatus,
    isPersonalLocked,
    modeScope,
    opponentMode,
    portraitBots,
    selectedStyleId,
    styleDropdownOptions,
    engineTierOptions,
    customStyleConfig,
    activeMimicBot,
    ashokBot,
    personalBot,
    personalPlatform,
    personalUsername,
    isStudyingPersonal,
    personalStudyError,
    botElo,
    moveCount,
    movePairs,
    currentPly,
    onSelectPly,
    gameOverReason,
    onNewMatch,
    onSelectMode,
    onSelectPortraitBot,
    onChangeStyleDropdown,
    onChangeCustomStyle,
    onChangePersonalPlatform,
    onChangePersonalUsername,
    onBuildPersonalBot,
    onChangeEngineLevel,
    onResign,
    onReview,
  }) => {
    const modeTabs = useMemo(
      () =>
        (
          [
            { id: 'mimic', label: 'Style-Mimic', show: true },
            { id: 'personal', label: 'YourClonebot', show: modeScope === 'all' },
            { id: 'ashok', label: 'Ashok Bot', show: true },
            { id: 'stockfish', label: 'Stockfish', show: true },
          ] as const
        ).filter((tab) => tab.show),
      [modeScope]
    );

    return (
      <aside
        aria-label="Match controls"
        className="w-full max-w-full min-w-0 box-border overflow-hidden bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] rounded-2xl p-4 sm:p-5 space-y-4"
      >
        {/* Play vs Legend Opponent Header */}
        <div className="pb-3.5 border-b border-[#E2E8F0] dark:border-[#2E3238] space-y-2.5 min-w-0">
          <LegendOpponentHeader
            eyebrow={
              opponentMode === 'mimic'
                ? 'Play vs Legend'
                : opponentMode === 'ashok'
                  ? 'Play vs Club Bot'
                  : opponentMode === 'personal'
                    ? 'Play vs Your Clone'
                    : 'Play vs Engine'
            }
            name={activeBotName}
            title={activeBotTitle}
            elo={activeBotElo}
            tagline={activeBotTagline}
            avatarUrl={activeBotAvatarUrl}
            avatarCredit={activeBotAvatarCredit}
            playerColor={playerColor}
            isPersonalLocked={isPersonalLocked}
            onNewMatch={onNewMatch}
          />

          <p className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5 min-w-0">
            {botUsedBook && (
              <BookOpen className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
            )}
            <span className="truncate">{gameStatus}</span>
          </p>
        </div>

        {/* Segmented Mode Switcher */}
        {modeScope !== 'clone-only' && (
          <div
            role="tablist"
            aria-label="Opponent mode"
            className={`grid gap-1 p-1 bg-[#F1F5F9] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] rounded-xl ${
              modeScope === 'bots-only' ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {modeTabs.map((tab) => {
              const active = opponentMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectMode(tab.id)}
                  className={`relative py-1.5 px-2 text-[12px] rounded-lg transition-colors cursor-pointer truncate whitespace-nowrap focus:outline-none focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-emerald-500/45 ${
                    active
                      ? 'text-[#0F172A] dark:text-[#F8FAFC] font-semibold'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#E2E8F0] font-medium'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="play-engine-mode-pill"
                      transition={{ duration: 0.18, ease: EASE_OUT_CRISP }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-white dark:bg-[#2A2E35] border border-[#E2E8F0]/90 dark:border-[#3D424B] shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Style-Mimic Bots Panel */}
        {opponentMode === 'mimic' && (
          <div className="space-y-3">
            <BotSelectorStrip
              bots={portraitBots}
              selectedStyleId={selectedStyleId}
              onSelectBot={onSelectPortraitBot}
            />

            <ScrollableDropdown
              triggerTitle="More Style Bots"
              variant="editorial"
              triggerRowLayout="inline"
              showSelectedSublabel={false}
              options={styleDropdownOptions}
              value={selectedStyleId}
              onChange={onChangeStyleDropdown}
              ariaLabel="Select GM Personality Bot"
            />

            {selectedStyleId === 'custom-lab' ? (
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] p-3.5 space-y-2.5">
                {(
                  [
                    { key: 'elo', label: 'Bot Rating (ELO)', min: 800, max: 2500, step: 50, suffix: '' },
                    { key: 'aggression', label: 'Aggression & Checks', min: 10, max: 100, step: 5, suffix: '%' },
                    { key: 'gambitHunger', label: 'Gambit Sacrifice Hunger', min: 0, max: 100, step: 5, suffix: '%' },
                    { key: 'endgameGrind', label: 'Endgame Grind & Trading', min: 0, max: 100, step: 5, suffix: '%' },
                  ] as const
                ).map((slider) => (
                  <label key={slider.key} className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {slider.label}
                      </span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                        {customStyleConfig[slider.key]}
                        {slider.suffix}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={slider.min}
                      max={slider.max}
                      step={slider.step}
                      value={customStyleConfig[slider.key]}
                      onChange={(e) => onChangeCustomStyle(slider.key, Number(e.target.value))}
                      className="w-full accent-[#059669] dark:accent-[#10B981] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] p-3.5 space-y-3">
                <div className="flex items-baseline justify-between gap-2 min-w-0">
                  <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    Style Profile
                  </span>
                  <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate shrink-0">
                    {activeMimicBot.lastUpdated.split('·')[0].trim()}
                  </span>
                </div>
                {activeMimicBot.styleBias && (
                  <StyleMeters
                    aggression={activeMimicBot.styleBias.aggression}
                    gambitHunger={activeMimicBot.styleBias.gambitHunger}
                    endgameGrind={activeMimicBot.styleBias.endgameGrind}
                    queenTradeAversion={activeMimicBot.styleBias.queenTradeAversion}
                  />
                )}
                <RepertoireBreakdown
                  topWhite={activeMimicBot.topWhite}
                  topBlack={activeMimicBot.topBlack}
                />
              </div>
            )}
          </div>
        )}

        {opponentMode === 'ashok' && (
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] p-3.5 space-y-3">
            <div className="flex items-baseline justify-between gap-2 min-w-0">
              <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                Style Profile
              </span>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate shrink-0">
                @{ashokBot.sourceUsername} · {ashokBot.gamesStudied} games
              </span>
            </div>

            {ashokBot.styleBias && (
              <StyleMeters
                aggression={ashokBot.styleBias.aggression}
                gambitHunger={ashokBot.styleBias.gambitHunger}
                endgameGrind={ashokBot.styleBias.endgameGrind}
                queenTradeAversion={ashokBot.styleBias.queenTradeAversion}
              />
            )}
            <RepertoireBreakdown
              topWhite={ashokBot.topWhite.slice(0, 2)}
              topBlack={ashokBot.topBlack.slice(0, 2)}
              whiteFallback="1. e4"
              blackFallback="Alekhine's Defense"
            />
          </div>
        )}

        {opponentMode === 'personal' && (
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] min-w-0">
                <UserCheck className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0" />
                <span className="truncate">1-on-1 Profile Clone</span>
              </div>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] shrink-0">
                Moves &amp; Mistakes
              </span>
            </div>

            <div
              role="group"
              aria-label="Chess profile platform"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EEF2F6] dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#2E3238]"
            >
              {(
                [
                  { id: 'chesscom', label: 'Chess.com' },
                  { id: 'lichess', label: 'Lichess' },
                ] as const
              ).map((plat) => {
                const selected = personalPlatform === plat.id;
                return (
                  <button
                    key={plat.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangePersonalPlatform(plat.id)}
                    className={`py-1.5 px-2 rounded-lg text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-white dark:bg-[#2A2E35] text-[#0F172A] dark:text-[#F8FAFC] font-semibold shadow-xs border border-[#E2E8F0]/90 dark:border-[#3D424B]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#E2E8F0] font-medium'
                    }`}
                  >
                    {plat.label}
                  </button>
                );
              })}
            </div>

            <form onSubmit={onBuildPersonalBot} className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={personalUsername}
                  onChange={(e) => onChangePersonalUsername(e.target.value)}
                  placeholder={
                    personalPlatform === 'lichess'
                      ? 'Your Lichess username...'
                      : 'Your Chess.com username...'
                  }
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#059669]"
                />
              </div>

              <button
                type="submit"
                disabled={isStudyingPersonal}
                className="w-full py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] dark:bg-[#F8FAFC] dark:hover:bg-white text-white dark:text-[#0F172A] text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-55"
              >
                {isStudyingPersonal
                  ? `Studying ${personalPlatform === 'lichess' ? 'Lichess' : 'Chess.com'} Games...`
                  : personalBot
                    ? `Re-Train 1-on-1 Clone (@${personalBot.sourceUsername})`
                    : `Study ${personalPlatform === 'lichess' ? 'Lichess' : 'Chess.com'} Moves & Clone`}
              </button>
            </form>

            {personalStudyError && (
              <p className="text-[12px] font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                {personalStudyError}
              </p>
            )}

            {personalBot && (
              <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#2E3238] space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 min-w-0">
                  <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    {personalBot.sourcePlatform === 'lichess' ? 'Lichess' : 'Chess.com'} · @
                    {personalBot.sourceUsername}
                  </span>
                  <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums shrink-0">
                    {personalBot.gamesStudied} games · {personalBot.bookPositions} positions
                  </span>
                </div>
                {personalBot.styleBias && (
                  <StyleMeters
                    aggression={personalBot.styleBias.aggression}
                    gambitHunger={personalBot.styleBias.gambitHunger}
                    endgameGrind={personalBot.styleBias.endgameGrind}
                    queenTradeAversion={personalBot.styleBias.queenTradeAversion}
                  />
                )}
                {personalBot.mistakeProfile && (
                  <div className="rounded-lg bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        Measured Mistake Profile
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#D97706] dark:text-[#FBBF24]">
                        {personalBot.mistakeProfile.overallErrorPct}% error rate
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
                      {(['Opening', 'Middlegame', 'Endgame'] as const).map((phaseName) => (
                        <div
                          key={phaseName}
                          className="rounded-md bg-[#F8FAFC] dark:bg-[#191C20] px-2 py-1 text-center"
                        >
                          <div className="font-medium text-[#64748B] dark:text-[#94A3B8]">
                            {phaseName}
                          </div>
                          <div className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                            {personalBot.mistakeProfile?.phases[phaseName]?.errorPct ?? 0}%
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] leading-snug">
                      {personalBot.mistakeProfile.topMistakeHabit}
                    </p>
                  </div>
                )}
                <RepertoireBreakdown
                  topWhite={personalBot.topWhite}
                  topBlack={personalBot.topBlack}
                />
              </div>
            )}
          </div>
        )}

        {opponentMode === 'stockfish' && (
          <div className="space-y-2">
            <ScrollableDropdown
              triggerTitle="Engine Level"
              variant="editorial"
              triggerRowLayout="inline"
              showSelectedSublabel={false}
              options={engineTierOptions}
              value={String(botElo)}
              onChange={onChangeEngineLevel}
              ariaLabel="Select Engine Level"
            />
          </div>
        )}

        {/* Moves Played */}
        <MoveListPanel
          moveCount={moveCount}
          movePairs={movePairs}
          isPersonalLocked={isPersonalLocked}
          currentPly={currentPly}
          onSelectPly={onSelectPly}
        />

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-[#E2E8F0] dark:border-[#2E3238]">
          <button
            type="button"
            onClick={onResign}
            disabled={isPersonalLocked || Boolean(gameOverReason) || moveCount === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#202327] hover:bg-[#F8FAFC] dark:hover:bg-[#2A2E35] border border-[#E2E8F0] dark:border-[#33363B] disabled:opacity-45 text-[12px] font-semibold text-[#334155] dark:text-[#E2E8F0] transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap shrink-0"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Resign</span>
          </button>

          <button
            type="button"
            onClick={onReview}
            disabled={moveCount < 2}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] dark:bg-[#F8FAFC] dark:hover:bg-white text-white dark:text-[#0F172A] disabled:bg-[#E2E8F0] disabled:text-[#64748B] dark:disabled:bg-[#2E3238] dark:disabled:text-[#94A3B8] text-[12px] font-semibold transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap flex-1 min-w-0"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Ask Coach to Review</span>
          </button>
        </div>
      </aside>
    );
  }
);
MatchSidebar.displayName = 'MatchSidebar';
