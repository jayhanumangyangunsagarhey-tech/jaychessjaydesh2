import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flag,
  Handshake,
  Link2,
  Loader2,
  LogIn,
  MessageCircle,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CHESS_COM_TIME_CONTROLS,
  formatChessClockMs,
  getTimeControlById,
} from '../constants/timeControls';
import { getCombinedAuthToken } from '../services/authClient';
import { AppUserProfile } from '../services/userProfileService';
import { BoardThemeId } from '../types/chess';
import { playChessSound } from '../utils/sound';
import { ChessBoard } from './ChessBoard';
import { PlayerBanner } from './PlayerBanner';

export interface FriendGameState {
  id: string;
  createdByUid: string;
  timeControlId: string;
  baseSec: number;
  incSec: number;
  whiteUid: string | null;
  whiteName: string | null;
  whiteAvatar?: string;
  blackUid: string | null;
  blackName: string | null;
  blackAvatar?: string;
  fen: string;
  pgn: string;
  movesSan: string[];
  lastMove?: { from: string; to: string } | null;
  whiteClockMs: number;
  blackClockMs: number;
  turnStartedAtMs: number | null;
  turn: 'w' | 'b';
  yourColor: 'w' | 'b' | null;
  status: 'waiting' | 'active' | 'finished';
  result?: '1-0' | '0-1' | '1/2-1/2';
  statusReason?: string;
  drawOfferBy?: 'w' | 'b' | null;
  rematchGameId?: string | null;
  chatMessages?: FriendGameChatMessage[];
  serverNowMs?: number;
}

export interface FriendGameChatMessage {
  id: string;
  uid: string;
  senderName: string;
  senderColor: 'w' | 'b';
  text: string;
  createdAtMs: number;
}

interface PlayFriendViewProps {
  initialGameId: string | null;
  onGameIdChange: (id: string | null) => void;
  userProfile: AppUserProfile | null;
  boardTheme: BoardThemeId;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  onAnalyzePlayedGame: (pgn: string) => void;
  onBackToBots?: () => void;
}

function computeCapturedFromFen(fen: string): { whiteCaptured: string[]; blackCaptured: string[] } {
  const startCounts: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
  const currentW: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const currentB: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  try {
    const c = new Chess(fen);
    for (const row of c.board()) {
      for (const sq of row) {
        if (!sq || sq.type === 'k') continue;
        if (sq.color === 'w') currentW[sq.type] += 1;
        else currentB[sq.type] += 1;
      }
    }
  } catch {
    return { whiteCaptured: [], blackCaptured: [] };
  }
  const order = ['q', 'r', 'b', 'n', 'p'];
  const whiteCaptured: string[] = [];
  const blackCaptured: string[] = [];
  for (const p of order) {
    for (let i = 0; i < Math.max(0, startCounts[p] - currentB[p]); i++) whiteCaptured.push(p);
    for (let i = 0; i < Math.max(0, startCounts[p] - currentW[p]); i++) blackCaptured.push(p);
  }
  return { whiteCaptured, blackCaptured };
}

