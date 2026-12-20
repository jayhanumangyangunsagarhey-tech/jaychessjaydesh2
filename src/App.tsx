import VoiceToggle from './components/VoiceToggle';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cancelScheduledBoardCenter, scheduleCenterActiveBoard } from './lib/centerActiveBoard';
import { motion } from 'motion/react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeftRight,
  Award,
  BarChart2,
  Bot,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  FileUp,
  Flame,
  Gem,
  Home,
  Library,
  Lightbulb,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Puzzle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  User,
  UserCheck,
  UserSearch,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { subscribeToFirebaseAuth } from './lib/firebase';
import {
  fetchCurrentSessionUser,
  recordSiteVisit,
  syncServerPuzzleStats,
} from './services/authClient';
import {
  fetchChessComArchiveGames,
  fetchChessComArchives,
} from './services/chessComApi';
import { fetchLichessUserGames } from './services/lichessApi';
import {
  AppUserProfile,
  ensureGoogleUserProfile,
  loadUserProfile,
} from './services/userProfileService';
import {
  AnalyzedMove,
  BoardThemeId,
  EngineEvaluation,
  GameMetadata,
  GameReviewSummary,
  TrainToolId,
  WorkspaceTab,
} from './types/chess';
import {
  GRANDMASTER_GROUPS,
  SAMPLE_GAMES,
  SHOWCASE_SCRIPTS,
  buildPreloadedShowcaseData,
} from './data/sampleGames';
import {
  analyzeGameWithEngine,
  StudyProgressInfo,
  uciLineToSan,
  uciMoveToSan,
} from './engine/moveClassifier';
import { stockfishEngine } from './engine/stockfishService';
import { playChessSound } from './utils/sound';
import { stopMarkVoice } from './utils/coachMarkVoice';
import { useBoardPreferences } from './context/BoardPreferencesContext';
import { MascotMood, SpeechBubbleCoach } from './components/BirdMascot';
import { BOARD_THEMES, BoardArrow, ChessBoard } from './components/ChessBoard';
import { EvalBar } from './components/EvalBar';
import { PlayerBanner } from './components/PlayerBanner';
import { ReviewPanel } from './components/ReviewPanel';
import { DailyPuzzleMode } from './components/DailyPuzzleMode';
import { CustomNavIcon, CustomUtilityIcon } from './components/ChessNavIcons';
import { HomeAnalyzeView } from './components/HomeAnalyzeView';
import { AuthActionButtons } from './components/AuthActionButtons';
import { WhiteKnightLogo } from './components/LoveChessLogo';
import { PlayerAvatar } from './components/PlayerAvatar';
import { ScrollableDropdown } from './components/ScrollableDropdown';
import { SpineModulePlayer } from './components/SpineModulePlayer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { IOSClayInstallBanner } from './components/ClayIOSInstallPrompt';
import { LoveChessAiChatbot, QueuedLoveChessPrompt } from './components/LoveChessAiChatbot';
import { MobileMoreDrawer } from './components/MobileMoreDrawer';
import type { TrainingSubPage } from './components/MobileTrainingHub';

const BoardSettingsModal = React.lazy(() =>
  import('./components/BoardSettingsModal').then((m) => ({ default: m.BoardSettingsModal }))
);
const TrainToolsView = React.lazy(() =>
  import('./components/TrainToolsView').then((m) => ({ default: m.TrainToolsView }))
);
const BookShelvesView = React.lazy(() =>
  import('./components/BookShelvesView').then((m) => ({ default: m.BookShelvesView }))
);
const ChessNewsPage = React.lazy(() =>
  import('./components/ChessNewsView').then((m) => ({ default: m.ChessNewsPage }))
);
const ChessComHub = React.lazy(() =>
  import('./components/ChessComHub').then((m) => ({ default: m.ChessComHub }))
);
const ChessPersonalityView = React.lazy(() =>
  import('./components/ChessPersonalityView').then((m) => ({ default: m.ChessPersonalityView }))
);
const FideProfileView = React.lazy(() =>
  import('./components/FideProfileView').then((m) => ({ default: m.FideProfileView }))
);
const EloCalculatorModal = React.lazy(() =>
  import('./components/EloCalculatorModal').then((m) => ({ default: m.EloCalculatorModal }))
);
const ImportModal = React.lazy(() =>
  import('./components/ImportModal').then((m) => ({ default: m.ImportModal }))
);
const AccountModal = React.lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);
const AuthPage = React.lazy(() =>
  import('./components/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const AdminDashboard = React.lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const PlayEngineMode = React.lazy(() =>
  import('./components/PlayEngineMode').then((m) => ({ default: m.PlayEngineMode }))
);
const PlayFriendView = React.lazy(() =>
  import('./components/PlayFriendView').then((m) => ({ default: m.PlayFriendView }))
);
const ProgressTrainingView = React.lazy(() =>
  import('./components/ProgressTrainingView').then((m) => ({ default: m.ProgressTrainingView }))
);
const MobileTrainingHub = React.lazy(() =>
  import('./components/MobileTrainingHub').then((m) => ({ default: m.MobileTrainingHub }))
);
const CommunityChatView = React.lazy(() =>
  import('./components/CommunityChatView').then((m) => ({ default: m.CommunityChatView }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="w-full min-h-[240px] flex items-center justify-center">
    <div
      aria-label="Loading view"
      className="w-6 h-6 rounded-full border-2 border-[#E2E8F0] dark:border-[#33363B] border-t-[#059669] animate-spin"
    />
  </div>
);
import {
  AVATAR_UPDATED_EVENT,
  compressAvatarImage,
  formatAvatarSizeKb,
  loadCustomAvatar,
  saveCustomAvatar,
} from './utils/avatarUpload';

const STORAGE_USERNAME_KEY = 'gm_review_chesscom_user';
const STORAGE_DARK_KEY = 'love_chess_dark_mode_v2';
const STORAGE_SOLVED_KEY = 'love_chess_puzzles_solved';
const STORAGE_STREAK_KEY = 'love_chess_puzzle_streak';
const STORAGE_SOLVED_IDS_KEY = 'love_chess_solved_puzzle_ids_v1';
const STORAGE_VISITOR_ID_KEY = 'love_chess_visitor_id_v1';
const STORAGE_XP_GEMS_KEY = 'love_chess_xp_gems_v1';
const STORAGE_LESSON_STREAK_KEY = 'love_chess_lesson_streak_v1';

function readStoredSolvedIds(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_SOLVED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n) => typeof n === 'number' && Number.isInteger(n) && n > 0);
  } catch {
    return [];
  }
}

function writeStoredSolvedIds(ids: number[]): void {
  try {
    localStorage.setItem(STORAGE_SOLVED_IDS_KEY, JSON.stringify(ids.slice(-2000)));
  } catch {
    // Ignore quota errors
  }
}

function computeCapturedPieces(fen: string): { whiteCaptured: string[]; blackCaptured: string[] } {
  const startCounts: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
  const currentW: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const currentB: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };

  try {
    const c = new Chess(fen);
    const board = c.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = board[r][f];
        if (!sq || sq.type === 'k') continue;
        if (sq.color === 'w') currentW[sq.type]++;
        else currentB[sq.type]++;
      }
    }
  } catch {
    return { whiteCaptured: [], blackCaptured: [] };
  }

  const order = ['q', 'r', 'b', 'n', 'p'];
  const whiteCaptured: string[] = [];
  const blackCaptured: string[] = [];

  for (const piece of order) {
    const missingB = Math.max(0, startCounts[piece] - currentB[piece]);
    for (let i = 0; i < missingB; i++) whiteCaptured.push(piece);
    const missingW = Math.max(0, startCounts[piece] - currentW[piece]);
    for (let i = 0; i < missingW; i++) blackCaptured.push(piece);
  }

  return { whiteCaptured, blackCaptured };
}

const TAB_PATHS: Record<WorkspaceTab, string> = {
  home: '/',
  training: '/training/openings',
  review: '/review',
  puzzles: '/puzzles',
  rush: '/rush',
  openings: '/openings',
  books: '/books',
  news: '/news',
  profile: '/profile',
  progress: '/progress-and-roadmaps',
  community: '/community',
  'play-bots': '/play-bots',
  'play-friend': '/play-friend',
  clonebot: '/your-clonebot',
  personality: '/gm-personality',
  fide: '/fide-profile',
  tools: '/tools',
  train: '/tools',
  admin: '/admin',
};

