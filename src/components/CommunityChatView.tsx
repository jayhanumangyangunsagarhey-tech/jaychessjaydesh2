import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowDown,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ImagePlus,
  Info,
  Loader2,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  signInWithGooglePopup,
  subscribeToFirebaseAuth,
} from '../lib/firebase';
import { getCombinedAuthToken } from '../services/authClient';
import { AppUserProfile } from '../services/userProfileService';
import {
  NatashaChatReply,
  SITE_SETTINGS_EVENT,
  SiteSettings,
  loadSiteSettings,
  readCachedSiteSettings,
} from '../services/siteSettingsService';
import { PlayerAvatar } from './PlayerAvatar';
import { ChannelBadgeIcon } from './ChessNavIcons';
import { NatashaSimsAvatar } from './NatashaSimsAvatar';
import {
  checkChatMessageLocally,
  compressImageForChat,
  moderateMessageWithServer,
} from '../utils/chatModeration';

export type CommunityRoomId = string;

export interface CommunityChannelItem {
  id: string;
  label: string;
  title: string;
  tagline: string;
  category?: string;
  guidelines?: string[];
  pinned?: boolean;
  createdByUid?: string;
  createdByName?: string;
  createdAtMs?: number;
}

interface CommunityMessage {
  id: string;
  uid: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  imageDataUrl?: string;
  room: CommunityRoomId;
  createdAt?: Timestamp | number | null;
}

interface CommunityChatViewProps {
  userProfile: AppUserProfile | null;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
}

const DEFAULT_ROOM_GUIDELINES: Record<string, string[]> = {
  general: [
    'Be respectful and sportsmanlike to every player.',
    'No spam, promotions, or external links.',
    'Safe chess screenshots and diagrams are welcome; videos are blocked.',
    'Keep discussions family-friendly and positive.',
  ],
  openings: [
    'Share opening moves, ECO codes, and preparation ideas.',
    'Constructive analysis only — explain the logic behind candidate moves.',
    'No abusive language or trash-talk.',
  ],
  tactics: [
    'Post puzzles with solutions or ask for hint breakdowns.',
    'Mark puzzle answers or move spoilers politely.',
    'Keep it friendly and collaborative.',
  ],
  endgames: [
    'Focus on technical endgames, pawn races, and theoretical draws.',
    'Share calculation lines and key square concepts.',
  ],
};

const ROOMS: CommunityChannelItem[] = [
  {
    id: 'general',
    label: 'General',
    title: 'General Lounge',
    tagline: 'Share wins, games, and friendly chess talk',
    category: 'Lounge',
    guidelines: DEFAULT_ROOM_GUIDELINES.general,
    pinned: true,
  },
  {
    id: 'openings',
    label: 'Openings',
    title: 'Opening Lab',
    tagline: 'Discuss lines, traps, Cow Opening, and repertoires',
    category: 'Openings',
    guidelines: DEFAULT_ROOM_GUIDELINES.openings,
    pinned: true,
  },
  {
    id: 'tactics',
    label: 'Tactics',
    title: 'Tactics Arena',
    tagline: 'Compare calculations, sacrifices, and puzzles',
    category: 'Tactics',
    guidelines: DEFAULT_ROOM_GUIDELINES.tactics,
  },
  {
    id: 'endgames',
    label: 'Endgames',
    title: 'Endgame Study',
    tagline: 'Master pawn races, rooks, and technique',
    category: 'Endgames',
    guidelines: DEFAULT_ROOM_GUIDELINES.endgames,
  },
];

const DEFAULT_ROOM_IDS = new Set<string>(['general', 'openings', 'tactics', 'endgames']);
const QUICK_EMOJIS = ['👍', '🔥', '♟️', '👑', '🎯', '👏', '😄', '💡'];
const MAX_MESSAGE_LEN = 500;
const MAX_AUTHOR_LEN = 60;
const MAX_AVATAR_LEN = 400;

function getTimeMs(ts?: Timestamp | number | null): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  return Number.MAX_SAFE_INTEGER;
}

