import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Flame,
  Globe,
  RefreshCw,
  Search,
  Sparkles,
  Square as StopIcon,
  Volume2,
} from 'lucide-react';
import {
  ChessComGame,
  ChessComProfile,
  ChessComStats,
} from '../types/chess';
import {
  ChessComClubSummary,
  ChessComCurrentDailyGame,
  extractCountryCode,
  fetchChessComArchiveGames,
  fetchChessComArchives,
  fetchChessComCountryLabel,
  fetchChessComCurrentDailyGames,
  fetchChessComPlayer,
  fetchChessComPlayerClubs,
  getCountryFlagImageUrl,
} from '../services/chessComApi';
import {
  PlayerStudyReport,
  studyChessComPlayerProfile,
} from '../services/playerStudy';
import { ServerCooldownError, guardServerLoad } from '../services/authClient';
import { isSpeechSupported, speakAsMark, stopMarkVoice } from '../utils/coachMarkVoice';
import { PlayerAvatar } from './PlayerAvatar';

interface ChessPersonalityViewProps {
  connectedUsername: string;
  onConnectUsername: (username: string) => void;
}

const FEATURED_GMS = [
  'MagnusCarlsen',
  'Hikaru',
  'DanielNaroditsky',
  'FabianoCaruana',
  'Firouzja2003',
  'GothamChess',
];

const COACH_MARK_AVATAR = '/src/assets/images/coach_mark_avatar_1797335697439.jpg';
const STUDY_CACHE_STORAGE_KEY = 'love_chess_profile_study_cache_v1';
const STUDY_CACHE_TTL_MS = 6 * 3600_000;

interface CachedPlayerBundle {
  usernameKey: string;
  profile: ChessComProfile;
  stats: ChessComStats;
  countryName: string | null;
  archives: string[];
  selectedArchive: string;
  games: ChessComGame[];
  dailyGames: ChessComCurrentDailyGame[];
  clubs: ChessComClubSummary[];
  studyReport: PlayerStudyReport | null;
  savedAt: number;
}