export const PlayFriendView: React.FC<PlayFriendViewProps> = ({
  initialGameId,
  onGameIdChange,
  userProfile,
  boardTheme,
  onOpenLogin,
  onOpenSignup,
  onAnalyzePlayedGame,
  onBackToBots,
}) => {
  const [selectedTimeControlId, setSelectedTimeControlId] = useState<string>('10+0');
  const [colorChoice, setColorChoice] = useState<'random' | 'w' | 'b'>('random');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [moving, setMoving] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [resignConfirm, setResignConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadingGame, setLoadingGame] = useState<boolean>(Boolean(initialGameId));
  const [error, setError] = useState<string | null>(null);
  const [game, setGame] = useState<FriendGameState | null>(null);
  const [liveWhiteMs, setLiveWhiteMs] = useState<number>(0);
  const [liveBlackMs, setLiveBlackMs] = useState<number>(0);
  const [manualFlip, setManualFlip] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [seenChatCount, setSeenChatCount] = useState(0);

  const prevMoveCountRef = useRef<number>(0);
  const prevStatusRef = useRef<string | null>(null);
  const timeoutSettlingRef = useRef<boolean>(false);
  const moveVersionRef = useRef<number>(0);
  const movingRef = useRef<boolean>(false);
  const pollInFlightRef = useRef<boolean>(false);
  const mobileChatScrollRef = useRef<HTMLDivElement | null>(null);
  const desktopChatScrollRef = useRef<HTMLDivElement | null>(null);
  const clockSnapshotRef = useRef<{
    whiteMs: number;
    blackMs: number;
    fetchedAt: number;
    runningTurn: 'w' | 'b' | null;
  }>({ whiteMs: 0, blackMs: 0, fetchedAt: Date.now(), runningTurn: null });

  const selectedTc = useMemo(() => getTimeControlById(selectedTimeControlId), [selectedTimeControlId]);

  const applyServerGame = useCallback((nextGame: FriendGameState) => {
    const prevCount = prevMoveCountRef.current;
    const prevStatus = prevStatusRef.current;
    if (nextGame.movesSan.length > prevCount) {
      const latestSan = nextGame.movesSan[nextGame.movesSan.length - 1] || '';
      if (nextGame.status === 'finished') {
        playChessSound('gameover');
      } else if (latestSan.includes('+')) {
        playChessSound('check');
      } else if (latestSan.includes('x')) {
        playChessSound('capture');
      } else if (latestSan.startsWith('O-O')) {
        playChessSound('castle');
      } else {
        playChessSound('move');
      }
    } else if (prevStatus && prevStatus !== 'finished' && nextGame.status === 'finished') {
      playChessSound('gameover');
    }

    prevMoveCountRef.current = nextGame.movesSan.length;
    prevStatusRef.current = nextGame.status;

    const isClockRunning =
      nextGame.status === 'active' &&
      nextGame.baseSec > 0 &&
      nextGame.movesSan.length > 0 &&
      nextGame.turnStartedAtMs !== null;

    clockSnapshotRef.current = {
      whiteMs: nextGame.whiteClockMs,
      blackMs: nextGame.blackClockMs,
      fetchedAt: Date.now(),
      runningTurn: isClockRunning ? nextGame.turn : null,
    };
    timeoutSettlingRef.current = false;
    setLiveWhiteMs(nextGame.whiteClockMs);
    setLiveBlackMs(nextGame.blackClockMs);
    setGame(nextGame);
  }, []);

  const fetchGame = useCallback(
    async (id: string, showSpinner = false) => {
      if (!showSpinner && (movingRef.current || pollInFlightRef.current)) return;
      const startedVersion = moveVersionRef.current;
      if (showSpinner) setLoadingGame(true);
      pollInFlightRef.current = true;
      try {
        const token = await getCombinedAuthToken();
        const res = await fetch(`/api/friend-games/${encodeURIComponent(id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        const data = (await res.json().catch(() => ({}))) as {
          game?: FriendGameState;
          error?: string;
        };
        // Ignore stale poll responses that raced with a newer local move or action
        if (!showSpinner && (movingRef.current || moveVersionRef.current !== startedVersion)) {
          return;
        }
        if (!res.ok || !data.game) {
          setError(data.error || 'Challenge link not found or expired.');
          if (showSpinner) setGame(null);
          return;
        }
        setError(null);
        applyServerGame(data.game);
      } catch {
        if (showSpinner) {
          setError('Unable to reach game server right now.');
        }
      } finally {
        pollInFlightRef.current = false;
        if (showSpinner) setLoadingGame(false);
      }
    },
    [applyServerGame]
  );

  // Load initial game or clear when initialGameId resets
  useEffect(() => {
    prevMoveCountRef.current = 0;
    prevStatusRef.current = null;
    timeoutSettlingRef.current = false;
    moveVersionRef.current += 1;
    movingRef.current = false;
    pollInFlightRef.current = false;
    setResignConfirm(false);
    setViewPly(null);
    setChatDraft('');
    setSeenChatCount(0);
    if (!initialGameId) {
      setGame(null);
      setLoadingGame(false);
      setError(null);
      return;
    }
    void fetchGame(initialGameId, true);
  }, [initialGameId, userProfile?.uid, fetchGame]);

  useEffect(() => {
    setViewPly(null);
  }, [game?.movesSan.length]);

  // Poll active / waiting games smoothly every 850ms (single-doc read on backend)
  useEffect(() => {
    if (!initialGameId) return;
    if (game?.status === 'finished' && game.rematchGameId) return;
    const intervalMs = game?.status === 'finished' ? 4000 : 850;
    const timer = window.setInterval(() => {
      if (!document.hidden && !movingRef.current) {
        void fetchGame(initialGameId, false);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [initialGameId, game?.status, game?.rematchGameId, fetchGame]);

  // Smooth local 200ms clock ticker synced to latest server snapshot
  useEffect(() => {
    const timer = window.setInterval(() => {
      const snap = clockSnapshotRef.current;
      if (!snap.runningTurn) return;
      const elapsed = Math.max(0, Date.now() - snap.fetchedAt);
      if (snap.runningTurn === 'w') {
        const nextMs = Math.max(0, snap.whiteMs - elapsed);
        setLiveWhiteMs(nextMs);
        setLiveBlackMs(snap.blackMs);
        if (nextMs <= 0 && initialGameId && !timeoutSettlingRef.current) {
          timeoutSettlingRef.current = true;
          void fetchGame(initialGameId, false);
        }
      } else {
        const nextMs = Math.max(0, snap.blackMs - elapsed);
        setLiveWhiteMs(snap.whiteMs);
        setLiveBlackMs(nextMs);
        if (nextMs <= 0 && initialGameId && !timeoutSettlingRef.current) {
          timeoutSettlingRef.current = true;
          void fetchGame(initialGameId, false);
        }
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [initialGameId, fetchGame]);

  const chatMessages = useMemo(() => game?.chatMessages ?? [], [game?.chatMessages]);

  useEffect(() => {
    if (mobileChatOpen) {
      setSeenChatCount(chatMessages.length);
      if (mobileChatScrollRef.current) {
        mobileChatScrollRef.current.scrollTop = mobileChatScrollRef.current.scrollHeight;
      }
    }
    if (desktopChatScrollRef.current) {
      desktopChatScrollRef.current.scrollTop = desktopChatScrollRef.current.scrollHeight;
    }
  }, [chatMessages.length, mobileChatOpen]);

  const unreadChatCount = useMemo(() => {
    if (mobileChatOpen) return 0;
    if (chatMessages.length <= seenChatCount) return 0;
    return chatMessages
      .slice(seenChatCount)
      .filter((m) => m.uid !== userProfile?.uid).length;
  }, [chatMessages, seenChatCount, mobileChatOpen, userProfile?.uid]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!game || !trimmed || sendingChat) return;
    setSendingChat(true);
    setError(null);
    try {
      const token = await getCombinedAuthToken();
      if (!token) {
        setError('Please log in to send chat messages.');
        return;
      }
      const res = await fetch(`/api/friend-games/${encodeURIComponent(game.id)}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        game?: FriendGameState;
        error?: string;
      };
      if (!res.ok || !data.game) {
        setError(data.error || 'Could not send message.');
        return;
      }
      setChatDraft('');
      setSeenChatCount(data.game.chatMessages?.length ?? chatMessages.length + 1);
      applyServerGame(data.game);
    } catch {
      setError('Connection hiccup while sending chat.');
    } finally {
      setSendingChat(false);
    }
  };

  const inviteUrl = useMemo(() => {
    if (!game?.id) return '';
    return `https://www.lovechess.in.net/play-friend/${game.id}`;
  }, [game?.id]);

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleShareInvite = async () => {
    if (!inviteUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Play Chess with Me on LOVE CHESS',
          text: `Join my ${getTimeControlById(game?.timeControlId || selectedTimeControlId).label} chess match!`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyInvite();
  };

  const handleCreateChallenge = async () => {
    if (creating) return;
    setError(null);
    setCreating(true);
    try {
      const token = await getCombinedAuthToken();
      if (!token) {
        setError('Please sign in with an active Love Chess account to create an invite.');
        return;
      }
      const sendCreate = (authToken: string) =>
        fetch('/api/friend-games', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            timeControlId: selectedTimeControlId,
            colorChoice,
          }),
        });
      let res = await sendCreate(token);
      if (res.status === 401) {
        const refreshed = await getCombinedAuthToken(true);
        if (refreshed && refreshed !== token) {
          res = await sendCreate(refreshed);
        }
      }
      const data = (await res.json().catch(() => ({}))) as {
        game?: FriendGameState;
        error?: string;
      };
      if (!res.ok || !data.game) {
        if (res.status === 401) {
          setError('Your session expired on the server. Please log out and log in again, then create the invite link.');
          return;
        }
        setError(
          data.error ||
            `Could not create invite link (HTTP ${res.status}). Please try again.`
        );
        return;
      }
      applyServerGame(data.game);
      onGameIdChange(data.game.id);
    } catch {
      setError('Could not connect to server to create invite link.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinChallenge = async () => {
    if (!game || joining) return;
    setError(null);
    setJoining(true);
    try {
      const token = await getCombinedAuthToken();
      if (!token) {
        setError('Please log in first to accept this match.');
        return;
      }
      const res = await fetch(`/api/friend-games/${encodeURIComponent(game.id)}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        game?: FriendGameState;
        error?: string;
      };
      if (!res.ok || !data.game) {
        setError(data.error || 'Could not join this match.');
        return;
      }
      playChessSound('move');
      applyServerGame(data.game);
    } catch {
      setError('Unable to join right now. Please try again.');
    } finally {
      setJoining(false);
    }
  };

  const handleBoardMove = (move: { from: Square; to: Square; promotion?: PieceSymbol }): boolean => {
    if (!game || game.status !== 'active' || !game.yourColor || game.turn !== game.yourColor || moving) {
      return false;
    }

    // Validate legality locally first for instant feel
    const preview = new Chess(game.fen);
    let legal = null;
    try {
      legal = preview.move({ from: move.from, to: move.to, promotion: move.promotion ?? 'q' });
    } catch {
      return false;
    }
    if (!legal) return false;

    // Bump version so any in-flight poll response cannot overwrite this optimistic move
    moveVersionRef.current += 1;
    movingRef.current = true;
    const nextMoveCount = game.movesSan.length + 1;
    prevMoveCountRef.current = nextMoveCount;

    // Optimistic local state update
    setGame((prev) =>
      prev
        ? {
            ...prev,
            fen: preview.fen(),
            turn: preview.turn(),
            movesSan: [...prev.movesSan, legal.san],
            lastMove: { from: legal.from, to: legal.to },
          }
        : prev
    );

    if (preview.isCheckmate() || preview.isDraw()) playChessSound('gameover');
    else if (preview.inCheck()) playChessSound('check');
    else if (legal.captured) playChessSound('capture');
    else if (legal.san.startsWith('O-O')) playChessSound('castle');
    else playChessSound('move');

    setMoving(true);
    void (async () => {
      try {
        const token = await getCombinedAuthToken();
        if (!token) return;
        const res = await fetch(`/api/friend-games/${encodeURIComponent(game.id)}/move`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            from: move.from,
            to: move.to,
            promotion: move.promotion ?? 'q',
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          game?: FriendGameState;
          error?: string;
        };
        if (res.ok && data.game) {
          moveVersionRef.current += 1;
          prevMoveCountRef.current = data.game.movesSan.length;
          prevStatusRef.current = data.game.status;
          applyServerGame(data.game);
        } else {
          setError(data.error || 'Move rejected by server.');
          movingRef.current = false;
          void fetchGame(game.id, false);
        }
      } catch {
        movingRef.current = false;
        void fetchGame(game.id, false);
      } finally {
        movingRef.current = false;
        setMoving(false);
      }
    })();

    return true;
  };

  const handleAction = async (
    action: 'resign' | 'offer_draw' | 'accept_draw' | 'decline_draw' | 'rematch'
  ) => {
    if (!game || actionBusy) return;
    setActionBusy(true);
    setResignConfirm(false);
    setError(null);
    try {
      const token = await getCombinedAuthToken();
      if (!token) return;
      const res = await fetch(`/api/friend-games/${encodeURIComponent(game.id)}/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        game?: FriendGameState;
        rematchGame?: FriendGameState;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Action could not be completed.');
        return;
      }
      if (data.rematchGame) {
        applyServerGame(data.rematchGame);
        onGameIdChange(data.rematchGame.id);
        return;
      }
      if (data.game) {
        applyServerGame(data.game);
      }
    } catch {
      setError('Connection hiccup while updating match.');
    } finally {
      setActionBusy(false);
    }
  };

  const moveFrames = useMemo(() => {
    const startFen = new Chess().fen();
    const frames: Array<{ fen: string; lastMove: { from: Square; to: Square } | null }> = [
      { fen: startFen, lastMove: null },
    ];
    const sim = new Chess();
    for (const san of game?.movesSan ?? []) {
      try {
        const mv = sim.move(san);
        if (mv) {
          frames.push({ fen: sim.fen(), lastMove: { from: mv.from, to: mv.to } });
        }
      } catch {
        break;
      }
    }
    return frames;
  }, [game?.movesSan]);

  const maxPly = Math.max(0, moveFrames.length - 1);
  const activePly = viewPly !== null ? Math.min(viewPly, maxPly) : maxPly;
  const isViewingLive = viewPly === null || viewPly >= maxPly;
  const displayFen =
    isViewingLive && game ? game.fen : moveFrames[activePly]?.fen ?? game?.fen ?? new Chess().fen();
  const displayLastMove = isViewingLive
    ? game?.lastMove
      ? { from: game.lastMove.from as Square, to: game.lastMove.to as Square }
      : null
    : moveFrames[activePly]?.lastMove ?? null;

  const captured = useMemo(() => computeCapturedFromFen(displayFen), [displayFen]);

  const pairedMoves = useMemo(() => {
    const list = game?.movesSan ?? [];
    const pairs: Array<{ moveNumber: number; white: string; black?: string }> = [];
    for (let i = 0; i < list.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: list[i],
        black: list[i + 1],
      });
    }
    return pairs;
  }, [game?.movesSan]);

  const baseFlip = game?.yourColor === 'b';
  const flipped = manualFlip ? !baseFlip : baseFlip;
  const topColor: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomColor: 'w' | 'b' = flipped ? 'b' : 'w';

  const getPlayerForColor = (c: 'w' | 'b') => {
    if (!game) {
      return { username: c === 'w' ? 'White' : 'Black' };
    }
    return c === 'w'
      ? {
          username: game.whiteName || 'Waiting for friend…',
          avatar: game.whiteAvatar,
        }
      : {
          username: game.blackName || 'Waiting for friend…',
          avatar: game.blackAvatar,
        };
  };

  const clockStringForColor = (c: 'w' | 'b') => {
    if (!game || game.baseSec <= 0) return '∞';
    return formatChessClockMs(c === 'w' ? liveWhiteMs : liveBlackMs);
  };

  const gameTc = getTimeControlById(game?.timeControlId || selectedTimeControlId);

  const renderBackdrop = () => (
    <>
      <img
        src="/assets/aistudio/image_f624eab3.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover object-center z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[#F5F0E6]/25 dark:bg-[#12100E]/50 z-0"
      />
    </>
  );

  // Loading an existing challenge URL
  if (initialGameId && loadingGame && !game) {
    return (
      <div className="relative min-h-[calc(100dvh-2rem)] w-full flex items-center justify-center">
        {renderBackdrop()}
        <div className="relative z-10 w-full max-w-3xl mx-auto px-3 sm:px-6 py-10">
          <div className="rounded-3xl bg-[#FAF6ED]/88 dark:bg-[#26221E]/88 backdrop-blur-md border border-white/75 dark:border-[#3A332C] border-b-[5px] border-b-[#C7BA9F] dark:border-b-[#161310] p-10 flex flex-col items-center justify-center gap-3 text-center shadow-xl">
            <Loader2 className="w-7 h-7 animate-spin text-[#059669]" />
            <p className="text-sm font-display font-bold text-[#3D352B] dark:text-[#E5DEC9]">
              Loading friend match…
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Require login / sign-up before creating or joining a friend challenge
  if (!userProfile) {
    const hostPreview = game?.whiteName || game?.blackName || 'Your friend';
    return (
      <div className="relative min-h-[calc(100dvh-2rem)] w-full flex items-center justify-center">
        {renderBackdrop()}
        <div className="relative z-10 w-full max-w-2xl mx-auto px-3 sm:px-6 py-6 sm:py-10">
          <div className="rounded-3xl bg-[#EFE9DD]/75 dark:bg-[#1E1B18]/75 backdrop-blur-md border border-white/60 dark:border-[#3A332C] p-3 sm:p-5 shadow-2xl">
            <div className="rounded-2xl bg-[#FAF6ED]/94 dark:bg-[#26221E]/94 border border-[#DDD3C1] dark:border-[#3A332C] border-b-[5px] border-b-[#C7BA9F] dark:border-b-[#161310] p-6 sm:p-9 text-center space-y-5">
            <div className="w-28 h-20 sm:w-32 sm:h-24 mx-auto rounded-2xl overflow-hidden border-2 border-white dark:border-[#3A332C] border-b-[4px] border-b-[#C7BA9F] dark:border-b-[#161310] shadow-md bg-[#F2ECE0]">
              <img
                src="/assets/aistudio/image_42a26f39.png"
                alt="Two smiling friends ready to play chess"
                className="w-full h-full object-cover object-top"
              />
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h1 className="text-2xl sm:text-3xl font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                {initialGameId && game
                  ? `${hostPreview} invited you to play!`
                  : 'Play Chess with a Friend'}
              </h1>
              <p className="text-sm font-semibold text-[#6D6356] dark:text-[#B4AA9A] leading-relaxed">
                {initialGameId && game
                  ? `${gameTc.label} (${gameTc.category}) match is ready. Log in or create a free account so both players can make moves live.`
                  : 'Create a private challenge link with popular time controls, send it to your friend, and play live after logging in.'}
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-[#FEE2E2] dark:bg-[#3A1E22] border border-[#FCA5A5] dark:border-[#7F2E35] px-4 py-2.5 text-xs font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenLogin}
                className="w-full sm:w-auto min-w-[160px] min-h-[48px] px-6 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-display font-extrabold border-b-[4px] border-b-[#065F46] active:border-b-0 active:translate-y-[3px] inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>Log In to Play</span>
              </button>
              <button
                type="button"
                onClick={onOpenSignup}
                className="w-full sm:w-auto min-w-[160px] min-h-[48px] px-6 rounded-2xl bg-[#EFE9DD] dark:bg-[#332D27] hover:bg-[#E7DFCF] dark:hover:bg-[#3E3730] text-[#26211B] dark:text-[#FAF6ED] text-sm font-display font-extrabold border border-[#D4C9B6] dark:border-[#4A4138] border-b-[4px] border-b-[#BFB29A] dark:border-b-[#1B1714] active:border-b-0 active:translate-y-[3px] inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <UserPlus className="w-4 h-4 text-[#059669]" />
                <span>Create Account</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
    );
  }

  // Lobby: Create a new invite link
  if (!initialGameId || !game) {
    return (
      <div className="relative min-h-[calc(100dvh-2rem)] w-full flex items-center justify-center">
        {renderBackdrop()}
        <div className="relative z-10 w-full max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
          <div className="rounded-3xl bg-[#EFE9DD]/75 dark:bg-[#1E1B18]/75 backdrop-blur-md border border-white/60 dark:border-[#3A332C] p-3 sm:p-5 space-y-4 shadow-2xl">
            <div className="rounded-2xl bg-[#FAF6ED]/94 dark:bg-[#26221E]/94 border border-[#DDD3C1] dark:border-[#3A332C] border-b-[5px] border-b-[#C7BA9F] dark:border-b-[#161310] p-5 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-14 h-12 sm:w-16 sm:h-14 rounded-2xl overflow-hidden border-2 border-white dark:border-[#3A332C] border-b-[3px] border-b-[#C7BA9F] dark:border-b-[#161310] shadow-xs shrink-0 bg-[#F2ECE0]">
                  <img
                    src="/assets/aistudio/image_42a26f39.png"
                    alt="Two smiling friends"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                    Play with a Friend
                  </h1>
                  <p className="text-xs sm:text-sm font-semibold text-[#6D6356] dark:text-[#B4AA9A]">
                    Pick a time control and send an instant invite link.
                  </p>
                </div>
              </div>

              {onBackToBots && (
                <button
                  type="button"
                  onClick={onBackToBots}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#EFE9DD] dark:bg-[#332D27] border border-[#D4C9B6] dark:border-[#4A4138] border-b-[3px] text-xs font-display font-bold text-[#4B4236] dark:text-[#E5DEC9] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#E7DFCF] dark:hover:bg-[#3E3730]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Play Bots</span>
                </button>
              )}
            </div>

            {error && (
              <div className="rounded-xl bg-[#FEE2E2] dark:bg-[#3A1E22] border border-[#FCA5A5] dark:border-[#7F2E35] px-4 py-2.5 text-xs font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
                {error}
              </div>
            )}

            {/* Time Controls Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#6D6356] dark:text-[#B4AA9A] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Time Control</span>
                </span>
                <span className="text-xs font-mono font-bold text-[#059669] dark:text-[#34D399]">
                  {selectedTc.category} · {selectedTc.label}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {CHESS_COM_TIME_CONTROLS.map((tc) => {
                  const active = tc.id === selectedTimeControlId;
                  return (
                    <button
                      key={tc.id}
                      type="button"
                      onClick={() => setSelectedTimeControlId(tc.id)}
                      className={`min-h-[48px] px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#059669] text-white border-[#047857] border-b-[4px] border-b-[#065F46] shadow-sm'
                          : 'bg-[#F2ECE0] dark:bg-[#302A24] text-[#2B251E] dark:text-[#EFE9DD] border-[#DCD1BE] dark:border-[#423A31] border-b-[3px] border-b-[#C7BA9F] dark:border-b-[#191613] hover:bg-[#EAE1D0] dark:hover:bg-[#3A332C]'
                      }`}
                    >
                      <div className="text-sm font-display font-black leading-tight tabular-nums">
                        {tc.label}
                      </div>
                      <div
                        className={`text-[10.5px] font-semibold ${
                          active ? 'text-emerald-100' : 'text-[#7D7162] dark:text-[#9E9484]'
                        }`}
                      >
                        {tc.category}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Centered Side Selector + Create Invite Link */}
            <div className="pt-2 flex flex-col items-center text-center space-y-5">
              <div className="w-full max-w-md space-y-2.5">
                <div className="text-xs font-display font-extrabold uppercase tracking-wider text-[#6D6356] dark:text-[#B4AA9A]">
                  Play As
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'random', label: 'Random' },
                      { id: 'w', label: 'White' },
                      { id: 'b', label: 'Black' },
                    ] as const
                  ).map((opt) => {
                    const active = colorChoice === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setColorChoice(opt.id)}
                        className={`min-h-[46px] px-3 py-2 rounded-xl text-xs sm:text-sm font-display font-extrabold border inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-[#26211B] dark:bg-[#FAF6ED] text-[#FAF6ED] dark:text-[#26211B] border-[#1A1612] dark:border-white border-b-[4px] border-b-black/45 shadow-sm'
                            : 'bg-[#F2ECE0] dark:bg-[#302A24] text-[#4B4236] dark:text-[#DFD6C5] border-[#DCD1BE] dark:border-[#423A31] border-b-[3px] border-b-[#C7BA9F] dark:border-b-[#191613] hover:bg-[#EAE1D0] dark:hover:bg-[#3A332C]'
                        }`}
                      >
                        {opt.id === 'w' && (
                          <span className="w-3.5 h-3.5 rounded-full bg-white border border-[#B8AE9C] shrink-0" />
                        )}
                        {opt.id === 'b' && (
                          <span className="w-3.5 h-3.5 rounded-full bg-[#1C1917] border border-[#57534E] shrink-0" />
                        )}
                        {opt.id === 'random' && (
                          <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-r from-white via-white to-[#1C1917] border border-[#9C917F] shrink-0" />
                        )}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateChallenge()}
                className="w-full sm:w-auto min-w-[240px] min-h-[52px] px-8 py-3 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-sm sm:text-base font-display font-black border-b-[5px] border-b-[#065F46] active:border-b-0 active:translate-y-[4px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-all shadow-md"
              >
                {creating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating Link…</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    <span>Create Invite Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
    );
  }

  const isMyTurn = game.status === 'active' && game.yourColor !== null && game.turn === game.yourColor;
  const canJoinOpenSeat =
    game.status === 'waiting' && game.yourColor === null && (!game.whiteUid || !game.blackUid);
  const hasIncomingDrawOffer =
    game.status === 'active' &&
    game.yourColor !== null &&
    game.drawOfferBy &&
    game.drawOfferBy !== game.yourColor;

  return (
    <div className="relative min-h-[calc(100dvh-2rem)] w-full">
      {renderBackdrop()}
      <div className="relative z-10 max-w-6xl mx-auto w-full px-2 sm:px-6 py-3 sm:py-6">
        <div className="rounded-3xl bg-[#EFE9DD]/78 dark:bg-[#1E1B18]/78 backdrop-blur-md border border-white/60 dark:border-[#3A332C] p-2.5 sm:p-5 space-y-4 shadow-2xl">
        {/* Compact Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onGameIdChange(null)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#D4C9B6] dark:border-[#3A332C] border-b-[3px] text-xs font-display font-bold text-[#3D352B] dark:text-[#EFE9DD] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>New Challenge</span>
            </button>
            <span className="text-xs font-display font-extrabold text-[#5F5548] dark:text-[#C8BFA8] inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#059669]" />
              <span>
                {gameTc.label} · {gameTc.category}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setManualFlip((f) => !f)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#D4C9B6] dark:border-[#3A332C] border-b-[3px] text-xs font-display font-bold text-[#3D352B] dark:text-[#EFE9DD] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Flip</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white border-b-[3px] border-b-[#065F46] text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>
          </div>
        </div>

        {/* Waiting Room Banner (Share Link OR Join Seat) */}
        {game.status === 'waiting' && (
          <div className="rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DDD3C1] dark:border-[#3A332C] border-b-[4px] border-b-[#C7BA9F] dark:border-b-[#161310] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {canJoinOpenSeat ? (
              <>
                <div className="space-y-1">
                  <div className="text-base font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                    {(game.whiteName || game.blackName || 'A friend')} challenged you!
                  </div>
                  <p className="text-xs font-semibold text-[#6D6356] dark:text-[#B4AA9A]">
                    Time control: {gameTc.label} ({gameTc.category}). Accept to start the clocks on first move.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={joining}
                  onClick={() => void handleJoinChallenge()}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-display font-black border-b-[4px] border-b-[#065F46] inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Swords className="w-4 h-4" />}
                  <span>{joining ? 'Joining…' : 'Join & Play Match'}</span>
                </button>
              </>
            ) : (
              <>
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                    Waiting for your friend to join…
                  </div>
                  <div className="flex items-center gap-2 bg-[#EFE9DD] dark:bg-[#1E1B18] border border-[#D4C9B6] dark:border-[#3A332C] rounded-xl px-3 py-2 text-xs font-mono text-[#3D352B] dark:text-[#E5DEC9] truncate">
                    <span className="truncate flex-1">{inviteUrl}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-display font-extrabold border-b-[4px] border-b-[#065F46] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Link Copied' : 'Copy Invite Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareInvite()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FAF6ED] dark:bg-[#332D27] border border-[#D4C9B6] dark:border-[#4A4138] border-b-[4px] text-xs font-display font-extrabold text-[#26211B] dark:text-[#FAF6ED] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#059669]" />
                    <span>Share</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Incoming Draw Offer Banner */}
        {hasIncomingDrawOffer && (
          <div className="rounded-2xl bg-[#FFFBEB] dark:bg-[#332712] border border-[#FCD34D] dark:border-[#785118] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-display font-extrabold text-[#92400E] dark:text-[#FCD34D]">
              Your friend offered a draw.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleAction('accept_draw')}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#059669] text-white text-xs font-display font-bold cursor-pointer"
              >
                Accept Draw
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleAction('decline_draw')}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white dark:bg-[#26221E] border border-[#D4C9B6] text-xs font-display font-bold text-[#3D352B] dark:text-[#EFE9DD] cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {/* Game Result Banner */}
        {game.status === 'finished' && (
          <div className="rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DDD3C1] dark:border-[#3A332C] border-b-[4px] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm sm:text-base font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                {game.result} · {game.statusReason || 'Game finished'}
              </div>
              <div className="text-xs font-semibold text-[#6D6356] dark:text-[#B4AA9A]">
                Review key moments with Coach or challenge for a rematch.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onAnalyzePlayedGame(game.pgn)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-display font-extrabold border-b-[3px] border-b-[#065F46] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Ask Coach to Review</span>
              </button>
              {game.yourColor && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleAction('rematch')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EFE9DD] dark:bg-[#332D27] border border-[#D4C9B6] dark:border-[#4A4138] border-b-[3px] text-xs font-display font-extrabold text-[#26211B] dark:text-[#FAF6ED] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Swords className="w-4 h-4 text-[#059669]" />
                  <span>{game.rematchGameId ? 'Open Rematch' : 'Rematch'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FEE2E2] dark:bg-[#3A1E22] border border-[#FCA5A5] dark:border-[#7F2E35] px-4 py-2.5 text-xs font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        {/* Main Board + Moves Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-4 sm:gap-6 items-start">
          {/* Board Column */}
          <div className="w-full max-w-[560px] mx-auto lg:mx-0 space-y-2.5">
            <PlayerBanner
              player={getPlayerForColor(topColor)}
              color={topColor}
              isTurn={game.status === 'active' && game.turn === topColor}
              capturedPieces={topColor === 'w' ? captured.whiteCaptured : captured.blackCaptured}
              clockText={clockStringForColor(topColor)}
            />

            <ChessBoard
              fen={displayFen}
              flipped={flipped}
              theme={boardTheme}
              interactive={isMyTurn && isViewingLive}
              autoCenterOnMount={true}
              allowedColor={game.yourColor ?? 'w'}
              lastMove={displayLastMove}
              onMove={handleBoardMove}
            />

            <PlayerBanner
              player={getPlayerForColor(bottomColor)}
              color={bottomColor}
              isTurn={game.status === 'active' && game.turn === bottomColor}
              capturedPieces={bottomColor === 'w' ? captured.whiteCaptured : captured.blackCaptured}
              clockText={clockStringForColor(bottomColor)}
            />

            {/* Backward / Forward move navigation */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  const target = Math.max(0, activePly - 1);
                  setViewPly(target >= maxPly ? null : target);
                }}
                disabled={activePly <= 0}
                aria-label="Previous move"
                className="flex-1 min-h-[40px] px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#D4C9B6] dark:border-[#3A332C] border-b-[3px] border-b-[#C7BA9F] dark:border-b-[#161310] text-xs font-display font-extrabold text-[#3D352B] dark:text-[#EFE9DD] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <span className="px-2.5 text-[11px] font-mono font-bold text-[#6D6356] dark:text-[#B4AA9A] tabular-nums shrink-0">
                {activePly}/{maxPly}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (viewPly === null) return;
                  const target = activePly + 1;
                  setViewPly(target >= maxPly ? null : target);
                }}
                disabled={isViewingLive}
                aria-label="Next move"
                className="flex-1 min-h-[40px] px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#D4C9B6] dark:border-[#3A332C] border-b-[3px] border-b-[#C7BA9F] dark:border-b-[#161310] text-xs font-display font-extrabold text-[#3D352B] dark:text-[#EFE9DD] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-default"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Match Controls Directly Below Board (Clean Mobile & Desktop Ergonomics) */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {game.yourColor && game.status === 'active' && (
                <>
                  <button
                    type="button"
                    disabled={actionBusy || game.drawOfferBy === game.yourColor}
                    onClick={() => void handleAction('offer_draw')}
                    className="flex-1 min-w-[115px] min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#D4C9B6] dark:border-[#3A332C] border-b-[4px] border-b-[#C7BA9F] dark:border-b-[#161310] text-xs sm:text-sm font-display font-extrabold text-[#3D352B] dark:text-[#EFE9DD] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Handshake className="w-4 h-4 text-[#059669]" />
                    <span>
                      {game.drawOfferBy === game.yourColor ? 'Draw Offered' : 'Offer Draw'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => {
                      if (!resignConfirm) {
                        setResignConfirm(true);
                        return;
                      }
                      void handleAction('resign');
                    }}
                    className={`flex-1 min-w-[100px] min-h-[44px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-display font-extrabold border-b-[4px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      resignConfirm
                        ? 'bg-[#EF4444] text-white border-[#DC2626] border-b-[#991B1B]'
                        : 'bg-[#FAF6ED] dark:bg-[#26221E] border border-[#D4C9B6] dark:border-[#3A332C] border-b-[#C7BA9F] dark:border-b-[#161310] text-[#B91C1C] dark:text-[#FCA5A5]'
                    }`}
                  >
                    <Flag className="w-4 h-4" />
                    <span>{resignConfirm ? 'Confirm Resign' : 'Resign'}</span>
                  </button>
                </>
              )}

              {/* Mobile Chat Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setMobileChatOpen((prev) => {
                    const next = !prev;
                    if (next) setSeenChatCount(chatMessages.length);
                    return next;
                  });
                }}
                className={`lg:hidden min-h-[44px] px-4 py-2 rounded-2xl border border-b-[4px] text-xs sm:text-sm font-display font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mobileChatOpen
                    ? 'bg-[#059669] text-white border-[#047857] border-b-[#065F46]'
                    : 'bg-[#FAF6ED] dark:bg-[#26221E] border-[#D4C9B6] dark:border-[#3A332C] border-b-[#C7BA9F] dark:border-b-[#161310] text-[#26211B] dark:text-[#FAF6ED]'
                }`}
              >
                <MessageCircle className={`w-4 h-4 ${mobileChatOpen ? 'text-white' : 'text-[#059669]'}`} />
                <span>Chat</span>
                {unreadChatCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-mono font-black leading-none tabular-nums">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              {game.yourColor && game.pgn && game.movesSan.length > 0 && (
                <button
                  type="button"
                  onClick={() => onAnalyzePlayedGame(game.pgn)}
                  className="flex-1 min-w-[165px] min-h-[44px] px-4 py-2 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-display font-extrabold border-b-[4px] border-b-[#065F46] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Ask Coach to Review</span>
                </button>
              )}
            </div>

            {/* Mobile Inline Friend Chat Drawer */}
            {mobileChatOpen && (
              <div className="lg:hidden rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DDD3C1] dark:border-[#3A332C] border-b-[5px] border-b-[#C7BA9F] dark:border-b-[#161310] p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#E7DFCF] dark:border-[#3A332C] pb-2">
                  <div className="flex items-center gap-2 text-sm font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                    <MessageCircle className="w-4 h-4 text-[#059669]" />
                    <span>Friend Chat</span>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-[#7D7162] dark:text-[#9E9484] tabular-nums">
                    {chatMessages.length} msg
                  </span>
                </div>

                <div
                  ref={mobileChatScrollRef}
                  className="max-h-[210px] overflow-y-auto space-y-2 pr-1"
                >
                  {chatMessages.length === 0 ? (
                    <div className="py-5 text-center text-xs font-semibold text-[#7D7162] dark:text-[#9E9484]">
                      Say hi or wish your friend a good game!
                    </div>
                  ) : (
                    chatMessages.map((m) => {
                      const isMe = m.uid === userProfile?.uid;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                        >
                          <div className="text-[10.5px] font-bold text-[#7D7162] dark:text-[#9E9484] mb-0.5 px-1">
                            {isMe ? 'You' : m.senderName}
                          </div>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs font-semibold leading-snug break-words ${
                              isMe
                                ? 'bg-[#059669] text-white'
                                : 'bg-[#EFE9DD] dark:bg-[#1E1B18] text-[#26211B] dark:text-[#FAF6ED] border border-[#DDD3C1] dark:border-[#3A332C]'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {game.yourColor ? (
                  <form onSubmit={(e) => void handleSendChat(e)} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      maxLength={500}
                      placeholder="Message your friend..."
                      className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#EFE9DD] dark:bg-[#1E1B18] border border-[#D4C9B6] dark:border-[#3A332C] text-xs font-semibold text-[#26211B] dark:text-[#FAF6ED] placeholder:text-[#8C7F6D] focus:outline-none focus:border-[#059669]"
                    />
                    <button
                      type="submit"
                      disabled={!chatDraft.trim() || sendingChat}
                      aria-label="Send message"
                      className="min-w-[44px] min-h-[42px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white border-b-[3px] border-b-[#065F46] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      {sendingChat ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  </form>
                ) : (
                  <p className="text-[11px] font-semibold text-center text-[#7D7162] dark:text-[#9E9484]">
                    Join the match above to chat with your friend.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Panel: Moves Played + Live Friend Chat */}
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DDD3C1] dark:border-[#3A332C] border-b-[5px] border-b-[#C7BA9F] dark:border-b-[#161310] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E7DFCF] dark:border-[#3A332C] pb-2.5">
                <h2 className="text-sm sm:text-base font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                  Moves Played
                </h2>
                <span className="text-xs font-mono font-bold text-[#6D6356] dark:text-[#B4AA9A] tabular-nums">
                  {game.status === 'waiting'
                    ? 'Waiting'
                    : game.status === 'finished'
                      ? game.result || 'Finished'
                      : isMyTurn
                        ? 'Your Turn'
                        : "Friend's Turn"}
                </span>
              </div>

              {pairedMoves.length === 0 ? (
                <div className="py-6 text-center text-xs font-semibold text-[#7D7162] dark:text-[#9E9484]">
                  {game.status === 'waiting'
                    ? 'Share the invite link to start playing.'
                    : 'No moves played yet. White to move!'}
                </div>
              ) : (
                <div className="max-h-[210px] lg:max-h-[235px] overflow-y-auto space-y-1 pr-1">
                  {pairedMoves.map((row) => {
                    const wPly = row.moveNumber * 2 - 1;
                    const bPly = row.moveNumber * 2;
                    return (
                      <div
                        key={row.moveNumber}
                        className="grid grid-cols-[42px_1fr_1fr] items-center px-2 py-1 rounded-lg odd:bg-[#EFE9DD]/70 dark:odd:bg-[#1E1B18]/60 text-xs sm:text-sm font-mono font-bold text-[#26211B] dark:text-[#EFE9DD] tabular-nums"
                      >
                        <span className="text-[#8C7F6D] dark:text-[#8E8575] pl-0.5">
                          {row.moveNumber}.
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewPly(wPly >= maxPly ? null : wPly)}
                          className={`text-left px-2 py-0.5 rounded-md transition-colors cursor-pointer truncate ${
                            activePly === wPly
                              ? 'bg-[#059669]/20 text-[#047857] dark:text-[#34D399]'
                              : 'hover:bg-[#E7DFCF] dark:hover:bg-[#312B25]'
                          }`}
                        >
                          {row.white}
                        </button>
                        {row.black ? (
                          <button
                            type="button"
                            onClick={() => setViewPly(bPly >= maxPly ? null : bPly)}
                            className={`text-left px-2 py-0.5 rounded-md transition-colors cursor-pointer truncate ${
                              activePly === bPly
                                ? 'bg-[#059669]/20 text-[#047857] dark:text-[#34D399]'
                                : 'hover:bg-[#E7DFCF] dark:hover:bg-[#312B25]'
                            }`}
                          >
                            {row.black}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Desktop Persistent Friend Chat */}
            <div className="hidden lg:flex flex-col rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DDD3C1] dark:border-[#3A332C] border-b-[5px] border-b-[#C7BA9F] dark:border-b-[#161310] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E7DFCF] dark:border-[#3A332C] pb-2.5">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#059669]" />
                  <h2 className="text-sm sm:text-base font-display font-black text-[#26211B] dark:text-[#FAF6ED]">
                    Friend Chat
                  </h2>
                </div>
                <span className="text-xs font-mono font-bold text-[#6D6356] dark:text-[#B4AA9A] tabular-nums">
                  {chatMessages.length} msg
                </span>
              </div>

              <div
                ref={desktopChatScrollRef}
                className="h-[195px] overflow-y-auto space-y-2 pr-1"
              >
                {chatMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-xs font-semibold text-[#7D7162] dark:text-[#9E9484] px-4">
                    Say hi or discuss the game live with your friend.
                  </div>
                ) : (
                  chatMessages.map((m) => {
                    const isMe = m.uid === userProfile?.uid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className="text-[10.5px] font-bold text-[#7D7162] dark:text-[#9E9484] mb-0.5 px-1">
                          {isMe ? 'You' : m.senderName}
                        </div>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs font-semibold leading-snug break-words ${
                            isMe
                              ? 'bg-[#059669] text-white'
                              : 'bg-[#EFE9DD] dark:bg-[#1E1B18] text-[#26211B] dark:text-[#FAF6ED] border border-[#DDD3C1] dark:border-[#3A332C]'
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {game.yourColor ? (
                <form onSubmit={(e) => void handleSendChat(e)} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    maxLength={500}
                    placeholder="Message your friend..."
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#EFE9DD] dark:bg-[#1E1B18] border border-[#D4C9B6] dark:border-[#3A332C] text-xs sm:text-sm font-semibold text-[#26211B] dark:text-[#FAF6ED] placeholder:text-[#8C7F6D] focus:outline-none focus:border-[#059669]"
                  />
                  <button
                    type="submit"
                    disabled={!chatDraft.trim() || sendingChat}
                    aria-label="Send message"
                    className="min-w-[44px] min-h-[42px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white border-b-[3px] border-b-[#065F46] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    {sendingChat ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              ) : (
                <p className="text-xs font-semibold text-center text-[#7D7162] dark:text-[#9E9484] py-1">
                  Join the match above to chat with your friend.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