function formatMessageTime(ts?: Timestamp | number | null): string {
  if (!ts) return 'Sending…';
  try {
    const date = typeof ts === 'number' ? new Date(ts) : ts.toDate();
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    if (sameDay) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function sanitizeHttpsAvatar(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_LEN) return '';
  return trimmed.startsWith('https://') ? trimmed : '';
}

export const CommunityChatView: React.FC<CommunityChatViewProps> = ({
  userProfile,
  onOpenLogin,
  onOpenSignup,
}) => {
  const [channels, setChannels] = useState<CommunityChannelItem[]>(ROOMS);
  const [activeRoom, setActiveRoom] = useState<CommunityRoomId>('general');
  const [channelSearch, setChannelSearch] = useState('');
  const [showDetails, setShowDetails] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [membersOpen, setMembersOpen] = useState(true);
  const [infoOpen, setInfoOpen] = useState(true);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [guidelinesModalOpen, setGuidelinesModalOpen] = useState(false);
  const [isManagingGuidelines, setIsManagingGuidelines] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editTagline, setEditTagline] = useState('');
  const [editGuidelines, setEditGuidelines] = useState<string[]>([]);
  const [newGuidelineDraft, setNewGuidelineDraft] = useState('');
  const [newChannelTitle, setNewChannelTitle] = useState('');
  const [newChannelTagline, setNewChannelTagline] = useState('');
  const [newChannelCategory, setNewChannelCategory] = useState('Community');
  const [newChannelRules, setNewChannelRules] = useState<string[]>([
    'Be respectful and sportsmanlike to every player.',
    'No spam, promotions, external links, or videos. Safe images only.',
    'Keep discussion focused on chess and friendly analysis.',
  ]);
  const [newCustomRuleDraft, setNewCustomRuleDraft] = useState('');
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [savingGuidelines, setSavingGuidelines] = useState(false);
  const [deletingChannel, setDeletingChannel] = useState(false);
  const [confirmDeleteChannel, setConfirmDeleteChannel] = useState(false);

  const [fbUser, setFbUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(true);
  const [forceApiChat, setForceApiChat] = useState<boolean>(false);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null);
  const [preparingImage, setPreparingImage] = useState<boolean>(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [welcomedRooms, setWelcomedRooms] = useState<Partial<Record<CommunityRoomId, string>>>({});
  const [managerReplies, setManagerReplies] = useState<NatashaChatReply[]>(
    () => readCachedSiteSettings().natashaChatReplies ?? []
  );

  const endOfListRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevCountRef = useRef<number>(0);

  const fetchChannels = useCallback(async () => {
    try {
      const res = await fetch('/api/community/channels');
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as {
        defaultChannels?: CommunityChannelItem[];
        customChannels?: CommunityChannelItem[];
      };
      const defaults =
        Array.isArray(data.defaultChannels) && data.defaultChannels.length > 0
          ? data.defaultChannels
          : ROOMS;
      const customs = Array.isArray(data.customChannels) ? data.customChannels : [];
      setChannels([...defaults, ...customs]);
    } catch {
      // Keep static rooms
    }
  }, []);

  useEffect(() => {
    void fetchChannels();
  }, [fetchChannels]);

  useEffect(() => {
    const unsubscribe = subscribeToFirebaseAuth((user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    void loadSiteSettings().then((s) => {
      setManagerReplies(s.natashaChatReplies ?? []);
    });
    const onSettingsUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<SiteSettings>).detail ?? readCachedSiteSettings();
      setManagerReplies(detail.natashaChatReplies ?? []);
    };
    window.addEventListener(SITE_SETTINGS_EVENT, onSettingsUpdate);
    return () => window.removeEventListener(SITE_SETTINGS_EVENT, onSettingsUpdate);
  }, []);

  const roomMeta: CommunityChannelItem = useMemo(
    () => channels.find((r) => r.id === activeRoom) ?? channels[0] ?? ROOMS[0],
    [channels, activeRoom]
  );

  useEffect(() => {
    if (guidelinesModalOpen) {
      setEditTitle(roomMeta.title);
      setEditTagline(roomMeta.tagline);
      const currentRules =
        roomMeta.guidelines ||
        DEFAULT_ROOM_GUIDELINES[roomMeta.id] || [
          'Be respectful and sportsmanlike to every player.',
          'No spam, links, or videos. Safe images only.',
          'Keep discussion centered on chess and good vibes.',
        ];
      setEditGuidelines([...currentRules]);
      setIsManagingGuidelines(false);
      setConfirmDeleteChannel(false);
    }
  }, [guidelinesModalOpen, roomMeta]);

  const isSignedIn = Boolean(userProfile || fbUser);
  const isGoogleVerified = Boolean(fbUser && fbUser.emailVerified);
  const isDefaultRoom = DEFAULT_ROOM_IDS.has(activeRoom);
  const activeUid = fbUser?.uid || userProfile?.uid || '';

  useEffect(() => {
    setForceApiChat(false);
  }, [activeRoom, isGoogleVerified]);

  const fetchApiMessages = useCallback(
    async (room: CommunityRoomId, showSpinner = false) => {
      if (showSpinner) setLoadingMessages(true);
      try {
        let token = (await getCombinedAuthToken()) || (await getCombinedAuthToken(true));
        if (!token) {
          setMessages([]);
          setErrorBanner('Please log in with an active Love Chess account or Google to sync live chat.');
          return;
        }
        let res = await fetch(`/api/community/messages?room=${encodeURIComponent(room)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          const refreshed = await getCombinedAuthToken(true);
          if (refreshed && refreshed !== token) {
            token = refreshed;
            res = await fetch(`/api/community/messages?room=${encodeURIComponent(room)}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        }
        const data = (await res.json().catch(() => ({}))) as {
          messages?: Array<{
            id: string;
            uid: string;
            authorName: string;
            authorAvatar?: string;
            text: string;
            imageDataUrl?: string;
            room: CommunityRoomId;
            createdAtMs: number;
          }>;
          error?: string;
        };
        if (!res.ok) {
          if (res.status === 401) {
            setErrorBanner(data.error || 'Please sign in again to access Community Chat.');
          }
          return;
        }
        const list: CommunityMessage[] = (data.messages || [])
          .filter((m) => checkChatMessageLocally(m.text || '').allowed)
          .map((m) => ({
            id: m.id,
            uid: m.uid,
            authorName: m.authorName || 'Player',
            authorAvatar: m.authorAvatar || '',
            text: m.text || '',
            imageDataUrl: m.imageDataUrl,
            room: m.room || room,
            createdAt: typeof m.createdAtMs === 'number' ? m.createdAtMs : Date.now(),
          }));
        list.sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));
        setErrorBanner(null);
        setMessages(list);
      } catch {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setErrorBanner('You appear to be offline. Waiting for internet connection…');
        }
      } finally {
        if (showSpinner) setLoadingMessages(false);
      }
    },
    []
  );

  // Live room feed: Firestore onSnapshot for default rooms + Google-verified sessions, REST polling otherwise or on fallback
  useEffect(() => {
    if (!authReady || !isSignedIn) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    if (!isGoogleVerified || !isDefaultRoom || forceApiChat) {
      setErrorBanner(null);
      void fetchApiMessages(activeRoom, true);
      const timer = window.setInterval(() => {
        if (!document.hidden) {
          void fetchApiMessages(activeRoom, false);
        }
      }, 2500);
      return () => window.clearInterval(timer);
    }

    setLoadingMessages(true);
    setErrorBanner(null);

    const messagesQuery = query(
      collection(db, 'community_messages'),
      where('room', '==', activeRoom),
      limit(60)
    );

    const unsubscribe = onSnapshot(
      messagesQuery,
      (snapshot) => {
        const rawDocs: CommunityMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          const img =
            typeof data.imageDataUrl === 'string' &&
            /^data:image\/(jpeg|png|webp|gif);base64,/.test(data.imageDataUrl)
              ? data.imageDataUrl
              : '';
          const createdValue =
            (data.createdAt as Timestamp | null) ??
            (typeof data.createdAtMs === 'number' ? data.createdAtMs : null);
          return {
            id: d.id,
            uid: typeof data.uid === 'string' ? data.uid : '',
            authorName: typeof data.authorName === 'string' ? data.authorName : 'Player',
            authorAvatar: typeof data.authorAvatar === 'string' ? data.authorAvatar : '',
            text: typeof data.text === 'string' ? data.text : '',
            imageDataUrl: img || undefined,
            room: (data.room as CommunityRoomId) || activeRoom,
            createdAt: createdValue,
          };
        });

        const docs: CommunityMessage[] = [];
        for (const msg of rawDocs) {
          const check = checkChatMessageLocally(msg.text);
          if (!check.allowed) {
            if (fbUser && msg.uid === fbUser.uid) {
              void deleteDoc(doc(db, 'community_messages', msg.id)).catch(() => {});
            }
            continue;
          }
          docs.push(msg);
        }

        docs.sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));

        setErrorBanner(null);
        setMessages(docs);
        setLoadingMessages(false);
      },
      (err) => {
        setLoadingMessages(false);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('quota')) {
          setErrorBanner('Daily community chat quota reached. Please try again tomorrow.');
        } else {
          setForceApiChat(true);
        }
        try {
          handleFirestoreError(err, OperationType.LIST, `community_messages/${activeRoom}`);
        } catch {
          // Structured error logged cleanly
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, isSignedIn, isGoogleVerified, isDefaultRoom, forceApiChat, fbUser, activeRoom, fetchApiMessages]);

  // Greet signed-in players from Natasha whenever they join a room
  useEffect(() => {
    if (!isSignedIn || !activeUid) return;
    const guestName = (
      userProfile?.displayName ||
      userProfile?.chessComUsername ||
      fbUser?.displayName ||
      fbUser?.email?.split('@')[0] ||
      'friend'
    ).trim();
    const key = `love_chess_natasha_welcomed_${activeUid}_${activeRoom}`;
    try {
      const already = localStorage.getItem(key);
      if (!already) {
        localStorage.setItem(key, '1');
      }
    } catch {
      // ignore storage restrictions
    }
    setWelcomedRooms((prev) =>
      prev[activeRoom] ? prev : { ...prev, [activeRoom]: guestName }
    );
  }, [isSignedIn, activeUid, fbUser, activeRoom, userProfile]);

  const displayedMessages = useMemo(() => {
    const roomExtras: CommunityMessage[] = managerReplies
      .filter((r) => r.room === activeRoom && !r.postedToFirestore)
      .filter((r) => checkChatMessageLocally(r.text).allowed)
      .map((r) => ({
        id: r.id,
        uid: 'natasha-manager',
        authorName: 'Natasha (Manager)',
        authorAvatar: '',
        text: r.text,
        room: r.room,
        createdAt: new Date(r.createdAt).getTime(),
      }));

    const combined = [...messages, ...roomExtras];
    combined.sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));

    const welcomedName = welcomedRooms[activeRoom];
    if (isSignedIn && welcomedName) {
      const welcomeMsg: CommunityMessage = {
        id: `natasha-welcome-${activeRoom}`,
        uid: 'natasha-manager',
        authorName: 'Natasha (Host)',
        authorAvatar: '',
        text: `Welcome to ${roomMeta.title}, ${welcomedName}! Feel free to chat about chess and share safe images. Videos, links, vulgar language, NSFW, and gore are not allowed here.`,
        room: activeRoom,
        createdAt: null,
      };
      return [welcomeMsg, ...combined];
    }

    return combined;
  }, [messages, managerReplies, activeRoom, welcomedRooms, isSignedIn, roomMeta.title]);

  // Smooth auto-scroll on new messages
  useEffect(() => {
    if (displayedMessages.length > prevCountRef.current) {
      endOfListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevCountRef.current = displayedMessages.length;
  }, [displayedMessages.length]);

  const canPost = isSignedIn;

  // Derive real members list directly from active room messages
  const roomMembers = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; avatar?: string; count: number; lastText: string; lastTime: string }
    >();
    for (const m of messages) {
      const key = m.uid || m.authorName;
      const existing = map.get(key);
      map.set(key, {
        uid: key,
        name: m.authorName,
        avatar: m.authorAvatar || existing?.avatar,
        count: (existing?.count ?? 0) + 1,
        lastText: m.text,
        lastTime: formatMessageTime(m.createdAt),
      });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [messages]);

  const filteredRooms = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.tagline.toLowerCase().includes(q)
    );
  }, [channels, channelSearch]);

  const filteredMembers = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    if (!q) return roomMembers;
    return roomMembers.filter(
      (m) => m.name.toLowerCase().includes(q) || m.lastText.toLowerCase().includes(q)
    );
  }, [roomMembers, channelSearch]);

  const pinnedRooms = filteredRooms.filter((r) => r.pinned);
  const otherRooms = filteredRooms.filter((r) => !r.pinned);

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newChannelTitle.trim();
    if (!title || title.length < 3 || creatingChannel) return;
    setCreatingChannel(true);
    setErrorBanner(null);
    try {
      const token = await getCombinedAuthToken();
      if (!token) {
        setErrorBanner('Please sign in to create a channel.');
        return;
      }
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          tagline: newChannelTagline.trim() || `${title} chat & discussion`,
          category: newChannelCategory,
          guidelines: newChannelRules.filter(Boolean),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        channel?: CommunityChannelItem;
        error?: string;
      };
      if (!res.ok || !data.channel) {
        setErrorBanner(data.error || 'Could not create channel.');
        return;
      }
      setChannels((prev) => [...prev, data.channel!]);
      setActiveRoom(data.channel.id);
      setCreateModalOpen(false);
      setNewChannelTitle('');
      setNewChannelTagline('');
    } catch {
      setErrorBanner(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'No internet connection detected.'
          : 'Could not create channel right now. Please try again.'
      );
    } finally {
      setCreatingChannel(false);
    }
  };

  const handleSaveGuidelines = async () => {
    if (!roomMeta || savingGuidelines) return;
    setSavingGuidelines(true);
    setErrorBanner(null);
    try {
      const token = await getCombinedAuthToken();
      if (!token) return;
      const res = await fetch(`/api/community/channels/${encodeURIComponent(roomMeta.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: editTitle.trim(),
          tagline: editTagline.trim(),
          guidelines: editGuidelines.filter(Boolean),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        channel?: CommunityChannelItem;
        error?: string;
      };
      if (!res.ok || !data.channel) {
        setErrorBanner(data.error || 'Could not update guidelines.');
        return;
      }
      setChannels((prev) =>
        prev.map((c) => (c.id === data.channel!.id ? data.channel! : c))
      );
      setIsManagingGuidelines(false);
    } catch {
      setErrorBanner(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'No internet connection detected.'
          : 'Could not update guidelines right now. Please try again.'
      );
    } finally {
      setSavingGuidelines(false);
    }
  };

  const handleDeleteChannel = async () => {
    if (!roomMeta || deletingChannel) return;
    setDeletingChannel(true);
    try {
      const token = await getCombinedAuthToken();
      if (!token) return;
      const res = await fetch(`/api/community/channels/${encodeURIComponent(roomMeta.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setChannels((prev) => prev.filter((c) => c.id !== roomMeta.id));
        setActiveRoom('general');
        setConfirmDeleteChannel(false);
        setGuidelinesModalOpen(false);
      } else {
        setErrorBanner('Could not delete channel right now.');
      }
    } catch {
      setErrorBanner('Could not delete channel right now.');
    } finally {
      setDeletingChannel(false);
    }
  };

  const handleGoogleConnect = async () => {
    setErrorBanner(null);
    setGoogleSigningIn(true);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorBanner('Could not complete Google sign-in. Please allow popups and try again.');
      }
    } finally {
      setGoogleSigningIn(false);
    }
  };

  const handleSelectImageFile = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorBanner(null);
    setModerationNotice(null);
    if (file.type.startsWith('video/')) {
      setModerationNotice('Natasha blocked this file: videos are not allowed in chat. Safe images only.');
      return;
    }
    setPreparingImage(true);
    try {
      const compressed = await compressImageForChat(file);
      setPendingImageDataUrl(compressed);
    } catch (err) {
      setModerationNotice(
        err instanceof Error ? err.message : 'Could not attach this image. Please try another file.'
      );
    } finally {
      setPreparingImage(false);
    }
  };

  const handleComposerPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleSelectImageFile(file);
          return;
        }
      }
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = draft.trim();
    const attachedImage = pendingImageDataUrl;
    if ((!cleaned && !attachedImage) || sending || preparingImage || !isSignedIn) return;

    const safeText = (cleaned || 'Shared an image').slice(0, MAX_MESSAGE_LEN);

    // 1. Instant local check (blocks vulgar language, links, and videos immediately)
    if (cleaned) {
      const localCheck = checkChatMessageLocally(cleaned);
      if (!localCheck.allowed) {
        setModerationNotice(
          localCheck.message || 'Natasha removed this message for violating community guidelines.'
        );
        setDraft('');
        return;
      }
    }

    const rawName =
      userProfile?.displayName ||
      userProfile?.chessComUsername ||
      fbUser?.displayName ||
      fbUser?.email?.split('@')[0] ||
      'Player';
    const authorName = rawName.trim().slice(0, MAX_AUTHOR_LEN) || 'Player';
    const authorAvatar = sanitizeHttpsAvatar(userProfile?.avatarUrl || fbUser?.photoURL);

    setSending(true);
    setErrorBanner(null);
    setModerationNotice(null);
    setEmojiPickerOpen(false);

    const sendViaApi = async (): Promise<boolean> => {
      let token = (await getCombinedAuthToken()) || (await getCombinedAuthToken(true));
      if (!token) {
        setErrorBanner('Please sign in again with your Love Chess account or Google to post.');
        return false;
      }
      const postWithToken = (authTok: string) =>
        fetch('/api/community/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authTok}`,
          },
          body: JSON.stringify({
            room: activeRoom,
            text: cleaned || undefined,
            imageDataUrl: attachedImage || undefined,
            authorName,
            authorAvatar: authorAvatar || undefined,
          }),
        });

      let res = await postWithToken(token);
      if (res.status === 401) {
        const refreshed = await getCombinedAuthToken(true);
        if (refreshed && refreshed !== token) {
          token = refreshed;
          res = await postWithToken(token);
        }
      }

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: {
          id: string;
          uid: string;
          authorName: string;
          authorAvatar?: string;
          text: string;
          imageDataUrl?: string;
          room: CommunityRoomId;
          createdAtMs: number;
        };
        error?: string;
        reason?: string;
      };
      if (!res.ok) {
        if (data.reason) {
          setModerationNotice(
            data.error || 'Natasha blocked this message or image for safety reasons.'
          );
          if (
            data.reason === 'nsfw' ||
            data.reason === 'gore' ||
            data.reason === 'video' ||
            data.reason === 'unsafe_image'
          ) {
            setPendingImageDataUrl(null);
          }
        } else {
          setErrorBanner(data.error || 'Message could not be sent right now. Please try again.');
        }
        return false;
      }

      if (data.message) {
        const posted = data.message;
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== posted.id),
          {
            id: posted.id,
            uid: posted.uid,
            authorName: posted.authorName,
            authorAvatar: posted.authorAvatar || '',
            text: posted.text,
            imageDataUrl: posted.imageDataUrl,
            room: posted.room,
            createdAt: posted.createdAtMs,
          },
        ]);
      } else {
        void fetchApiMessages(activeRoom, false);
      }
      setErrorBanner(null);
      setDraft('');
      setPendingImageDataUrl(null);
      return true;
    };

    try {
      if (!isGoogleVerified || !isDefaultRoom || forceApiChat) {
        await sendViaApi();
        return;
      }

      // Google-verified session on default room: server moderation check + direct Firestore write
      const serverCheck = await moderateMessageWithServer({
        text: cleaned || undefined,
        imageDataUrl: attachedImage || undefined,
      });
      if (!serverCheck.allowed) {
        setModerationNotice(
          serverCheck.message || 'Natasha blocked this message or image for safety reasons.'
        );
        if (serverCheck.reason === 'nsfw' || serverCheck.reason === 'gore' || serverCheck.reason === 'video' || serverCheck.reason === 'unsafe_image') {
          setPendingImageDataUrl(null);
        }
        return;
      }

      const payload: {
        uid: string;
        authorName: string;
        authorAvatar?: string;
        text: string;
        imageDataUrl?: string;
        room: CommunityRoomId;
        createdAt: ReturnType<typeof serverTimestamp>;
      } = {
        uid: activeUid,
        authorName,
        text: safeText,
        room: activeRoom,
        createdAt: serverTimestamp(),
      };
      if (authorAvatar) {
        payload.authorAvatar = authorAvatar;
      }
      if (attachedImage) {
        payload.imageDataUrl = attachedImage;
      }

      try {
        await addDoc(collection(db, 'community_messages'), payload);
        setErrorBanner(null);
        setDraft('');
        setPendingImageDataUrl(null);
      } catch (firestoreErr) {
        const msg = firestoreErr instanceof Error ? firestoreErr.message : String(firestoreErr);
        if (msg.toLowerCase().includes('quota')) {
          setErrorBanner('Daily community chat quota reached. Please try again tomorrow.');
          return;
        }
        try {
          handleFirestoreError(firestoreErr, OperationType.CREATE, `community_messages/${activeRoom}`);
        } catch {
          // Logged
        }
        // Automatically fall back to REST API endpoint (uses Admin SDK / store) before failing
        const sent = await sendViaApi();
        if (sent) {
          setForceApiChat(true);
        }
      }
    } catch {
      setErrorBanner(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'You appear to be offline. Please check your internet connection.'
          : 'Message could not be sent right now. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId: string) => {
    if (!isSignedIn || deletingId) return;
    setDeletingId(msgId);
    setErrorBanner(null);

    const deleteViaApi = async (): Promise<boolean> => {
      const token = (await getCombinedAuthToken()) || (await getCombinedAuthToken(true));
      if (!token) {
        setErrorBanner('Please sign in again to delete messages.');
        return false;
      }
      const res = await fetch(`/api/community/messages/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setErrorBanner('Could not delete that message.');
        return false;
      }
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      return true;
    };

    try {
      if (!isGoogleVerified || !isDefaultRoom || forceApiChat) {
        await deleteViaApi();
        return;
      }
      try {
        await deleteDoc(doc(db, 'community_messages', msgId));
      } catch {
        await deleteViaApi();
      }
    } catch (err) {
      setErrorBanner('Could not delete that message.');
      try {
        handleFirestoreError(err, OperationType.DELETE, `community_messages/${msgId}`);
      } catch {
        // Logged
      }
    } finally {
      setDeletingId(null);
    }
  };

  const selectRoom = (id: CommunityRoomId) => {
    prevCountRef.current = 0;
    setActiveRoom(id);
  };

  const lastMsgTime = messages.length > 0 ? formatMessageTime(messages[messages.length - 1].createdAt) : '';

  return (
    <div className="max-w-[1440px] mx-auto w-full px-1.5 sm:px-5 pt-2 sm:pt-5 pb-1 sm:pb-3">
      {/* Main 3-Pane Messaging Shell (matches Reference Image 1) */}
      <div className="flex flex-col md:flex-row rounded-2xl sm:rounded-[26px] bg-white dark:bg-[#26292c] border border-[#E6ECF5] dark:border-[#34373b] shadow-[0_18px_46px_-16px_rgba(32,52,92,0.28)] overflow-hidden h-[calc(100dvh-136px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-54px)] min-h-[420px] max-h-[860px]">
        {/* ================= LEFT PANE: Messages / Channels / Recent Players ================= */}
        <aside className="w-full md:w-[258px] lg:w-[278px] shrink-0 bg-white dark:bg-[#26292c] border-b md:border-b-0 md:border-r border-[#EDF1F8] dark:border-[#34373b] flex flex-col">
          {/* Header (hidden on compact phones to maximize chat feed space) */}
          <div className="hidden md:flex px-5 pt-4 pb-3 items-center justify-between gap-2 shrink-0">
            <h1 className="text-[20px] font-display font-extrabold tracking-tight text-[#1A2438] dark:text-white">
              Messages
            </h1>
            <div className="flex items-center gap-1">
              {isSignedIn && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorBanner(null);
                    setCreateModalOpen(true);
                  }}
                  title="Create a new channel"
                  aria-label="Create a new channel"
                  className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-display font-bold text-[#3066FF] bg-[#EEF3FE] hover:bg-[#DFE8FD] dark:bg-[#32363b] dark:hover:bg-[#3b4046] cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                title="Write a new message"
                aria-label="Write a new message"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5E6D87] hover:text-[#3066FF] hover:bg-[#EFF4FF] dark:hover:bg-[#32363b] cursor-pointer transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Bar (desktop/tablet) */}
          <div className="hidden md:block px-4 pb-3 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8C98AE] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={channelSearch}
                onChange={(e) => setChannelSearch(e.target.value)}
                placeholder="Search rooms or players"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F3F6FB] dark:bg-[#191b1d] text-xs font-semibold text-[#1A2438] dark:text-white placeholder:text-[#8C98AE] focus:outline-none focus:ring-2 focus:ring-[#3066FF]/40"
              />
            </div>
          </div>

          {/* Scrollable Channel & Member List */}
          <div className="flex-1 overflow-x-auto no-scrollbar md:overflow-x-hidden md:overflow-y-auto px-2 py-1.5 md:px-3 md:pt-0 md:pb-3 flex flex-nowrap md:flex-col gap-1.5 md:gap-4 items-center md:items-stretch">
            {/* Pinned Rooms */}
            <div className="flex flex-nowrap md:flex-col gap-1.5 md:gap-1 shrink-0 md:shrink">
              <div className="hidden md:flex items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[#8C98AE]">
                <Pin className="w-3 h-3" />
                <span>Pinned Chat</span>
              </div>

              {pinnedRooms.map((room) => {
                const active = room.id === activeRoom;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => selectRoom(room.id)}
                    className={`flex items-center gap-2 md:gap-3 px-2.5 py-1.5 md:py-2.5 rounded-xl md:rounded-2xl text-left transition-all cursor-pointer shrink-0 md:w-full ${
                      active
                        ? 'bg-[#EEF3FE] dark:bg-[#32363b]'
                        : 'hover:bg-[#F5F7FC] dark:hover:bg-[#2d3034]'
                    }`}
                  >
                    <ChannelBadgeIcon id={room.id} size="sm" />
                    <div className="min-w-0 flex-1 hidden md:block">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-display font-bold text-[#1A2438] dark:text-white truncate">
                          {room.title}
                        </span>
                        {active && lastMsgTime && (
                          <span className="text-[10px] font-medium text-[#8C98AE] shrink-0 tabular-nums">
                            {lastMsgTime}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-[#7B88A1] dark:text-[#94A3B8] truncate">
                        {active && messages.length > 0
                          ? messages[messages.length - 1].text
                          : room.tagline}
                      </p>
                    </div>
                    <span className="md:hidden text-xs font-display font-bold text-[#1A2438] dark:text-white whitespace-nowrap">
                      {room.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* All Rooms */}
            <div className="flex flex-nowrap md:flex-col gap-1.5 md:gap-1 shrink-0 md:shrink">
              <div className="hidden md:flex items-center justify-between gap-1.5 px-2.5 text-[11px] font-semibold text-[#8C98AE]">
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3 h-3" />
                  <span>All Channels</span>
                </span>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setCreateModalOpen(true);
                    }}
                    className="inline-flex items-center gap-0.5 text-[11px] font-display font-bold text-[#3066FF] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Create</span>
                  </button>
                )}
              </div>
              {isSignedIn && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorBanner(null);
                    setCreateModalOpen(true);
                  }}
                  className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EEF3FE] dark:bg-[#32363b] text-xs font-display font-bold text-[#3066FF] shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Channel</span>
                </button>
              )}

              {otherRooms.map((room) => {
                const active = room.id === activeRoom;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => selectRoom(room.id)}
                    className={`flex items-center gap-2 md:gap-3 px-2.5 py-1.5 md:py-2.5 rounded-xl md:rounded-2xl text-left transition-all cursor-pointer shrink-0 md:w-full ${
                      active
                        ? 'bg-[#EEF3FE] dark:bg-[#32363b]'
                        : 'hover:bg-[#F5F7FC] dark:hover:bg-[#2d3034]'
                    }`}
                  >
                    <ChannelBadgeIcon id={room.id} size="sm" />
                    <div className="min-w-0 flex-1 hidden md:block">
                      <span className="text-[13px] font-display font-bold text-[#1A2438] dark:text-white truncate block">
                        {room.title}
                      </span>
                      <p className="text-[11px] font-medium text-[#7B88A1] dark:text-[#94A3B8] truncate">
                        {room.tagline}
                      </p>
                    </div>
                    <span className="md:hidden text-xs font-display font-bold text-[#1A2438] dark:text-white whitespace-nowrap">
                      {room.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Players from Real Room Messages */}
            {isSignedIn && filteredMembers.length > 0 && (
              <div className="hidden md:flex flex-col gap-1 pt-1">
                <div className="flex items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[#8C98AE]">
                  <Users className="w-3 h-3" />
                  <span>Active in #{roomMeta.label}</span>
                </div>
                {filteredMembers.slice(0, 6).map((member) => (
                  <div
                    key={member.uid}
                    className="flex items-center gap-3 px-2.5 py-2 rounded-2xl hover:bg-[#F5F7FC] dark:hover:bg-[#2d3034] transition-colors"
                  >
                    <PlayerAvatar
                      src={member.avatar}
                      username={member.name}
                      alt={member.name}
                      sizeClass="w-9 h-9"
                      roundedClass="rounded-full"
                      borderClass="border border-[#E5EBF5] dark:border-[#3e4146]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-display font-bold text-[#1A2438] dark:text-white truncate">
                          {member.name}
                        </span>
                        <span className="text-[10px] font-medium text-[#8C98AE] tabular-nums shrink-0">
                          {member.lastTime}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#7B88A1] dark:text-[#94A3B8] truncate">
                        {member.lastText}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* ================= CENTER PANE: Soft Ice-Blue Live Conversation ================= */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#F4F7FC] dark:bg-[#1f2123]">
          {/* Room Header */}
          <header className="px-3 sm:px-6 py-2.5 sm:py-3.5 bg-white dark:bg-[#26292c] border-b border-[#EDF1F8] dark:border-[#34373b] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <ChannelBadgeIcon id={roomMeta.id} size="md" />
              <div className="min-w-0">
                <h2 className="text-[14px] sm:text-base font-display font-extrabold text-[#1A2438] dark:text-white truncate leading-tight">
                  {roomMeta.title}
                </h2>
                <p className="text-[11px] sm:text-[11.5px] font-semibold text-[#16A34A] dark:text-[#4ADE80] truncate">
                  {isSignedIn
                    ? `${roomMembers.length} active ${roomMembers.length === 1 ? 'player' : 'players'}`
                    : 'Sign in to join live chat'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGuidelinesModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#EEF3FE] hover:bg-[#DFE8FD] dark:bg-[#32363b] dark:hover:bg-[#3b4046] border border-[#D4E2FC] dark:border-[#43484e] text-[11px] font-display font-bold text-[#3066FF] dark:text-[#93B4FF] cursor-pointer transition-colors"
                title="View and manage room guidelines"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Guidelines</span>
              </button>
              {isSignedIn && (
                <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-[#F3F6FB] dark:bg-[#32363b] border border-[#E5EBF5] dark:border-[#3e4146] text-[11px] font-semibold text-[#5E6D87] dark:text-[#CBD5E1] tabular-nums">
                  {messages.length} messages
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowDetails((s) => !s)}
                title={showDetails ? 'Hide community details' : 'Show community details'}
                aria-label="Toggle community details"
                className="hidden xl:inline-flex w-9 h-9 rounded-full items-center justify-center text-[#5E6D87] hover:text-[#1A2438] dark:hover:text-white hover:bg-[#F3F6FB] dark:hover:bg-[#32363b] cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-4.5 h-4.5" />
              </button>
            </div>
          </header>

          {/* Auth Gate only when logged out */}
          {!isSignedIn ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center gap-5">
              <div className="w-16 h-16 rounded-3xl bg-white dark:bg-[#2d3034] border border-[#E2E8F5] dark:border-[#3e4146] shadow-md flex items-center justify-center">
                <Lock className="w-7 h-7 text-[#3066FF]" />
              </div>

              <div className="space-y-2 max-w-md">
                <h2 className="text-xl sm:text-2xl font-display font-black text-[#1A2438] dark:text-white">
                  Join the Love Chess Community
                </h2>
                <p className="text-sm font-medium text-[#5E6D87] dark:text-[#94A3B8] leading-relaxed">
                  Log in or create a free account to chat live with other players about openings, tactics, endgames, and your latest games.
                </p>
              </div>

              <div className="flex flex-col items-center gap-2.5 w-full max-w-sm">
                <div className="flex items-center gap-2.5 w-full">
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="flex-1 min-h-[46px] px-5 rounded-full bg-[#3066FF] hover:bg-[#2456E8] text-white text-sm font-display font-bold cursor-pointer shadow-[0_8px_20px_-6px_rgba(48,102,255,0.5)] transition-all"
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSignup}
                    className="flex-1 min-h-[46px] px-5 rounded-full bg-white dark:bg-[#2d3034] border border-[#DCE4F2] dark:border-[#3e4146] text-sm font-display font-bold text-[#1A2438] dark:text-white cursor-pointer hover:bg-[#F1F5FC] dark:hover:bg-[#363a40]"
                  >
                    Create Account
                  </button>
                </div>

                <button
                  type="button"
                  disabled={googleSigningIn}
                  onClick={() => void handleGoogleConnect()}
                  className="w-full min-h-[42px] px-5 rounded-full bg-white dark:bg-[#2d3034] border border-[#DCE4F2] dark:border-[#3e4146] text-xs font-display font-bold text-[#475569] dark:text-[#CBD5E1] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 hover:bg-[#F1F5FC] dark:hover:bg-[#363a40] transition-colors"
                >
                  {googleSigningIn ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Connecting…</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-[#3066FF]" />
                      <span>Or Continue with Google</span>
                    </>
                  )}
                </button>
              </div>

              {errorBanner && (
                <div className="max-w-sm rounded-2xl bg-[#FEF2F2] dark:bg-[#3A1E22] border border-[#FECACA] dark:border-[#7F2E35] px-4 py-2.5 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  {errorBanner}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Error Banner */}
              {errorBanner && (
                <div className="mx-4 sm:mx-6 mt-3 rounded-2xl bg-[#FEF2F2] dark:bg-[#3A1E22] border border-[#FECACA] dark:border-[#7F2E35] px-4 py-2 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] shrink-0">
                  {errorBanner}
                </div>
              )}

              {/* Natasha Moderation Notice */}
              {moderationNotice && (
                <div
                  role="alert"
                  className="mx-4 sm:mx-6 mt-3 rounded-2xl bg-[#FFFBEB] dark:bg-[#2F2513] border border-[#FDE68A] dark:border-[#785118] px-4 py-2 text-xs font-semibold text-[#92400E] dark:text-[#FCD34D] flex items-center justify-between gap-2 shrink-0"
                >
                  <span>{moderationNotice}</span>
                  <button
                    type="button"
                    onClick={() => setModerationNotice(null)}
                    aria-label="Dismiss moderation notice"
                    className="p-0.5 rounded-full hover:bg-[#FEF3C7] dark:hover:bg-[#423215] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-6 py-2.5 sm:py-4 space-y-3 sm:space-y-4">
                <div className="flex justify-center">
                  <span className="px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-full bg-white dark:bg-[#2d3034] border border-[#E5EBF5] dark:border-[#3e4146] text-[10.5px] sm:text-[11px] font-semibold text-[#7B88A1] dark:text-[#94A3B8] shadow-xs">
                    {roomMembers.length} {roomMembers.length === 1 ? 'member' : 'members'} · #{roomMeta.label}
                  </span>
                </div>

                {loadingMessages ? (
                  <div className="h-52 flex flex-col items-center justify-center gap-2 text-[#7B88A1]">
                    <Loader2 className="w-5 h-5 animate-spin text-[#3066FF]" />
                    <span className="text-xs font-semibold">Loading {roomMeta.title}…</span>
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <div className="h-56 flex flex-col items-center justify-center text-center gap-2.5 text-[#7B88A1] px-4">
                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#2d3034] border border-[#E5EBF5] dark:border-[#3e4146] flex items-center justify-center shadow-xs">
                      <MessageSquare className="w-5 h-5 text-[#3066FF]" />
                    </div>
                    <div className="text-sm font-display font-bold text-[#1A2438] dark:text-white">
                      No messages in {roomMeta.title} yet
                    </div>
                    <p className="text-xs font-medium max-w-xs">
                      Say hello or share an opening, tactic, or game review link to start the conversation.
                    </p>
                  </div>
                ) : (
                  displayedMessages.map((msg) => {
                    const isMine = Boolean(activeUid && msg.uid === activeUid);
                    const isNatasha = msg.uid === 'natasha-manager';
                    const isWelcome = msg.id.startsWith('natasha-welcome-');
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-2.5 group ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isMine &&
                          (isNatasha ? (
                            <NatashaSimsAvatar
                              mood={isWelcome ? 'happy' : 'proud'}
                              size="answer"
                              active={isWelcome}
                            />
                          ) : (
                            <PlayerAvatar
                              src={msg.authorAvatar || undefined}
                              username={msg.authorName}
                              alt={msg.authorName}
                              sizeClass="w-9 h-9 mt-0.5"
                              roundedClass="rounded-full"
                              borderClass="border border-[#E2E8F5] dark:border-[#3e4146]"
                            />
                          ))}

                        <div
                          className={`max-w-[88%] sm:max-w-[66%] flex flex-col gap-1 ${
                            isMine ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div className="flex items-center gap-2 px-1">
                            {isMine ? (
                              <>
                                <CheckCheck className="w-3.5 h-3.5 text-[#3066FF]" />
                                <span className="text-[11px] font-medium text-[#8C98AE] tabular-nums">
                                  {formatMessageTime(msg.createdAt)}
                                </span>
                                <span className="text-[12px] font-display font-bold text-[#1A2438] dark:text-white">
                                  Me
                                </span>
                              </>
                            ) : (
                              <>
                                <span
                                  className={`text-[12px] font-display font-bold ${
                                    isNatasha
                                      ? 'text-[#059669] dark:text-[#34D399]'
                                      : 'text-[#1A2438] dark:text-white'
                                  }`}
                                >
                                  {msg.authorName}
                                </span>
                                {!isWelcome && (
                                  <span className="text-[11px] font-medium text-[#8C98AE] tabular-nums">
                                    {formatMessageTime(msg.createdAt)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          <div className={`flex items-center gap-1.5 ${isMine ? 'flex-row' : 'flex-row-reverse'}`}>
                            {isMine && (
                              <button
                                type="button"
                                disabled={deletingId === msg.id}
                                onClick={() => void handleDelete(msg.id)}
                                title="Delete message"
                                aria-label="Delete message"
                                className="p-1.5 rounded-full text-[#8C98AE] hover:text-[#EF4444] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1E22] opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer disabled:opacity-40"
                              >
                                {deletingId === msg.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}

                            <div
                              className={`px-3 py-2 text-[13px] sm:px-4 sm:py-2.5 sm:text-[13.5px] font-medium leading-relaxed whitespace-pre-wrap break-words space-y-2 ${
                                isMine
                                  ? 'bg-[#3066FF] text-white rounded-2xl rounded-tr-sm shadow-[0_6px_16px_-6px_rgba(48,102,255,0.5)]'
                                  : isNatasha
                                    ? 'bg-[#ECFDF5] dark:bg-[#122B22] text-[#064E3B] dark:text-[#D1FAE5] border border-[#A7F3D0] dark:border-[#1F5C45] rounded-2xl rounded-tl-sm'
                                    : 'bg-white dark:bg-[#2d3034] text-[#1E2A40] dark:text-[#F1F5F9] rounded-2xl rounded-tl-sm shadow-[0_2px_6px_rgba(26,36,56,0.06)]'
                              }`}
                            >
                              {msg.imageDataUrl && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxImage(msg.imageDataUrl || null)}
                                  className="block rounded-xl overflow-hidden max-w-[260px] cursor-zoom-in border border-black/10"
                                >
                                  <img
                                    src={msg.imageDataUrl}
                                    alt={msg.text || 'Shared image'}
                                    className="w-full max-h-[240px] object-cover block"
                                    loading="lazy"
                                  />
                                </button>
                              )}
                              {(!msg.imageDataUrl || msg.text !== 'Shared an image') && (
                                <div>{msg.text}</div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endOfListRef} />
              </div>

              {/* Pill-Shaped Message Composer with Safe Image Upload */}
              <form
                onSubmit={(e) => void handleSend(e)}
                className="px-2.5 sm:px-6 py-2 sm:py-3 bg-white dark:bg-[#26292c] border-t border-[#EDF1F8] dark:border-[#34373b] shrink-0 relative space-y-1.5 sm:space-y-2"
              >
                {pendingImageDataUrl && (
                  <div className="flex items-center gap-2.5">
                    <div className="relative rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-[#3e4146] w-16 h-16 shrink-0 bg-[#F8FAFC]">
                      <img
                        src={pendingImageDataUrl}
                        alt="Image preview"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPendingImageDataUrl(null)}
                        aria-label="Remove attached image"
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Image ready — Natasha will check it for safety before posting.
                    </span>
                  </div>
                )}

                {emojiPickerOpen && (
                  <div className="absolute bottom-[70px] right-6 z-20 flex items-center gap-1 bg-white dark:bg-[#32363b] border border-[#E2E8F5] dark:border-[#43464b] rounded-full px-3 py-1.5 shadow-lg">
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => `${prev}${emoji}`.slice(0, MAX_MESSAGE_LEN));
                          inputRef.current?.focus();
                        }}
                        className="w-7 h-7 rounded-full hover:bg-[#F1F5FC] dark:hover:bg-[#2A3F63] text-base flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleSelectImageFile(file);
                  }}
                />

                <div className="flex items-center gap-1 sm:gap-2 rounded-full bg-[#F3F6FB] dark:bg-[#1f2123] px-2 sm:px-4 py-1 sm:py-1.5 border border-[#E6ECF5] dark:border-[#34373b] focus-within:border-[#3066FF] focus-within:ring-2 focus-within:ring-[#3066FF]/15 transition-all">
                  <button
                    type="button"
                    disabled={!canPost || sending || preparingImage}
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach image (no videos)"
                    aria-label="Attach safe image"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7B88A1] hover:text-[#059669] hover:bg-white dark:hover:bg-[#32363b] cursor-pointer transition-colors shrink-0 disabled:opacity-40"
                  >
                    {preparingImage ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4.5 h-4.5" />
                    )}
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    maxLength={MAX_MESSAGE_LEN}
                    value={draft}
                    disabled={!canPost || sending}
                    onChange={(e) => setDraft(e.target.value)}
                    onPaste={handleComposerPaste}
                    placeholder={
                      canPost
                        ? `Write in #${roomMeta.label} (images OK, no links/videos)…`
                        : 'Verify your email to post in Community Chat'
                    }
                    className="flex-1 min-w-0 bg-transparent py-2 text-sm font-medium text-[#1A2438] dark:text-white placeholder:text-[#8C98AE] focus:outline-none disabled:opacity-60"
                  />

                  <span className="hidden sm:inline text-[10.5px] font-mono text-[#94A3B8] tabular-nums shrink-0">
                    {draft.length}/{MAX_MESSAGE_LEN}
                  </span>

                  <button
                    type="button"
                    onClick={() => setEmojiPickerOpen((o) => !o)}
                    aria-label="Add emoji"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7B88A1] hover:text-[#3066FF] hover:bg-white dark:hover:bg-[#32363b] cursor-pointer transition-colors shrink-0"
                  >
                    <Smile className="w-4.5 h-4.5" />
                  </button>

                  <button
                    type="submit"
                    disabled={!canPost || sending || preparingImage || (!draft.trim() && !pendingImageDataUrl)}
                    aria-label="Send message"
                    className="w-9 h-9 rounded-full bg-[#3066FF] hover:bg-[#2456E8] text-white flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-all shrink-0"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>

        {/* ================= RIGHT PANE: Community Details & Members (Reference Image 1) ================= */}
        {showDetails && (
          <aside className="hidden xl:flex flex-col w-[268px] shrink-0 bg-white dark:bg-[#26292c] border-l border-[#EDF1F8] dark:border-[#34373b] overflow-y-auto p-5 space-y-5">
            {/* Community Details */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setDetailsOpen((o) => !o)}
                className="w-full flex items-center justify-between text-[13.5px] font-display font-bold text-[#1A2438] dark:text-white cursor-pointer"
              >
                <span>Community Details</span>
                {detailsOpen ? <ChevronUp className="w-4 h-4 text-[#8C98AE]" /> : <ChevronDown className="w-4 h-4 text-[#8C98AE]" />}
              </button>
              {detailsOpen && (
                <p className="text-[12px] font-medium text-[#7B88A1] dark:text-[#94A3B8] leading-relaxed">
                  {roomMeta.tagline}. Moderated by Natasha: safe images are allowed; videos, links, vulgar language, NSFW, and gore are blocked automatically.
                </p>
              )}
            </div>

            <div className="h-px bg-[#EDF1F8] dark:bg-[#24344E]" />

            {/* Members */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setMembersOpen((o) => !o)}
                className="w-full flex items-center justify-between text-[13.5px] font-display font-bold text-[#1A2438] dark:text-white cursor-pointer"
              >
                <span>Members ({roomMembers.length})</span>
                {membersOpen ? <ChevronUp className="w-4 h-4 text-[#8C98AE]" /> : <ChevronDown className="w-4 h-4 text-[#8C98AE]" />}
              </button>
              {membersOpen && (
                <div className="space-y-2.5">
                  {roomMembers.length === 0 ? (
                    <p className="text-[12px] text-[#8C98AE] font-medium">
                      {isSignedIn ? 'Send the first message to appear here.' : 'Sign in to view active players.'}
                    </p>
                  ) : (
                    roomMembers.slice(0, 8).map((member) => (
                      <div key={member.uid} className="flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar
                          src={member.avatar}
                          username={member.name}
                          alt={member.name}
                          sizeClass="w-8 h-8"
                          roundedClass="rounded-full"
                          borderClass="border border-[#E5EBF5] dark:border-[#3e4146]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-display font-bold text-[#1A2438] dark:text-white truncate">
                            {member.name}
                          </div>
                          <div className="text-[11px] font-medium text-[#8C98AE] tabular-nums">
                            {member.count} {member.count === 1 ? 'message' : 'messages'}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="h-px bg-[#EDF1F8] dark:bg-[#24344E]" />

            {/* Channels Quick Overview */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setInfoOpen((o) => !o)}
                className="w-full flex items-center justify-between text-[13.5px] font-display font-bold text-[#1A2438] dark:text-white cursor-pointer"
              >
                <span>Channels</span>
                {infoOpen ? <ChevronUp className="w-4 h-4 text-[#8C98AE]" /> : <ChevronDown className="w-4 h-4 text-[#8C98AE]" />}
              </button>
              {infoOpen && (
                <div className="space-y-2">
                  {channels.map((room) => {
                    const active = room.id === activeRoom;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => selectRoom(room.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#EEF3FE] dark:bg-[#32363b] text-[#3066FF]'
                            : 'hover:bg-[#F5F7FC] dark:hover:bg-[#2d3034] text-[#475569] dark:text-[#CBD5E1]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ChannelBadgeIcon id={room.id} size="sm" />
                          <span className="text-[12.5px] font-display font-semibold truncate">
                            {room.title}
                          </span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#8C98AE] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="h-px bg-[#EDF1F8] dark:bg-[#24344E]" />

            {/* Quick Settings */}
            <div className="space-y-2">
              <div className="text-[13.5px] font-display font-bold text-[#1A2438] dark:text-white">
                Actions
              </div>
              <button
                type="button"
                onClick={() => endOfListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[12.5px] font-semibold text-[#3066FF] hover:bg-[#EEF3FE] dark:hover:bg-[#32363b] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <ArrowDown className="w-4 h-4" />
                  <span>Jump to Latest</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setGuidelinesModalOpen(true)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[12.5px] font-semibold text-[#5E6D87] dark:text-[#94A3B8] hover:bg-[#F5F7FC] dark:hover:bg-[#2d3034] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Settings className="w-4 h-4" />
                  <span>Room Guidelines</span>
                </span>
                <Info className="w-3.5 h-3.5" />
              </button>
              {isSignedIn && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorBanner(null);
                    setCreateModalOpen(true);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[12.5px] font-semibold text-[#3066FF] hover:bg-[#EEF3FE] dark:hover:bg-[#32363b] cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Plus className="w-4 h-4" />
                    <span>Create Channel</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Click-to-zoom Image Lightbox */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chat image preview"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Shared chat image"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[90dvh] rounded-2xl object-contain cursor-default"
          />
        </div>
      )}
      {/* Create Channel Modal (available to all signed-in users) */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create community channel"
          onClick={() => setCreateModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateChannel}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#26292c] border border-[#E6ECF5] dark:border-[#3A3D42] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#EDF1F8] dark:border-[#34373b] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#EEF3FE] dark:bg-[#32363b] flex items-center justify-center text-[#3066FF]">
                  <MessageSquarePlus className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h3 className="text-base font-display font-black text-[#1A2438] dark:text-white">
                    Create a Channel
                  </h3>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Start a new chess room with your own guidelines
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full hover:bg-[#F3F6FB] dark:hover:bg-[#32363b] flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70dvh] overflow-y-auto">
              <div className="space-y-1.5">
                <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Channel Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={45}
                  value={newChannelTitle}
                  onChange={(e) => setNewChannelTitle(e.target.value)}
                  placeholder="e.g. Sicilian Najdorf Club"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-sm font-semibold text-[#1A2438] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3066FF]/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                    Description
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={newChannelTagline}
                    onChange={(e) => setNewChannelTagline(e.target.value)}
                    placeholder="What should players talk about?"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-sm font-semibold text-[#1A2438] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3066FF]/40"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                    Category
                  </label>
                  <select
                    value={newChannelCategory}
                    onChange={(e) => setNewChannelCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-sm font-semibold text-[#1A2438] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3066FF]/40"
                  >
                    <option value="Community">Community</option>
                    <option value="Openings">Openings</option>
                    <option value="Tactics">Tactics</option>
                    <option value="Endgames">Endgames</option>
                    <option value="Tournaments">Tournaments</option>
                    <option value="Study">Study</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                  Room Guidelines
                </label>
                <div className="space-y-2">
                  {newChannelRules.map((rule, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={140}
                        value={rule}
                        onChange={(e) =>
                          setNewChannelRules((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                        className="flex-1 px-3 py-2 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-xs font-semibold text-[#1A2438] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNewChannelRules((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove rule"
                        className="w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1E22] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={140}
                      value={newCustomRuleDraft}
                      onChange={(e) => setNewCustomRuleDraft(e.target.value)}
                      placeholder="Add another rule..."
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#1f2123] border border-dashed border-[#CBD5E1] dark:border-[#3A3D42] text-xs font-semibold text-[#1A2438] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newCustomRuleDraft.trim();
                        if (!clean) return;
                        setNewChannelRules((prev) => [...prev, clean].slice(0, 12));
                        setNewCustomRuleDraft('');
                      }}
                      className="px-3 py-2 rounded-xl bg-[#EEF3FE] dark:bg-[#32363b] text-xs font-display font-bold text-[#3066FF] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] dark:bg-[#1f2123] border-t border-[#EDF1F8] dark:border-[#34373b] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#2d3034] border border-[#DCE4F2] dark:border-[#3A3D42] text-xs font-display font-bold text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingChannel || newChannelTitle.trim().length < 3}
                className="px-5 py-2 rounded-xl bg-[#3066FF] hover:bg-[#2456E8] text-white text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {creatingChannel ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Create Channel</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clickable & Manageable Room Guidelines Modal */}
      {guidelinesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Room guidelines"
          onClick={() => setGuidelinesModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#26292c] border border-[#E6ECF5] dark:border-[#3A3D42] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#EDF1F8] dark:border-[#34373b] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ChannelBadgeIcon id={roomMeta.id} size="md" />
                <div className="min-w-0">
                  <h3 className="text-base font-display font-black text-[#1A2438] dark:text-white truncate">
                    {roomMeta.title} · Guidelines
                  </h3>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                    {roomMeta.tagline}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuidelinesModalOpen(false)}
                aria-label="Close guidelines"
                className="w-8 h-8 rounded-full hover:bg-[#F3F6FB] dark:hover:bg-[#32363b] flex items-center justify-center text-[#64748B] cursor-pointer shrink-0"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[65dvh] overflow-y-auto">
              {!isManagingGuidelines ? (
                <>
                  <ul className="space-y-2.5">
                    {(
                      roomMeta.guidelines ||
                      DEFAULT_ROOM_GUIDELINES[roomMeta.id] || [
                        'Be respectful and sportsmanlike to every player.',
                        'No spam, links, or videos. Safe images only.',
                        'Keep discussion centered on chess and good vibes.',
                      ]
                    ).map((rule, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F4F7FC] dark:bg-[#1f2123] border border-[#E6ECF5] dark:border-[#34373b]"
                      >
                        <span className="w-6 h-6 rounded-lg bg-[#EEF3FE] dark:bg-[#32363b] text-[#3066FF] text-xs font-mono font-extrabold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-[#334155] dark:text-[#E2E8F0] leading-relaxed">
                          {rule}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {roomMeta.createdByName && (
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Channel created by {roomMeta.createdByName}
                    </p>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  {roomMeta.id.startsWith('c-') &&
                    (roomMeta.createdByUid === activeUid || userProfile?.role === 'admin') && (
                      <div className="grid grid-cols-1 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                            Channel Name
                          </label>
                          <input
                            type="text"
                            maxLength={45}
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-sm font-semibold text-[#1A2438] dark:text-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                            Description
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={editTagline}
                            onChange={(e) => setEditTagline(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-sm font-semibold text-[#1A2438] dark:text-white"
                          />
                        </div>
                      </div>
                    )}

                  <div className="space-y-2">
                    <label className="text-xs font-display font-bold text-[#334155] dark:text-[#CBD5E1]">
                      Edit Guidelines
                    </label>
                    {editGuidelines.map((rule, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={140}
                          value={rule}
                          onChange={(e) =>
                            setEditGuidelines((prev) =>
                              prev.map((item, i) => (i === idx ? e.target.value : item))
                            )
                          }
                          className="flex-1 px-3 py-2 rounded-xl bg-[#F4F7FC] dark:bg-[#191b1d] border border-[#DCE4F2] dark:border-[#3A3D42] text-xs font-semibold text-[#1A2438] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditGuidelines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove guideline"
                          className="w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1E22] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={140}
                        value={newGuidelineDraft}
                        onChange={(e) => setNewGuidelineDraft(e.target.value)}
                        placeholder="Add new guideline..."
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#1f2123] border border-dashed border-[#CBD5E1] dark:border-[#3A3D42] text-xs font-semibold text-[#1A2438] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = newGuidelineDraft.trim();
                          if (!clean) return;
                          setEditGuidelines((prev) => [...prev, clean].slice(0, 12));
                          setNewGuidelineDraft('');
                        }}
                        className="px-3 py-2 rounded-xl bg-[#EEF3FE] dark:bg-[#32363b] text-xs font-display font-bold text-[#3066FF] cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] dark:bg-[#1f2123] border-t border-[#EDF1F8] dark:border-[#34373b] flex flex-wrap items-center justify-between gap-2.5">
              <div>
                {isSignedIn &&
                  roomMeta.id.startsWith('c-') &&
                  (roomMeta.createdByUid === activeUid || userProfile?.role === 'admin') &&
                  (!confirmDeleteChannel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChannel(true)}
                      className="px-3 py-1.5 rounded-xl text-xs font-display font-bold text-[#DC2626] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1E22] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Channel</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingChannel}
                        onClick={handleDeleteChannel}
                        className="px-3 py-1.5 rounded-xl bg-[#DC2626] text-white text-xs font-display font-bold cursor-pointer"
                      >
                        {deletingChannel ? 'Deleting…' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChannel(false)}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#2d3034] border border-[#DCE4F2] text-xs font-bold text-[#64748B] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
              </div>

              <div className="flex items-center gap-2">
                {isSignedIn && !isManagingGuidelines && (
                  <button
                    type="button"
                    onClick={() => setIsManagingGuidelines(true)}
                    className="px-4 py-2 rounded-xl bg-[#EEF3FE] hover:bg-[#DFE8FD] dark:bg-[#32363b] text-[#3066FF] dark:text-[#93B4FF] text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Manage Guidelines</span>
                  </button>
                )}
                {isManagingGuidelines ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsManagingGuidelines(false)}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#2d3034] border border-[#DCE4F2] dark:border-[#3A3D42] text-xs font-display font-bold text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingGuidelines || editGuidelines.filter(Boolean).length === 0}
                      onClick={handleSaveGuidelines}
                      className="px-4 py-2 rounded-xl bg-[#3066FF] hover:bg-[#2456E8] text-white text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {savingGuidelines ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>Save Changes</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGuidelinesModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-white dark:bg-[#2d3034] border border-[#DCE4F2] dark:border-[#3A3D42] text-xs font-display font-bold text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
