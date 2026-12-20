import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Chess, Square } from 'chess.js';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Crown,
  ExternalLink,
  Flame,
  Gamepad2,
  Gem,
  Globe,
  MessageCircle,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Square as StopIcon,
  Sun,
  Swords,
  Timer,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  BoardThemeId,
  ChessComGame,
  ChessComProfile,
  ChessComStats,
} from '../types/chess';
import {
  fetchLichessUserGames,
  fetchLichessUserProfile,
} from '../services/lichessApi';
import {
  ChessComClubSummary,
  ChessComCurrentDailyGame,
  ChessComLeaderboards,
  extractCountryCode,
  fetchChessComArchiveGames,
  fetchChessComArchives,
  fetchChessComCountryLabel,
  fetchChessComCurrentDailyGames,
  fetchChessComLeaderboards,
  fetchChessComPlayer,
  fetchChessComPlayerClubs,
  formatChessComOutcome,
  getCountryFlagImageUrl,
} from '../services/chessComApi';
import {
  GamePhase,
  PlayerStudyReport,
  studyChessComPlayerProfile,
} from '../services/playerStudy';
import {
  ServerCooldownError,
  guardServerLoad,
} from '../services/authClient';
import { isSpeechSupported, speakAsMark, stopMarkVoice } from '../utils/coachMarkVoice';
import { POPULAR_MASTER_GAMES } from '../data/freeChessBooks';
import { ChessBoard } from './ChessBoard';
import { PlayerAvatar } from './PlayerAvatar';
import { ScrollableDropdown } from './ScrollableDropdown';
import { CoachMarkMascot, CoachMarkMood, playCoachScheduleSound } from './CoachMarkMascot';
import { CoachScheduleInteractiveModal, ScheduleModalLesson } from './CoachScheduleInteractiveModal';
import { is2026RecapAvailable, YearRecap2026StoryModal } from './YearRecap2026StoryModal';
import coachMarkAvatarImg from '../assets/images/coach_mark_avatar_1797335697439.jpg';
import studyProfileBannerImg from '../assets/images/study_profile_banner_1797687753880.jpg';
import clayCoachDebriefImg from '../assets/images/clay_coach_debrief_1797687753485.jpg';
import clayClockRapidImg from '../assets/images/clay_clock_rapid_1797687753475.jpg';
import clayTrophyShieldImg from '../assets/images/clay_trophy_shield_1797687756296.jpg';

interface ChessComHubProps {
  connectedUsername: string;
  boardTheme?: BoardThemeId;
  onConnectUsername: (username: string) => void;
  onReviewChessComGame: (game: ChessComGame) => void;
  onStudyPgn?: (pgn: string) => void;
  onChallengePlayer?: (username: string) => void;
  onAskLoveChessAi?: (question: string, fen?: string) => void;
}

const FEATURED_PLAYERS = ['Hikaru', 'MagnusCarlsen', 'GothamChess', 'DanielNaroditsky'];
const COACH_MARK_AVATAR = coachMarkAvatarImg;
const PHASES: GamePhase[] = ['Opening', 'Middlegame', 'Endgame'];
const STUDY_CACHE_STORAGE_KEY = 'love_chess_profile_study_cache_v1';
const STUDY_CACHE_TTL_MS = 6 * 3600_000;

const CLAY_PANEL_CLASS =
  'bg-[#FAF8F2] dark:bg-[#23272C] rounded-[26px] border border-white/90 dark:border-[#353A41] border-b-[5px] border-b-[#DED7C8] dark:border-b-[#14171A] shadow-[0_14px_30px_-14px_rgba(20,38,74,0.28)] dark:shadow-[0_12px_26px_-12px_rgba(0,0,0,0.52)]';
const CLAY_CARD_CLASS =
  'bg-white dark:bg-[#1A1D21] rounded-[20px] border border-[#EAE4D6] dark:border-[#31363D] border-b-[4px] border-b-[#DCD5C6] dark:border-b-[#111316] shadow-[0_8px_18px_-10px_rgba(20,38,74,0.2)] dark:shadow-[0_8px_18px_-10px_rgba(0,0,0,0.45)]';
const CLAY_MEDALLION_CLASS =
  'bg-white rounded-[15px] p-1.5 border border-[#E7E1D3] dark:border-[#3E444C] border-b-[3px] border-b-[#D5CEC0] dark:border-b-[#181B1F] shadow-[inset_0_2px_0_rgba(255,255,255,0.95),0_4px_10px_-4px_rgba(20,38,74,0.22)] flex items-center justify-center shrink-0 overflow-hidden';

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

const memoryStudyCache = new Map<string, CachedPlayerBundle>();