function readSharedCachedPlayer(username: string): CachedPlayerBundle | null {
  const key = username.trim().toLowerCase();
  if (!key) return null;
  try {
    const raw = localStorage.getItem(STUDY_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, CachedPlayerBundle>;
    const entry = parsed[key];
    if (entry && entry.profile && Date.now() - entry.savedAt < STUDY_CACHE_TTL_MS) {
      return entry;
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

function writeSharedCachedPlayer(bundle: CachedPlayerBundle): void {
  const key = bundle.usernameKey.toLowerCase();
  try {
    const raw = localStorage.getItem(STUDY_CACHE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, CachedPlayerBundle>) : {};
    parsed[key] = {
      ...bundle,
      games: bundle.games.slice(0, 25),
    };
    const keys = Object.keys(parsed);
    if (keys.length > 6) {
      keys
        .sort((a, b) => (parsed[a]?.savedAt || 0) - (parsed[b]?.savedAt || 0))
        .slice(0, keys.length - 6)
        .forEach((oldKey) => delete parsed[oldKey]);
    }
    localStorage.setItem(STUDY_CACHE_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

export const ChessPersonalityView: React.FC<ChessPersonalityViewProps> = ({
  connectedUsername,
  onConnectUsername,
}) => {
  const parsedLinked = (() => {
    const raw = (connectedUsername || '').trim();
    const isLichess = raw.toLowerCase().startsWith('lichess:');
    return {
      isLichess,
      handle: isLichess ? raw.slice(8).trim() : raw,
    };
  })();

  const [sourcePlatform, setSourcePlatform] = useState<'chesscom' | 'lichess'>(
    parsedLinked.isLichess ? 'lichess' : 'chesscom'
  );
  const [inputUser, setInputUser] = useState(parsedLinked.handle || 'MagnusCarlsen');
  const [profile, setProfile] = useState<ChessComProfile | null>(null);
  const [countryName, setCountryName] = useState<string | null>(null);
  const [report, setReport] = useState<PlayerStudyReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ label: string; pct: number }>({
    label: '',
    pct: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [flagImgError, setFlagImgError] = useState(false);
  const [gmPortraitFailed, setGmPortraitFailed] = useState(false);
  const [runnerUpFailures, setRunnerUpFailures] = useState<Record<string, boolean>>({});

  const abortRef = useRef<AbortController | null>(null);
  const lastRequestedKeyRef = useRef<string>('');

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  const analyzePersonality = async (
    targetUser: string,
    checkLoad = false,
    forceRefresh = false
  ) => {
    const clean = targetUser.trim();
    if (!clean) return;

    abortRef.current?.abort();
    stopMarkVoice();
    setIsSpeaking(false);
    setError(null);
    setFlagImgError(false);
    setGmPortraitFailed(false);
    setRunnerUpFailures({});

    if (!forceRefresh) {
      const cached = readSharedCachedPlayer(clean);
      const isStaleGmCache =
        cached?.profile?.title?.toUpperCase() === 'GM' &&
        !cached?.studyReport?.personality?.primaryMatch?.isSelfGmMatch;

      if (cached && cached.studyReport && cached.studyReport.personality && !isStaleGmCache) {
        setProfile(cached.profile);
        setCountryName(cached.countryName);
        setReport(cached.studyReport);
        setInputUser(cached.profile.username);
        onConnectUsername(cached.profile.username);
        return;
      }
    }

    if (cooldownSec > 0) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setProgress({ label: `Loading ${clean}'s profile and last 100 games...`, pct: 8 });

    try {
      if (checkLoad) {
        await guardServerLoad(clean);
      }

      const [{ profile: prof, stats }, archives, clubs, dailyGames] = await Promise.all([
        fetchChessComPlayer(clean),
        fetchChessComArchives(clean),
        fetchChessComPlayerClubs(clean),
        fetchChessComCurrentDailyGames(clean),
      ]);

      if (controller.signal.aborted) return;

      const resolvedCountry = await fetchChessComCountryLabel(prof.country).catch(() => null);
      setProfile(prof);
      setCountryName(resolvedCountry);
      setInputUser(prof.username);
      onConnectUsername(prof.username);

      const firstArchive = archives[0] || '';
      const recentGames = firstArchive
        ? await fetchChessComArchiveGames(firstArchive).catch(() => [] as ChessComGame[])
        : [];

      const study = await studyChessComPlayerProfile(prof.username, {
        maxGames: 100,
        playerMeta: {
          title: prof.title,
          name: prof.name,
          avatar: prof.avatar,
        },
        signal: controller.signal,
        onProgress: (label, pct) => {
          if (!controller.signal.aborted) {
            setProgress({ label, pct });
          }
        },
      });

      if (!controller.signal.aborted) {
        setReport(study);
        writeSharedCachedPlayer({
          usernameKey: prof.username.toLowerCase(),
          profile: prof,
          stats,
          countryName: resolvedCountry,
          archives,
          selectedArchive: firstArchive,
          games: recentGames,
          dailyGames,
          clubs,
          studyReport: study,
          savedAt: Date.now(),
        });
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to analyze chess personality.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const raw = (connectedUsername || '').trim();
    const isLichess = raw.toLowerCase().startsWith('lichess:');
    const clean = isLichess ? raw.slice(8).trim() : raw;
    const target = clean || 'MagnusCarlsen';
    const targetKey = target.toLowerCase();
    if (lastRequestedKeyRef.current === targetKey) return;
    lastRequestedKeyRef.current = targetKey;
    setInputUser(target);
    if (isLichess) {
      setError(`Linked Lichess profile @${target}. GM Personality currently reads Chess.com archives — enter a Chess.com username above to compare.`);
      return;
    }
    void analyzePersonality(target, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedUsername]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopMarkVoice();
    };
  }, []);

  const handleSpeakVerdict = () => {
    if (!report?.personality) return;
    if (isSpeaking) {
      stopMarkVoice();
      setIsSpeaking(false);
      return;
    }

    const p = report.personality;
    const m = p.primaryMatch;
    const text = m.isSelfGmMatch
      ? `Coach Mark checking ${profile?.username || report.username}. ${m.coachNote} Style scores across ${report.gamesStudied} games show ${p.styleMetrics.aggression} aggression, ${p.styleMetrics.tactics} tactical sharpness, ${p.styleMetrics.endgame} endgame stamina, and ${p.styleMetrics.precision} precision.`
      : `Coach Mark here after reviewing ${report.gamesStudied} games for ${report.username}. Your chess personality matches ${m.name} at ${m.matchPct} percent. ${m.reason} ${m.coachNote}`;

    setIsSpeaking(true);
    speakAsMark(text, { onEnd: () => setIsSpeaking(false) });
  };

  const countryCode = extractCountryCode(profile?.country);
  const flagImgUrl = !flagImgError ? getCountryFlagImageUrl(profile?.country) : null;
  const personality = report?.personality;
  const primary = personality?.primaryMatch;

  return (
    <div className="max-w-[1160px] mx-auto w-full px-4 sm:px-6 py-5 space-y-5">
      {/* Search Bar & Featured Grandmasters */}
      <div className="bg-white dark:bg-[#1E2932] border-2 border-[#DCE2E8] dark:border-[#2C3A45] rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EEFAD9] dark:bg-[#58CC02]/20 flex items-center justify-center text-[#3E9100] dark:text-[#89E219] shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-display font-black text-[#1E293B] dark:text-white leading-tight">
                Your Chess Personality
              </h1>
              <p className="text-xs font-bold text-[#64748B] dark:text-[#98A4AF]">
                Coach Mark checks 100 Chess.com games to match your playing style with popular Grandmasters
                {parsedLinked.handle ? (
                  <>
                    {' '}· Linked:{' '}
                    <span className="font-mono text-[#059669] dark:text-[#6EE7B7]">
                      @{parsedLinked.handle}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          {profile && report && !loading && (
            <button
              type="button"
              onClick={() => void analyzePersonality(profile.username, false, true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#2A353F] hover:bg-[#E8EEF3] dark:hover:bg-[#34424E] border-2 border-[#DCE2E8] dark:border-[#3F4D59] text-xs font-display font-black text-[#1E293B] dark:text-white cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-check 100 Games</span>
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (sourcePlatform === 'lichess') {
              const cleanHandle = inputUser.trim().replace(/^lichess:/i, '');
              if (cleanHandle) {
                onConnectUsername(`lichess:${cleanHandle}`);
                setError(`Linked Lichess profile @${cleanHandle}. Open Profile Sync to view full Lichess ratings and games, or switch to Chess.com to compare with Grandmasters.`);
              }
              return;
            }
            void analyzePersonality(inputUser, true, true);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="inline-flex rounded-xl bg-[#F4F6F8] dark:bg-[#121B22] border-2 border-[#DCE2E8] dark:border-[#2C3A45] p-0.5 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setSourcePlatform('chesscom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-black cursor-pointer transition-colors ${
                sourcePlatform === 'chesscom'
                  ? 'bg-[#58CC02] text-white'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              Chess.com
            </button>
            <button
              type="button"
              onClick={() => setSourcePlatform('lichess')}
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-black cursor-pointer transition-colors ${
                sourcePlatform === 'lichess'
                  ? 'bg-[#7C4DFF] text-white'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              Lichess
            </button>
          </div>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inputUser}
              onChange={(e) => setInputUser(e.target.value)}
              placeholder={
                sourcePlatform === 'lichess'
                  ? 'Enter Lichess username (e.g. DrNykterstein)...'
                  : 'Enter any Chess.com username or GM (e.g. MagnusCarlsen, Hikaru)...'
              }
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#F4F6F8] dark:bg-[#121B22] border-2 border-[#DCE2E8] dark:border-[#2C3A45] text-sm font-bold text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#58CC02]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || cooldownSec > 0}
            className="px-5 py-2.5 rounded-xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] active:border-b-0 active:translate-y-[3px] text-white text-sm font-display font-black transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {cooldownSec > 0
              ? `Wait ${cooldownSec}s`
              : loading
                ? 'Analyzing 100 Games...'
                : 'Check Personality'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <span className="font-extrabold">Try Popular GMs &amp; Players:</span>
          {FEATURED_GMS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => void analyzePersonality(name, true, false)}
              disabled={loading || cooldownSec > 0}
              className="px-2.5 py-1 rounded-lg bg-[#F4F6F8] dark:bg-[#141C22] hover:bg-[#E7F5FF] dark:hover:bg-[#1CB0F6]/20 border border-[#DCE2E8] dark:border-[#2C3A45] font-display font-extrabold text-[#1CB0F6] cursor-pointer transition-colors disabled:opacity-50"
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {cooldownSec > 0 && (
        <div className="rounded-2xl border-2 border-[#FCA5A5] bg-[#FFF0F0] dark:bg-[#FF4B4B]/15 px-4 py-3 flex items-center gap-2.5 text-sm font-extrabold text-[#B91C1C] dark:text-[#FCA5A5]">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            Server load cooldown active: {cooldownSec}s remaining (240s protection) before analyzing another profile.
          </span>
        </div>
      )}

      {error && cooldownSec === 0 && (
        <div className="rounded-2xl border-2 border-[#FFA6A6] dark:border-[#FF4B4B]/40 bg-[#FFECEC] dark:bg-[#FF4B4B]/15 px-4 py-3 text-sm font-bold text-[#C41C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Loading Progress */}
      {loading ? (
        <div className="bg-white dark:bg-[#222B33] border-2 border-[#DCE2E8] dark:border-[#2F3B45] rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-sm">
          <div className="flex justify-center">
            <img
              src={COACH_MARK_AVATAR}
              alt="Coach Mark"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border-2 border-[#58CC02] shadow-sm animate-pulse"
            />
          </div>
          <h2 className="text-lg font-display font-black text-[#1E293B] dark:text-white">
            Coach Mark is checking {inputUser}’s last 100 games...
          </h2>
          <div className="h-3 w-full max-w-md mx-auto rounded-full bg-[#E5E7EB] dark:bg-[#151C22] overflow-hidden">
            <div
              className="h-full bg-[#58CC02] rounded-full transition-all duration-200"
              style={{ width: `${progress.pct}%` }}
            />
          </div>
          <p className="text-xs font-bold text-[#64748B] dark:text-[#98A4AF]">
            {progress.label || 'Measuring aggression, tactical sharpness, endgame stamina, and precision...'}
          </p>
        </div>
      ) : (
        personality &&
        primary &&
        report && (
          <div className="bg-white dark:bg-[#222B33] border-2 border-[#DCE2E8] dark:border-[#2F3B45] rounded-3xl p-5 sm:p-7 shadow-sm space-y-6 overflow-hidden">
            {/* Checked Player Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8EDF2] dark:border-[#2F3B45] pb-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <PlayerAvatar
                  src={profile?.avatar}
                  username={profile?.username || report.username}
                  alt={profile?.username || report.username}
                  sizeClass="w-14 h-14"
                  roundedClass="rounded-2xl"
                  borderClass="border-2 border-[#DCE2E8] dark:border-[#3A4854]"
                  fit="contain"
                  padded
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {profile?.title && (
                      <span className="px-2 py-0.5 rounded-md bg-[#B33430] text-white text-[11px] font-mono font-black">
                        {profile.title}
                      </span>
                    )}
                    <h2 className="text-lg sm:text-xl font-display font-black text-[#1E293B] dark:text-white truncate">
                      {profile?.username || report.username}
                    </h2>
                    {flagImgUrl ? (
                      <img
                        src={flagImgUrl}
                        alt={countryName || countryCode || 'Flag'}
                        title={countryName || countryCode || ''}
                        onError={() => setFlagImgError(true)}
                        className="w-6 h-4 object-cover rounded-[3px] border border-black/15 dark:border-white/20 shrink-0"
                      />
                    ) : countryCode ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E9EEF2] dark:bg-[#171E24] text-[10px] font-mono font-black text-[#475569] dark:text-[#CBD5E1]">
                        <Globe className="w-3 h-3 text-[#1CB0F6]" />
                        {countryCode}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#98A4AF]">
                    Coach Mark analyzed {report.gamesStudied} recent games · Avg {personality.avgMovesPerGame} moves/game · {personality.decisiveRate}% decisive
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-[#1E293B] dark:bg-white text-white dark:text-[#1E293B] text-xs font-mono font-black">
                  {personality.archetypeBadge}
                </span>
                {isSpeechSupported() && (
                  <button
                    type="button"
                    onClick={handleSpeakVerdict}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEFAD9] dark:bg-[#58CC02]/20 hover:bg-[#E1F6BE] border-2 border-[#B3E87E] dark:border-[#58CC02]/45 text-xs font-display font-black text-[#3E9100] dark:text-[#89E219] cursor-pointer transition-colors"
                  >
                    {isSpeaking ? (
                      <>
                        <StopIcon className="w-3.5 h-3.5 fill-current animate-pulse" />
                        <span>Stop Coach Mark</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-[#58CC02]" />
                        <span>Hear Mark’s Verdict</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Grandmaster Match Hero Section */}
            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6 items-stretch">
              {/* Grandmaster Portrait Frame */}
              <div className="rounded-3xl bg-[#FAFBFD] dark:bg-[#141C22] border-2 border-[#DCE2E8] dark:border-[#2C3741] p-3.5 flex flex-col justify-between gap-3 shadow-xs">
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[#1E293B]">
                  {!gmPortraitFailed && primary.photoUrl ? (
                    <img
                      src={primary.photoUrl}
                      alt={primary.name}
                      referrerPolicy="no-referrer"
                      onError={() => setGmPortraitFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <PlayerAvatar
                      src={null}
                      username={primary.name}
                      alt={primary.name}
                      sizeClass="w-full h-full"
                      roundedClass="rounded-2xl"
                      borderClass="border-0"
                    />
                  )}
                  <div className="absolute top-2.5 right-2.5 px-3 py-1 rounded-full bg-[#58CC02] text-white text-xs font-mono font-black shadow-md">
                    {primary.isSelfGmMatch ? '100% Self-Match' : `${primary.matchPct}% Match`}
                  </div>
                </div>

                <div className="px-1 pb-1 space-y-1 text-center">
                  <div className="text-lg font-display font-black text-[#1E293B] dark:text-white leading-tight">
                    {primary.name}
                  </div>
                  <div className="text-xs font-extrabold text-[#58CC02]">
                    {primary.nickname}
                  </div>
                  <div className="text-[11px] font-mono font-semibold text-[#64748B] dark:text-[#98A4AF]">
                    {primary.era}
                  </div>
                </div>
              </div>

              {/* Style Narrative, Signature Traits & Style DNA */}
              <div className="flex flex-col justify-between gap-5 min-w-0">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-xl sm:text-2xl font-display font-black text-[#1E293B] dark:text-white">
                      {personality.archetypeTitle}
                    </h3>
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-[#E8F7FE] dark:bg-[#1CB0F6]/20 text-[#0284C7] dark:text-[#38BDF8]">
                      {primary.playStyleTag}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-[#334155] dark:text-[#D5DEE5] leading-relaxed">
                    {primary.reason} {primary.coachNote}
                  </p>

                  {/* Signature Traits */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {primary.signatureTraits.map((trait) => (
                      <span
                        key={trait}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FAFBFD] dark:bg-[#141C22] border border-[#DCE2E8] dark:border-[#2C3741] text-xs font-display font-extrabold text-[#1E293B] dark:text-[#E2E8F0]"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#FF9600]" />
                        <span>{trait}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* 4 Style DNA Meters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3 bg-[#FAFBFD] dark:bg-[#141C22] border-2 border-[#E5E9EE] dark:border-[#26323C] rounded-2xl p-4">
                  {[
                    { label: 'Aggression', value: personality.styleMetrics.aggression, bar: 'bg-[#F43F5E]' },
                    { label: 'Tactical Sharpness', value: personality.styleMetrics.tactics, bar: 'bg-[#FF9600]' },
                    { label: 'Endgame Stamina', value: personality.styleMetrics.endgame, bar: 'bg-[#1CB0F6]' },
                    { label: 'Precision', value: personality.styleMetrics.precision, bar: 'bg-[#58CC02]' },
                  ].map((metric) => (
                    <div key={metric.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-[#475569] dark:text-[#CBD5E1]">{metric.label}</span>
                        <span className="font-mono font-black text-[#1E293B] dark:text-white tabular-nums">
                          {metric.value}/100
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#1E293B] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${metric.bar}`}
                          style={{ width: `${metric.value}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Runner-Up Grandmaster Comparisons */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-label font-extrabold tracking-wide text-[#475569] dark:text-[#CBD5E1]">
                    <Flame className="w-3.5 h-3.5 text-[#FF9600]" />
                    <span>Also Resembles</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {personality.runnerUpMatches.map((gm) => (
                      <div
                        key={gm.id}
                        className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAFBFD] dark:bg-[#141C22] border border-[#E5E9EE] dark:border-[#26323C]"
                      >
                        {!runnerUpFailures[gm.id] && gm.photoUrl ? (
                          <img
                            src={gm.photoUrl}
                            alt={gm.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setRunnerUpFailures((prev) => ({ ...prev, [gm.id]: true }))
                            }
                            className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#DCE2E8] dark:border-[#334155]"
                          />
                        ) : (
                          <PlayerAvatar
                            src={null}
                            username={gm.name}
                            alt={gm.name}
                            sizeClass="w-14 h-14"
                            roundedClass="rounded-xl"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-display font-black text-[#1E293B] dark:text-white truncate">
                              {gm.name}
                            </span>
                            <span className="text-xs font-mono font-black text-[#58CC02] shrink-0">
                              {gm.matchPct}%
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[#64748B] dark:text-[#98A4AF] truncate">
                            {gm.playStyleTag}
                          </div>
                          <div className="text-[11px] font-semibold text-[#94A3B8] truncate">
                            {gm.nickname}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};