function parseRouteFromPathname(
  pathname: string,
  search = ''
): {
  tab: WorkspaceTab;
  trainingSub: TrainingSubPage;
  roadmapStep: number | null;
  friendGameId: string | null;
} {
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const qFriend = (params.get('friendGame') || '').trim().toLowerCase();
      if (/^[a-z0-9_-]{4,32}$/.test(qFriend)) {
        return {
          tab: 'play-friend',
          trainingSub: 'openings',
          roadmapStep: null,
          friendGameId: qFriend,
        };
      }
    } catch {
      // ignore invalid query
    }
  }
  const clean = pathname.replace(/\/+$/, '') || '/';
  const friendMatch = /^\/play-friend\/([a-z0-9_-]{4,32})$/i.exec(clean);
  if (friendMatch) {
    return {
      tab: 'play-friend',
      trainingSub: 'openings',
      roadmapStep: null,
      friendGameId: friendMatch[1].toLowerCase(),
    };
  }
  if (clean === '/play-friend') {
    return { tab: 'play-friend', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  }
  if (clean === '/training/roadmap') return { tab: 'progress', trainingSub: 'roadmap', roadmapStep: null, friendGameId: null };
  if (clean === '/training/games') return { tab: 'training', trainingSub: 'games', roadmapStep: null, friendGameId: null };
  if (clean === '/training' || clean === '/training/openings') {
    return { tab: 'training', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  }
  const stepMatch = /^\/(?:progress|progress-and-roadmaps)\/step-(\d+)$/.exec(clean);
  if (stepMatch) {
    return { tab: 'progress', trainingSub: 'roadmap', roadmapStep: Number(stepMatch[1]), friendGameId: null };
  }
  if (clean === '/review') return { tab: 'review', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/puzzles' || clean === '/puzzle-vault') return { tab: 'puzzles', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/rush') return { tab: 'rush', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/openings') return { tab: 'openings', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/books') return { tab: 'books', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/news') return { tab: 'news', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/profile') return { tab: 'profile', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/progress' || clean === '/progress-and-roadmaps') {
    return { tab: 'progress', trainingSub: 'roadmap', roadmapStep: null, friendGameId: null };
  }
  if (clean === '/community' || clean === '/chat') {
    return { tab: 'community', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  }
  if (clean === '/play-bots') return { tab: 'play-bots', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/your-clonebot' || clean === '/clonebot') return { tab: 'clonebot', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/gm-personality') return { tab: 'personality', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/fide-profile') return { tab: 'fide', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  if (clean === '/tools' || clean === '/train') return { tab: 'tools', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
  return { tab: 'home', trainingSub: 'openings', roadmapStep: null, friendGameId: null };
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  shortLabel: string;
  group: number;
  groupLabel: string;
}> = [
  { id: 'home', label: 'Home / Analyze', shortLabel: 'Home', group: 0, groupLabel: 'Core' },
  { id: 'training', label: 'Training Hub', shortLabel: 'Training', group: 0, groupLabel: 'Core' },
  { id: 'progress', label: 'Progress & Roadmap', shortLabel: 'Roadmap', group: 0, groupLabel: 'Core' },
  { id: 'review', label: 'Game Review', shortLabel: 'Review', group: 1, groupLabel: 'Analyze' },
  { id: 'profile', label: 'Study Profile', shortLabel: 'Profile', group: 1, groupLabel: 'Analyze' },
  { id: 'puzzles', label: 'Puzzle Vault', shortLabel: 'Puzzles', group: 2, groupLabel: 'Tactics' },
  { id: 'rush', label: 'Blunder Rush', shortLabel: 'Rush', group: 2, groupLabel: 'Tactics' },
  { id: 'openings', label: 'Study Opening', shortLabel: 'Openings', group: 3, groupLabel: 'Study' },
  { id: 'books', label: 'Chess Books', shortLabel: 'Books', group: 3, groupLabel: 'Study' },
  { id: 'news', label: 'Chess News', shortLabel: 'News', group: 3, groupLabel: 'Study' },
  { id: 'play-bots', label: 'Play Bots', shortLabel: 'Play Bots', group: 4, groupLabel: 'Play & Bots' },
  { id: 'play-friend', label: 'Play with a Friend', shortLabel: 'Friend', group: 4, groupLabel: 'Play & Bots' },
  { id: 'clonebot', label: 'YourClonebot', shortLabel: 'Clonebot', group: 4, groupLabel: 'Play & Bots' },
  { id: 'personality', label: 'GM Personality', shortLabel: 'GM Style', group: 4, groupLabel: 'Play & Bots' },
  { id: 'fide', label: 'FIDE Profile Chess', shortLabel: 'FIDE', group: 4, groupLabel: 'Play & Bots' },
  { id: 'community', label: 'Community Chat', shortLabel: 'Chat', group: 5, groupLabel: 'Community' },
  { id: 'tools', label: 'More Tools', shortLabel: 'Tools', group: 5, groupLabel: 'Community' },
];

export default function App() {
  const showcaseSeed = useMemo(() => buildPreloadedShowcaseData(), []);
  const initialRoute = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseRouteFromPathname(window.location.pathname, window.location.search)
        : { tab: 'home' as WorkspaceTab, trainingSub: 'openings' as TrainingSubPage, roadmapStep: null, friendGameId: null },
    []
  );
  const [hasEntered, setHasEntered] = useState<boolean>(
    () => initialRoute.tab === 'play-friend' || initialRoute.tab === 'community'
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialRoute.tab);
  const [trainingSubPage, setTrainingSubPage] = useState<TrainingSubPage>(initialRoute.trainingSub);
  const [activeRoadmapStep, setActiveRoadmapStep] = useState<number | null>(initialRoute.roadmapStep);
  const [activeFriendGameId, setActiveFriendGameId] = useState<string | null>(initialRoute.friendGameId);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickPlatform, setQuickPlatform] = useState<'chesscom' | 'lichess'>('chesscom');
  const [quickHandle, setQuickHandle] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [trainTool, setTrainTool] = useState<TrainToolId>('fen');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const {
    boardTheme,
    setBoardTheme,
    soundMuted: muted,
    toggleMuted,
  } = useBoardPreferences();
  const [boardSettingsOpen, setBoardSettingsOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [connectedUsername, setConnectedUsername] = useState(
    () => localStorage.getItem(STORAGE_USERNAME_KEY) || ''
  );
  const [importOpen, setImportOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [continueAuthPromptOpen, setContinueAuthPromptOpen] = useState(false);
  const [authPageMode, setAuthPageMode] = useState<'login' | 'signup' | null>(null);
  const [userProfile, setUserProfile] = useState<AppUserProfile | null>(null);
  const avatarUserKey = userProfile?.uid || userProfile?.email || 'default';
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(() =>
    loadCustomAvatar('default')
  );
  const [sidebarAvatarBusy, setSidebarAvatarBusy] = useState(false);
  const [sidebarAvatarFeedback, setSidebarAvatarFeedback] = useState<{
    kind: 'saved' | 'error';
    text: string;
  } | null>(null);
  const sidebarAvatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCustomAvatarUrl(loadCustomAvatar(avatarUserKey));
  }, [avatarUserKey]);

  useEffect(() => {
    const onAvatarUpdated = (evt: Event) => {
      const detail = (
        evt as CustomEvent<{ userKey?: string; dataUrl?: string | null; sizeBytes?: number }>
      ).detail;
      if (!detail || (detail.userKey && detail.userKey !== avatarUserKey)) return;
      setCustomAvatarUrl(detail.dataUrl || null);
      if (detail.dataUrl && detail.sizeBytes) {
        setSidebarAvatarFeedback({
          kind: 'saved',
          text: `Saved • ${formatAvatarSizeKb(detail.sizeBytes)}`,
        });
      }
    };
    window.addEventListener(AVATAR_UPDATED_EVENT, onAvatarUpdated);
    return () => window.removeEventListener(AVATAR_UPDATED_EVENT, onAvatarUpdated);
  }, [avatarUserKey]);

  useEffect(() => {
    if (!sidebarAvatarFeedback) return;
    const timer = window.setTimeout(() => setSidebarAvatarFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [sidebarAvatarFeedback]);

  const handleSidebarAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSidebarAvatarBusy(true);
    setSidebarAvatarFeedback(null);
    try {
      const result = await compressAvatarImage(file);
      const saved = saveCustomAvatar(result.dataUrl, result.sizeBytes, avatarUserKey);
      if (!saved.ok) {
        setSidebarAvatarFeedback({
          kind: 'error',
          text: saved.error || 'Could not save photo.',
        });
        return;
      }
      setCustomAvatarUrl(result.dataUrl);
      setSidebarAvatarFeedback({
        kind: 'saved',
        text: `Saved • ${formatAvatarSizeKb(result.sizeBytes)}`,
      });
    } catch (err) {
      setSidebarAvatarFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Please select a valid PNG, JPG, or WebP image.',
      });
    } finally {
      setSidebarAvatarBusy(false);
    }
  };

  const effectiveUserAvatar = customAvatarUrl || userProfile?.avatarUrl || null;
  const hasCustomUserAvatar = Boolean(customAvatarUrl);
  const [challengeRequest, setChallengeRequest] = useState<{ username: string; nonce: number } | null>(null);
  const [puzzleProgress, setPuzzleProgress] = useState<{
    solved: number;
    streak: number;
    solvedIds: number[];
  }>(() => ({
    solved: Number(localStorage.getItem(STORAGE_SOLVED_KEY) || '0'),
    streak: Number(localStorage.getItem(STORAGE_STREAK_KEY) || '0'),
    solvedIds: readStoredSolvedIds(),
  }));
  const [xpGems, setXpGems] = useState<number>(() => {
    const raw = Number(localStorage.getItem(STORAGE_XP_GEMS_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : 120;
  });
  const [lessonStreak, setLessonStreak] = useState<number>(() => {
    const raw = Number(localStorage.getItem(STORAGE_LESSON_STREAK_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : 5;
  });
  const [replayNonce, setReplayNonce] = useState(0);
  const [lessonHintSq, setLessonHintSq] = useState<Square | null>(null);
  const [eloCalcOpen, setEloCalcOpen] = useState(false);
  const [queuedAiPrompt, setQueuedAiPrompt] = useState<QueuedLoveChessPrompt | null>(null);
  const handleAskLoveChessAi = useCallback((text: string, fen?: string) => {
    setQueuedAiPrompt({ text, fen, nonce: Date.now() });
  }, []);
  const earnedMovePliesRef = useRef<Set<number>>(new Set([1]));

  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.dataset.tabHidden = document.hidden ? 'true' : 'false';
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  const navigateTo = useCallback((tab: WorkspaceTab, nextTool?: TrainToolId) => {
    let resolvedTab = tab;
    if (tab === 'train') {
      if (nextTool === 'openings') resolvedTab = 'openings';
      else if (nextTool === 'puzzles') resolvedTab = 'puzzles';
      else if (nextTool === 'books') resolvedTab = 'books';
      else if (nextTool === 'profile') resolvedTab = 'profile';
      else if (nextTool === 'play') resolvedTab = 'play-bots';
      else if (nextTool === 'personality') resolvedTab = 'personality';
      else resolvedTab = 'tools';
    }
    if (resolvedTab !== 'review') stopMarkVoice();
    setActiveTab(resolvedTab);
    setActiveRoadmapStep(null);
    if (resolvedTab !== 'play-friend') setActiveFriendGameId(null);
    setMobileDrawerOpen(false);
    if (resolvedTab === 'tools') {
      setTrainTool(nextTool ?? 'fen');
    }
    if (typeof window !== 'undefined') {
      const targetPath =
        resolvedTab === 'training'
          ? `/training/${trainingSubPage}`
          : resolvedTab === 'play-friend' && activeFriendGameId
            ? `/play-friend/${activeFriendGameId}`
            : TAB_PATHS[resolvedTab] || '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (resolvedTab === 'home') {
        cancelScheduledBoardCenter();
      } else {
        scheduleCenterActiveBoard({ force: true });
      }
    }
  }, [trainingSubPage, activeFriendGameId]);

  const navigateFriendGame = useCallback((gameId: string | null) => {
    setActiveFriendGameId(gameId);
    setActiveTab('play-friend');
    if (typeof window !== 'undefined') {
      const targetPath = gameId ? `/play-friend/${gameId}` : '/play-friend';
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.pushState(null, '', targetPath);
      }
      scheduleCenterActiveBoard({ force: true });
    }
  }, []);

  const navigateTrainingSub = useCallback((sub: TrainingSubPage) => {
    setTrainingSubPage(sub);
    if (sub === 'roadmap') {
      setActiveTab('progress');
      setActiveRoadmapStep(null);
      if (typeof window !== 'undefined') {
        const targetPath = '/progress-and-roadmaps';
        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
        scheduleCenterActiveBoard({ force: true });
      }
      return;
    }
    setActiveTab('training');
    setActiveRoadmapStep(null);
    if (typeof window !== 'undefined') {
      const targetPath = `/training/${sub}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      scheduleCenterActiveBoard({ force: true });
    }
  }, []);

  const navigateRoadmapStep = useCallback((stepOrder: number | null) => {
    setActiveRoadmapStep(stepOrder);
    if (stepOrder && stepOrder >= 1) {
      setActiveTab('progress');
    }
    if (typeof window !== 'undefined') {
      const targetPath =
        stepOrder && stepOrder >= 1
          ? `/progress-and-roadmaps/step-${stepOrder}`
          : '/progress-and-roadmaps';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      scheduleCenterActiveBoard({ force: true });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromPathname(window.location.pathname, window.location.search);
      setActiveTab(parsed.tab);
      setTrainingSubPage(parsed.trainingSub);
      setActiveRoadmapStep(parsed.roadmapStep);
      setActiveFriendGameId(parsed.friendGameId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleEarnXp = useCallback((delta: number) => {
    if (delta <= 0) return;
    setXpGems((prev) => {
      const next = prev + delta;
      try {
        localStorage.setItem(STORAGE_XP_GEMS_KEY, String(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const bumpLessonStreak = useCallback(() => {
    setLessonStreak((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(STORAGE_LESSON_STREAK_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const visibleNavItems = useMemo(() => {
    if (userProfile?.role === 'admin') {
      return [
        ...NAV_ITEMS,
        { id: 'admin' as WorkspaceTab, label: 'Admin Panel', shortLabel: 'Admin', group: 5, groupLabel: 'Community' },
      ];
    }
    return NAV_ITEMS;
  }, [userProfile]);

  const navGroups = useMemo(() => {
    const groups: Array<{ group: number; label: string; items: typeof visibleNavItems }> = [];
    for (const item of visibleNavItems) {
      let existing = groups.find((g) => g.group === item.group);
      if (!existing) {
        existing = { group: item.group, label: item.groupLabel, items: [] };
        groups.push(existing);
      }
      existing.items.push(item);
    }
    return groups;
  }, [visibleNavItems]);

  // Clear any legacy persisted dark mode flag so the app always opens in light mode
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_DARK_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Sync .dark class on <html> and browser chrome theme-color (session-only toggle)
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', darkMode ? '#0F191E' : '#FFFFFF');
    }
  }, [darkMode]);

  // Record site visit once per browser session for real Admin analytics
  useEffect(() => {
    try {
      let visitorId = localStorage.getItem(STORAGE_VISITOR_ID_KEY);
      if (!visitorId) {
        visitorId =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem(STORAGE_VISITOR_ID_KEY, visitorId);
      }
      if (!sessionStorage.getItem('love_chess_visit_pinged')) {
        sessionStorage.setItem('love_chess_visit_pinged', '1');
        void recordSiteVisit(visitorId);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    fetchCurrentSessionUser()
      .then((user) => {
        if (user) {
          setUserProfile(user);
          const preferredHandle =
            user.primaryPlatform === 'lichess' && user.lichessUsername
              ? `lichess:${user.lichessUsername}`
              : user.chessComUsername || (user.lichessUsername ? `lichess:${user.lichessUsername}` : '');
          if (preferredHandle && user.role !== 'admin') {
            setConnectedUsername(preferredHandle);
            localStorage.setItem(STORAGE_USERNAME_KEY, preferredHandle);
          }
          if (user.solvedPuzzleIds?.length) {
            const merged = Array.from(
              new Set([...readStoredSolvedIds(), ...user.solvedPuzzleIds])
            );
            writeStoredSolvedIds(merged);
            setPuzzleProgress((prev) => ({
              solved: Math.max(prev.solved, user.puzzleSolvedCount ?? 0, merged.length),
              streak: Math.max(prev.streak, user.puzzleStreak ?? 0),
              solvedIds: merged,
            }));
          }
        }
      })
      .catch(() => {});

    const unsubscribe = subscribeToFirebaseAuth((fbUser) => {
      if (!fbUser) return;
      void (async () => {
        try {
          const localSolvedIds = readStoredSolvedIds();
          const localSolved = Number(localStorage.getItem(STORAGE_SOLVED_KEY) || '0');
          const localStreak = Number(localStorage.getItem(STORAGE_STREAK_KEY) || '0');
          const profile =
            (await loadUserProfile(fbUser.uid)) ??
            (await ensureGoogleUserProfile(fbUser, {
              solved: localSolved,
              streak: localStreak,
              solvedIds: localSolvedIds,
            }));
          setUserProfile(profile);
          const preferredHandle =
            profile.primaryPlatform === 'lichess' && profile.lichessUsername
              ? `lichess:${profile.lichessUsername}`
              : profile.chessComUsername || (profile.lichessUsername ? `lichess:${profile.lichessUsername}` : '');
          if (preferredHandle && profile.role !== 'admin') {
            setConnectedUsername(preferredHandle);
            localStorage.setItem(STORAGE_USERNAME_KEY, preferredHandle);
          }
          if (profile.solvedPuzzleIds?.length || profile.puzzleSolvedCount) {
            const merged = Array.from(
              new Set([...readStoredSolvedIds(), ...(profile.solvedPuzzleIds ?? [])])
            );
            writeStoredSolvedIds(merged);
            setPuzzleProgress((prev) => ({
              solved: Math.max(prev.solved, profile.puzzleSolvedCount ?? 0, merged.length),
              streak: Math.max(prev.streak, profile.puzzleStreak ?? 0),
              solvedIds: merged,
            }));
          }
        } catch {
          // Ignore transient Firebase auth restore errors
        }
      })();
    });

    return () => unsubscribe();
  }, []);

  // Game Review state (pre-seeded with the 6-move tactical sequence so Mascot & Board react immediately)
  const [activePgn, setActivePgn] = useState<string>(showcaseSeed.metadata.pgn);
  const [metadata, setMetadata] = useState<GameMetadata>(showcaseSeed.metadata);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>(showcaseSeed.moves);
  const [summary, setSummary] = useState<GameReviewSummary | null>(showcaseSeed.summary);
  const [currentPly, setCurrentPly] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState({ done: 0, total: 0 });
  const [studyInfo, setStudyInfo] = useState<StudyProgressInfo | null>(null);
  const [analysisDepth, setAnalysisDepth] = useState<number>(0);

  const [showBestArrow, setShowBestArrow] = useState(true);
  const [showEngineLines, setShowEngineLines] = useState(false);
  const [liveEngineEval, setLiveEngineEval] = useState<EngineEvaluation | null>(null);

  const [exploreFen, setExploreFen] = useState<string | null>(null);
  const [exploreLastMove, setExploreLastMove] = useState<{ from: Square; to: Square } | null>(null);

  const [retryState, setRetryState] = useState<{
    active: boolean;
    targetMove: AnalyzedMove | null;
    feedback: 'prompt' | 'wrong' | 'solved';
    lastTriedSan?: string;
  }>({
    active: false,
    targetMove: null,
    feedback: 'prompt',
  });

  const abortRef = useRef<AbortController | null>(null);
  const liveAbortRef = useRef<AbortController | null>(null);

  const runGameReview = useCallback(
    async (pgnToAnalyze: string, depth = analysisDepth, autoFlipUsername?: string) => {
      abortRef.current?.abort();
      stockfishEngine.stopCurrent();
      stopMarkVoice();

      const controller = new AbortController();
      abortRef.current = controller;

      setExploreFen(null);
      setExploreLastMove(null);
      setLessonHintSq(null);
      setIsPlaying(false);
      earnedMovePliesRef.current = new Set();
      setReplayNonce((n) => n + 1);
      setRetryState({ active: false, targetMove: null, feedback: 'prompt' });
      setActivePgn(pgnToAnalyze);
      setSummary(null);
      setStudyInfo(null);
      setIsAnalyzing(true);

      try {
        const c = new Chess();
        c.loadPgn(pgnToAnalyze);
        const h = c.getHeaders();
        const hist = c.history({ verbose: true });
        setMetadata({
          id: `${Date.now()}`,
          white: {
            username: h.White || 'White',
            rating: h.WhiteElo ? Number(h.WhiteElo) : undefined,
          },
          black: {
            username: h.Black || 'Black',
            rating: h.BlackElo ? Number(h.BlackElo) : undefined,
          },
          result: h.Result || '*',
          pgn: pgnToAnalyze,
        });
        if (autoFlipUsername && h.Black?.toLowerCase() === autoFlipUsername.toLowerCase()) {
          setFlipped(true);
        } else if (autoFlipUsername && h.White?.toLowerCase() === autoFlipUsername.toLowerCase()) {
          setFlipped(false);
        }
        setAnalysisProgress({ done: 0, total: hist.length });
        setCurrentPly(0);
        setAnalyzedMoves([]);
      } catch {
        setIsAnalyzing(false);
        return;
      }

      try {
        const result = await analyzeGameWithEngine(pgnToAnalyze, {
          depth,
          studyBudgetMs: 10000,
          signal: controller.signal,
          onProgress: (done, total, _latestMoves, nextStudyInfo) => {
            if (controller.signal.aborted) return;
            setAnalysisProgress({ done, total });
            if (nextStudyInfo) {
              setStudyInfo(nextStudyInfo);
            }
          },
        });

        if (!controller.signal.aborted) {
          setMetadata(result.metadata);
          setAnalyzedMoves(result.moves);
          setSummary(result.summary);
          setIsAnalyzing(false);
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setIsAnalyzing(false);
        }
      }
    },
    [analysisDepth]
  );


  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopMarkVoice();
    };
  }, []);

  const startFen = useMemo(() => {
    try {
      const c = new Chess();
      c.loadPgn(activePgn);
      const hist = c.history({ verbose: true });
      if (hist.length > 0) return hist[0].before;
      return c.fen();
    } catch {
      return new Chess().fen();
    }
  }, [activePgn]);

  const currentBoardFen = useMemo(() => {
    if (retryState.active && retryState.targetMove) {
      return retryState.feedback === 'solved'
        ? (() => {
            const c = new Chess(retryState.targetMove.fenBefore);
            const best = retryState.targetMove.evalBefore.bestMoveUci;
            if (best) {
              c.move({
                from: best.slice(0, 2),
                to: best.slice(2, 4),
                promotion: best.length > 4 ? best[4] : undefined,
              });
            }
            return c.fen();
          })()
        : retryState.targetMove.fenBefore;
    }
    if (exploreFen) return exploreFen;
    if (currentPly === 0) return startFen;
    const move = analyzedMoves[currentPly - 1];
    if (move) return move.fenAfter;

    try {
      const c = new Chess();
      c.loadPgn(activePgn);
      const hist = c.history({ verbose: true });
      const target = hist[currentPly - 1];
      return target ? target.after : startFen;
    } catch {
      return startFen;
    }
  }, [retryState, exploreFen, currentPly, startFen, analyzedMoves, activePgn]);

  const currentReviewMovesSan = useMemo(
    () => analyzedMoves.slice(0, currentPly).map((m) => m.san),
    [analyzedMoves, currentPly]
  );

  useEffect(() => {
    if ((!showEngineLines && !exploreFen) || isAnalyzing) {
      return;
    }

    liveAbortRef.current?.abort();
    const controller = new AbortController();
    liveAbortRef.current = controller;

    stockfishEngine
      .analyzePosition(currentBoardFen, {
        depth: 13,
        multiPv: 2,
        signal: controller.signal,
        onUpdate: (ev) => {
          if (controller.signal.aborted) return;
          for (const l of ev.lines) {
            l.bestMoveSan = uciMoveToSan(currentBoardFen, l.bestMoveUci);
            l.pvSan = uciLineToSan(currentBoardFen, l.pvUci, 6);
          }
          ev.bestMoveSan = uciMoveToSan(currentBoardFen, ev.bestMoveUci);
          ev.pvSan = uciLineToSan(currentBoardFen, ev.pvUci, 6);
          setLiveEngineEval(ev);
        },
      })
      .then((ev) => {
        if (controller.signal.aborted) return;
        for (const l of ev.lines) {
          l.bestMoveSan = uciMoveToSan(currentBoardFen, l.bestMoveUci);
          l.pvSan = uciLineToSan(currentBoardFen, l.pvUci, 6);
        }
        ev.bestMoveSan = uciMoveToSan(currentBoardFen, ev.bestMoveUci);
        ev.pvSan = uciLineToSan(currentBoardFen, ev.pvUci, 6);
        setLiveEngineEval(ev);
      })
      .catch(() => {});

    return () => {
      controller.abort();
    };
  }, [currentBoardFen, showEngineLines, exploreFen, isAnalyzing]);

  const activeMove = currentPly > 0 ? analyzedMoves[currentPly - 1] ?? null : null;

  const displayedEval = useMemo(() => {
    if (exploreFen && liveEngineEval) return { cp: liveEngineEval.cp, mate: liveEngineEval.mate };
    if (showEngineLines && liveEngineEval && !activeMove) {
      return { cp: liveEngineEval.cp, mate: liveEngineEval.mate };
    }
    if (retryState.active && retryState.targetMove) {
      return {
        cp: retryState.targetMove.evalBefore.cp,
        mate: retryState.targetMove.evalBefore.mate,
      };
    }
    if (activeMove) {
      return { cp: activeMove.evalAfter.cp, mate: activeMove.evalAfter.mate };
    }
    if (analyzedMoves[0]) {
      return { cp: analyzedMoves[0].evalBefore.cp, mate: analyzedMoves[0].evalBefore.mate };
    }
    return { cp: 25, mate: null };
  }, [exploreFen, liveEngineEval, showEngineLines, retryState, activeMove, analyzedMoves]);

  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (!showBestArrow || retryState.active) return [];
    const arrows: BoardArrow[] = [];

    if (exploreFen && liveEngineEval?.bestMoveUci && liveEngineEval.bestMoveUci.length >= 4) {
      arrows.push({
        from: liveEngineEval.bestMoveUci.slice(0, 2) as Square,
        to: liveEngineEval.bestMoveUci.slice(2, 4) as Square,
        color: '#58CC02',
        opacity: 0.88,
      });
      return arrows;
    }

    if (activeMove) {
      const bestUci = activeMove.evalBefore.bestMoveUci;
      if (
        bestUci &&
        bestUci.length >= 4 &&
        bestUci !== activeMove.uci &&
        (activeMove.classification === 'inaccuracy' ||
          activeMove.classification === 'mistake' ||
          activeMove.classification === 'miss' ||
          activeMove.classification === 'blunder')
      ) {
        arrows.push({
          from: bestUci.slice(0, 2) as Square,
          to: bestUci.slice(2, 4) as Square,
          color: '#58CC02',
          opacity: 0.9,
        });
      } else if (activeMove.evalAfter.bestMoveUci && activeMove.evalAfter.bestMoveUci.length >= 4) {
        arrows.push({
          from: activeMove.evalAfter.bestMoveUci.slice(0, 2) as Square,
          to: activeMove.evalAfter.bestMoveUci.slice(2, 4) as Square,
          color: '#1CB0F6',
          opacity: 0.6,
        });
      }
    }
    return arrows;
  }, [showBestArrow, retryState.active, exploreFen, liveEngineEval, activeMove]);

  const selectPly = useCallback(
    (ply: number) => {
      setExploreFen(null);
      setExploreLastMove(null);
      setLessonHintSq(null);
      setRetryState({ active: false, targetMove: null, feedback: 'prompt' });
      setCurrentPly(ply);
      setReplayNonce((n) => n + 1);

      if (ply > 0) {
        const m = analyzedMoves[ply - 1];
        if (m) {
          if (m.classification === 'brilliant') playChessSound('brilliant');
          else if (m.classification === 'great') playChessSound('brilliant');
          else if (m.classification === 'blunder') playChessSound('blunder');
          else if (m.san.includes('+') || m.san.includes('#')) playChessSound('check');
          else if (m.san.includes('O-O')) playChessSound('castle');
          else if (m.captured) playChessSound('capture');
          else playChessSound('move');

          if (!earnedMovePliesRef.current.has(ply)) {
            earnedMovePliesRef.current.add(ply);
            if (m.classification === 'brilliant' || m.classification === 'great') {
              handleEarnXp(15);
            } else {
              handleEarnXp(5);
            }
            if (ply === analyzedMoves.length) {
              bumpLessonStreak();
              handleEarnXp(20);
            }
          }
        }
      }
    },
    [analyzedMoves, handleEarnXp, bumpLessonStreak]
  );

  useEffect(() => {
    if (!isPlaying) return;
    if (analyzedMoves.length === 0 || currentPly >= analyzedMoves.length) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      selectPly(currentPly + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentPly, analyzedMoves.length, selectPly]);

  const handleReplayMove = useCallback(() => {
    setExploreFen(null);
    setExploreLastMove(null);
    setReplayNonce((n) => n + 1);
    if (activeMove) {
      if (activeMove.classification === 'brilliant' || activeMove.classification === 'great') {
        playChessSound('brilliant');
      } else if (activeMove.classification === 'blunder') {
        playChessSound('blunder');
      } else if (activeMove.san.includes('+') || activeMove.san.includes('#')) {
        playChessSound('check');
      } else if (activeMove.captured) {
        playChessSound('capture');
      } else {
        playChessSound('move');
      }
    } else if (analyzedMoves.length > 0) {
      selectPly(1);
    }
  }, [activeMove, analyzedMoves.length, selectPly]);

  const handleShowHint = useCallback(() => {
    playChessSound('check');
    if (metadata.id === 'fried-liver-6move' && currentPly > 0) {
      const script = SHOWCASE_SCRIPTS[Math.min(currentPly - 1, SHOWCASE_SCRIPTS.length - 1)];
      if (script?.hintSquare) {
        setLessonHintSq((prev) => (prev === script.hintSquare ? null : (script.hintSquare as Square)));
        return;
      }
    }
    const nextMove = analyzedMoves[currentPly];
    const bestFrom =
      nextMove?.evalBefore.bestMoveUci?.slice(0, 2) ||
      nextMove?.from ||
      activeMove?.evalAfter.bestMoveUci?.slice(0, 2);
    if (bestFrom && bestFrom.length === 2) {
      setLessonHintSq((prev) => (prev === bestFrom ? null : (bestFrom as Square)));
    }
  }, [metadata.id, currentPly, analyzedMoves, activeMove]);

  const coachBubble = useMemo<{ mood: MascotMood; title: string; message: string }>(() => {
    if (isAnalyzing) {
      return {
        mood: 'encouraging',
        title: 'Coach is studying your game',
        message: 'Coach Mark is studying your game before delivering your accuracy report and move breakdown.',
      };
    }
    if (metadata.id === 'fried-liver-6move' && currentPly > 0) {
      const script = SHOWCASE_SCRIPTS[Math.min(currentPly - 1, SHOWCASE_SCRIPTS.length - 1)];
      const m = analyzedMoves[currentPly - 1];
      return {
        mood: script.mood,
        title: m
          ? `Move ${currentPly}/${analyzedMoves.length} · ${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san}`
          : 'Tactical Showcase',
        message: script.speech,
      };
    }
    if (activeMove) {
      const cls = activeMove.classification;
      const mood: MascotMood =
        cls === 'brilliant'
          ? 'hyped'
          : cls === 'great' || cls === 'best'
            ? 'encouraging'
            : cls === 'blunder' || cls === 'miss' || cls === 'mistake'
              ? 'shocked'
              : 'idle';
      const emphasis =
        cls === 'brilliant'
          ? `**${activeMove.san}!!**`
          : cls === 'great'
            ? `**${activeMove.san}!**`
            : cls === 'blunder'
              ? `**${activeMove.san}??**`
              : `**${activeMove.san}**`;
      return {
        mood,
        title: `Move ${activeMove.ply}/${analyzedMoves.length} · ${activeMove.moveNumber}${activeMove.color === 'w' ? '.' : '...'} ${activeMove.san}`,
        message: `${emphasis} — ${activeMove.coachSummary}`,
      };
    }
    return {
      mood: 'idle',
      title: metadata.openingName || 'Tactical Review Ready',
      message: 'Tap **Next Move →** to step through the fireworks with **Coach Mark**!',
    };
  }, [isAnalyzing, analysisProgress.done, analysisProgress.total, metadata.id, metadata.openingName, currentPly, analyzedMoves, activeMove]);

  useEffect(() => {
    if (activeTab !== 'review' || importOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectPly(Math.min(analyzedMoves.length, currentPly + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectPly(Math.max(0, currentPly - 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        selectPly(analyzedMoves.length);
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, importOpen, analyzedMoves.length, currentPly, selectPly]);

  const handleBoardMove = ({
    from,
    to,
    promotion,
  }: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }) => {
    if (retryState.active && retryState.targetMove) {
      if (retryState.feedback === 'solved') return false;
      const c = new Chess(retryState.targetMove.fenBefore);
      try {
        const m = c.move({ from, to, promotion });
        if (!m) return false;
        const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
        const bestUci = retryState.targetMove.evalBefore.bestMoveUci;

        if (uci === bestUci || c.isCheckmate()) {
          playChessSound('brilliant');
          setRetryState((prev) => ({ ...prev, feedback: 'solved', lastTriedSan: m.san }));
        } else {
          playChessSound('blunder');
          setRetryState((prev) => ({ ...prev, feedback: 'wrong', lastTriedSan: m.san }));
        }
        return true;
      } catch {
        return false;
      }
    }

    const c = new Chess(currentBoardFen);
    try {
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      playChessSound(
        c.isCheck()
          ? 'check'
          : m.san.includes('O-O')
            ? 'castle'
            : m.captured
              ? 'capture'
              : 'move'
      );
      setExploreFen(c.fen());
      setExploreLastMove({ from: m.from, to: m.to });
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleMute = useCallback(() => {
    toggleMuted();
  }, [toggleMuted]);

  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
  }, []);

  const handleToggleDarkMode = useCallback(() => {
    setDarkMode((d) => !d);
  }, []);

  const handleOpenBoardSettingsFromDrawer = useCallback(() => {
    setBoardSettingsOpen(true);
  }, []);

  const handleOpenAccountFromDrawer = useCallback(() => {
    setAccountOpen(true);
  }, []);

  const handleOpenLoginFromDrawer = useCallback(() => {
    setAuthPageMode('login');
  }, []);

  const handleOpenSignupFromDrawer = useCallback(() => {
    setAuthPageMode('signup');
  }, []);

  const handleThemeChange = (themeId: BoardThemeId) => {
    setBoardTheme(themeId);
  };

  const handleConnectUsername = (user: string) => {
    setConnectedUsername(user);
    localStorage.setItem(STORAGE_USERNAME_KEY, user);
  };

  const { whiteCaptured, blackCaptured } = useMemo(
    () => computeCapturedPieces(currentBoardFen),
    [currentBoardFen]
  );

  const lastMoveHighlight = retryState.active
    ? retryState.feedback === 'solved' && retryState.targetMove?.evalBefore.bestMoveUci
      ? {
          from: retryState.targetMove.evalBefore.bestMoveUci.slice(0, 2) as Square,
          to: retryState.targetMove.evalBefore.bestMoveUci.slice(2, 4) as Square,
        }
      : null
    : exploreFen
      ? exploreLastMove
      : activeMove
        ? { from: activeMove.from as Square, to: activeMove.to as Square }
        : null;

  const badgeOnBoard =
    !exploreFen && !retryState.active && activeMove
      ? {
          square: activeMove.to as Square,
          classification: activeMove.classification,
        }
      : null;

  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';

  if (authPageMode) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AuthPage
          mode={authPageMode}
          onSwitchMode={(nextMode) => setAuthPageMode(nextMode)}
          onBack={() => setAuthPageMode(null)}
          localSolvedCount={puzzleProgress.solved}
          localStreak={puzzleProgress.streak}
          onAuthenticated={(user) => {
            setUserProfile(user);
            setAuthPageMode(null);
            setHasEntered(true);
            if (activeTab !== 'play-friend' && activeTab !== 'community') {
              navigateTo('home');
            }
            const preferredHandle =
              user.primaryPlatform === 'lichess' && user.lichessUsername
                ? `lichess:${user.lichessUsername}`
                : user.chessComUsername || (user.lichessUsername ? `lichess:${user.lichessUsername}` : '');
            if (preferredHandle && user.role !== 'admin') {
              handleConnectUsername(preferredHandle);
            }
            const merged = Array.from(
              new Set([...readStoredSolvedIds(), ...(user.solvedPuzzleIds ?? [])])
            );
            writeStoredSolvedIds(merged);
            setPuzzleProgress((prev) => ({
              solved: Math.max(prev.solved, user.puzzleSolvedCount ?? 0, merged.length),
              streak: Math.max(prev.streak, user.puzzleStreak ?? 0),
              solvedIds: merged,
            }));
          }}
        />
      </Suspense>
    );
  }

  if (!hasEntered) {
    return (
      <div className="bg-[#F4F6F8] dark:bg-[#1f2123] min-h-[100dvh] w-full max-w-[100vw] flex flex-col text-[#24344D] dark:text-[#F1F5F9] transition-colors relative overflow-x-clip">
        <div className="relative z-10 flex items-center justify-between p-5 sm:p-7 gap-3">
          {!userProfile ? (
            <AuthActionButtons
              onOpenLogin={() => setAuthPageMode('login')}
              onOpenSignup={() => setAuthPageMode('signup')}
            />
          ) : (
            <span className="text-xs font-display font-black text-[#58CC02]">
              Signed in as {userProfile.email || `@${userProfile.chessComUsername || userProfile.lichessUsername}`}
            </span>
          )}

          <button
            onClick={() => setDarkMode((d) => !d)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#282b2e] hover:bg-[#F8FAFC] dark:hover:bg-[#32363b] border-2 border-[#DCE2E8] dark:border-[#36393d] border-b-4 text-xs font-display font-extrabold text-[#1E293B] dark:text-[#F1F5F9] shadow-sm cursor-pointer transition-colors"
            aria-label="Toggle Dark Mode"
          >
            {darkMode ? (
              <>
                <Sun className="w-4 h-4 text-[#FFC800]" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#1CB0F6]" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>

        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 pb-10 pt-2">
          <div className="w-full max-w-lg mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className="w-full bg-white dark:bg-[#282b2e] border-2 border-[#DCE2E8] dark:border-[#36393d] border-b-[6px] rounded-3xl p-7 sm:p-10 shadow-xl text-center space-y-7"
            >
              <div className="love-chess-brand inline-flex flex-col items-center gap-5 cursor-pointer select-none">
                <div className="flex justify-center">
                  <WhiteKnightLogo size="lg" />
                </div>

                <div className="space-y-2.5">
                  <h1 className="text-4xl sm:text-5xl font-display font-black tracking-tight love-chess-gradient leading-tight">
                    LOVE CHESS
                  </h1>
                  <p className="text-base sm:text-xl font-display font-black text-[#1E293B] dark:text-[#F1F5F9]">
                    Made possible by Ashim Shrestha
                  </p>
                </div>
              </div>

              <div className="pt-1 flex flex-col items-center gap-3">
                <button
                  onClick={() => {
                    if (userProfile) {
                      setHasEntered(true);
                      navigateTo('home');
                    } else {
                      setContinueAuthPromptOpen(true);
                    }
                  }}
                  className="w-full sm:w-auto min-w-[240px] min-h-[52px] px-12 py-3.5 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-b-[5px] border-[#46A302] active:border-b-0 active:translate-y-[4px] text-white text-lg font-display font-black tracking-wide shadow-lg shadow-[#58CC02]/25 transition-[transform,background-color] duration-150 cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </motion.div>
          </div>
        </main>

        {continueAuthPromptOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setContinueAuthPromptOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-[#282b2e] border-2 border-[#DCE2E8] dark:border-[#36393d] border-b-[5px] rounded-3xl p-7 shadow-2xl relative text-center space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setContinueAuthPromptOpen(false)}
                className="absolute right-4 top-4 p-1.5 rounded-xl text-[#64748B] hover:text-[#1E293B] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#233742] cursor-pointer transition-colors"
                aria-label="Close prompt"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col items-center gap-3">
                <WhiteKnightLogo size="sm" />
                <h2 className="text-2xl font-display font-black text-[#1E293B] dark:text-white">
                  Log In or Sign Up
                </h2>
                <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  Sign in or create your LOVE CHESS account with your Chess.com ID to sync your profile and games.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <AuthActionButtons
                  fullWidth
                  onOpenLogin={() => {
                    setContinueAuthPromptOpen(false);
                    setAuthPageMode('login');
                  }}
                  onOpenSignup={() => {
                    setContinueAuthPromptOpen(false);
                    setAuthPageMode('signup');
                  }}
                />

                <button
                  type="button"
                  onClick={() => {
                    setContinueAuthPromptOpen(false);
                    setHasEntered(true);
                    navigateTo('home');
                  }}
                  className="text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white underline underline-offset-4 py-1 cursor-pointer transition-colors"
                >
                  Continue without an account
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'admin' && userProfile?.role === 'admin') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminDashboard
          adminProfile={userProfile}
          onBackToStudio={() => navigateTo('review')}
          onSignedOut={() => {
            setUserProfile(null);
            navigateTo('review');
          }}
        />
      </Suspense>
    );
  }

  return (
    <div
      className={`${
        activeTab === 'home' || activeTab === 'community'
          ? 'chessarama-canvas'
          : 'bg-[#F4F6F8] dark:bg-[#1f2123]'
      } min-h-[100dvh] w-full max-w-[100vw] overflow-x-clip flex flex-col md:flex-row text-[#24344D] dark:text-[#F1F5F9] transition-colors`}
    >
      {/* Persistent Left Sidebar Navigation (Tablet & Desktop >= 768px) */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`hidden md:flex shrink-0 flex-col justify-between bg-white dark:bg-[#191b1d] border-r border-[#E4E9F1] dark:border-[#2e3135] shadow-[4px_0_24px_-12px_rgba(24,42,78,0.18)] dark:shadow-none sticky top-0 h-[100dvh] z-40 transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'w-[72px]' : 'md:w-60 lg:w-64'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Sidebar Header */}
          {sidebarCollapsed ? (
            <div className="py-3.5 px-2 border-b border-[#E8EDF2] dark:border-white/[0.08] flex flex-col items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Show all menu options"
                aria-label="Show all menu options"
                className="w-[42px] h-[42px] rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/[0.08] border-t-black/10 dark:border-t-white/20 flex items-center justify-center hover:scale-110 hover:bg-slate-900/[0.08] dark:hover:bg-white/10 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
              >
                <WhiteKnightLogo size="sm" />
              </button>
            </div>
          ) : (
            <div className="px-4 pt-4 pb-3.5 border-b border-[#E8EDF2] dark:border-white/[0.08] space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigateTo('home');
                    setSidebarCollapsed(true);
                  }}
                  className="love-chess-brand inline-flex items-center gap-2.5 text-lg font-display font-black tracking-tight whitespace-nowrap cursor-pointer min-w-0"
                >
                  <WhiteKnightLogo size="sm" />
                  <span className="love-chess-gradient truncate">LOVE CHESS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  className="w-8 h-8 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border-t border-black/10 dark:border-white/15 flex items-center justify-center hover:scale-105 hover:bg-slate-900/[0.08] dark:hover:bg-white/10 cursor-pointer shrink-0 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  <CustomUtilityIcon id="collapse" className="w-[17px] h-[17px]" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF4E0] dark:bg-[#FF9600]/15 border border-[#FFD180] dark:border-[#FF9600]/40 text-xs font-mono font-black tabular-nums text-[#D97706] dark:text-[#FFC800]"
                  title="Daily Streak"
                >
                  <Flame className="w-3.5 h-3.5 fill-current" />
                  <span>{lessonStreak}</span>
                </div>

                <div
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F7FE] dark:bg-[#1CB0F6]/15 border border-[#9ADCF9] dark:border-[#1CB0F6]/40 text-xs font-mono font-black tabular-nums text-[#0E7EB5] dark:text-[#1CB0F6]"
                  title="XP Gems"
                >
                  <Gem className="w-3.5 h-3.5 fill-current" />
                  <span>{xpGems} XP</span>
                </div>
              </div>
            </div>
          )}

          {/* Grouped Tactile Primary Navigation Rail (6 Core Sections) */}
          <nav
            className={`flex-1 overflow-y-auto overflow-x-hidden py-3 no-scrollbar ${
              sidebarCollapsed ? 'px-0 space-y-2.5' : 'px-3 space-y-3'
            }`}
          >
            {navGroups.map((group, groupIdx) => (
              <div key={group.group} className={sidebarCollapsed ? 'space-y-2' : 'space-y-1.5'}>
                {groupIdx > 0 && (
                  <div
                    aria-hidden="true"
                    className={`h-px bg-black/[0.08] dark:bg-white/[0.09] ${
                      sidebarCollapsed ? 'mx-4 my-2.5' : 'mx-2 my-2'
                    }`}
                  />
                )}
                {!sidebarCollapsed && (
                  <div className="px-2.5 pb-0.5 text-[10.5px] font-display font-bold text-[#64748B] dark:text-[#7E858E] tracking-wide">
                    {group.label}
                  </div>
                )}
                {group.items.map((item) => {
                  const active =
                    activeTab === item.id || (activeTab === 'train' && item.id === 'tools');

                  const railSlotClass = active
                    ? 'bg-emerald-500/[0.12] dark:bg-emerald-400/[0.14] ring-1 ring-emerald-500/35 dark:ring-emerald-400/40'
                    : 'bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]';

                  if (sidebarCollapsed) {
                    return (
                      <div key={item.id} className="relative flex items-center justify-center w-full">
                        <button
                          type="button"
                          onClick={() => {
                            navigateTo(item.id);
                            setSidebarCollapsed(true);
                          }}
                          title={item.label}
                          aria-label={item.label}
                          aria-current={active ? 'page' : undefined}
                          className={`group relative w-11 h-11 p-1.5 flex items-center justify-center rounded-xl transition-[transform,opacity,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:scale-[1.06] hover:-translate-y-px active:scale-[0.97] motion-reduce:transform-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 cursor-pointer ${railSlotClass}`}
                        >
                          <CustomNavIcon
                            id={item.id}
                            active={active}
                            eager
                            className="w-8 h-8"
                          />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        navigateTo(item.id);
                        setSidebarCollapsed(true);
                      }}
                      className={`group relative w-full flex items-center gap-2.5 px-1.5 py-1 rounded-xl text-[13px] font-display font-bold transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.99] motion-reduce:transform-none whitespace-nowrap cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/45 ${
                        active
                          ? 'bg-emerald-500/[0.08] dark:bg-emerald-400/[0.1] ring-1 ring-emerald-500/25 dark:ring-emerald-400/30 text-[#047857] dark:text-[#ECFDF5]'
                          : 'text-[#475569] dark:text-[#B4BAC2] hover:bg-black/[0.035] dark:hover:bg-white/[0.045] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      <span
                        className={`relative w-11 h-11 p-1.5 rounded-xl flex items-center justify-center shrink-0 transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-hover:scale-[1.06] group-hover:-translate-y-px motion-reduce:transform-none ${
                          active
                            ? 'bg-emerald-500/[0.12] dark:bg-emerald-400/[0.14] ring-1 ring-emerald-500/30 dark:ring-emerald-400/35'
                            : 'bg-transparent'
                        }`}
                      >
                        <CustomNavIcon
                          id={item.id}
                          active={active}
                          eager
                          className="w-8 h-8"
                        />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Consolidated Tactile Bottom Utility Dock */}
        {sidebarCollapsed ? (
          <div className="py-3 px-2 border-t border-[#E8EDF2] dark:border-white/[0.08] flex flex-col items-center gap-2 shrink-0">
            <div className="w-[50px] p-1.5 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.06] border-t-black/10 dark:border-t-white/15 flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle Dark Mode"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-110 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id={darkMode ? 'sun' : 'moon'} className="w-[19px] h-[19px]" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-110 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id="expand" className="w-[19px] h-[19px]" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                title={muted ? 'Unmute Sound' : 'Mute Sound'}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-110 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id={muted ? 'sound-off' : 'sound-on'} className="w-[19px] h-[19px]" />
              </button>

              <button
                type="button"
                onClick={() => setBoardSettingsOpen(true)}
                title="Board & Sound Settings"
                aria-label="Board & Sound Settings"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-110 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id="settings" className="w-[19px] h-[19px]" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => (userProfile ? setAccountOpen(true) : setAuthPageMode('login'))}
              title={userProfile ? userProfile.displayName : 'Sign In'}
              aria-label={userProfile ? 'Account Settings' : 'Sign In'}
              className="w-[42px] h-[42px] rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] border-t-black/10 dark:border-t-white/20 inline-flex items-center justify-center hover:scale-110 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer overflow-hidden"
            >
              {userProfile ? (
                <PlayerAvatar
                  src={effectiveUserAvatar}
                  username={userProfile.chessComUsername || userProfile.displayName}
                  alt={userProfile.displayName}
                  sizeClass="w-8 h-8"
                  roundedClass="rounded-full"
                  borderClass="border border-emerald-400"
                  fit={hasCustomUserAvatar ? 'cover' : 'contain'}
                />
              ) : (
                <CustomUtilityIcon id="user" className="w-[22px] h-[22px]" />
              )}
            </button>
          </div>
        ) : (
          <div className="p-3 border-t border-[#E8EDF2] dark:border-white/[0.08] space-y-2.5 shrink-0">
            <div className="p-1.5 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.06] border-t-black/10 dark:border-t-white/15 grid grid-cols-4 gap-1">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle Dark Mode"
                className="h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-105 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id={darkMode ? 'sun' : 'moon'} className="w-[19px] h-[19px]" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-105 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id="collapse" className="w-[19px] h-[19px]" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                title={muted ? 'Unmute Sound' : 'Mute Sound'}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-105 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id={muted ? 'sound-off' : 'sound-on'} className="w-[19px] h-[19px]" />
              </button>

              <button
                type="button"
                onClick={() => setBoardSettingsOpen(true)}
                title="Board & Sound Settings"
                aria-label="Board & Sound Settings"
                className="h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-900/[0.08] dark:hover:bg-white/10 hover:scale-105 cursor-pointer transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <CustomUtilityIcon id="settings" className="w-[19px] h-[19px]" />
              </button>
            </div>

            {userProfile ? (
              <div className="space-y-1">
                <input
                  ref={sidebarAvatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSidebarAvatarFileChange}
                  className="hidden"
                  aria-label="Upload sidebar profile photo"
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setAccountOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setAccountOpen(true);
                    }
                  }}
                  className="w-full flex items-center gap-2.5 p-2 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.06] border-t-black/10 dark:border-t-white/15 transition-colors cursor-pointer"
                  aria-label="Account Settings"
                >
                  <button
                    type="button"
                    disabled={sidebarAvatarBusy}
                    onClick={(e) => {
                      e.stopPropagation();
                      sidebarAvatarInputRef.current?.click();
                    }}
                    title="Upload profile photo"
                    aria-label="Upload profile photo"
                    className="group relative rounded-full shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <PlayerAvatar
                      src={effectiveUserAvatar}
                      username={userProfile.chessComUsername || userProfile.displayName}
                      alt={userProfile.displayName}
                      sizeClass="w-9 h-9"
                      roundedClass="rounded-full"
                      borderClass="border border-emerald-400"
                      fit={hasCustomUserAvatar ? 'cover' : 'contain'}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </span>
                  </button>
                  <div className="min-w-0 flex-1 text-left">
                    <div className="text-xs font-display font-extrabold text-[#1E293B] dark:text-white truncate">
                      {userProfile.displayName}
                    </div>
                    <div className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                      {sidebarAvatarBusy ? 'Compressing photo...' : 'Account & Sync'}
                    </div>
                  </div>
                </div>
                {sidebarAvatarFeedback && (
                  <div
                    className={`px-2 text-[10px] font-semibold truncate ${
                      sidebarAvatarFeedback.kind === 'saved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {sidebarAvatarFeedback.text}
                  </div>
                )}
              </div>
            ) : (
              <AuthActionButtons
                fullWidth
                compact
                onOpenLogin={() => setAuthPageMode('login')}
                onOpenSignup={() => setAuthPageMode('signup')}
              />
            )}

            <PWAInstallButton />
          </div>
        )}
      </aside>

      {/* Clean App-Style Mobile Top Bar (< 768px) */}
      <header className="md:hidden app-header sticky top-0 z-40 border-b border-[#E4E9F1] dark:border-[#2e3135] bg-white dark:bg-[#191b1d] shadow-xs">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open all menu options"
            title="Show all menu options"
            className="inline-flex items-center gap-2.5 text-[17px] font-display font-extrabold tracking-tight text-[#1A1D19] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <WhiteKnightLogo size="sm" />
            <span>Love Chess</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[#787F76] dark:text-[#9CA69B] hover:bg-[#E7E8E1] dark:hover:bg-[#1E2521] cursor-pointer"
            >
              {muted ? <VolumeX className="w-[19px] h-[19px]" /> : <Volume2 className="w-[19px] h-[19px]" />}
            </button>

            <button
              type="button"
              onClick={() => (userProfile ? setAccountOpen(true) : setAuthPageMode('login'))}
              aria-label={userProfile ? 'Open Account' : 'Sign In'}
              className="w-9 h-9 rounded-full bg-[#2D5A3D] hover:bg-[#234830] text-white text-sm font-display font-extrabold inline-flex items-center justify-center shadow-xs cursor-pointer"
            >
              {(userProfile?.displayName || userProfile?.chessComUsername || connectedUsername || 'L')
                .charAt(0)
                .toUpperCase()}
            </button>
          </div>
        </div>
      </header>

      {/* Memoized Mobile "More" Slide-Over Sidebar Drawer (matches desktop horse-icon sidebar) */}
      <MobileMoreDrawer
        isOpen={mobileDrawerOpen}
        onClose={closeMobileDrawer}
        navGroups={navGroups}
        activeTab={activeTab}
        onNavigate={navigateTo}
        lessonStreak={lessonStreak}
        xpGems={xpGems}
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        muted={muted}
        onToggleMute={handleToggleMute}
        onOpenBoardSettings={handleOpenBoardSettingsFromDrawer}
        userProfile={userProfile}
        effectiveUserAvatar={effectiveUserAvatar ?? undefined}
        hasCustomUserAvatar={hasCustomUserAvatar}
        onOpenAccount={handleOpenAccountFromDrawer}
        onOpenLogin={handleOpenLoginFromDrawer}
        onOpenSignup={handleOpenSignupFromDrawer}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 w-full flex flex-col pb-28 md:pb-24">
        <VoiceToggle />

        {activeTab === 'home' && (
          <motion.div
            key="tab-home"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0 flex flex-col"
          >
            <HomeAnalyzeView
              connectedUsername={connectedUsername}
              boardTheme={boardTheme}
              onStartReviewPgn={(pgn, autoFlipUsername) => {
                navigateTo('review');
                runGameReview(pgn, analysisDepth, autoFlipUsername);
              }}
              onConnectUsername={handleConnectUsername}
              onNavigateTab={navigateTo}
              onOpenImportModal={() => setImportOpen(true)}
              onOpenEloCalculator={() => setEloCalcOpen(true)}
            />
          </motion.div>
        )}

        {activeTab === 'review' && (
          <motion.div
            key="tab-review"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-[1880px] mx-auto w-full px-2 sm:px-4 py-2 sm:py-3 flex flex-col gap-3 min-w-0"
          >
            {/* Quick-Import & Game Review Toolbar */}
            <div className="duo-card w-full max-w-full box-border overflow-hidden shrink-0 flex flex-col xl:flex-row xl:items-center justify-between gap-3 px-3.5 sm:px-4 py-3">
              <div className="flex-1 min-w-0 flex items-center gap-2.5">
                <span className="text-xs font-display font-extrabold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                  Move
                </span>
                {analyzedMoves.length > 0 && analyzedMoves.length <= 14 ? (
                  <div
                    className="flex-1 grid gap-1 min-w-0"
                    style={{ gridTemplateColumns: `repeat(${analyzedMoves.length}, minmax(0, 1fr))` }}
                  >
                    {analyzedMoves.map((m, idx) => {
                      const filled = idx < currentPly;
                      const isCurrent = idx + 1 === currentPly;
                      return (
                        <button
                          key={m.ply}
                          type="button"
                          onClick={() => selectPly(m.ply)}
                          aria-label={`Jump to move ${m.ply}`}
                          className={`relative h-3.5 rounded-full overflow-hidden transition-[transform,opacity,background-color] duration-150 cursor-pointer ${
                            filled
                              ? m.classification === 'blunder'
                                ? 'bg-[#FF4B4B]'
                                : m.classification === 'brilliant'
                                  ? 'bg-[#1CB0F6]'
                                  : 'bg-[#7C4DFF]'
                              : 'bg-[#E5E9F0] dark:bg-[#131F24]'
                          } ${isCurrent ? 'ring-2 ring-white/85 dark:ring-white/75 scale-y-110' : ''}`}
                        >
                          {filled && isAnalyzing && (
                            <span
                              aria-hidden="true"
                              className="animate-liquid-shine absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="relative flex-1 h-3.5 rounded-full bg-[#E5E9F0] dark:bg-[#131F24] overflow-hidden min-w-0">
                    <div
                      className="relative w-full h-full bg-[#1CB0F6] rounded-full origin-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform overflow-hidden"
                      style={{
                        transform: `scaleX(${
                          analyzedMoves.length > 0
                            ? Math.max(0.06, currentPly / analyzedMoves.length)
                            : 0
                        })`,
                      }}
                    >
                      {isAnalyzing && (
                        <span
                          aria-hidden="true"
                          className="animate-liquid-shine absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                        />
                      )}
                    </div>
                  </div>
                )}
                <span className="font-mono text-xs font-black tabular-nums text-[#1E293B] dark:text-[#F1F5F9] whitespace-nowrap">
                  {currentPly}/{analyzedMoves.length}
                </span>
              </div>

              {/* Quick Username / Platform Analyze Bar + Tools */}
              <div className="w-full xl:w-auto max-w-full flex flex-wrap items-center gap-2 min-w-0">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const handle = quickHandle.trim();
                    if (!handle) {
                      setImportOpen(true);
                      return;
                    }
                    setQuickError(null);
                    setQuickLoading(true);
                    try {
                      if (quickPlatform === 'chesscom') {
                        const archives = await fetchChessComArchives(handle);
                        if (archives.length === 0) {
                          throw new Error(`No public games found for ${handle}.`);
                        }
                        const games = await fetchChessComArchiveGames(archives[0]);
                        const withPgn = games.filter((g) => Boolean(g.pgn));
                        if (withPgn.length === 0) {
                          throw new Error(`No PGN games found for ${handle}.`);
                        }
                        handleConnectUsername(handle);
                        const latest = withPgn[withPgn.length - 1];
                        if (latest?.pgn) runGameReview(latest.pgn, analysisDepth, handle);
                      } else {
                        const games = await fetchLichessUserGames(handle, 5);
                        if (!games.length || !games[0].pgn) {
                          throw new Error(`No games found for ${handle} on Lichess.`);
                        }
                        handleConnectUsername(handle);
                        runGameReview(games[0].pgn, analysisDepth, handle);
                      }
                    } catch (err) {
                      setQuickError(err instanceof Error ? err.message : 'Unable to load games.');
                    } finally {
                      setQuickLoading(false);
                    }
                  }}
                  className="flex flex-wrap items-center gap-1.5 flex-1 sm:flex-initial min-w-0 max-w-full"
                >
                  <div className="flex items-center p-0.5 rounded-xl bg-[#F1F5F9] dark:bg-[#131F24] border border-[#DCE2E8] dark:border-[#2B3E4A] shrink-0">
                    <button
                      type="button"
                      onClick={() => setQuickPlatform('chesscom')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-display font-black transition-colors whitespace-nowrap cursor-pointer ${
                        quickPlatform === 'chesscom'
                          ? 'bg-white dark:bg-[#1CB0F6] text-[#1E293B] dark:text-white shadow-xs'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      Chess.com
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickPlatform('lichess')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-display font-black transition-colors whitespace-nowrap cursor-pointer ${
                        quickPlatform === 'lichess'
                          ? 'bg-white dark:bg-[#7C4DFF] text-[#1E293B] dark:text-white shadow-xs'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      Lichess
                    </button>
                  </div>

                  <input
                    type="text"
                    value={quickHandle}
                    onChange={(e) => setQuickHandle(e.target.value)}
                    placeholder={quickPlatform === 'chesscom' ? 'Chess.com ID...' : 'Lichess ID...'}
                    aria-label="Quick import username"
                    className="w-28 sm:w-32 min-w-0 flex-1 sm:flex-initial px-2.5 py-1.5 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border border-[#DCE2E8] dark:border-[#2B3E4A] text-xs font-bold text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1CB0F6]"
                  />

                  <button
                    type="submit"
                    disabled={quickLoading}
                    className="px-2.5 py-1.5 rounded-xl bg-[#1CB0F6] hover:bg-[#179FE0] border-b-2 border-[#1284BC] active:translate-y-[1px] text-white text-[11px] font-display font-black whitespace-nowrap cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {quickLoading ? '...' : 'Load'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    title="Upload PGN / Choose Library Game"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#7C4DFF] hover:bg-[#6E3DF5] border-b-2 border-[#5B32D6] active:translate-y-[1px] text-white text-[11px] font-display font-black whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <FileUp className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">PGN</span>
                  </button>
                </form>

                <ScrollableDropdown
                  options={SAMPLE_GAMES.map((g) => ({
                    value: g.id,
                    label: g.title,
                    sublabel: g.subtitle,
                    group: g.gm || 'Classic Masterpieces',
                  }))}
                  value={
                    SAMPLE_GAMES.find((g) => g.pgn === activePgn)?.id ?? SAMPLE_GAMES[0].id
                  }
                  onChange={(gameId) => {
                    const found = SAMPLE_GAMES.find((g) => g.id === gameId);
                    if (found) runGameReview(found.pgn, analysisDepth);
                  }}
                  ariaLabel="Select Grandmaster Game"
                  variant="compact"
                  menuWidth="wide"
                  className="w-full sm:w-[175px]"
                />

                <ScrollableDropdown
                  options={[
                    { value: '0', label: 'Deep Study', sublabel: 'Unrestricted multi-pass study' },
                    { value: '14', label: 'Depth 14', sublabel: 'Full depth 14 scan' },
                    { value: '18', label: 'Depth 18', sublabel: 'Max tournament precision' },
                  ]}
                  value={String(analysisDepth)}
                  onChange={(val) => {
                    const d = Number(val);
                    setAnalysisDepth(d);
                    runGameReview(activePgn, d);
                  }}
                  ariaLabel="Analysis Depth"
                  variant="compact"
                  menuWidth="wide"
                  className="w-[116px]"
                />

                <button
                  type="button"
                  onClick={() => runGameReview(activePgn, analysisDepth)}
                  disabled={isAnalyzing}
                  className="duo-btn duo-btn-emerald inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-display font-extrabold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAnalyzing ? 'Studying...' : 'Review'}</span>
                </button>

                <ScrollableDropdown
                  options={Object.entries(BOARD_THEMES).map(([id, t]) => ({
                    value: id,
                    label: t.name,
                    swatch: t.dark,
                  }))}
                  value={boardTheme}
                  onChange={(val) => handleThemeChange(val as BoardThemeId)}
                  ariaLabel="Board Theme"
                  variant="compact"
                  menuWidth="wide"
                  className="hidden sm:block w-[150px]"
                />

                <button
                  type="button"
                  onClick={() => setFlipped((v) => !v)}
                  title="Flip Board (F)"
                  aria-label="Flip Board"
                  className="p-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:bg-[#E9EEF2] dark:hover:bg-[#233642] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-[#1E293B] dark:text-[#F1F5F9] cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setBoardSettingsOpen(true)}
                  title="Board & Sound Settings"
                  aria-label="Board & Sound Settings"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:bg-[#E9EEF2] dark:hover:bg-[#233642] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-xs font-display font-bold text-[#1E293B] dark:text-[#F1F5F9] cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#1CB0F6]" />
                  <span className="hidden sm:inline">Board</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={muted ? 'Unmute Sound' : 'Mute Sound'}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="p-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] hover:bg-[#E9EEF2] dark:hover:bg-[#233642] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-[#1E293B] dark:text-[#F1F5F9] cursor-pointer"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {quickError && (
              <div className="px-3.5 py-2 rounded-xl bg-[#FF4B4B]/15 border border-[#FF4B4B]/40 text-xs font-bold text-[#FF6B6B] flex items-center justify-between gap-2">
                <span>{quickError}</span>
                <button
                  type="button"
                  onClick={() => setQuickError(null)}
                  className="text-xs underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Focused Review Workspace (Eval Bar + Board/Mascot + Review Panel) */}
            <div className="max-w-[1440px] mx-auto w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px] gap-3 lg:gap-5 items-start">
              <div className="board-col flex flex-col items-stretch justify-start min-h-0 gap-2 w-full max-w-[min(96vw,720px)] lg:w-[min(calc(100dvh-180px),100%,720px)] lg:max-w-full lg:min-w-[380px] mx-auto box-border">
                <div className="w-full min-w-0">
                  <SpeechBubbleCoach
                    mood={coachBubble.mood}
                    title={coachBubble.title}
                    message={coachBubble.message}
                  />
                </div>

                <div className="w-full min-w-0 flex flex-col gap-1.5 box-border">
                  <div className="pl-[34px] sm:pl-10 min-w-0">
                    <PlayerBanner
                      player={topColor === 'w' ? metadata.white : metadata.black}
                      color={topColor}
                      accuracy={
                        summary
                          ? topColor === 'w'
                            ? summary.whiteAccuracy
                            : summary.blackAccuracy
                          : undefined
                      }
                      capturedPieces={topColor === 'w' ? whiteCaptured : blackCaptured}
                    />
                  </div>

                  <div className="flex items-stretch gap-1.5 sm:gap-2 w-full min-w-0 box-border">
                    <div className="eval-wrap py-1 flex shrink-0">
                      <EvalBar cp={displayedEval.cp} mate={displayedEval.mate} flipped={flipped} />
                    </div>

                    <div className="relative flex-1 min-w-0 aspect-square">
                      <ChessBoard
                        fen={currentBoardFen}
                        flipped={flipped}
                        theme={boardTheme}
                        interactive={true}
                        allowedColor="both"
                        lastMove={lastMoveHighlight}
                        classificationBadge={badgeOnBoard}
                        arrows={boardArrows}
                        hintSquare={lessonHintSq}
                        replayNonce={replayNonce}
                        onMove={handleBoardMove}
                      />

                      {exploreFen && (
                        <button
                          type="button"
                          onClick={() => {
                            setExploreFen(null);
                            setExploreLastMove(null);
                          }}
                          className="absolute top-3 left-3 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#1B2B34]/95 hover:bg-white dark:hover:bg-[#233742] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] border-b-4 text-xs font-display font-extrabold text-[#3C3C3C] dark:text-[#F1F5F9] shadow-md cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[#58CC02]" />
                          <span>Back to Game</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="pl-[34px] sm:pl-10 min-w-0 space-y-1.5">
                    <PlayerBanner
                      player={bottomColor === 'w' ? metadata.white : metadata.black}
                      color={bottomColor}
                      accuracy={
                        summary
                          ? bottomColor === 'w'
                            ? summary.whiteAccuracy
                            : summary.blackAccuracy
                          : undefined
                      }
                      capturedPieces={bottomColor === 'w' ? whiteCaptured : blackCaptured}
                    />

                    {/* Upgraded Docked Primary Board Control Bar Directly Below Chessboard */}
                    <div className="w-full max-w-full box-border rounded-2xl bg-[#EAEFF4] dark:bg-[#0F191E] border-2 border-[#DCE2E8] dark:border-[#233642] p-1.5 pb-2.5 grid grid-cols-5 gap-1.5 shrink-0 shadow-inner">
                      {/* Flip Board (⇄) */}
                      <button
                        type="button"
                        onClick={() => setFlipped((f) => !f)}
                        title="Flip Board (⇄)"
                        aria-label="Flip Board"
                        className="duo-btn duo-btn-slate min-h-[46px] w-full min-w-0 px-1 sm:px-2 rounded-xl cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-display font-extrabold whitespace-nowrap"
                      >
                        <ArrowLeftRight className="w-4 h-4 text-[#1CB0F6] shrink-0" />
                        <span>Flip</span>
                      </button>

                      {/* Previous Move (←) */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          selectPly(Math.max(0, currentPly - 1));
                        }}
                        disabled={currentPly === 0 || isAnalyzing}
                        title="Previous Move (←)"
                        aria-label="Previous Move"
                        className="duo-btn duo-btn-slate min-h-[46px] w-full min-w-0 px-1 sm:px-2 rounded-xl disabled:opacity-40 cursor-pointer disabled:cursor-default flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-[10px] sm:text-xs font-display font-extrabold whitespace-nowrap"
                      >
                        <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                        <span>Prev</span>
                      </button>

                      {/* Play / Pause (▶ / ⏸) */}
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        disabled={analyzedMoves.length === 0 || isAnalyzing}
                        title={isPlaying ? 'Pause' : 'Play (▶)'}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        className={`duo-btn min-h-[46px] w-full min-w-0 px-1 sm:px-2 rounded-xl disabled:opacity-45 cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-display font-black whitespace-nowrap shadow-md ${
                          isPlaying ? 'duo-btn-coral' : 'duo-btn-cyan'
                        }`}
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="w-4 h-4 shrink-0 fill-current" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 shrink-0 fill-current ml-0.5" />
                            <span>Play</span>
                          </>
                        )}
                      </button>

                      {/* Next Move (→) */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          if (currentPly >= analyzedMoves.length) {
                            selectPly(1);
                          } else {
                            selectPly(currentPly + 1);
                          }
                        }}
                        disabled={analyzedMoves.length === 0 || isAnalyzing}
                        title="Next Move (→)"
                        aria-label="Next Move"
                        className="duo-btn duo-btn-violet min-h-[46px] w-full min-w-0 px-1 sm:px-2 rounded-xl disabled:opacity-50 cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-[10px] sm:text-xs font-display font-extrabold whitespace-nowrap"
                      >
                        <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 sm:order-2" />
                        <span className="truncate sm:order-1">
                          {currentPly >= analyzedMoves.length ? 'Replay' : 'Next'}
                        </span>
                      </button>

                      {/* Reset (↺) */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          selectPly(0);
                        }}
                        disabled={currentPly === 0 || isAnalyzing}
                        title="Reset to Start (↺)"
                        aria-label="Reset to Start"
                        className="duo-btn duo-btn-slate min-h-[46px] w-full min-w-0 px-1 sm:px-2 rounded-xl disabled:opacity-40 cursor-pointer disabled:cursor-default flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-[10px] sm:text-xs font-display font-extrabold whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                        <span>Reset</span>
                      </button>
                    </div>

                    {/* Secondary Helper Row: Replay & Hint */}
                    <div className="w-full max-w-full box-border pb-1.5 flex items-center gap-2 pt-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleReplayMove}
                        disabled={analyzedMoves.length === 0 || isAnalyzing}
                        className="duo-btn duo-btn-slate min-h-[40px] flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#1CB0F6] shrink-0" />
                        <span className="truncate">Replay Move</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleShowHint}
                        disabled={analyzedMoves.length === 0 || isAnalyzing}
                        className="duo-btn duo-btn-slate min-h-[40px] flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs font-display font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
                      >
                        <Lightbulb className="w-3.5 h-3.5 text-[#FFC800] shrink-0" />
                        <span className="truncate">{lessonHintSq ? 'Hide Hint' : 'Show Hint'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="report-col w-full min-h-0 flex flex-col lg:h-[min(calc(100dvh-135px),840px)] lg:min-h-[600px]">
                <ReviewPanel
                  metadata={metadata}
                  moves={analyzedMoves}
                  summary={summary}
                  currentPly={currentPly}
                  isAnalyzing={isAnalyzing}
                  analysisProgress={analysisProgress}
                  studyInfo={studyInfo}
                  liveEngineEval={liveEngineEval}
                  showEngineLines={showEngineLines}
                  onToggleEngineLines={() => setShowEngineLines((v) => !v)}
                  onSelectPly={selectPly}
                  onStartRetryMove={(move) => {
                    setExploreFen(null);
                    setRetryState({ active: true, targetMove: move, feedback: 'prompt' });
                  }}
                  onShowCorrectMove={(move) => {
                    setExploreFen(null);
                    setShowBestArrow(true);
                    const bestUci = move.evalBefore.bestMoveUci;
                    if (bestUci && bestUci.length >= 4) {
                      setLessonHintSq(bestUci.slice(0, 2) as Square);
                    }
                    setRetryState({ active: true, targetMove: move, feedback: 'solved' });
                  }}
                  retryState={retryState}
                  onExitRetry={() =>
                    setRetryState({ active: false, targetMove: null, feedback: 'prompt' })
                  }
                  onRunReview={() => {
                    runGameReview(activePgn, analysisDepth);
                  }}
                  showBestArrow={showBestArrow}
                  onToggleBestArrow={() => setShowBestArrow((v) => !v)}
                />
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'puzzles' && (
          <motion.div
            key="tab-puzzles"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-[1880px] mx-auto w-full px-2 sm:px-4 py-3 sm:py-4"
          >
            <DailyPuzzleMode
              mode="vault"
              boardTheme={boardTheme}
              connectedUsername={connectedUsername}
              initialSolvedCount={puzzleProgress.solved}
              initialStreak={puzzleProgress.streak}
              initialSolvedIds={puzzleProgress.solvedIds}
              onXpEarned={handleEarnXp}
              onProgressChange={(solved, streak, solvedIds) => {
                writeStoredSolvedIds(solvedIds);
                setPuzzleProgress({ solved, streak, solvedIds });
                if (userProfile) {
                  void syncServerPuzzleStats(solved, streak, solvedIds);
                }
              }}
              onAnalyzePuzzlePgn={(pgn) => {
                navigateTo('review');
                runGameReview(pgn, analysisDepth);
              }}
            />
          </motion.div>
        )}

        {activeTab === 'rush' && (
          <motion.div
            key="tab-rush"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-[1880px] mx-auto w-full px-2 sm:px-4 py-3 sm:py-4"
          >
            <DailyPuzzleMode
              mode="rush-only"
              boardTheme={boardTheme}
              connectedUsername={connectedUsername}
              initialSolvedCount={puzzleProgress.solved}
              initialStreak={puzzleProgress.streak}
              initialSolvedIds={puzzleProgress.solvedIds}
              onXpEarned={handleEarnXp}
              onProgressChange={(solved, streak, solvedIds) => {
                writeStoredSolvedIds(solvedIds);
                setPuzzleProgress({ solved, streak, solvedIds });
                if (userProfile) {
                  void syncServerPuzzleStats(solved, streak, solvedIds);
                }
              }}
              onAnalyzePuzzlePgn={(pgn) => {
                navigateTo('review');
                runGameReview(pgn, analysisDepth);
              }}
            />
          </motion.div>
        )}

        {activeTab === 'openings' && (
          <motion.div
            key="tab-openings"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <TrainToolsView
                activeTool="openings"
                onSelectTool={(nextTool) => {
                  if (nextTool === 'books') navigateTo('books');
                  else if (nextTool === 'profile') navigateTo('profile');
                  else if (nextTool === 'personality') navigateTo('personality');
                  else if (nextTool !== 'openings') navigateTo('tools', nextTool);
                }}
                hideToolSwitcher={true}
                boardTheme={boardTheme}
                connectedUsername={connectedUsername}
                challengeRequest={challengeRequest}
                puzzleProgress={puzzleProgress}
                onConnectUsername={handleConnectUsername}
                onXpEarned={handleEarnXp}
                onPuzzleProgressChange={(solved, streak, solvedIds) => {
                  writeStoredSolvedIds(solvedIds);
                  setPuzzleProgress({ solved, streak, solvedIds });
                  if (userProfile) {
                    void syncServerPuzzleStats(solved, streak, solvedIds);
                  }
                }}
                onReviewPgn={(pgn, autoFlipUsername) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth, autoFlipUsername);
                }}
                onChallengePlayer={(username) => {
                  setChallengeRequest({ username, nonce: Date.now() });
                  navigateTo('clonebot');
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'books' && (
          <motion.div
            key="tab-books"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <BookShelvesView boardTheme={boardTheme} />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'news' && (
          <motion.div
            key="tab-news"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <ChessNewsPage />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'profile' && (
          <motion.div
            key="tab-profile"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <ChessComHub
                connectedUsername={connectedUsername}
                boardTheme={boardTheme}
                onConnectUsername={handleConnectUsername}
                onReviewChessComGame={(game) => {
                  if (game.pgn) {
                    navigateTo('review');
                    runGameReview(game.pgn, analysisDepth, connectedUsername);
                  }
                }}
                onStudyPgn={(pgn) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth);
                }}
                onChallengePlayer={(username) => {
                  setChallengeRequest({ username, nonce: Date.now() });
                  navigateTo('clonebot');
                }}
                onAskLoveChessAi={handleAskLoveChessAi}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'training' && (
          <motion.div
            key="tab-training"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <MobileTrainingHub
                subPage={trainingSubPage}
                connectedUsername={connectedUsername}
                boardTheme={boardTheme}
                userProfile={userProfile}
                onOpenLogin={() => setAuthPageMode('login')}
                onOpenSignup={() => setAuthPageMode('signup')}
                onChangeSubPage={navigateTrainingSub}
                onNavigateTab={navigateTo}
                onOpenRoadmapStep={(stepOrder) => navigateRoadmapStep(stepOrder)}
                onConnectUsername={handleConnectUsername}
                onOpenImportModal={() => setImportOpen(true)}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'progress' && (
          <motion.div
            key="tab-progress"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <ProgressTrainingView
                connectedUsername={connectedUsername}
                boardTheme={boardTheme}
                xpGems={xpGems}
                lessonStreak={lessonStreak}
                initialStepOrder={activeRoadmapStep}
                onStepUrlChange={navigateRoadmapStep}
                onConnectUsername={handleConnectUsername}
                onXpEarned={handleEarnXp}
                onAskLoveChessAi={handleAskLoveChessAi}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'community' && (
          <motion.div
            key="tab-community"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <CommunityChatView
                userProfile={userProfile}
                onOpenLogin={() => setAuthPageMode('login')}
                onOpenSignup={() => setAuthPageMode('signup')}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'play-bots' && (
          <motion.div
            key="tab-play-bots"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <PlayEngineMode
                modeScope="bots-only"
                boardTheme={boardTheme}
                connectedUsername={connectedUsername}
                onConnectUsername={handleConnectUsername}
                onOpenPlayFriend={() => navigateTo('play-friend')}
                onAnalyzePlayedGame={(pgn) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth);
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'play-friend' && (
          <motion.div
            key="tab-play-friend"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <PlayFriendView
                initialGameId={activeFriendGameId}
                onGameIdChange={navigateFriendGame}
                userProfile={userProfile}
                boardTheme={boardTheme}
                onOpenLogin={() => setAuthPageMode('login')}
                onOpenSignup={() => setAuthPageMode('signup')}
                onBackToBots={() => navigateTo('play-bots')}
                onAnalyzePlayedGame={(pgn) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth);
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'clonebot' && (
          <motion.div
            key="tab-clonebot"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <PlayEngineMode
                modeScope="clone-only"
                boardTheme={boardTheme}
                connectedUsername={connectedUsername}
                onConnectUsername={handleConnectUsername}
                challengeRequest={challengeRequest}
                onAnalyzePlayedGame={(pgn) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth);
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'personality' && (
          <motion.div
            key="tab-personality"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <ChessPersonalityView
                connectedUsername={connectedUsername}
                onConnectUsername={handleConnectUsername}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'fide' && (
          <motion.div
            key="tab-fide"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <FideProfileView
                connectedUsername={connectedUsername}
                onReviewPgn={(pgn, autoFlipUsername) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth, autoFlipUsername);
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {(activeTab === 'tools' || activeTab === 'train') && (
          <motion.div
            key="tab-tools"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-w-0"
          >
            <Suspense fallback={<RouteLoadingFallback />}>
              <TrainToolsView
                activeTool={
                  ['fen', 'elo', 'radar'].includes(trainTool)
                    ? trainTool
                    : 'fen'
                }
                onSelectTool={setTrainTool}
                allowedTools={['fen', 'elo', 'radar']}
                boardTheme={boardTheme}
                connectedUsername={connectedUsername}
                challengeRequest={challengeRequest}
                puzzleProgress={puzzleProgress}
                onConnectUsername={handleConnectUsername}
                onXpEarned={handleEarnXp}
                onPuzzleProgressChange={(solved, streak, solvedIds) => {
                  writeStoredSolvedIds(solvedIds);
                  setPuzzleProgress({ solved, streak, solvedIds });
                  if (userProfile) {
                    void syncServerPuzzleStats(solved, streak, solvedIds);
                  }
                }}
                onReviewPgn={(pgn, autoFlipUsername) => {
                  navigateTo('review');
                  runGameReview(pgn, analysisDepth, autoFlipUsername);
                }}
                onChallengePlayer={(username) => {
                  setChallengeRequest({ username, nonce: Date.now() });
                  navigateTo('clonebot');
                }}
              />
            </Suspense>
          </motion.div>
        )}
      </main>

      {/* Clean 5-Tab Mobile App Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Mobile App Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-[#191b1d] border-t border-[#E4E6DE] dark:border-[#2e3135] pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 px-2 grid grid-cols-5 gap-1 shadow-[0_-6px_24px_rgba(26,29,25,0.06)]"
      >
        {(
          [
            { id: 'home' as WorkspaceTab, label: 'Today' },
            { id: 'training' as WorkspaceTab, label: 'Training' },
            { id: 'progress' as WorkspaceTab, label: 'Progress' },
            { id: 'play-bots' as WorkspaceTab, label: 'Play' },
          ] as const
        ).map((item) => {
          const active =
            activeTab === item.id ||
            (item.id === 'play-bots' && activeTab === 'play-friend') ||
            (item.id === 'training' && ['puzzles', 'rush', 'review', 'books'].includes(activeTab));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`min-h-[54px] flex flex-col items-center justify-center gap-1 text-[11px] font-display transition-colors cursor-pointer ${
                active
                  ? 'text-[#059669] dark:text-[#34D399] font-extrabold'
                  : 'text-[#6D736A] dark:text-[#9CA69B] font-medium hover:text-[#1A1D19] dark:hover:text-white'
              }`}
            >
              <span
                className={`relative w-10 h-8 rounded-xl inline-flex items-center justify-center transition-[transform,opacity,background-color] duration-150 overflow-hidden ${
                  active
                    ? 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-amber-400 shadow-[0_0_14px_rgba(16,185,129,0.45)] border-t border-white/45'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.04] border-t border-black/10 dark:border-white/15'
                }`}
              >
                <CustomNavIcon id={item.id} active={active} className="w-[19px] h-[19px]" />
              </span>
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-expanded={mobileDrawerOpen}
          aria-label="Open More menu"
          className={`min-h-[54px] flex flex-col items-center justify-center gap-1 text-[11px] font-display transition-colors cursor-pointer ${
            mobileDrawerOpen
              ? 'text-[#059669] dark:text-[#34D399] font-extrabold'
              : 'text-[#6D736A] dark:text-[#9CA69B] font-medium hover:text-[#1A1D19] dark:hover:text-white'
          }`}
        >
          <span
            className={`w-10 h-8 rounded-xl inline-flex items-center justify-center border ${
              mobileDrawerOpen
                ? 'bg-emerald-500/12 border-emerald-500/35 text-[#059669] dark:text-[#34D399]'
                : 'bg-slate-900/[0.04] dark:bg-white/[0.04] border-[#E4E9F1] dark:border-[#2E3135]'
            }`}
          >
            <Menu className="w-[18px] h-[18px]" />
          </span>
          <span className="leading-none">More</span>
        </button>
      </nav>

      {/* 8SPINE Modular Music Player & LoveChess AI Assistant */}
      <SpineModulePlayer />
      <LoveChessAiChatbot
        currentBoardFen={activeTab === 'review' ? currentBoardFen : undefined}
        currentMovesSan={activeTab === 'review' ? currentReviewMovesSan : undefined}
        currentPgn={activeTab === 'review' ? activePgn : undefined}
        contextLabel={activeTab === 'review' ? 'Game Review' : undefined}
        queuedPrompt={queuedAiPrompt}
      />
      <OfflineIndicator />
      <CookieConsentBanner />
      <IOSClayInstallBanner />

      <Suspense fallback={null}>
        {boardSettingsOpen && (
          <BoardSettingsModal
            isOpen={boardSettingsOpen}
            onClose={() => setBoardSettingsOpen(false)}
          />
        )}

        {importOpen && (
          <ImportModal
            isOpen={importOpen}
            onClose={() => setImportOpen(false)}
            onImportPgn={(pgn, autoFlipUsername) => {
              navigateTo('review');
              runGameReview(pgn, analysisDepth, autoFlipUsername);
            }}
            onGoToChessComSync={(username) => {
              if (username) handleConnectUsername(username);
              navigateTo('profile');
            }}
          />
        )}

        {eloCalcOpen && (
          <EloCalculatorModal isOpen={eloCalcOpen} onClose={() => setEloCalcOpen(false)} />
        )}

        {accountOpen && (
          <AccountModal
            isOpen={accountOpen}
            onClose={() => setAccountOpen(false)}
            userProfile={userProfile}
            localSolvedCount={puzzleProgress.solved}
            localStreak={puzzleProgress.streak}
            customAvatarUrl={customAvatarUrl}
            onProfileSynced={(prof) => {
              setUserProfile(prof);
              const preferredHandle =
                prof.primaryPlatform === 'lichess' && prof.lichessUsername
                  ? `lichess:${prof.lichessUsername}`
                  : prof.chessComUsername || (prof.lichessUsername ? `lichess:${prof.lichessUsername}` : '');
              if (preferredHandle) {
                handleConnectUsername(preferredHandle);
              }
            }}
            onSignedOut={() => {
              setUserProfile(null);
            }}
            onOpenFullStudy={(username) => {
              handleConnectUsername(username);
              navigateTo('profile');
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