function readCachedPlayer(username: string): CachedPlayerBundle | null {
  const key = username.trim().toLowerCase();
  if (!key) return null;
  const mem = memoryStudyCache.get(key);
  if (mem && Date.now() - mem.savedAt < STUDY_CACHE_TTL_MS) {
    return mem;
  }
  try {
    const raw = localStorage.getItem(STUDY_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, CachedPlayerBundle>;
    const entry = parsed[key];
    if (entry && entry.profile && Date.now() - entry.savedAt < STUDY_CACHE_TTL_MS) {
      memoryStudyCache.set(key, entry);
      return entry;
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
}

function writeCachedPlayer(bundle: CachedPlayerBundle): void {
  const key = bundle.usernameKey.toLowerCase();
  memoryStudyCache.set(key, bundle);
  try {
    const raw = localStorage.getItem(STUDY_CACHE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, CachedPlayerBundle>) : {};
    // Store profile + study + up to 25 recent games to keep localStorage lightweight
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
    // ignore storage quota errors
  }
}

function countMovesFromPgn(pgn?: string): number {
  if (!pgn) return 0;
  const body = pgn.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ');
  const matches = body.match(/\b(\d+)\.\s/g);
  if (!matches || matches.length === 0) return 0;
  const last = matches[matches.length - 1];
  const n = parseInt(last, 10);
  return Number.isNaN(n) ? 0 : n;
}

function formatShortDate(unixSeconds?: number): string {
  if (!unixSeconds) return '—';
  return new Date(unixSeconds * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTimeAgo(unixSeconds?: number): string {
  if (!unixSeconds) return 'Offline';
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);
  if (diffSec < 900) return 'Online now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  return formatShortDate(unixSeconds);
}

function formatMoveBy(moveByUnix?: number): string {
  if (!moveByUnix) return 'Daily';
  const diffSec = Math.max(0, moveByUnix - Math.floor(Date.now() / 1000));
  const days = Math.ceil(diffSec / 86400);
  if (days >= 1) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const hrs = Math.max(1, Math.ceil(diffSec / 3600));
  return `${hrs}h left`;
}

function extractOpponentUsername(urlOrName: string): string {
  const clean = urlOrName.replace(/\/+$/, '');
  const parts = clean.split('/');
  return parts[parts.length - 1] || urlOrName;
}

const SCHEDULE_CONFETTI_PIECES = [
  { tx: -46, ty: -38, rot: -140, color: '#58CC02' },
  { tx: 42, ty: -42, rot: 165, color: '#1CB0F6' },
  { tx: -58, ty: -12, rot: -95, color: '#FFC800' },
  { tx: 56, ty: -14, rot: 120, color: '#FF4B4B' },
  { tx: -20, ty: -52, rot: -185, color: '#CE82FF' },
  { tx: 22, ty: -50, rot: 210, color: '#FFC800' },
  { tx: -34, ty: 24, rot: -115, color: '#1CB0F6' },
  { tx: 36, ty: 26, rot: 130, color: '#58CC02' },
];

function computeOpeningPreviewFen(movesText: string, samplePgn: string): {
  fen: string;
  lastMove: { from: Square; to: Square } | null;
} {
  const cleanTokens = (raw: string) =>
    raw
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\d+\.(\.\.)?/g, ' ')
      .replace(/(1-0|0-1|1\/2-1\/2|\*)/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);

  const tokens = cleanTokens(movesText);
  const fallbackTokens = tokens.length > 0 ? tokens : cleanTokens(samplePgn).slice(0, 8);
  const game = new Chess();
  let lastMove: { from: Square; to: Square } | null = null;

  for (const tok of fallbackTokens) {
    try {
      const m = game.move(tok);
      if (m) {
        lastMove = { from: m.from as Square, to: m.to as Square };
      }
    } catch {
      break;
    }
  }
  return { fen: game.fen(), lastMove };
}

function computeLossSnapshotFen(
  pgn: string | undefined,
  phase: GamePhase
): {
  fen: string;
  lastMove: { from: Square; to: Square } | null;
  turningMoveLabel: string;
} {
  const base = new Chess();
  const cleanPgn = (pgn || '').trim();
  if (!cleanPgn) {
    return { fen: base.fen(), lastMove: null, turningMoveLabel: 'Opening Position' };
  }

  try {
    const loader = new Chess();
    loader.loadPgn(cleanPgn);
    const history = loader.history({ verbose: true });
    if (history.length === 0) {
      return { fen: base.fen(), lastMove: null, turningMoveLabel: 'Starting Position' };
    }

    const targetPly =
      phase === 'Opening'
        ? Math.min(history.length, 10)
        : phase === 'Endgame'
          ? Math.min(history.length, Math.max(16, Math.floor(history.length * 0.8)))
          : Math.min(history.length, Math.max(12, Math.floor(history.length * 0.62)));

    const replay = new Chess();
    let lastMove: { from: Square; to: Square } | null = null;
    let lastSan = '';
    for (let i = 0; i < targetPly; i++) {
      const m = replay.move(history[i]);
      if (m) {
        lastMove = { from: m.from as Square, to: m.to as Square };
        lastSan = m.san;
      }
    }

    const moveNum = Math.max(1, Math.ceil(targetPly / 2));
    const prefix = targetPly % 2 === 1 ? `${moveNum}.` : `${moveNum}...`;
    return {
      fen: replay.fen(),
      lastMove,
      turningMoveLabel: lastSan ? `Critical Moment · ${prefix} ${lastSan}` : `Move ${moveNum}`,
    };
  } catch {
    return { fen: base.fen(), lastMove: null, turningMoveLabel: 'Game Snapshot' };
  }
}

interface SparklineProps {
  values: number[];
  strokeColor?: string;
}

const RatingSparkline: React.FC<SparklineProps> = ({ values, strokeColor = '#6EA8F7' }) => {
  const w = 140;
  const h = 34;

  if (!values || values.length < 2) {
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible" aria-hidden="true">
        <rect x="0" y="18" width={w} height="16" fill={strokeColor} opacity="0.12" rx="2" />
        <line x1="0" y1="18" x2={w} y2="18" stroke={strokeColor} strokeWidth="2" />
      </svg>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(12, max - min);
  const padTop = 4;
  const padBottom = 6;
  const usableH = h - padTop - padBottom;

  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = padTop + usableH - ((v - min) / span) * usableH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePoints = pts.join(' ');
  const areaPath = `M 0,${h} L ${pts.join(' L ')} L ${w},${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible" aria-hidden="true">
      <path d={areaPath} fill={strokeColor} opacity="0.18" />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
      />
    </svg>
  );
};

export const ChessComHub: React.FC<ChessComHubProps> = ({
  connectedUsername,
  boardTheme = 'slate',
  onConnectUsername,
  onReviewChessComGame,
  onStudyPgn,
  onChallengePlayer,
  onAskLoveChessAi,
}) => {
  const initialIsLichess = (connectedUsername || '').trim().toLowerCase().startsWith('lichess:');
  const initialCleanUser = initialIsLichess
    ? (connectedUsername || '').trim().slice(8).trim()
    : (connectedUsername || '').trim();
  const [sourcePlatform, setSourcePlatform] = useState<'chesscom' | 'lichess'>(
    initialIsLichess ? 'lichess' : 'chesscom'
  );
  const [inputUser, setInputUser] = useState(initialCleanUser || (initialIsLichess ? 'DrNykterstein' : 'Hikaru'));
  const [subTab, setSubTab] = useState<'overview' | 'games' | 'stats' | 'clubs'>('overview');

  const [profile, setProfile] = useState<ChessComProfile | null>(null);
  const [countryName, setCountryName] = useState<string | null>(null);
  const [stats, setStats] = useState<ChessComStats | null>(null);
  const [archives, setArchives] = useState<string[]>([]);
  const [selectedArchive, setSelectedArchive] = useState<string>('');
  const [games, setGames] = useState<ChessComGame[]>([]);
  const [dailyGames, setDailyGames] = useState<ChessComCurrentDailyGame[]>([]);
  const [clubs, setClubs] = useState<ChessComClubSummary[]>([]);

  const [timeFilter, setTimeFilter] = useState<'all' | 'rapid' | 'blitz' | 'bullet' | 'daily'>('all');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [yearRecapOpen, setYearRecapOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const [studyReport, setStudyReport] = useState<PlayerStudyReport | null>(null);
  const [studyingProfile, setStudyingProfile] = useState(false);
  const [studyProgress, setStudyProgress] = useState<{ label: string; pct: number }>({
    label: '',
    pct: 0,
  });
  const [isSpeakingGuide, setIsSpeakingGuide] = useState(false);
  const [scheduleFocus, setScheduleFocus] = useState<'all' | 'losses' | 'openings' | 'masters'>('all');
  const [completedLessons, setCompletedLessons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('love_chess_schedule_completed_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [scheduleMuted, setScheduleMuted] = useState(false);
  const [activeScheduleLesson, setActiveScheduleLesson] = useState<ScheduleModalLesson | null>(null);
  const [celebrateBurstId, setCelebrateBurstId] = useState(0);
  const [isCelebratingMascot, setIsCelebratingMascot] = useState(false);

  const [leaderboards, setLeaderboards] = useState<ChessComLeaderboards | null>(null);
  const [boardCategory, setBoardCategory] = useState<'live_blitz' | 'live_rapid' | 'live_bullet'>('live_blitz');

  const studyAbortRef = useRef<AbortController | null>(null);
  const loadedUserRef = useRef<string>('');
  const [flagImgError, setFlagImgError] = useState(false);

  const handleCompleteScheduleLesson = (lessonId: string) => {
    setCompletedLessons((prev) => {
      const next = prev.includes(lessonId) ? prev : [...prev, lessonId];
      try {
        localStorage.setItem('love_chess_schedule_completed_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
    setCelebrateBurstId((n) => n + 1);
    setIsCelebratingMascot(true);
    window.setTimeout(() => setIsCelebratingMascot(false), 2400);
  };

  const hydrateFromCache = (cached: CachedPlayerBundle) => {
    loadedUserRef.current = cached.usernameKey;
    setProfile(cached.profile);
    setStats(cached.stats);
    setCountryName(cached.countryName);
    setArchives(cached.archives);
    setSelectedArchive(cached.selectedArchive);
    setGames(cached.games);
    setDailyGames(cached.dailyGames);
    setClubs(cached.clubs);
    setStudyReport(cached.studyReport);
    setStudyingProfile(false);
    setFlagImgError(false);
    setInputUser(cached.profile.username);
    onConnectUsername(cached.profile.username);
    if (cached.studyReport) {
      setSubTab('stats');
    }
  };

  const runProfileStudy = async (
    targetUser: string,
    snapshot?: Omit<CachedPlayerBundle, 'studyReport' | 'savedAt'>,
    autoOpenGuide = true,
    playerMeta?: { title?: string; name?: string; avatar?: string }
  ) => {
    studyAbortRef.current?.abort();
    stopMarkVoice();
    setIsSpeakingGuide(false);

    const controller = new AbortController();
    studyAbortRef.current = controller;

    setStudyingProfile(true);
    setStudyReport(null);
    setStudyProgress({ label: 'Studying last 100 games...', pct: 8 });

    try {
      const report = await studyChessComPlayerProfile(targetUser, {
        maxGames: 100,
        playerMeta: playerMeta || (snapshot ? {
          title: snapshot.profile.title,
          name: snapshot.profile.name,
          avatar: snapshot.profile.avatar,
        } : undefined),
        signal: controller.signal,
        onProgress: (label, pct) => {
          if (!controller.signal.aborted) {
            setStudyProgress({ label, pct });
          }
        },
      });
      if (!controller.signal.aborted) {
        setStudyReport(report);
        const existing = readCachedPlayer(targetUser);
        const base = snapshot || existing;
        if (base) {
          writeCachedPlayer({
            ...base,
            studyReport: report,
            savedAt: Date.now(),
          });
        }
        if (autoOpenGuide) {
          setSubTab('stats');
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setStudyReport(null);
      }
    } finally {
      if (!controller.signal.aborted) {
        setStudyingProfile(false);
      }
    }
  };

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  const loadPlayer = async (
    targetUser: string,
    checkLoad = false,
    forceRefresh = false,
    overridePlatform?: 'chesscom' | 'lichess'
  ) => {
    const rawTrimmed = targetUser.trim();
    if (!rawTrimmed) return;
    const prefixLichess = rawTrimmed.toLowerCase().startsWith('lichess:');
    const platform: 'chesscom' | 'lichess' =
      overridePlatform ?? (prefixLichess ? 'lichess' : sourcePlatform);
    const clean = prefixLichess ? rawTrimmed.slice(8).trim() : rawTrimmed;
    if (!clean) return;
    if (platform !== sourcePlatform) {
      setSourcePlatform(platform);
    }

    if (platform === 'lichess') {
      if (cooldownSec > 0) return;
      setLoadingProfile(true);
      setError(null);
      setFlagImgError(false);
      setStudyingProfile(false);
      setStudyReport(null);
      try {
        if (checkLoad) {
          await guardServerLoad(`lichess:${clean}`);
        }
        const [lProf, lGames] = await Promise.all([
          fetchLichessUserProfile(clean),
          fetchLichessUserGames(clean, 24).catch(() => []),
        ]);
        const mappedProfile: ChessComProfile = {
          username: lProf.username,
          url: lProf.url,
          title: lProf.title,
          name: lProf.username,
          country: undefined,
          followers: undefined,
        };
        const mappedStats: ChessComStats = {
          chess_rapid: lProf.rapidRating ? { last: { rating: lProf.rapidRating } } : undefined,
          chess_blitz: lProf.blitzRating ? { last: { rating: lProf.blitzRating } } : undefined,
          chess_bullet: lProf.bulletRating ? { last: { rating: lProf.bulletRating } } : undefined,
          chess_daily: lProf.classicalRating ? { last: { rating: lProf.classicalRating } } : undefined,
        };
        const mappedGames: ChessComGame[] = lGames.map((lg) => {
          const isWhite = lg.whiteName.toLowerCase() === lProf.username.toLowerCase();
          const whiteRes = !lg.winner ? 'agreed' : lg.winner === 'white' ? 'win' : 'resigned';
          const blackRes = !lg.winner ? 'agreed' : lg.winner === 'black' ? 'win' : 'resigned';
          return {
            url: lg.url,
            pgn: lg.pgn,
            time_control: lg.speed,
            end_time: Math.floor((lg.createdAt || Date.now()) / 1000),
            rated: lg.rated,
            time_class:
              lg.speed === 'bullet' || lg.speed === 'ultraBullet'
                ? 'bullet'
                : lg.speed === 'blitz'
                  ? 'blitz'
                  : lg.speed === 'rapid'
                    ? 'rapid'
                    : 'daily',
            rules: 'chess',
            white: {
              rating: lg.whiteRating ?? 0,
              result: isWhite ? whiteRes : whiteRes,
              username: lg.whiteName,
            },
            black: {
              rating: lg.blackRating ?? 0,
              result: !isWhite ? blackRes : blackRes,
              username: lg.blackName,
            },
          };
        });
        loadedUserRef.current = `lichess:${lProf.username.toLowerCase()}`;
        setProfile(mappedProfile);
        setStats(mappedStats);
        setCountryName('Lichess.org');
        setArchives([]);
        setSelectedArchive('');
        setClubs([]);
        setDailyGames([]);
        setGames(mappedGames);
        setInputUser(lProf.username);
        onConnectUsername(`lichess:${lProf.username}`);
        setSubTab('overview');
      } catch (err) {
        if (err instanceof ServerCooldownError) {
          setCooldownSec(err.cooldownSecondsRemaining);
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load Lichess profile.');
        }
      } finally {
        setLoadingProfile(false);
      }
      return;
    }

    if (!forceRefresh) {
      const cached = readCachedPlayer(clean);
      const isStaleGmCache =
        cached?.profile?.title?.toUpperCase() === 'GM' &&
        !cached?.studyReport?.personality?.primaryMatch?.isSelfGmMatch;
      if (cached && cached.studyReport && cached.studyReport.personality && !isStaleGmCache) {
        hydrateFromCache(cached);
        return;
      }
    }

    if (cooldownSec > 0) return;
    setLoadingProfile(true);
    setError(null);
    setFlagImgError(false);

    try {
      if (checkLoad) {
        await guardServerLoad(clean);
      }
      const [{ profile: prof, stats: st }, archs, clubList, currentDaily] = await Promise.all([
        fetchChessComPlayer(clean),
        fetchChessComArchives(clean),
        fetchChessComPlayerClubs(clean),
        fetchChessComCurrentDailyGames(clean),
      ]);

      const resolvedCountry = await fetchChessComCountryLabel(prof.country).catch(() => null);

      loadedUserRef.current = prof.username.toLowerCase();
      setProfile(prof);
      setStats(st);
      setArchives(archs);
      setClubs(clubList);
      setDailyGames(currentDaily);
      setCountryName(resolvedCountry);
      onConnectUsername(prof.username);
      setInputUser(prof.username);

      let recentGames: ChessComGame[] = [];
      let firstArchive = '';
      if (archs.length > 0) {
        firstArchive = archs[0];
        setSelectedArchive(firstArchive);
        setLoadingGames(true);
        recentGames = await fetchChessComArchiveGames(firstArchive);
        setGames(recentGames);
        setLoadingGames(false);
      } else {
        setSelectedArchive('');
        setGames([]);
      }

      const baseSnapshot: Omit<CachedPlayerBundle, 'studyReport' | 'savedAt'> = {
        usernameKey: prof.username.toLowerCase(),
        profile: prof,
        stats: st,
        countryName: resolvedCountry,
        archives: archs,
        selectedArchive: firstArchive,
        games: recentGames,
        dailyGames: currentDaily,
        clubs: clubList,
      };

      writeCachedPlayer({
        ...baseSnapshot,
        studyReport: null,
        savedAt: Date.now(),
      });

      void runProfileStudy(prof.username, baseSnapshot, true, {
        title: prof.title,
        name: prof.name,
        avatar: prof.avatar,
      });
    } catch (err) {
      if (err instanceof ServerCooldownError) {
        setCooldownSec(err.cooldownSecondsRemaining);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load Chess.com profile.');
      }
    } finally {
      setLoadingProfile(false);
      setLoadingGames(false);
    }
  };

  const handleSelectArchive = async (url: string) => {
    setSelectedArchive(url);
    setLoadingGames(true);
    setError(null);
    try {
      const list = await fetchChessComArchiveGames(url);
      setGames(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load archive games.');
    } finally {
      setLoadingGames(false);
    }
  };

  useEffect(() => {
    void loadPlayer(connectedUsername || 'Hikaru', false, false);
    fetchChessComLeaderboards()
      .then((lb) => setLeaderboards(lb))
      .catch(() => {});

    return () => {
      studyAbortRef.current?.abort();
      stopMarkVoice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      connectedUsername &&
      connectedUsername.toLowerCase() !== loadedUserRef.current &&
      !loadingProfile
    ) {
      const rawConnected = connectedUsername.trim();
      const isLichessConnected = rawConnected.toLowerCase().startsWith('lichess:');
      setSourcePlatform(isLichessConnected ? 'lichess' : 'chesscom');
      setInputUser(isLichessConnected ? rawConnected.slice(8).trim() : rawConnected);
      void loadPlayer(rawConnected, false, false, isLichessConnected ? 'lichess' : 'chesscom');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedUsername]);

  const handleSpeakGuide = () => {
    if (!studyReport || !isSpeechSupported()) return;
    if (isSpeakingGuide) {
      stopMarkVoice();
      setIsSpeakingGuide(false);
      return;
    }

    const tipsText = studyReport.improvementGuide
      .slice(0, 2)
      .map((t, idx) => `Priority ${idx + 1}: ${t.title}. ${t.detail}`)
      .join(' ... ');
    const fullText = `Greetings, my friend. ${studyReport.summaryNarrative} ... Let us review your two primary paths to improvement: ... ${tipsText}`;

    speakAsMark(fullText, {
      onStart: () => setIsSpeakingGuide(true),
      onEnd: () => setIsSpeakingGuide(false),
    });
  };

  const filteredGames = games.filter((g) => {
    if (timeFilter === 'all') return true;
    return g.time_class === timeFilter;
  });

  const formatArchiveLabel = (url: string) => {
    const parts = url.split('/');
    const yr = parts[parts.length - 2];
    const mo = parts[parts.length - 1];
    return `${yr}-${mo}`;
  };

  const leaderboardList = leaderboards?.[boardCategory]?.slice(0, 10) ?? [];
  const countryCode = extractCountryCode(profile?.country);
  const flagImgUrl = !flagImgError ? getCountryFlagImageUrl(profile?.country) : null;
  const isOnlineNow =
    profile?.last_online && Date.now() / 1000 - profile.last_online < 900;

  const ratingCards: Array<{
    key: 'daily' | 'blitz' | 'bullet' | 'rapid';
    label: string;
    rating?: number;
    icon: React.ComponentType<{ className?: string }>;
    iconColor: string;
    strokeColor: string;
    clayIcon: string;
  }> = [
    {
      key: 'daily',
      label: 'Daily',
      rating: stats?.chess_daily?.last?.rating,
      icon: Sun,
      iconColor: 'text-[#FFA62B]',
      strokeColor: '#73A6F5',
      clayIcon: '/icons/rail/openings.webp',
    },
    {
      key: 'blitz',
      label: 'Blitz',
      rating: stats?.chess_blitz?.last?.rating,
      icon: Zap,
      iconColor: 'text-[#FFC800]',
      strokeColor: '#73A6F5',
      clayIcon: '/icons/rail/rush.webp',
    },
    {
      key: 'bullet',
      label: 'Bullet',
      rating: stats?.chess_bullet?.last?.rating,
      icon: Rocket,
      iconColor: 'text-[#F59E0B]',
      strokeColor: '#73A6F5',
      clayIcon: '/icons/rail/training.webp',
    },
    {
      key: 'rapid',
      label: 'Rapid',
      rating: stats?.chess_rapid?.last?.rating,
      icon: Timer,
      iconColor: 'text-[#58CC02]',
      strokeColor: '#69C63C',
      clayIcon: clayClockRapidImg,
    },
  ];

  const renderGameRows = (list: ChessComGame[]) => {
    const targetLower = (profile?.username || inputUser).toLowerCase();

    return list.map((g, gIdx) => {
      const isWhite = g.white.username.toLowerCase() === targetLower;
      const whiteOutcome = formatChessComOutcome(g.white.result);
      const blackOutcome = formatChessComOutcome(g.black.result);
      const selfOutcome = isWhite ? whiteOutcome : blackOutcome;

      const whiteScore = whiteOutcome === 'Win' ? '1' : whiteOutcome === 'Draw' ? '½' : '0';
      const blackScore = blackOutcome === 'Win' ? '1' : blackOutcome === 'Draw' ? '½' : '0';

      const TcIcon =
        g.time_class === 'blitz'
          ? Zap
          : g.time_class === 'bullet'
            ? Rocket
            : g.time_class === 'daily'
              ? Sun
              : Timer;
      const tcColor =
        g.time_class === 'blitz'
          ? 'text-[#FFC800]'
          : g.time_class === 'bullet'
            ? 'text-[#F59E0B]'
            : g.time_class === 'daily'
              ? 'text-[#FFA62B]'
              : 'text-[#58CC02]';

      const movesCount = countMovesFromPgn(g.pgn);

      return (
        <tr
          key={`${g.url}-${gIdx}`}
          className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E2E39]/70 transition-colors"
        >
          <td className="py-3 pl-4 pr-2 w-10 align-middle">
            <TcIcon className={`w-4 h-4 ${tcColor}`} />
          </td>
          <td className="py-3 pr-3 align-middle min-w-[200px]">
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-white border border-[#94A3B8] shrink-0" />
                <span
                  className={`font-display font-extrabold truncate ${
                    isWhite
                      ? 'text-[#1E293B] dark:text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  {g.white.username}
                </span>
                <span className="text-[#64748B] dark:text-[#94A3B8] font-mono font-bold shrink-0">
                  ({g.white.rating})
                </span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1E293B] border border-[#475569] shrink-0" />
                <span
                  className={`font-display font-extrabold truncate ${
                    !isWhite
                      ? 'text-[#1E293B] dark:text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  {g.black.username}
                </span>
                <span className="text-[#64748B] dark:text-[#94A3B8] font-mono font-bold shrink-0">
                  ({g.black.rating})
                </span>
              </div>
            </div>
          </td>
          <td className="py-3 px-2 align-middle text-center">
            <div className="inline-flex items-center gap-2 font-mono text-xs font-extrabold">
              <div className="leading-tight text-[#1E293B] dark:text-[#E2E8F0]">
                <div>{whiteScore}</div>
                <div>{blackScore}</div>
              </div>
              <span
                className={`w-4 h-4 rounded flex items-center justify-center text-[11px] font-black text-white ${
                  selfOutcome === 'Win'
                    ? 'bg-[#58CC02]'
                    : selfOutcome === 'Loss'
                      ? 'bg-[#E14B4B]'
                      : 'bg-[#64748B]'
                }`}
              >
                {selfOutcome === 'Win' ? '+' : selfOutcome === 'Loss' ? '−' : '='}
              </span>
            </div>
          </td>
          <td className="py-3 px-2 align-middle text-center">
            <button
              onClick={() => onReviewChessComGame(g)}
              className="text-xs font-display font-black text-[#1CB0F6] hover:text-[#1493D1] hover:underline cursor-pointer whitespace-nowrap"
            >
              Review
            </button>
          </td>
          <td className="py-3 px-2 align-middle text-center text-xs font-mono font-bold text-[#475569] dark:text-[#CBD5E1] hidden sm:table-cell">
            {movesCount > 0 ? movesCount : '—'}
          </td>
          <td className="py-3 pl-2 pr-4 align-middle text-right text-xs font-bold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap hidden md:table-cell">
            {formatShortDate(g.end_time)}
          </td>
        </tr>
      );
    });
  };

  const renderMobileGameCards = (list: ChessComGame[]) => {
    const targetLower = (profile?.username || inputUser).toLowerCase();

    return list.map((g, gIdx) => {
      const isWhite = g.white.username.toLowerCase() === targetLower;
      const whiteOutcome = formatChessComOutcome(g.white.result);
      const blackOutcome = formatChessComOutcome(g.black.result);
      const selfOutcome = isWhite ? whiteOutcome : blackOutcome;
      const TcIcon =
        g.time_class === 'blitz'
          ? Zap
          : g.time_class === 'bullet'
            ? Rocket
            : g.time_class === 'daily'
              ? Sun
              : Timer;
      const tcColor =
        g.time_class === 'blitz'
          ? 'text-[#D97706]'
          : g.time_class === 'bullet'
            ? 'text-[#EA580C]'
            : g.time_class === 'daily'
              ? 'text-[#D97706]'
              : 'text-[#1D5EC9]';
      const movesCount = countMovesFromPgn(g.pgn);

      return (
        <div
          key={`m-${g.url}-${gIdx}`}
          className="p-3.5 rounded-[18px] bg-[#F7F5EE] dark:bg-[#1E2226] border border-white/85 dark:border-[#34383D] shadow-[0_6px_14px_-10px_rgba(20,38,74,0.22)] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-display font-bold text-[#64748B] dark:text-[#98A4AF] capitalize">
              <TcIcon className={`w-3.5 h-3.5 ${tcColor} shrink-0`} />
              <span>{g.time_class}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatShortDate(g.end_time)}</span>
              {movesCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{movesCount} moves</span>
                </>
              )}
            </div>
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-display font-extrabold text-white shrink-0 ${
                selfOutcome === 'Win'
                  ? 'bg-[#2E9E44]'
                  : selfOutcome === 'Loss'
                    ? 'bg-[#D64545]'
                    : 'bg-[#64748B]'
              }`}
            >
              {selfOutcome}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-white border border-[#94A3B8] shrink-0" />
                <span
                  className={`font-display truncate ${
                    isWhite ? 'font-extrabold text-[#1E2E4A] dark:text-white' : 'font-semibold text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  {g.white.username}
                </span>
                <span className="text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums shrink-0">
                  ({g.white.rating})
                </span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1E2E4A] border border-[#475569] shrink-0" />
                <span
                  className={`font-display truncate ${
                    !isWhite ? 'font-extrabold text-[#1E2E4A] dark:text-white' : 'font-semibold text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  {g.black.username}
                </span>
                <span className="text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums shrink-0">
                  ({g.black.rating})
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onReviewChessComGame(g)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1D5EC9] hover:bg-[#174DA8] shadow-[0_3px_0_#10377B] active:translate-y-[1px] text-white text-xs font-display font-bold whitespace-nowrap cursor-pointer shrink-0 transition-transform"
            >
              Review
            </button>
          </div>
        </div>
      );
    });
  };

  return (
    <div className="max-w-[1340px] mx-auto w-full px-3 sm:px-6 py-4 sm:py-5 space-y-5 overflow-x-clip">
      {/* Tactile Clay Studio Search & Platform Workbench */}
      <div className={`${CLAY_PANEL_CLASS} p-4 sm:p-5 space-y-3.5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`${CLAY_MEDALLION_CLASS} w-12 h-12 sm:w-13 sm:h-13`}>
              <img
                src="/icons/rail/profile.webp"
                alt=""
                className="w-full h-full object-contain select-none"
                draggable={false}
              />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-label font-extrabold tracking-wide text-[#1D5EC9] dark:text-[#7AB3FF]">
                Player Study Studio
              </div>
              <h2 className="text-base sm:text-lg font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] leading-tight truncate">
                Sync Any Chess.com or Lichess Profile
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span className="font-label font-bold">Featured:</span>
            {sourcePlatform === 'lichess'
              ? ['DrNykterstein', 'nihalsarin2004', 'FairChess_on_YouTube'].map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => void loadPlayer(name, true, true, 'lichess')}
                    disabled={cooldownSec > 0}
                    className="font-display font-extrabold text-[#6D42E6] dark:text-[#B49EFF] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {name}
                  </button>
                ))
              : FEATURED_PLAYERS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => void loadPlayer(name, true, true, 'chesscom')}
                    disabled={cooldownSec > 0}
                    className="font-display font-extrabold text-[#1D5EC9] dark:text-[#7AB3FF] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {name}
                  </button>
                ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPlayer(inputUser, true, true, sourcePlatform);
          }}
          className="flex flex-col sm:flex-row gap-2.5 flex-1 min-w-0"
        >
          <div className="grid grid-cols-2 sm:inline-flex rounded-[15px] bg-[#ECE7DA] dark:bg-[#171A1D] p-1 border border-[#DDD6C7] dark:border-[#32373E] shrink-0">
            <button
              type="button"
              onClick={() => setSourcePlatform('chesscom')}
              className={`min-h-[40px] px-4 py-1.5 rounded-[11px] text-xs font-display font-extrabold cursor-pointer transition-all whitespace-nowrap ${
                sourcePlatform === 'chesscom'
                  ? 'bg-white dark:bg-[#2F343A] text-[#1E2E4A] dark:text-white shadow-[0_3px_8px_-3px_rgba(20,38,74,0.24)] border-b-2 border-b-[#DCD5C6] dark:border-b-[#191C20]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E2E4A] dark:hover:text-white'
              }`}
            >
              Chess.com
            </button>
            <button
              type="button"
              onClick={() => setSourcePlatform('lichess')}
              className={`min-h-[40px] px-4 py-1.5 rounded-[11px] text-xs font-display font-extrabold cursor-pointer transition-all whitespace-nowrap ${
                sourcePlatform === 'lichess'
                  ? 'bg-white dark:bg-[#2F343A] text-[#5B2DD6] dark:text-[#C4B5FD] shadow-[0_3px_8px_-3px_rgba(20,38,74,0.24)] border-b-2 border-b-[#DCD5C6] dark:border-b-[#191C20]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E2E4A] dark:hover:text-white'
              }`}
            >
              Lichess
            </button>
          </div>
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inputUser}
              onChange={(e) => setInputUser(e.target.value)}
              placeholder={
                sourcePlatform === 'lichess'
                  ? 'Search any Lichess player...'
                  : 'Search any Chess.com player...'
              }
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-[15px] bg-white dark:bg-[#181B1F] border border-[#DDD6C7] dark:border-[#343940] text-sm font-semibold text-[#1E2E4A] dark:text-white placeholder:text-[#7C8696] focus:outline-none focus:ring-2 focus:ring-[#1D5EC9]/35 shadow-inner"
            />
          </div>
          <button
            type="submit"
            disabled={loadingProfile || cooldownSec > 0}
            className={`min-h-[44px] px-5 py-2.5 rounded-[15px] text-white text-sm font-display font-extrabold transition-transform active:translate-y-[2px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              sourcePlatform === 'lichess'
                ? 'bg-[#6D42E6] hover:bg-[#5B33CC] border-b-[4px] border-b-[#43229E]'
                : 'bg-[#1D5EC9] hover:bg-[#174DA8] border-b-[4px] border-b-[#10377B]'
            }`}
          >
            {cooldownSec > 0
              ? `Wait ${cooldownSec}s`
              : loadingProfile
                ? 'Loading...'
                : 'Study Profile'}
          </button>
        </form>
      </div>

      {cooldownSec > 0 && (
        <div className="rounded-2xl border-2 border-[#FCA5A5] bg-[#FFF0F0] dark:bg-[#FF4B4B]/15 px-4 py-3 flex items-center gap-2.5 text-sm font-extrabold text-[#B91C1C] dark:text-[#FCA5A5]">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            Server load cooldown active: {cooldownSec}s remaining (240s protection) before loading another profile.
          </span>
        </div>
      )}

      {error && cooldownSec === 0 && (
        <div className="rounded-2xl border-2 border-[#FFA6A6] dark:border-[#FF4B4B]/40 bg-[#FFECEC] dark:bg-[#FF4B4B]/15 px-4 py-3 text-sm font-bold text-[#C41C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Flagship Clay Diorama Player Profile Card + Sidebar-Matched Sub-Tabs */}
      {profile && (
        <div className={`${CLAY_PANEL_CLASS} overflow-hidden`}>
          {/* Tactile 3D Clay Diorama Studio Banner */}
          <div className="relative h-24 sm:h-32 w-full overflow-hidden bg-[#5D75A4]">
            <img
              src={studyProfileBannerImg}
              alt=""
              className="w-full h-full object-cover object-center scale-[1.02]"
              draggable={false}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#192844]/70 via-[#192844]/20 to-transparent"
            />
            <div className="absolute top-3 right-3 sm:top-4 sm:right-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/92 dark:bg-[#1E2226]/92 backdrop-blur-xs border border-white/80 dark:border-[#3A3F47] shadow-sm">
              <span
                className={`w-2 h-2 rounded-full ${
                  isOnlineNow ? 'bg-[#2E9E44]' : 'bg-[#94A3B8]'
                }`}
              />
              <span className="text-[11px] font-label font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                {sourcePlatform === 'lichess' ? 'Lichess.org' : 'Chess.com'} · {formatTimeAgo(profile.last_online)}
              </span>
            </div>
          </div>

          <div className="px-4 sm:px-6 pb-4 sm:pb-5 -mt-9 sm:-mt-11 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-5">
            <div className="flex items-end gap-3.5 sm:gap-5 min-w-0">
              {/* Uncropped Tactile Avatar Medallion */}
              <div className="relative shrink-0">
                <PlayerAvatar
                  src={profile.avatar}
                  username={profile.username}
                  alt={profile.username}
                  sizeClass="w-[78px] h-[78px] sm:w-[104px] sm:h-[104px]"
                  roundedClass="rounded-[22px]"
                  borderClass="border-[3px] border-white dark:border-[#23272C]"
                  fit="contain"
                  padded
                  className="shadow-[0_12px_24px_-10px_rgba(20,38,74,0.42)] bg-[#FAF8F2] dark:bg-[#1C1F23]"
                />
                <span
                  className={`absolute -bottom-1 -right-1 w-4 h-4 sm:w-5 sm:h-5 rounded-md border-2 border-white dark:border-[#23272C] shadow-xs ${
                    isOnlineNow ? 'bg-[#2E9E44]' : 'bg-[#94A3B8]'
                  }`}
                  title={isOnlineNow ? 'Online now' : `Last online ${formatTimeAgo(profile.last_online)}`}
                />
              </div>

              <div className="min-w-0 flex-1 pt-9 sm:pt-12 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {profile.title && (
                    <span className="px-2 py-0.5 rounded-md bg-[#B33430] border-b-2 border-b-[#7F1D1D] text-white text-[11px] font-label font-black tracking-wide shrink-0">
                      {profile.title}
                    </span>
                  )}
                  <h1 className="text-xl sm:text-3xl font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] tracking-tight break-words">
                    {profile.username}
                  </h1>
                  {flagImgUrl ? (
                    <img
                      src={flagImgUrl}
                      alt={countryName || countryCode}
                      title={countryName || countryCode}
                      onError={() => setFlagImgError(true)}
                      className="w-6 h-4 sm:w-7 sm:h-5 object-cover rounded-[4px] border border-black/15 dark:border-white/20 shrink-0"
                    />
                  ) : countryCode ? (
                    <span
                      title={countryName || countryCode}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1F23] border border-[#E5DFD2] dark:border-[#343940] text-[11px] font-label font-bold text-[#475569] dark:text-[#CBD5E1] shrink-0"
                    >
                      <Globe className="w-3 h-3 text-[#1D5EC9]" />
                      <span>{countryCode}</span>
                    </span>
                  ) : null}
                  {profile.status === 'premium' && (
                    <span
                      title="Diamond Member"
                      className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#E6F2FF] dark:bg-[#1D5EC9]/25 shrink-0"
                    >
                      <Gem className="w-3.5 h-3.5 text-[#1D5EC9] dark:text-[#7AB3FF] shrink-0" />
                    </span>
                  )}
                </div>

                <div className="text-xs sm:text-sm font-medium text-[#475569] dark:text-[#B4B9C0] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {profile.name && (
                    <span className="text-[#1E2E4A] dark:text-[#E2E8F0] font-semibold">
                      {profile.name}
                    </span>
                  )}
                  {countryName && (
                    <>
                      {profile.name && <span aria-hidden="true">·</span>}
                      <span>{countryName}</span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#64748B] dark:text-[#8E949C]">
                  <span>
                    Joined <strong className="text-[#1E2E4A] dark:text-[#F1F5F9] font-semibold">{formatShortDate(profile.joined)}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    <strong className="text-[#1E2E4A] dark:text-[#F1F5F9] font-semibold">{profile.followers?.toLocaleString() ?? 0}</strong> Followers
                  </span>
                </div>
              </div>
            </div>

            {/* Right Action Buttons — Chunky Clay Buttons */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap md:flex-nowrap items-center gap-2.5 shrink-0 w-full md:w-auto">
              {onChallengePlayer && (
                <button
                  type="button"
                  onClick={() => onChallengePlayer(profile.username)}
                  className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[14px] bg-[#1D5EC9] hover:bg-[#174DA8] border-b-[4px] border-b-[#10377B] active:translate-y-[2px] text-white text-sm font-display font-extrabold transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>Challenge</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadPlayer(profile.username, false, true, sourcePlatform)}
                disabled={loadingProfile || loadingGames}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[14px] bg-white dark:bg-[#2F343A] hover:bg-[#F3EFE4] dark:hover:bg-[#3A4048] border border-[#E5DFD2] dark:border-[#42464C] border-b-[4px] border-b-[#D2CBB9] dark:border-b-[#15181B] text-xs font-display font-extrabold text-[#1E2E4A] dark:text-[#F1F5F9] transition-transform active:translate-y-[2px] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loadingGames || studyingProfile ? 'animate-spin' : ''}`} />
                <span>Refresh Study</span>
              </button>

              {profile.url && (
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[14px] bg-white dark:bg-[#2F343A] hover:bg-[#F3EFE4] dark:hover:bg-[#3A4048] border border-[#E5DFD2] dark:border-[#42464C] border-b-[4px] border-b-[#D2CBB9] dark:border-b-[#15181B] text-xs font-display font-extrabold text-[#1E2E4A] dark:text-[#F1F5F9] transition-transform active:translate-y-[2px] whitespace-nowrap"
                >
                  <span>{sourcePlatform === 'lichess' ? 'Lichess.org' : 'Chess.com'}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              )}
            </div>
          </div>

          {/* Sidebar-Matched Clay Sub-Tabs */}
          <div className="px-3 sm:px-6 pb-4">
            <div className="flex items-center gap-1.5 p-1.5 rounded-[18px] bg-[#ECE7DA] dark:bg-[#171A1D] border border-[#DDD6C7] dark:border-[#32373E] overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'overview', label: 'Overview', icon: '/icons/rail/home.webp' },
                  { id: 'games', label: `Games${games.length ? ` (${games.length})` : ''}`, icon: '/icons/rail/review.webp' },
                  { id: 'stats', label: 'Stats & Guide', icon: '/icons/rail/training.webp' },
                  { id: 'clubs', label: `Clubs${clubs.length ? ` (${clubs.length})` : ''}`, icon: '/icons/rail/community.webp' },
                ] as const
              ).map((tab) => {
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSubTab(tab.id)}
                    className={`min-h-[42px] flex-1 px-3.5 py-2 rounded-[13px] text-xs sm:text-sm font-display font-extrabold transition-all whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-2 ${
                      active
                        ? 'bg-white dark:bg-[#2F343A] text-[#1E2E4A] dark:text-white shadow-[0_4px_10px_-4px_rgba(20,38,74,0.22)] border border-[#E6E0D3] dark:border-[#42464C] border-b-[3px] border-b-[#D5CEC0] dark:border-b-[#171A1D]'
                        : 'text-[#64748B] dark:text-[#98A4AF] hover:text-[#1E2E4A] dark:hover:text-white'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-2xs flex items-center justify-center shrink-0">
                      <img src={tab.icon} alt="" className="w-full h-full object-contain" draggable={false} />
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Instagram Story-Style 2026 Year Recap Banner (active through Jan 15) */}
      {profile && is2026RecapAvailable() && (
        <div className="rounded-[26px] bg-[#161D28] border border-[#2C3647] border-b-[5px] border-b-[#0D1118] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_14px_30px_-14px_rgba(12,18,30,0.45)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setYearRecapOpen(true)}
              aria-label={`Open ${profile.username} 2026 Instagram Story Recap`}
              className="p-[3px] rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer shrink-0"
            >
              <div className="p-[2px] rounded-full bg-[#161D28]">
                <PlayerAvatar
                  src={profile.avatar}
                  username={profile.username}
                  sizeClass="w-13 h-13 sm:w-14 sm:h-14"
                  roundedClass="rounded-full"
                  borderClass=""
                />
              </div>
            </button>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-[11px] font-label font-extrabold tracking-wide text-white">
                  <Sparkles className="w-3 h-3" />
                  <span>2026 Story</span>
                </span>
                <span className="text-[11px] font-label font-semibold text-[#94A3B8]">
                  Available until Jan 15
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-display font-black text-white truncate">
                {profile.username}&apos;s 2026 Year Recap
              </h3>
              <p className="text-xs font-medium text-[#CBD5E1] line-clamp-2 sm:truncate">
                Tap through your 2026 games, peak ratings, openings &amp; best win
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setYearRecapOpen(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-[14px] bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:opacity-95 active:translate-y-[1px] text-white text-xs sm:text-sm font-display font-extrabold inline-flex items-center justify-center gap-2 transition-[opacity,transform] duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Watch 2026 Story</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      )}

      {/* Full-Width Coach Mark Overview & Training Studio when Stats & Improvement is active */}
      {subTab === 'stats' ? (
        <div className={`${CLAY_PANEL_CLASS} p-3.5 sm:p-6 lg:p-7 space-y-6 overflow-hidden`}>
          {/* Header: Overview & Coach Mark Voice Trigger */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E7E0D0] dark:border-[#343940] pb-5">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={COACH_MARK_AVATAR}
                  alt="Coach Mark"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-[18px] object-cover border-[3px] border-white dark:border-[#343940] shadow-[0_6px_14px_-6px_rgba(20,38,74,0.3)] shrink-0"
                />
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-xs flex items-center justify-center">
                  <img src="/icons/rail/progress.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h2 className="text-xl sm:text-2xl font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                    Overview
                  </h2>
                  <span className="text-xs font-label font-bold text-[#64748B] dark:text-[#98A4AF]">
                    · Coach Mark Player Summary
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#526075] dark:text-[#98A4AF] tabular-nums mt-0.5 break-words">
                  {studyingProfile
                    ? studyProgress.label
                    : studyReport
                      ? `${studyReport.gamesStudied} Games Studied · ${studyReport.wins}W · ${studyReport.losses}L · ${studyReport.draws}D · ${studyReport.winRate}% Win Rate`
                      : 'Select a player with completed games to view summary.'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
              {studyReport && !studyingProfile && (
                <button
                  type="button"
                  onClick={handleSpeakGuide}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[14px] bg-white dark:bg-[#2F343A] hover:bg-[#F3EFE4] dark:hover:bg-[#3A4048] border border-[#E5DFD2] dark:border-[#42464C] border-b-[4px] border-b-[#D2CBB9] dark:border-b-[#15181B] text-xs font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] cursor-pointer active:translate-y-[2px] transition-transform"
                >
                  {isSpeakingGuide ? (
                    <>
                      <StopIcon className="w-4 h-4 fill-current text-[#D64545] animate-pulse shrink-0" />
                      <span>Stop Voice Guide</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-[#2E9E44] shrink-0" />
                      <span>Hear Mark’s Voice Guide</span>
                    </>
                  )}
                </button>
              )}
              {onChallengePlayer && profile?.username && (
                <button
                  type="button"
                  onClick={() => onChallengePlayer(profile.username)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[14px] bg-[#2E9E44] hover:bg-[#258739] border-b-[4px] border-b-[#1C672B] active:translate-y-[2px] text-white text-xs font-display font-extrabold cursor-pointer transition-transform"
                >
                  <Gamepad2 className="w-4 h-4 shrink-0" />
                  <span>Challenge Bot</span>
                </button>
              )}
            </div>
          </div>

          {studyingProfile ? (
            <div className="space-y-3 py-8 text-center max-w-md mx-auto">
              <div className="flex justify-center">
                <div className={`${CLAY_MEDALLION_CLASS} w-14 h-14`}>
                  <img src="/icons/rail/training.webp" alt="" className="w-full h-full object-contain animate-pulse" draggable={false} />
                </div>
              </div>
              <h3 className="text-base font-display font-extrabold text-[#1E2E4A] dark:text-white">
                Coach Mark is studying {profile?.username || inputUser}'s games...
              </h3>
              <div className="h-3 w-full rounded-full bg-[#ECE7DA] dark:bg-[#171A1D] overflow-hidden p-0.5">
                <div
                  className="h-full bg-[#2E9E44] rounded-full transition-all duration-200"
                  style={{ width: `${studyProgress.pct}%` }}
                />
              </div>
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#98A4AF]">
                {studyProgress.label || 'Scanning openings, mistakes, and tactical slips smoothly without lag...'}
              </p>
            </div>
          ) : !studyReport ? (
            <div className="py-10 text-center space-y-2 max-w-md mx-auto">
              <p className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white">
                No study report ready yet
              </p>
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#98A4AF]">
                Search any Chess.com username above to generate Coach Mark’s overview, loss guide, recommended openings, and study schedule.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
              {/* Left & Center Main Canvas (col-span-8) */}
              <div className="xl:col-span-8 min-w-0 space-y-6">
                {/* 2x2 Grid of Tactile 3D Clay Diagnostic Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Card 1: Opening Repertoire */}
                  <div className={`${CLAY_CARD_CLASS} p-4 flex flex-col justify-between gap-3 min-w-0 overflow-hidden`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`${CLAY_MEDALLION_CLASS} w-12 h-12`}>
                        <img src="/icons/rail/openings.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                          Opening Repertoire
                        </div>
                        <div className="text-[11px] font-label font-bold text-[#1D5EC9] dark:text-[#7AB3FF] truncate">
                          Top Played Systems · Repertoire
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] space-y-1.5 min-w-0 bg-[#F7F5EE] dark:bg-[#14171A] rounded-xl p-3 border border-[#ECE6D8] dark:border-[#2A2E34]">
                      <div className="break-words">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">White:</span>{' '}
                        <strong className="text-[#1E2E4A] dark:text-white">{studyReport.mostPlayedWhite[0]?.name || '1. e4 Standard'}</strong>{' '}
                        <span className="tabular-nums text-[#2E9E44] font-bold">({studyReport.whiteWinRate}%)</span>
                      </div>
                      <div className="break-words">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Black:</span>{' '}
                        <strong className="text-[#1E2E4A] dark:text-white">{studyReport.mostPlayedBlack[0]?.name || 'Standard Defense'}</strong>{' '}
                        <span className="tabular-nums text-[#1D5EC9] dark:text-[#7AB3FF] font-bold">({studyReport.blackWinRate}%)</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-label font-bold text-[#64748B] dark:text-[#98A4AF] tabular-nums">
                      <span>{studyReport.mostPlayedOverall.length} Systems Analyzed</span>
                      <span className="text-[#2E9E44] font-extrabold">{studyReport.winRate}% Win Rate</span>
                    </div>
                  </div>

                  {/* Card 2: Critical Phase Accuracy */}
                  <div className={`${CLAY_CARD_CLASS} p-4 flex flex-col justify-between gap-3 min-w-0 overflow-hidden`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`${CLAY_MEDALLION_CLASS} w-12 h-12`}>
                        <img src="/icons/rail/puzzles.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                          Critical Phase Accuracy
                        </div>
                        <div className="text-[11px] font-label font-bold text-[#D97706] dark:text-[#FBBF24] truncate">
                          Error Concentration · Focus
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] space-y-1 bg-[#F7F5EE] dark:bg-[#14171A] rounded-xl p-3 border border-[#ECE6D8] dark:border-[#2A2E34]">
                      <div className="break-words">
                        Most mistakes occur in the{' '}
                        <strong className="text-[#C2410C] dark:text-[#FDBA74] underline underline-offset-2">
                          {studyReport.mostMistakePhase}
                        </strong>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#98A4AF]">
                        {studyReport.phases[studyReport.mostMistakePhase]?.errorRatePer100} slips / 100 moves
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-label font-bold text-[#64748B] dark:text-[#98A4AF] tabular-nums">
                      <span>Phase: {studyReport.mostMistakePhase}</span>
                      <span className="text-[#D97706] font-extrabold">
                        {studyReport.phases[studyReport.mostMistakePhase]?.mistakeSharePct}% Error Share
                      </span>
                    </div>
                  </div>

                  {/* Card 3: Match Performance */}
                  <div className={`${CLAY_CARD_CLASS} p-4 flex flex-col justify-between gap-3 min-w-0 overflow-hidden`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`${CLAY_MEDALLION_CLASS} w-12 h-12`}>
                        <img src="/icons/rail/review.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                          Match Performance
                        </div>
                        <div className="text-[11px] font-label font-bold text-[#6D42E6] dark:text-[#B49EFF] truncate">
                          Last {studyReport.gamesStudied} Games · Scoreboard
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] space-y-1 bg-[#F7F5EE] dark:bg-[#14171A] rounded-xl p-3 border border-[#ECE6D8] dark:border-[#2A2E34]">
                      <div className="font-mono tabular-nums text-sm font-black text-[#1E2E4A] dark:text-white">
                        {studyReport.wins}W · {studyReport.losses}L · {studyReport.draws}D
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#98A4AF]">
                        Timeout Loss Rate: {studyReport.timeoutLossPct}%
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-label font-bold text-[#64748B] dark:text-[#98A4AF] tabular-nums">
                      <span>White: {studyReport.whiteWinRate}%</span>
                      <span className="text-[#1D5EC9] dark:text-[#7AB3FF] font-extrabold">Black: {studyReport.blackWinRate}%</span>
                    </div>
                  </div>

                  {/* Card 4: Tactical Execution */}
                  <div className={`${CLAY_CARD_CLASS} p-4 flex flex-col justify-between gap-3 min-w-0 overflow-hidden`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`${CLAY_MEDALLION_CLASS} w-12 h-12`}>
                        <img src="/icons/rail/training.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                          Tactical Execution
                        </div>
                        <div className="text-[11px] font-label font-bold text-[#2E9E44] dark:text-[#4ADE80] truncate">
                          Calculation &amp; Safety · Audited
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] space-y-1.5 min-w-0 bg-[#F7F5EE] dark:bg-[#14171A] rounded-xl p-3 border border-[#ECE6D8] dark:border-[#2A2E34]">
                      <div className="break-words">
                        Toughest: <strong className="text-[#1E2E4A] dark:text-white">{studyReport.toughestOpening?.name || 'Complex lines'}</strong>
                      </div>
                      <div className="break-words">
                        Best Weapon: <strong className="text-[#1E2E4A] dark:text-white">{studyReport.bestOpening?.name || 'Sharp lines'}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-label font-bold text-[#64748B] dark:text-[#98A4AF]">
                      <span>Coach Review</span>
                      <span className="text-[#2E9E44] font-extrabold">Audited by Mark</span>
                    </div>
                  </div>
                </div>

                {/* Mark's Improvement Guide: Top 2 Priorities */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E0D0] dark:border-[#343940] pb-2">
                    <h3 className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-2xs inline-flex items-center justify-center shrink-0">
                        <img src="/icons/rail/books.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </span>
                      <span>Mark’s Improvement Guide</span>
                    </h3>
                    <span className="text-xs font-label font-bold text-[#64748B] dark:text-[#98A4AF]">
                      Top 2 Priorities
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {studyReport.improvementGuide.slice(0, 2).map((tip, idx) => (
                      <div
                        key={tip.title}
                        className={`${CLAY_CARD_CLASS} p-4 flex flex-col gap-2.5 min-w-0 overflow-hidden`}
                      >
                        <div className="text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug break-words">
                          {idx + 1}. {tip.title}
                        </div>
                        <div className="text-xs font-label font-bold text-[#1D5EC9] dark:text-[#7AB3FF] leading-snug break-words">
                          Focus: {tip.focus}
                        </div>
                        <p className="text-xs font-medium leading-relaxed text-[#475569] dark:text-[#CBD5E1] break-words">
                          {tip.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Coach Mark's Recommended Training Schedule to Improve — Mobile-Fixed Clay Studio */}
                {(() => {
                  const lossIds = studyReport.recentInaccuracyLosses.map(
                    (loss, idx) => `loss-${idx}-${loss.game.url || loss.opponent}`
                  );
                  const openingIds = studyReport.recommendedOpenings.map(
                    (op) => `opening-${op.eco}-${op.name}`
                  );
                  const masterIds = POPULAR_MASTER_GAMES.map((gm) => `master-${gm.id}`);

                  const step1Done = lossIds.filter((id) => completedLessons.includes(id)).length;
                  const step2Done = openingIds.filter((id) => completedLessons.includes(id)).length;
                  const step3Done = masterIds.filter((id) => completedLessons.includes(id)).length;

                  const step1Pct = lossIds.length > 0 ? Math.min(100, (step1Done / lossIds.length) * 100) : 0;
                  const step2Pct = openingIds.length > 0 ? Math.min(100, (step2Done / openingIds.length) * 100) : 0;
                  const step3Pct = masterIds.length > 0 ? Math.min(100, (step3Done / masterIds.length) * 100) : 0;

                  const totalMinsDone = Math.round(((step1Pct + step2Pct + step3Pct) / 300) * 45);
                  const totalScheduleLessons = lossIds.length + openingIds.length + masterIds.length;
                  const totalCompletedInPlan = step1Done + step2Done + step3Done;
                  const totalXpEarned = completedLessons.length * 15;
                  const currentMascotMood: CoachMarkMood = isCelebratingMascot
                    ? 'celebrate'
                    : 'idle';

                  return (
                    <motion.div
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 350, damping: 24 }}
                      className="rounded-[24px] bg-[#EFEBE0] dark:bg-[#191C20] border border-[#E2DBCB] dark:border-[#2E333B] border-b-[5px] border-b-[#D5CDBD] dark:border-b-[#101215] p-3 sm:p-5 space-y-4 sm:space-y-5 min-w-0 overflow-hidden"
                    >
                      {/* Responsive Non-Cramped Schedule Header (Full-Width Copy on Phone, Sticky only sm+) */}
                      <div className="sm:sticky sm:top-2 z-20 rounded-[20px] bg-white dark:bg-[#23272C] border border-[#E6DFD1] dark:border-[#343940] border-b-[4px] border-b-[#D5CDBD] dark:border-b-[#14171A] p-3.5 sm:p-4 space-y-3 shadow-xs">
                        {/* Row 1: Mascot + Full-Width Title (never squeezed by XP chips on phones) */}
                        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="shrink-0">
                              <CoachMarkMascot mood={currentMascotMood} size="sm" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <h3 className="text-base sm:text-lg font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                                Coach Mark’s Recommended Schedule to Improve
                              </h3>
                              <p className="text-xs sm:text-[13px] font-medium text-[#526075] dark:text-[#98A4AF] leading-relaxed">
                                Personalized 45-minute study plan: fix recent inaccuracy losses, drill openings, and study classic master games.
                              </p>
                            </div>
                          </div>

                          {/* Streak Flame, XP Counter (+15 XP popup + confetti), Mute Toggle */}
                          <div className="relative flex items-center justify-between md:justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t border-[#EFEBE0] dark:border-[#31363D] md:border-t-0">
                            <div className="flex items-center gap-2">
                              <div
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FFF6E5] dark:bg-[#FF9600]/15 border border-[#FFE0A3] dark:border-[#FF9600]/40 border-b-[3px] border-b-[#F3C66F] dark:border-b-[#9A5B00] text-xs font-label font-extrabold text-[#B45309] dark:text-[#FFC800]"
                                title="Daily Streak"
                              >
                                <Flame className="w-3.5 h-3.5 fill-current" />
                                <span className="tabular-nums">{Math.max(1, totalCompletedInPlan)}d</span>
                              </div>

                              <div className="relative">
                                <motion.div
                                  key={totalXpEarned}
                                  initial={{ scale: 0.9 }}
                                  animate={{ scale: 1 }}
                                  transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EEFAD9] dark:bg-[#58CC02]/20 border border-[#BFE883] dark:border-[#58CC02]/50 border-b-[3px] border-b-[#7EC932] dark:border-b-[#2F6E00] text-[#2E7D00] dark:text-[#89E219] text-xs font-label font-extrabold tabular-nums"
                                >
                                  <Gem className="w-3.5 h-3.5 fill-current text-[#1D5EC9] dark:text-[#38BDF8]" />
                                  <span>{totalXpEarned} XP</span>
                                </motion.div>

                                {/* Floating +15 XP Popup & Confetti Burst */}
                                <AnimatePresence>
                                  {celebrateBurstId > 0 && isCelebratingMascot && (
                                    <React.Fragment key={celebrateBurstId}>
                                      <motion.div
                                        initial={{ opacity: 0, y: 8, scale: 0.7 }}
                                        animate={{ opacity: 1, y: -26, scale: 1.08 }}
                                        exit={{ opacity: 0, y: -42, scale: 0.9 }}
                                        transition={{ duration: 1.1, ease: 'easeOut' }}
                                        className="pointer-events-none absolute -top-2 right-0 px-2 py-0.5 rounded-full bg-[#FFC800] border-2 border-[#E5B400] text-[#3B2600] text-[11px] font-label font-black shadow-md whitespace-nowrap z-30"
                                      >
                                        +15 XP!
                                      </motion.div>
                                      {SCHEDULE_CONFETTI_PIECES.map((p, idx) => (
                                        <motion.span
                                          key={`${celebrateBurstId}-conf-${idx}`}
                                          initial={{ opacity: 1, x: 0, y: 0, scale: 0.8, rotate: 0 }}
                                          animate={{
                                            opacity: 0,
                                            x: p.tx,
                                            y: p.ty,
                                            scale: 1.15,
                                            rotate: p.rot,
                                          }}
                                          transition={{ duration: 0.85, ease: 'easeOut' }}
                                          style={{ backgroundColor: p.color }}
                                          className="pointer-events-none absolute top-1/2 left-1/2 w-2 h-2 rounded-xs z-30"
                                        />
                                      ))}
                                    </React.Fragment>
                                  )}
                                </AnimatePresence>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setScheduleMuted((m) => !m)}
                              aria-label={scheduleMuted ? 'Unmute Lesson Chimes' : 'Mute Lesson Chimes'}
                              className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-[#F7F5EE] dark:bg-[#191C20] border border-[#E5DFD2] dark:border-[#343940] border-b-[3px] border-b-[#D2CBB9] dark:border-b-[#111316] active:translate-y-[2px] flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] cursor-pointer transition-transform"
                            >
                              {scheduleMuted ? (
                                <VolumeX className="w-4 h-4" />
                              ) : (
                                <Volume2 className="w-4 h-4 text-[#2E9E44]" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* 45-Minute Segmented Progress Bar */}
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-label font-bold text-[#526075] dark:text-[#94A3B8] tabular-nums">
                            <span>Plan Progress · {totalCompletedInPlan}/{totalScheduleLessons} Lessons</span>
                            <span className="text-[#2E9E44] font-extrabold">{totalMinsDone} / 45 Min</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { label: 'Step 1 · 15m', pct: step1Pct, fill: '#E14B4B' },
                              { label: 'Step 2 · 15m', pct: step2Pct, fill: '#2E9E44' },
                              { label: 'Step 3 · 15m', pct: step3Pct, fill: '#E5A800' },
                            ].map((seg) => (
                              <div key={seg.label} className="space-y-1">
                                <div className="h-3 rounded-full bg-[#ECE7DA] dark:bg-[#171A1D] overflow-hidden p-0.5">
                                  <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.max(8, seg.pct)}%` }}
                                    transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                                    style={{ backgroundColor: seg.fill }}
                                    className="h-full rounded-full"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Navigation Filter Tabs — Single-Line Swipeable on Phones */}
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-0.5 px-0.5 sm:flex-wrap">
                        {(
                          [
                            { id: 'all', label: 'Full Coach Plan' },
                            { id: 'losses', label: '1. Inaccuracy Losses' },
                            { id: 'openings', label: '2. Recommended Openings' },
                            { id: 'masters', label: '3. Popular Master Games' },
                          ] as const
                        ).map((item) => {
                          const active = scheduleFocus === item.id;
                          return (
                            <motion.button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                playCoachScheduleSound('tap', scheduleMuted);
                                setScheduleFocus(item.id);
                              }}
                              whileTap={{ y: 2 }}
                              transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                              className={`relative min-h-[42px] px-3.5 py-2 rounded-[14px] text-xs font-display font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer border-b-[4px] ${
                                active
                                  ? 'border-b-[#10377B] text-white'
                                  : 'bg-white dark:bg-[#23272C] border border-[#E5DFD2] dark:border-[#343940] border-b-[#D2CBB9] dark:border-b-[#14171A] text-[#526075] dark:text-[#98A4AF] hover:text-[#1E2E4A] dark:hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="coachScheduleTabBg"
                                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                                  className="absolute inset-0 rounded-[13px] bg-[#1D5EC9]"
                                />
                              )}
                              <span className="relative z-10">{item.label}</span>
                            </motion.button>
                          );
                        })}
                      </div>

                      <AnimatePresence mode="popLayout" initial={false}>
                        {/* Step 1: Recent Games Lost Due to Inaccuracy */}
                        {(scheduleFocus === 'all' || scheduleFocus === 'losses') && (
                          <motion.div
                            key="schedule-step-losses"
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ type: 'spring', stiffness: 350, damping: 24 }}
                            className="space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FFEAEA] dark:bg-[#FF4B4B]/15 border border-[#FFCCCC] dark:border-[#FF4B4B]/30 text-[#C42B2B] dark:text-[#FF7878] text-[11px] font-label font-extrabold tracking-wide shrink-0">
                                  <Zap className="w-3 h-3 fill-current" />
                                  Step 1 · 15 Min
                                </span>
                                <h4 className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                                  Study Recent Games Lost Due to Inaccuracy
                                </h4>
                              </div>
                              <span className="text-[11px] font-label font-semibold text-[#64748B] dark:text-[#98A4AF] shrink-0">
                                Auto-flagged from last {studyReport.gamesStudied} games
                              </span>
                            </div>

                            {studyReport.recentInaccuracyLosses.length === 0 ? (
                              <div className="rounded-2xl bg-white dark:bg-[#141C22] border-2 border-b-4 border-[#E5E5E5] dark:border-[#25323C] p-4 flex flex-wrap items-center justify-between gap-3">
                                <p className="text-xs font-semibold text-[#64748B] dark:text-[#98A4AF]">
                                  No recent inaccuracy losses flagged in this batch — pick any recent loss in your Games tab to inspect in Game Review.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setSubTab('games')}
                                  className="min-h-[42px] px-4 py-2 rounded-[14px] bg-[#1D5EC9] hover:bg-[#174DA8] border-b-[4px] border-b-[#10377B] active:translate-y-[2px] text-white text-xs font-display font-extrabold cursor-pointer shrink-0 transition-transform"
                                >
                                  Open Games Tab →
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {studyReport.recentInaccuracyLosses.map((loss, idx) => {
                                  const lessonId = lossIds[idx];
                                  const done = completedLessons.includes(lessonId);
                                  const snapshot = computeLossSnapshotFen(loss.game.pgn, loss.mistakePhase);
                                  const slipBars = Math.min(3, Math.max(1, loss.mistakeCount || 1));
                                  return (
                                    <motion.div
                                      key={lessonId}
                                      initial={{ opacity: 0, y: 18, scale: 0.96 }}
                                      animate={{ opacity: 1, y: 0, scale: 1 }}
                                      transition={{
                                        type: 'spring',
                                        stiffness: 350,
                                        damping: 24,
                                        delay: idx * 0.06,
                                      }}
                                      whileHover={{ y: -3 }}
                                      className={`group rounded-[20px] bg-white dark:bg-[#23272C] border border-b-[4px] overflow-hidden flex flex-col justify-between min-w-0 shadow-xs transition-colors ${
                                        done
                                          ? 'border-[#7EC932] border-b-[#2E9E44] dark:border-[#58CC02]/60'
                                          : 'border-[#E6DFD1] border-b-[#D5CDBD] dark:border-[#343940] dark:border-b-[#14171A] hover:border-[#E14B4B]/70'
                                      }`}
                                    >
                                      {/* Top Tinted Accent Strip */}
                                      <div>
                                        <div className="px-3.5 py-2.5 bg-[#FFF5F5] dark:bg-[#FF4B4B]/12 border-b border-[#FFE0E0] dark:border-[#FF4B4B]/25 flex flex-wrap items-center justify-between gap-2">
                                          <span className="inline-flex items-center gap-1.5 text-[11px] font-label font-extrabold text-[#C42B2B] dark:text-[#FF7878]">
                                            <Zap className="w-3.5 h-3.5 fill-current shrink-0" />
                                            <span>
                                              {loss.mistakePhase} ·{' '}
                                              {loss.mistakeCount > 0
                                                ? `${loss.mistakeCount} ${loss.mistakeCount === 1 ? 'slip' : 'slips'}`
                                                : 'Loss'}
                                            </span>
                                          </span>

                                          <span className="inline-flex items-center gap-1.5 text-[11px] font-label font-bold text-[#526075] dark:text-[#CBD5E1] shrink-0 tabular-nums">
                                            <span
                                              aria-hidden="true"
                                              className={`w-2.5 h-2.5 rounded-full border ${
                                                loss.playerColor === 'w'
                                                  ? 'bg-white border-slate-400'
                                                  : 'bg-slate-900 border-slate-600'
                                              }`}
                                            />
                                            {loss.movesCount}m · {loss.playerColor === 'w' ? 'White' : 'Black'}
                                          </span>
                                        </div>

                                        <div className="p-3.5 sm:p-4 space-y-3 min-w-0">
                                          {done && (
                                            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#EEFAD9] dark:bg-[#58CC02]/20 text-[#2E7D00] dark:text-[#89E219] text-[10px] font-label font-extrabold">
                                              <CheckCircle2 className="w-3 h-3" />
                                              <span>Completed · +15 XP</span>
                                            </div>
                                          )}

                                          <div className="space-y-0.5 min-w-0">
                                            <div className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white break-words leading-snug">
                                              vs {loss.opponent}{' '}
                                              <span className="font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                                                ({loss.opponentRating})
                                              </span>
                                            </div>
                                            <div className="text-xs font-semibold text-[#1D5EC9] dark:text-[#7AB3FF] break-words">
                                              {loss.openingEco} · {loss.openingName}
                                            </div>
                                          </div>

                                          {/* Critical Turning-Point Mini 8x8 Board Snapshot */}
                                          <div className="rounded-xl bg-[#F7F5EE] dark:bg-[#181B1F] border border-[#E7E0D0] dark:border-[#2E333B] p-2.5 space-y-2">
                                            <div className="w-full max-w-[168px] mx-auto rounded-lg overflow-hidden border border-[#DCD5C6] dark:border-[#2E333B] shadow-xs pointer-events-none select-none">
                                              <ChessBoard
                                                fen={snapshot.fen}
                                                flipped={loss.playerColor === 'b'}
                                                theme={boardTheme}
                                                interactive={false}
                                                lastMove={snapshot.lastMove}
                                              />
                                            </div>
                                            <div className="text-center text-[11px] font-label font-bold text-[#C42B2B] dark:text-[#FF8585]">
                                              {snapshot.turningMoveLabel}
                                            </div>
                                          </div>

                                          {/* Visual Mistake Meter & Diagnosis */}
                                          <div className="space-y-1.5">
                                            <div className="flex items-center justify-between gap-2 text-[11px] font-label font-bold text-[#64748B] dark:text-[#94A3B8]">
                                              <span>Mistake Intensity</span>
                                              <div className="flex items-center gap-1" aria-hidden="true">
                                                {[1, 2, 3].map((level) => (
                                                  <span
                                                    key={level}
                                                    className={`w-4 h-1.5 rounded-full ${
                                                      level <= slipBars
                                                        ? 'bg-[#E14B4B]'
                                                        : 'bg-[#E5DFD2] dark:bg-[#2E333B]'
                                                    }`}
                                                  />
                                                ))}
                                              </div>
                                            </div>
                                            <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1] leading-relaxed break-words">
                                              {loss.reasonSummary}
                                            </p>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Action Footer */}
                                      <div className="px-3.5 sm:px-4 pb-4 pt-1 space-y-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            playCoachScheduleSound('tap', scheduleMuted);
                                            setActiveScheduleLesson({
                                              id: lessonId,
                                              stepNumber: 1,
                                              title: `vs ${loss.opponent} (${loss.opponentRating})`,
                                              subtitle: `${loss.openingEco} · ${loss.openingName} · ${loss.movesCount} moves`,
                                              metaLabel: `${loss.mistakePhase} · ${loss.playerColor === 'w' ? 'White' : 'Black'}`,
                                              pgn: loss.game.pgn || '',
                                              playerSide: loss.playerColor,
                                              coachTip: loss.reasonSummary,
                                              fullWorkspaceLabel: 'Open Full Game Review',
                                              onOpenFullWorkspace: () => onReviewChessComGame(loss.game),
                                            });
                                          }}
                                          className="w-full min-h-[44px] py-2.5 px-3 rounded-[14px] bg-[#E14B4B] hover:bg-[#CE3A3A] border-b-[4px] border-b-[#9E2424] active:translate-y-[2px] text-white text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                                        >
                                          <span>Study Loss with Mark →</span>
                                        </button>

                                        {onAskLoveChessAi && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              playCoachScheduleSound('tap', scheduleMuted);
                                              onAskLoveChessAi(
                                                `I lost a game playing ${loss.playerColor === 'w' ? 'White' : 'Black'} in ${loss.openingEco} ${loss.openingName} with ${loss.reasonSummary} How can I avoid ${loss.mistakePhase.toLowerCase()} inaccuracies in this structure?`,
                                                snapshot.fen
                                              );
                                            }}
                                            className="w-full min-h-[40px] py-2 px-3 rounded-[12px] bg-[#F7F5EE] dark:bg-[#181B1F] hover:bg-[#E8F3FF] dark:hover:bg-[#1E2B38] border border-[#E2DBCB] dark:border-[#32373E] text-[#1D5EC9] dark:text-[#7AB3FF] text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                            <span>Ask Natasha</span>
                                          </button>
                                        )}
                                      </div>
                                    </motion.div>
                                  );
                                })}
                              </div>
                            )}
                          </motion.div>
                        )}

                        {/* Step 2: Coach Mark's Recommended Openings with Mini 8x8 Board Previews */}
                        {(scheduleFocus === 'all' || scheduleFocus === 'openings') && (
                          <motion.div
                            key="schedule-step-openings"
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ type: 'spring', stiffness: 350, damping: 24, delay: 0.05 }}
                            className="space-y-3 pt-4 border-t border-[#DED6C5] dark:border-[#2E333B]"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EEFAD9] dark:bg-[#58CC02]/15 border border-[#BFE883] dark:border-[#58CC02]/40 text-[#2E7D00] dark:text-[#89E219] text-[11px] font-label font-extrabold tracking-wide shrink-0">
                                  <Compass className="w-3 h-3" />
                                  Step 2 · 15 Min
                                </span>
                                <h4 className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                                  Coach Mark’s Recommended Openings
                                </h4>
                              </div>
                              <span className="text-[11px] font-label font-bold text-[#2E7D00] dark:text-[#58CC02] shrink-0">
                                Tailored to your repertoire
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                              {studyReport.recommendedOpenings.map((op, idx) => {
                                const lessonId = openingIds[idx];
                                const done = completedLessons.includes(lessonId);
                                const preview = computeOpeningPreviewFen(op.moves, op.samplePgn);
                                return (
                                  <motion.div
                                    key={lessonId}
                                    initial={{ opacity: 0, y: 18, scale: 0.96 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    transition={{
                                      type: 'spring',
                                      stiffness: 350,
                                      damping: 24,
                                      delay: idx * 0.06,
                                    }}
                                    whileHover={{ y: -3 }}
                                    className={`group rounded-[20px] bg-white dark:bg-[#23272C] border border-b-[4px] p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 shadow-xs transition-colors ${
                                      done
                                        ? 'border-[#7EC932] border-b-[#2E9E44] dark:border-[#58CC02]/60'
                                        : 'border-[#E6DFD1] border-b-[#D5CDBD] dark:border-[#343940] dark:border-b-[#14171A] hover:border-[#2E9E44]/70'
                                    }`}
                                  >
                                    <div className="space-y-2.5 min-w-0">
                                      <div className="flex items-center justify-between gap-2">
                                        <span
                                          className={`text-[11px] font-label font-extrabold ${
                                            op.side === 'White'
                                              ? 'text-[#1D5EC9] dark:text-[#7AB3FF]'
                                              : 'text-[#6D42E6] dark:text-[#C4B5FD]'
                                          }`}
                                        >
                                          {op.side} · {op.eco}
                                        </span>
                                        {done && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EEFAD9] dark:bg-[#58CC02]/20 text-[#2E7D00] dark:text-[#89E219] text-[10px] font-label font-extrabold">
                                            <CheckCircle2 className="w-3 h-3" />
                                            +15 XP
                                          </span>
                                        )}
                                      </div>

                                      {/* Mini 8x8 Chessboard Preview */}
                                      <div className="w-full max-w-[168px] mx-auto rounded-xl overflow-hidden border border-[#DCD5C6] dark:border-[#2E333B] shadow-xs pointer-events-none select-none">
                                        <ChessBoard
                                          fen={preview.fen}
                                          flipped={op.side === 'Black'}
                                          theme={boardTheme}
                                          interactive={false}
                                          lastMove={preview.lastMove}
                                        />
                                      </div>

                                      <div className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white break-words">
                                        {op.name}
                                      </div>
                                      <div className="text-[11px] font-mono font-bold text-[#2E7D00] dark:text-[#89E219] bg-[#F3F8EB] dark:bg-[#58CC02]/12 border border-[#DCF0BD] dark:border-[#58CC02]/25 rounded-xl px-2.5 py-1.5 break-words">
                                        {op.moves}
                                      </div>
                                      <p className="text-xs font-medium text-[#526075] dark:text-[#98A4AF] leading-relaxed break-words">
                                        {op.reason}
                                      </p>
                                      <p className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1] leading-relaxed break-words">
                                        <strong className="text-[#1E2E4A] dark:text-white">Plan:</strong> {op.keyIdea}
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        playCoachScheduleSound('tap', scheduleMuted);
                                        setActiveScheduleLesson({
                                          id: lessonId,
                                          stepNumber: 2,
                                          title: op.name,
                                          subtitle: `${op.side} · ${op.eco} · ${op.moves}`,
                                          metaLabel: `${op.side} Opening Drill`,
                                          pgn: op.samplePgn || op.moves,
                                          playerSide: op.side === 'Black' ? 'b' : 'w',
                                          startAtEnd: true,
                                          coachTip: op.reason,
                                          coachPlan: op.keyIdea,
                                          fullWorkspaceLabel: onStudyPgn ? 'Open on Full Study Board' : undefined,
                                          onOpenFullWorkspace: onStudyPgn ? () => onStudyPgn(op.samplePgn) : undefined,
                                        });
                                      }}
                                      className="w-full min-h-[44px] py-2.5 px-3 rounded-[14px] bg-[#2E9E44] hover:bg-[#258739] border-b-[4px] border-b-[#1C672B] active:translate-y-[2px] text-white text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                                    >
                                      <span>Practice on Board →</span>
                                    </button>
                                  </motion.div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}

                        {/* Step 3: Popular Master Games to Study */}
                        {(scheduleFocus === 'all' || scheduleFocus === 'masters') && (
                          <motion.div
                            key="schedule-step-masters"
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ type: 'spring', stiffness: 350, damping: 24, delay: 0.1 }}
                            className="space-y-3 pt-4 border-t border-[#DED6C5] dark:border-[#2E333B]"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FFF6E5] dark:bg-[#FFC800]/15 border border-[#FFE0A3] dark:border-[#E5B400]/40 text-[#A66500] dark:text-[#FFC800] text-[11px] font-label font-extrabold tracking-wide shrink-0">
                                  <Crown className="w-3 h-3" />
                                  Step 3 · 15 Min
                                </span>
                                <h4 className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-white leading-snug">
                                  Study Popular Master Games
                                </h4>
                              </div>
                              <span className="text-[11px] font-label font-bold text-[#6D42E6] dark:text-[#C4B5FD] shrink-0">
                                Interactive Game Walkthrough
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                              {POPULAR_MASTER_GAMES.map((gm, idx) => {
                                const lessonId = masterIds[idx];
                                const done = completedLessons.includes(lessonId);
                                return (
                                  <motion.div
                                    key={lessonId}
                                    initial={{ opacity: 0, y: 18, scale: 0.96 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    transition={{
                                      type: 'spring',
                                      stiffness: 350,
                                      damping: 24,
                                      delay: idx * 0.06,
                                    }}
                                    whileHover={{ y: -3 }}
                                    className={`group rounded-[20px] bg-white dark:bg-[#23272C] border border-b-[4px] p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 shadow-xs transition-colors ${
                                      done
                                        ? 'border-[#7EC932] border-b-[#2E9E44] dark:border-[#58CC02]/60'
                                        : 'border-[#E6DFD1] border-b-[#D5CDBD] dark:border-[#343940] dark:border-b-[#14171A] hover:border-[#E5A800]'
                                    }`}
                                  >
                                    <div className="space-y-1.5 min-w-0">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-label font-extrabold tabular-nums text-[#B45309] dark:text-[#FFC800]">
                                          Classic · {gm.year}
                                        </span>
                                        {done ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EEFAD9] dark:bg-[#58CC02]/20 text-[#2E7D00] dark:text-[#89E219] text-[10px] font-label font-extrabold">
                                            <CheckCircle2 className="w-3 h-3" />
                                            +15 XP
                                          </span>
                                        ) : (
                                          <Sparkles className="w-4 h-4 text-[#6D42E6] dark:text-[#C4B5FD] shrink-0" />
                                        )}
                                      </div>
                                      <div className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white break-words">
                                        {gm.title}
                                      </div>
                                      <div className="text-xs font-bold text-[#1D5EC9] dark:text-[#7AB3FF] break-words">
                                        {gm.players}
                                      </div>
                                      <div className="text-[11px] font-label font-semibold text-[#64748B] dark:text-[#94A3B8] break-words">
                                        {gm.opening} · {gm.theme}
                                      </div>
                                      <p className="text-xs font-medium text-[#526075] dark:text-[#98A4AF] leading-relaxed break-words">
                                        {gm.whyStudy}
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        playCoachScheduleSound('tap', scheduleMuted);
                                        setActiveScheduleLesson({
                                          id: lessonId,
                                          stepNumber: 3,
                                          title: gm.title,
                                          subtitle: `${gm.players} · ${gm.year}`,
                                          metaLabel: `${gm.opening}`,
                                          pgn: gm.pgn,
                                          playerSide: gm.id === 'byrne-fischer-1956' ? 'b' : 'w',
                                          coachTip: gm.whyStudy,
                                          coachPlan: `${gm.theme} — step through each move to see how tempo builds into a knockout blow.`,
                                          fullWorkspaceLabel: onStudyPgn ? 'Replay in Full Game Review' : undefined,
                                          onOpenFullWorkspace: onStudyPgn ? () => onStudyPgn(gm.pgn) : undefined,
                                        });
                                      }}
                                      className="w-full min-h-[44px] py-2.5 px-3 rounded-[14px] bg-[#FFC800] hover:bg-[#FFD324] border-b-[4px] border-b-[#C99A00] active:translate-y-[2px] text-[#3B2600] text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                                    >
                                      <span>Replay in Game Review →</span>
                                    </button>
                                  </motion.div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })()}
              </div>

              {/* Right Rail: 3D Clay Audio Debrief, Clay Ratings, Mistake Radar, Style Bot Card (col-span-4) */}
              <div className="xl:col-span-4 min-w-0 space-y-5">
                {/* Ongoing Lesson / 3D Clay Audio Debrief Studio */}
                <div className={`${CLAY_CARD_CLASS} overflow-hidden space-y-3`}>
                  <div className="p-4 border-b border-[#EFEBE0] dark:border-[#2E333B] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-2xs inline-flex items-center justify-center">
                        <img src="/icons/rail/progress.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </span>
                      <h3 className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white">
                        Ongoing Lesson
                      </h3>
                    </div>
                    <span className="text-[11px] font-label font-bold text-[#64748B] dark:text-[#98A4AF]">
                      Audio Session
                    </span>
                  </div>

                  <div className="px-4 space-y-3">
                    <div className="relative aspect-video rounded-[16px] overflow-hidden bg-[#1D2430] border border-[#E6DFD1] dark:border-[#343940] flex items-center justify-center">
                      <img
                        src={clayCoachDebriefImg}
                        alt="Coach Mark 3D Clay Study Desk"
                        className="w-full h-full object-cover"
                        draggable={false}
                      />
                      <div className="absolute inset-0 bg-[#101828]/28 flex items-center justify-center">
                        <button
                          type="button"
                          onClick={handleSpeakGuide}
                          className="w-13 h-13 rounded-full bg-white/95 hover:bg-white text-[#1E2E4A] flex items-center justify-center shadow-[0_6px_18px_rgba(16,24,40,0.35)] border-b-[3px] border-b-[#D2CBB9] cursor-pointer transition-transform hover:scale-105 active:translate-y-[1px]"
                          aria-label="Toggle Coach Mark Audio Guide"
                        >
                          {isSpeakingGuide ? (
                            <StopIcon className="w-5 h-5 fill-current text-[#D64545]" />
                          ) : (
                            <Volume2 className="w-5 h-5 text-[#2E9E44]" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-base font-display font-extrabold text-[#1E2E4A] dark:text-white">
                        Coach Mark Audio Debrief
                      </div>
                      <div className="text-xs font-medium text-[#526075] dark:text-[#98A4AF] mt-0.5 break-words">
                        Deep voice tactical analysis of your critical moments
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#EFEBE0] dark:border-[#2E333B] flex flex-wrap items-center justify-between gap-2 text-xs font-label font-bold text-[#64748B] dark:text-[#98A4AF] pb-3.5">
                      <span>Status</span>
                      <span className="inline-flex items-center gap-1.5 text-[#2E9E44] font-extrabold">
                        <span className="w-2 h-2 rounded-full bg-[#2E9E44] animate-pulse" />
                        {isSpeakingGuide ? 'Playing Audio' : 'Ready to Listen'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Grades / Performance Scores with Sidebar-Matched 3D Clay Icons */}
                <div className={`${CLAY_CARD_CLASS} p-4 sm:p-5 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEBE0] dark:border-[#2E333B] pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-2xs inline-flex items-center justify-center">
                        <img src="/icons/rail/fide.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </span>
                      <h3 className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white">
                        Grades &amp; Ratings
                      </h3>
                    </div>
                    <span className="text-[11px] font-label font-bold text-[#64748B] dark:text-[#98A4AF]">
                      Live Standing
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {/* Rapid */}
                    <div className="flex items-center justify-between gap-3 p-3 rounded-[16px] bg-[#F7F5EE] dark:bg-[#14171A] border border-[#EAE3D3] dark:border-[#2B3037]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`${CLAY_MEDALLION_CLASS} w-10 h-10 p-1`}>
                          <img src={clayClockRapidImg} alt="" className="w-full h-full object-contain" draggable={false} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                            Rapid Chess
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#98A4AF] truncate">
                            Peak {stats?.chess_rapid?.best?.rating ?? '—'}
                          </div>
                        </div>
                      </div>
                      <div className="min-w-[3.4rem] h-10 px-2.5 rounded-full border-2 border-[#2E9E44] bg-[#EEFAD9] dark:bg-[#2E9E44]/15 flex items-center justify-center font-mono tabular-nums font-black text-xs text-[#1F7530] dark:text-[#4ADE80] shrink-0">
                        {stats?.chess_rapid?.last?.rating ?? '—'}
                      </div>
                    </div>

                    {/* Blitz */}
                    <div className="flex items-center justify-between gap-3 p-3 rounded-[16px] bg-[#F7F5EE] dark:bg-[#14171A] border border-[#EAE3D3] dark:border-[#2B3037]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`${CLAY_MEDALLION_CLASS} w-10 h-10 p-1`}>
                          <img src="/icons/rail/rush.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                            Blitz Chess
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#98A4AF] truncate">
                            Peak {stats?.chess_blitz?.best?.rating ?? '—'}
                          </div>
                        </div>
                      </div>
                      <div className="min-w-[3.4rem] h-10 px-2.5 rounded-full border-2 border-[#1D5EC9] bg-[#E8F3FF] dark:bg-[#1D5EC9]/20 flex items-center justify-center font-mono tabular-nums font-black text-xs text-[#1D5EC9] dark:text-[#7AB3FF] shrink-0">
                        {stats?.chess_blitz?.last?.rating ?? '—'}
                      </div>
                    </div>

                    {/* Bullet */}
                    <div className="flex items-center justify-between gap-3 p-3 rounded-[16px] bg-[#F7F5EE] dark:bg-[#14171A] border border-[#EAE3D3] dark:border-[#2B3037]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`${CLAY_MEDALLION_CLASS} w-10 h-10 p-1`}>
                          <img src="/icons/rail/training.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                            Bullet Chess
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#98A4AF] truncate">
                            Peak {stats?.chess_bullet?.best?.rating ?? '—'}
                          </div>
                        </div>
                      </div>
                      <div className="min-w-[3.4rem] h-10 px-2.5 rounded-full border-2 border-[#D97706] bg-[#FFF6E5] dark:bg-[#D97706]/20 flex items-center justify-center font-mono tabular-nums font-black text-xs text-[#B45309] dark:text-[#FBBF24] shrink-0">
                        {stats?.chess_bullet?.last?.rating ?? '—'}
                      </div>
                    </div>

                    {/* Combat Win Rate */}
                    <div className="flex items-center justify-between gap-3 p-3 rounded-[16px] bg-[#F7F5EE] dark:bg-[#14171A] border border-[#EAE3D3] dark:border-[#2B3037]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`${CLAY_MEDALLION_CLASS} w-10 h-10 p-1`}>
                          <img src={clayTrophyShieldImg} alt="" className="w-full h-full object-contain" draggable={false} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                            Combat Win Rate
                          </div>
                          <div className="text-[11px] font-label text-[#64748B] dark:text-[#98A4AF] truncate tabular-nums">
                            {studyReport.gamesStudied} Game Accuracy
                          </div>
                        </div>
                      </div>
                      <div className="min-w-[3.4rem] h-10 px-2.5 rounded-full border-2 border-[#6D42E6] bg-[#F2ECFF] dark:bg-[#6D42E6]/20 flex items-center justify-center font-mono tabular-nums font-black text-xs text-[#5B2DD6] dark:text-[#C4B5FD] shrink-0">
                        {studyReport.winRate}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* Phase Breakdown Card */}
                <div className={`${CLAY_CARD_CLASS} p-4 sm:p-5 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEBE0] dark:border-[#2E333B] pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-2xs inline-flex items-center justify-center">
                        <img src="/icons/rail/tools.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </span>
                      <h3 className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white">
                        Phase Mistake Radar
                      </h3>
                    </div>
                    <span className="text-xs font-label font-extrabold text-[#D97706]">
                      {studyReport.mostMistakePhase} Focus
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {PHASES.map((ph) => {
                      const pStats = studyReport.phases[ph];
                      const pct = pStats?.mistakeSharePct ?? 0;
                      return (
                        <div key={ph} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="text-[#1E2E4A] dark:text-white">{ph}</span>
                            <span className="font-mono tabular-nums text-[#64748B] dark:text-[#98A4AF]">
                              {pStats?.mistakes ?? 0} slips ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#ECE7DA] dark:bg-[#14171A] overflow-hidden p-0.5">
                            <div
                              className={`h-full rounded-full ${
                                ph === studyReport.mostMistakePhase ? 'bg-[#E5A800]' : 'bg-[#2E9E44]'
                              }`}
                              style={{ width: `${Math.max(6, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Coach's Inbox Card */}
                <div className={`${CLAY_CARD_CLASS} p-4 sm:p-5 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEBE0] dark:border-[#2E333B] pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-white p-0.5 border border-[#E5DFD2] shadow-2xs inline-flex items-center justify-center">
                        <img src="/icons/rail/play-bots.webp" alt="" className="w-full h-full object-contain" draggable={false} />
                      </span>
                      <h3 className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white">
                        Coach&apos;s Inbox
                      </h3>
                    </div>
                    <span className="text-[11px] font-label font-extrabold text-[#2E9E44]">
                      Actionable Tip
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-[16px] bg-[#F7F5EE] dark:bg-[#14171A] border border-[#EAE3D3] dark:border-[#2B3037]">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white">
                        Challenge your Style Bot!
                      </div>
                      <p className="text-[11px] font-medium text-[#526075] dark:text-[#98A4AF] leading-relaxed break-words">
                        Practice against your personalized style bot or test your openings.
                      </p>
                    </div>
                    {onChallengePlayer && profile?.username && (
                      <button
                        type="button"
                        onClick={() => onChallengePlayer(profile.username)}
                        className="w-10 h-10 rounded-[12px] bg-[#1D5EC9] hover:bg-[#174DA8] border-b-[3px] border-b-[#10377B] text-white flex items-center justify-center shrink-0 active:translate-y-[1px] transition-transform cursor-pointer"
                        aria-label="Challenge Bot"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-[1.85fr_1fr] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          {subTab === 'overview' && (
            <>
              {/* 4 Clay Rating Sparkline Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {ratingCards.map((card) => {
                  const series = studyReport?.ratingSeries[card.key] ?? [];
                  const delta =
                    series.length >= 2 ? series[series.length - 1] - series[0] : null;

                  return (
                    <div
                      key={card.key}
                      className={`${CLAY_PANEL_CLASS} p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className={`${CLAY_MEDALLION_CLASS} w-10 h-10 p-1`}>
                          <img
                            src={card.clayIcon}
                            alt=""
                            className="w-full h-full object-contain rounded-[10px]"
                            draggable={false}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] sm:text-xs font-label font-extrabold uppercase tracking-wide text-[#526075] dark:text-[#98A4AF] truncate">
                            {card.label}
                          </div>
                          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 mt-0.5">
                            <span className="text-lg sm:text-xl font-display font-extrabold tabular-nums text-[#1E2E4A] dark:text-[#F8FAFC]">
                              {card.rating ?? '—'}
                            </span>
                            {delta !== null && delta !== 0 && (
                              <span
                                className={`text-[11px] font-mono font-bold tabular-nums ${
                                  delta > 0 ? 'text-[#2E9E44]' : 'text-[#D64545]'
                                }`}
                              >
                                {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-[14px] bg-white dark:bg-[#191C20] border border-[#E6DFD0] dark:border-[#2E333A] px-2 py-1.5 shadow-[inset_0_2px_4px_rgba(20,38,74,0.06)]">
                        <RatingSparkline values={series} strokeColor={card.strokeColor} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Daily Games (if any) */}
              {dailyGames.length > 0 && (
                <div className={`${CLAY_PANEL_CLASS} p-4 sm:p-5 space-y-3.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`${CLAY_MEDALLION_CLASS} w-9 h-9 p-1`}>
                        <img
                          src="/icons/rail/openings.webp"
                          alt=""
                          className="w-full h-full object-contain"
                          draggable={false}
                        />
                      </div>
                      <h2 className="text-base font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                        Daily Games ({dailyGames.length})
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {dailyGames.slice(0, 4).map((dg) => {
                      const targetLower = (profile?.username || inputUser).toLowerCase();
                      const whiteName = extractOpponentUsername(dg.white);
                      const blackName = extractOpponentUsername(dg.black);
                      const isWhite = whiteName.toLowerCase() === targetLower;
                      const oppName = isWhite ? blackName : whiteName;

                      return (
                        <a
                          key={dg.url}
                          href={dg.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group rounded-[18px] overflow-hidden border border-[#E5DEC9] dark:border-[#343941] border-b-[4px] border-b-[#D4CCB8] dark:border-b-[#121518] bg-white dark:bg-[#191C20] hover:-translate-y-0.5 transition-transform shadow-xs"
                        >
                          <div className="pointer-events-none">
                            <ChessBoard
                              fen={dg.fen}
                              flipped={!isWhite}
                              theme={boardTheme}
                              interactive={false}
                            />
                          </div>
                          <div className="px-2.5 py-2 flex items-center justify-between gap-2 bg-[#1E2E4A] text-white">
                            <div className="min-w-0">
                              <div className="text-xs font-display font-bold truncate group-hover:text-[#93C5FD]">
                                {oppName}
                              </div>
                              <div className="text-[10px] font-medium text-[#CBD5E1]">
                                {formatMoveBy(dg.move_by)}
                              </div>
                            </div>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Clay Coach Mark Study Banner */}
              {(studyingProfile || studyReport) && (
                <div className={`${CLAY_PANEL_CLASS} p-4 sm:p-5`}>
                  {studyingProfile ? (
                    <div className="flex items-center gap-3.5">
                      <img
                        src={COACH_MARK_AVATAR}
                        alt="Coach Mark"
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-[16px] object-cover border-2 border-white dark:border-[#363B43] shadow-sm shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                            Coach Mark is studying {profile?.username || inputUser}’s games
                          </span>
                          <span className="text-xs font-mono font-bold text-[#1D5EC9] shrink-0">
                            {studyProgress.pct}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#EFECE4] dark:bg-[#191C20] overflow-hidden">
                          <div
                            className="h-full bg-[#1D5EC9] rounded-full transition-all duration-200"
                            style={{ width: `${studyProgress.pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    studyReport && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <img
                            src={clayCoachDebriefImg}
                            alt="Coach Mark Studio"
                            className="w-16 h-12 sm:w-20 sm:h-14 rounded-[14px] object-cover border-2 border-white dark:border-[#3A4048] shadow-xs shrink-0"
                          />
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] leading-snug">
                              Coach Mark · {studyReport.gamesStudied}-Game Study Ready
                            </h3>
                            <p className="text-xs sm:text-sm font-medium text-[#475569] dark:text-[#B4B9C0] leading-relaxed">
                              Top lines: <strong className="text-[#1E2E4A] dark:text-white">{studyReport.mostPlayedWhite[0]?.name || '1. e4'}</strong> (W) &amp;{' '}
                              <strong className="text-[#1E2E4A] dark:text-white">{studyReport.mostPlayedBlack[0]?.name || 'Standard'}</strong> (B). Focus area:{' '}
                              <strong className="text-[#C2410C] dark:text-[#FDBA74]">{studyReport.mostMistakePhase}</strong>.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={handleSpeakGuide}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[14px] bg-white dark:bg-[#2E3339] hover:bg-[#F3EFE4] dark:hover:bg-[#383E46] border border-[#E6DFD0] dark:border-[#424852] border-b-[3px] border-b-[#D5CEC0] dark:border-b-[#17191C] text-xs font-display font-extrabold text-[#1E2E4A] dark:text-[#F1F5F9] cursor-pointer whitespace-nowrap active:translate-y-[1px] transition-transform"
                          >
                            {isSpeakingGuide ? <StopIcon className="w-3.5 h-3.5 fill-current shrink-0" /> : <Volume2 className="w-3.5 h-3.5 text-[#1D5EC9] shrink-0" />}
                            <span>{isSpeakingGuide ? 'Stop' : 'Hear Mark'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubTab('stats')}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[14px] bg-[#1D5EC9] hover:bg-[#174DA8] border-b-[3px] border-b-[#10377B] active:translate-y-[1px] text-white text-xs font-display font-extrabold cursor-pointer whitespace-nowrap transition-transform"
                          >
                            <span>Full Guide</span>
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Game History — Stacked Clay Cards on Phone, Table on Desktop */}
              <div className={`${CLAY_PANEL_CLASS} overflow-hidden`}>
                <div className="flex items-center justify-between px-4 sm:px-5 py-4 border-b border-[#EAE3D3] dark:border-[#31363D] bg-white/60 dark:bg-[#1C1F24]">
                  <div className="flex items-center gap-2.5">
                    <div className={`${CLAY_MEDALLION_CLASS} w-9 h-9 p-1`}>
                      <img
                        src="/icons/rail/review.webp"
                        alt=""
                        className="w-full h-full object-contain"
                        draggable={false}
                      />
                    </div>
                    <h2 className="text-base sm:text-lg font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] tracking-tight">
                      Game History{' '}
                      <span className="text-xs font-medium text-[#64748B] dark:text-[#8E949C] tabular-nums">
                        ({games.length})
                      </span>
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab('games')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[12px] bg-white dark:bg-[#2A2F36] border border-[#E6DFD0] dark:border-[#3C424B] text-xs font-display font-extrabold text-[#1D5EC9] dark:text-[#7AB3FF] hover:bg-[#F3EFE4] dark:hover:bg-[#323841] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <span>All Games</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {loadingGames ? (
                  <div className="p-8 text-center text-sm font-medium text-[#64748B] dark:text-[#98A4AF]">
                    Loading recent games...
                  </div>
                ) : games.length === 0 ? (
                  <div className="p-8 text-center text-sm font-medium text-[#64748B] dark:text-[#98A4AF]">
                    No recent standard chess games found.
                  </div>
                ) : (
                  <>
                    <div className="sm:hidden p-3.5 space-y-2.5">
                      {renderMobileGameCards(games.slice(0, 10))}
                    </div>
                    <div className="hidden sm:block overflow-x-auto bg-white dark:bg-[#1E2227]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#EFECE4] dark:border-[#31363D] bg-[#F7F5EE] dark:bg-[#181B1F] text-[11px] font-label font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#98A4AF]">
                            <th className="py-2.5 pl-4 pr-2" aria-label="Time Control" />
                            <th className="py-2.5 pr-3">Players</th>
                            <th className="py-2.5 px-2 text-center">Result</th>
                            <th className="py-2.5 px-2 text-center">Review</th>
                            <th className="py-2.5 px-2 text-center hidden sm:table-cell">Moves</th>
                            <th className="py-2.5 pl-2 pr-4 text-right hidden md:table-cell">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2EFE7] dark:divide-[#2D3239]">
                          {renderGameRows(games.slice(0, 12))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {subTab === 'games' && (
            <div className={`${CLAY_PANEL_CLASS} overflow-hidden`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#EAE3D3] dark:border-[#31363D] bg-white/60 dark:bg-[#1C1F24]">
                <div className="flex items-center gap-2.5">
                  <div className={`${CLAY_MEDALLION_CLASS} w-9 h-9 p-1`}>
                    <img
                      src="/icons/rail/review.webp"
                      alt=""
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-[#EAE4D6] dark:bg-[#14171A] rounded-[14px] overflow-x-auto no-scrollbar">
                    {(['all', 'rapid', 'blitz', 'bullet', 'daily'] as const).map((tc) => (
                      <button
                        key={tc}
                        type="button"
                        onClick={() => setTimeFilter(tc)}
                        className={`min-h-[34px] px-3 py-1 text-xs font-display font-extrabold rounded-[10px] capitalize transition-all whitespace-nowrap cursor-pointer ${
                          timeFilter === tc
                            ? 'bg-white dark:bg-[#2B3037] text-[#1E2E4A] dark:text-white shadow-xs border-b-2 border-b-[#D5CEC0] dark:border-b-[#121417]'
                            : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#1E2E4A] dark:hover:text-white'
                        }`}
                      >
                        {tc}
                      </button>
                    ))}
                  </div>
                </div>

                {archives.length > 0 && (
                  <ScrollableDropdown
                    options={archives.slice(0, 24).map((url) => ({
                      value: url,
                      label: formatArchiveLabel(url),
                    }))}
                    value={selectedArchive}
                    onChange={(val) => handleSelectArchive(val)}
                    ariaLabel="Select Archive Month"
                    variant="compact"
                    className="w-full sm:w-[165px]"
                  />
                )}
              </div>

              {loadingGames ? (
                <div className="p-8 text-center text-sm font-medium text-[#64748B] dark:text-[#98A4AF]">
                  Loading games...
                </div>
              ) : filteredGames.length === 0 ? (
                <div className="p-8 text-center text-sm font-medium text-[#64748B] dark:text-[#98A4AF]">
                  No standard chess games found for this filter in the selected month.
                </div>
              ) : (
                <>
                  <div className="sm:hidden p-3.5 space-y-2.5 max-h-[640px] overflow-y-auto">
                    {renderMobileGameCards(filteredGames.slice(0, 40))}
                  </div>
                  <div className="hidden sm:block overflow-x-auto max-h-[640px] overflow-y-auto bg-white dark:bg-[#1E2227]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#EFECE4] dark:border-[#31363D] bg-[#F7F5EE] dark:bg-[#181B1F] text-[11px] font-label font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#98A4AF]">
                          <th className="py-2.5 pl-4 pr-2" aria-label="Time Control" />
                          <th className="py-2.5 pr-3">Players</th>
                          <th className="py-2.5 px-2 text-center">Result</th>
                          <th className="py-2.5 px-2 text-center">Review</th>
                          <th className="py-2.5 px-2 text-center hidden sm:table-cell">Moves</th>
                          <th className="py-2.5 pl-2 pr-4 text-right hidden md:table-cell">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2EFE7] dark:divide-[#2D3239]">
                        {renderGameRows(filteredGames.slice(0, 50))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {subTab === 'clubs' && (
            <div className={`${CLAY_PANEL_CLASS} p-5 space-y-4`}>
              <div className="flex items-center justify-between border-b border-[#EAE3D3] dark:border-[#31363D] pb-3.5">
                <div className="flex items-center gap-3">
                  <div className={`${CLAY_MEDALLION_CLASS} w-10 h-10 p-1`}>
                    <img
                      src="/icons/rail/community.webp"
                      alt=""
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-display font-extrabold text-[#1E2E4A] dark:text-white">
                      Clubs ({clubs.length})
                    </h2>
                    <p className="text-xs font-medium text-[#64748B] dark:text-[#98A4AF]">
                      Communities &amp; chess squads joined by {profile?.username || inputUser}
                    </p>
                  </div>
                </div>
              </div>

              {clubs.length === 0 ? (
                <p className="text-sm font-medium text-[#64748B] dark:text-[#98A4AF]">
                  This player has not joined any public clubs yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {clubs.map((club) => (
                    <a
                      key={club.url}
                      href={club.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${CLAY_CARD_CLASS} flex items-center gap-3 p-3.5 hover:-translate-y-0.5 transition-transform`}
                    >
                      {club.icon ? (
                        <img
                          src={club.icon}
                          alt={club.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-[13px] object-cover shrink-0 bg-white border border-[#E6DFD0]"
                        />
                      ) : (
                        <div className={`${CLAY_MEDALLION_CLASS} w-11 h-11 p-1.5`}>
                          <img
                            src="/icons/rail/fide.webp"
                            alt=""
                            className="w-full h-full object-contain"
                            draggable={false}
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                          {club.name}
                        </div>
                        {club.joined && (
                          <div className="text-[11px] font-medium text-[#64748B] dark:text-[#98A4AF]">
                            Joined {formatShortDate(club.joined)}
                          </div>
                        )}
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clay Right Sidebar Rail */}
        <aside className="space-y-5 min-w-0">
          {/* Player Status Card */}
          {profile && (
            <div className={`${CLAY_PANEL_CLASS} divide-y divide-[#EAE3D3] dark:divide-[#31363D]`}>
              <div className="p-4 flex items-center gap-3.5">
                <div className={`${CLAY_MEDALLION_CLASS} w-11 h-11 p-1.5`}>
                  <img
                    src="/icons/rail/fide.webp"
                    alt=""
                    className="w-full h-full object-contain"
                    draggable={false}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                    {profile.title
                      ? `Titled Player (${profile.title})`
                      : sourcePlatform === 'lichess'
                        ? 'Lichess Player'
                        : 'Chess.com Player'}
                  </div>
                  <div className="text-xs font-medium text-[#64748B] dark:text-[#8E949C]">
                    {stats?.tactics?.highest?.rating
                      ? `Peak Puzzle Rating ${stats.tactics.highest.rating}`
                      : 'Active Standard Competitor'}
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-center gap-3.5">
                <div className={`${CLAY_MEDALLION_CLASS} w-11 h-11 p-1.5`}>
                  <img
                    src="/icons/rail/home.webp"
                    alt=""
                    className="w-full h-full object-contain"
                    draggable={false}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                    {profile.status === 'premium' ? 'Diamond Member' : 'Member Account'}
                  </div>
                  <div className="text-xs font-medium text-[#64748B] dark:text-[#8E949C]">
                    Since {formatShortDate(profile.joined)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 100-Game Summary Trophy Card */}
          <div className={`${CLAY_PANEL_CLASS} overflow-hidden`}>
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={`${CLAY_MEDALLION_CLASS} w-9 h-9 p-1`}>
                    <img
                      src={clayTrophyShieldImg}
                      alt=""
                      className="w-full h-full object-contain rounded-[9px]"
                      draggable={false}
                    />
                  </div>
                  <h3 className="text-base font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                    100-Game Summary
                  </h3>
                </div>
              </div>

              {studyReport ? (
                <div className="grid grid-cols-3 items-center text-center gap-2 rounded-[18px] bg-white dark:bg-[#191C20] border border-[#E6DFD0] dark:border-[#31363D] p-3 shadow-xs">
                  <div>
                    <div className="text-[11px] font-label font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#8E949C]">
                      Win Rate
                    </div>
                    <div className="text-xl font-display font-extrabold tabular-nums text-[#1E2E4A] dark:text-white mt-0.5">
                      {studyReport.winRate}%
                    </div>
                  </div>
                  <div className="flex justify-center">
                    <div className={`${CLAY_MEDALLION_CLASS} w-12 h-12 p-1`}>
                      <img
                        src={clayTrophyShieldImg}
                        alt="Trophy Crest"
                        className="w-full h-full object-contain rounded-[10px]"
                        draggable={false}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-label font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#8E949C]">
                      Mistakes
                    </div>
                    <div className="text-xs sm:text-sm font-display font-extrabold text-[#C2410C] dark:text-[#FDBA74] mt-1 truncate">
                      {studyReport.mostMistakePhase}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#8E949C] rounded-[18px] bg-white dark:bg-[#191C20] border border-[#E6DFD0] dark:border-[#31363D]">
                  {studyingProfile ? 'Studying last 100 games...' : 'Summary ready after study'}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSubTab('stats')}
              className="w-full min-h-[44px] py-2.5 px-4 border-t border-[#EAE3D3] dark:border-[#31363D] bg-white/60 dark:bg-[#1C1F24] hover:bg-white dark:hover:bg-[#2A2F36] flex items-center justify-center gap-1 text-xs font-display font-extrabold text-[#1D5EC9] dark:text-[#7AB3FF] cursor-pointer transition-colors"
            >
              <span>See Improvement Breakdown</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Clubs Preview Card */}
          <div className={`${CLAY_PANEL_CLASS} overflow-hidden`}>
            <button
              type="button"
              onClick={() => setSubTab('clubs')}
              className="w-full px-4 sm:px-5 py-3.5 border-b border-[#EAE3D3] dark:border-[#31363D] bg-white/60 dark:bg-[#1C1F24] flex items-center justify-between hover:bg-white dark:hover:bg-[#2A2F36] cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2.5 text-base font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC]">
                <span className={`${CLAY_MEDALLION_CLASS} w-8 h-8 p-1`}>
                  <img
                    src="/icons/rail/community.webp"
                    alt=""
                    className="w-full h-full object-contain"
                    draggable={false}
                  />
                </span>
                <span>
                  Clubs{' '}
                  <span className="text-xs font-medium text-[#64748B] dark:text-[#8E949C] tabular-nums">
                    ({clubs.length})
                  </span>
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#64748B]" />
            </button>

            <div className="p-3 sm:p-4 space-y-2">
              {clubs.length === 0 ? (
                <p className="text-xs font-medium text-[#64748B] dark:text-[#8E949C] px-1 py-2">
                  No public clubs listed.
                </p>
              ) : (
                clubs.slice(0, 3).map((club) => (
                  <a
                    key={club.url}
                    href={club.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-2.5 rounded-[14px] bg-white dark:bg-[#191C20] border border-[#E6DFD0] dark:border-[#31363D] hover:border-[#1D5EC9] transition-colors"
                  >
                    {club.icon ? (
                      <img
                        src={club.icon}
                        alt={club.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white border border-[#E6DFD0]"
                      />
                    ) : (
                      <div className={`${CLAY_MEDALLION_CLASS} w-9 h-9 p-1`}>
                        <img
                          src="/icons/rail/fide.webp"
                          alt=""
                          className="w-full h-full object-contain"
                          draggable={false}
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                        {club.name}
                      </div>
                      {club.joined && (
                        <div className="text-[11px] font-medium text-[#64748B] dark:text-[#8E949C]">
                          Joined {formatShortDate(club.joined)}
                        </div>
                      )}
                    </div>
                  </a>
                ))
              )}
            </div>
          </div>

          {/* Live Top 10 Card */}
          <div className={`${CLAY_PANEL_CLASS} overflow-hidden`}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#EAE3D3] dark:border-[#31363D] bg-white/60 dark:bg-[#1C1F24] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`${CLAY_MEDALLION_CLASS} w-8 h-8 p-1`}>
                  <img
                    src="/icons/rail/fide.webp"
                    alt=""
                    className="w-full h-full object-contain"
                    draggable={false}
                  />
                </div>
                <h3 className="text-sm sm:text-base font-display font-extrabold text-[#1E2E4A] dark:text-[#F8FAFC] truncate">
                  Live Top 10
                </h3>
              </div>

              <div className="flex items-center gap-0.5 p-1 bg-[#EAE4D6] dark:bg-[#14171A] rounded-[11px] shrink-0">
                {[
                  { id: 'live_blitz', label: 'Blitz' },
                  { id: 'live_rapid', label: 'Rapid' },
                  { id: 'live_bullet', label: 'Bullet' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setBoardCategory(cat.id as typeof boardCategory)}
                    className={`px-2 py-1 text-[11px] font-display font-extrabold rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                      boardCategory === cat.id
                        ? 'bg-white dark:bg-[#2F343A] text-[#1E2E4A] dark:text-white shadow-xs'
                        : 'text-[#64748B] dark:text-[#98A4AF]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#F0ECE1] dark:divide-[#2D3239] bg-white dark:bg-[#1E2227]">
              {leaderboardList.length === 0 ? (
                <div className="p-5 text-center text-xs font-medium text-[#64748B] dark:text-[#8E949C]">
                  Loading leaderboards...
                </div>
              ) : (
                leaderboardList.map((entry) => (
                  <button
                    key={entry.player_id}
                    type="button"
                    onClick={() => loadPlayer(entry.username, false, false, 'chesscom')}
                    className="w-full min-h-[42px] flex items-center justify-between gap-2 px-4 sm:px-5 py-2 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#252A30] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 text-xs font-mono font-bold tabular-nums text-[#64748B] shrink-0">
                        #{entry.rank}
                      </span>
                      {entry.title && (
                        <span className="text-[11px] font-mono font-black text-[#B33430] shrink-0">
                          {entry.title}
                        </span>
                      )}
                      <span className="text-xs font-display font-extrabold text-[#1E2E4A] dark:text-white truncate">
                        {entry.username}
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold tabular-nums text-[#1D5EC9] dark:text-[#7AB3FF] shrink-0">
                      {entry.score}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
      )}

      <CoachScheduleInteractiveModal
        lesson={activeScheduleLesson}
        isCompleted={activeScheduleLesson ? completedLessons.includes(activeScheduleLesson.id) : false}
        isMuted={scheduleMuted}
        boardTheme={boardTheme}
        onToggleMute={() => setScheduleMuted((m) => !m)}
        onCompleteLesson={handleCompleteScheduleLesson}
        onClose={() => setActiveScheduleLesson(null)}
      />

      {profile && is2026RecapAvailable() && (
        <YearRecap2026StoryModal
          open={yearRecapOpen}
          profile={profile}
          stats={stats}
          archives={archives}
          games={games}
          studyReport={studyReport}
          onClose={() => setYearRecapOpen(false)}
          onReviewGame={(game) => {
            setYearRecapOpen(false);
            onReviewChessComGame(game);
          }}
        />
      )}
    </div>
  );
};
