import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  FolderPlus,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  Music,
  Pause,
  Play,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CURATED_MUSIC_PRESETS, MUSIC_CATEGORIES, MusicTrack } from '../data/musicTracks';
import {
  SITE_SETTINGS_EVENT,
  SiteSettings,
  loadSiteSettings,
  readCachedSiteSettings,
} from '../services/siteSettingsService';

interface MusicPlayerProps {
  className?: string;
}

const STORAGE_VOLUME_KEY = 'love_chess_music_volume';
const STORAGE_FAVORITES_KEY = 'love_chess_music_favorites_v1';
const MAX_SILENT_RETRIES = 3;

function buildCandidateUrls(track: MusicTrack): string[] {
  const urls: string[] = [track.streamUrl, ...(track.fallbackStreamUrls || [])];
  const audiusMatch = track.streamUrl.match(/\/v1\/tracks\/([^/?#]+)\/stream/i);
  if (audiusMatch && audiusMatch[1]) {
    urls.push(`/api/music/stream/${encodeURIComponent(decodeURIComponent(audiusMatch[1]))}`);
  }
  return Array.from(new Set(urls.filter((u) => typeof u === 'string' && u.trim().length > 0)));
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function readJsonArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const SpineModulePlayer: React.FC<MusicPlayerProps> = React.memo(({ className = '' }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isDismissedPill, setIsDismissedPill] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<'player' | 'library'>('player');

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [awaitingGesture, setAwaitingGesture] = useState<boolean>(false);
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_VOLUME_KEY);
      return saved ? Math.max(0, Math.min(100, Number(saved))) : 80;
    } catch {
      return 80;
    }
  });

  const initialTrackInfo = useMemo(() => {
    const cachedId = readCachedSiteSettings().defaultMusicTrackId;
    const foundIdx = CURATED_MUSIC_PRESETS.findIndex((t) => t.id === cachedId);
    const idx = foundIdx >= 0 ? foundIdx : 0;
    const track = CURATED_MUSIC_PRESETS[idx];
    const startsOnYouTube = Boolean(!track.streamUrl && track.youtubeVideoId);
    return { idx, track, startsOnYouTube };
  }, []);

  const [tracks, setTracks] = useState<MusicTrack[]>(CURATED_MUSIC_PRESETS);
  const [localTracks, setLocalTracks] = useState<MusicTrack[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(initialTrackInfo.idx);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack>(initialTrackInfo.track);
  const [activeStreamUrl, setActiveStreamUrl] = useState<string>(initialTrackInfo.track.streamUrl);
  const [activeEngine, setActiveEngine] = useState<'audio' | 'youtube'>(
    initialTrackInfo.startsOnYouTube ? 'youtube' : 'audio'
  );
  const [activeYouTubeId, setActiveYouTubeId] = useState<string | null>(
    initialTrackInfo.startsOnYouTube ? initialTrackInfo.track.youtubeVideoId || null : null
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readJsonArray(STORAGE_FAVORITES_KEY));

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchTimeoutRef = useRef<number | null>(null);
  const retryTimeoutRef = useRef<number | null>(null);
  const ytAutoplayTimeoutRef = useRef<number | null>(null);
  const ytPlayTimerRef = useRef<number | null>(null);
  const localObjectUrlsRef = useRef<string[]>([]);
  const isExpandedRef = useRef<boolean>(false);
  const failAttemptCountRef = useRef<number>(0);
  const candidateIndexRef = useRef<number>(0);
  const activeTrackRef = useRef<MusicTrack>(initialTrackInfo.track);
  const activeEngineRef = useRef<'audio' | 'youtube'>(
    initialTrackInfo.startsOnYouTube ? 'youtube' : 'audio'
  );
  const repeatRef = useRef<boolean>(false);
  const playSessionIdRef = useRef<number>(0);
  const awaitingGestureRef = useRef<boolean>(false);
  const userPausedRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(false);
  const volumeRef = useRef<number>(volume);
  const isMutedRef = useRef<boolean>(isMuted);

  useEffect(() => {
    isExpandedRef.current = isOpen && !isDismissedPill;
  }, [isOpen, isDismissedPill]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    activeTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    activeEngineRef.current = activeEngine;
  }, [activeEngine]);

  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Sync admin-selected start music track when idle (never interrupting active playback)
  useEffect(() => {
    const applyDefaultTrack = (trackId: string) => {
      if (isPlayingRef.current) return;
      const foundIdx = CURATED_MUSIC_PRESETS.findIndex((t) => t.id === trackId);
      if (foundIdx < 0) return;
      const chosen = CURATED_MUSIC_PRESETS[foundIdx];
      if (activeTrackRef.current.id === chosen.id) return;
      const startsOnYt = Boolean(!chosen.streamUrl && chosen.youtubeVideoId);
      setCurrentTrackIndex(foundIdx);
      setCurrentTrack(chosen);
      setActiveStreamUrl(chosen.streamUrl);
      setActiveEngine(startsOnYt ? 'youtube' : 'audio');
      setActiveYouTubeId(startsOnYt ? chosen.youtubeVideoId || null : null);
    };

    let cancelled = false;
    void loadSiteSettings().then((settings) => {
      if (!cancelled && settings.defaultMusicTrackId) {
        applyDefaultTrack(settings.defaultMusicTrackId);
      }
    });

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<SiteSettings>).detail;
      if (detail?.defaultMusicTrackId) {
        applyDefaultTrack(detail.defaultMusicTrackId);
      }
    };
    window.addEventListener(SITE_SETTINGS_EVENT, onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(SITE_SETTINGS_EVENT, onUpdated);
    };
  }, []);

  const sendYouTubeCommand = useCallback((func: string, args: unknown = '') => {
    const win = ytIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimeoutRef.current !== null) {
      window.clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    if (ytAutoplayTimeoutRef.current !== null) {
      window.clearTimeout(ytAutoplayTimeoutRef.current);
      ytAutoplayTimeoutRef.current = null;
    }
    if (ytPlayTimerRef.current !== null) {
      window.clearTimeout(ytPlayTimerRef.current);
      ytPlayTimerRef.current = null;
    }
  }, []);

  const unlockBrowserAudioContext = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
    } catch {
      // Ignore if AudioContext is restricted
    }
  }, []);

  // Sync volume & mute to <audio> element and YouTube IFrame engine
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.muted = isMuted;
      el.volume = Math.max(0, Math.min(1, volume / 100));
    }
    if (activeEngine === 'youtube') {
      sendYouTubeCommand(isMuted ? 'mute' : 'unMute');
      sendYouTubeCommand('setVolume', [volume]);
    }
  }, [volume, isMuted, activeEngine, sendYouTubeCommand]);

  const scheduleSilentRetry = useCallback(
    (track: MusicTrack, sessionId: number) => {
      if (userPausedRef.current || playSessionIdRef.current !== sessionId) return;
      const el = audioRef.current;
      if (!el) return;

      failAttemptCountRef.current += 1;
      if (failAttemptCountRef.current >= MAX_SILENT_RETRIES) {
        if (track.youtubeVideoId) {
          audioRef.current?.pause();
          setActiveEngine('youtube');
          setActiveYouTubeId(track.youtubeVideoId);
          setIsPlaying(true);
          setIsBuffering(false);
          setPlaybackNotice(null);
          return;
        }
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackNotice('Stream unavailable — try another track or local file.');
        return;
      }

      const candidates = buildCandidateUrls(track);
      const nextCandIdx = (candidateIndexRef.current + 1) % Math.max(1, candidates.length);
      candidateIndexRef.current = nextCandIdx;
      const nextUrl = candidates[nextCandIdx] || track.streamUrl;

      const backoffMs = 600 * Math.pow(2, Math.max(0, failAttemptCountRef.current - 1));
      clearRetryTimer();
      setIsBuffering(true);
      retryTimeoutRef.current = window.setTimeout(() => {
        if (userPausedRef.current || playSessionIdRef.current !== sessionId) return;
        const audioEl = audioRef.current;
        if (!audioEl) return;

        setActiveStreamUrl(nextUrl);
        audioEl.src = nextUrl;
        audioEl.load();
        void audioEl.play().then(
          () => {
            if (playSessionIdRef.current !== sessionId) return;
            setIsPlaying(true);
            setIsBuffering(false);
            setPlaybackNotice(null);
            awaitingGestureRef.current = false;
            setAwaitingGesture(false);
            failAttemptCountRef.current = 0;
          },
          (retryErr) => {
            if (playSessionIdRef.current !== sessionId) return;
            const errName = retryErr instanceof Error ? retryErr.name : '';
            const errMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
            if (errName === 'AbortError') return;
            if (errName === 'NotAllowedError' || /NotAllowedError|gesture/i.test(errMsg)) {
              awaitingGestureRef.current = true;
              setAwaitingGesture(true);
              setIsPlaying(false);
              setIsBuffering(false);
              return;
            }
            scheduleSilentRetry(track, sessionId);
          }
        );
      }, backoffMs);
    },
    [clearRetryTimer]
  );

  // Trigger native <audio> playback or YouTube Music Direct IFrame engine
  const startAudioElement = useCallback(
    async (
      trackToPlay?: MusicTrack,
      options?: { isAutoStart?: boolean; resetRetries?: boolean }
    ) => {
      const targetTrack = trackToPlay || activeTrackRef.current;
      const sessionId = ++playSessionIdRef.current;
      userPausedRef.current = false;
      clearRetryTimer();

      if (options?.resetRetries !== false) {
        failAttemptCountRef.current = 0;
        candidateIndexRef.current = 0;
      }

      unlockBrowserAudioContext();
      setPlaybackNotice(null);

      const candidates = buildCandidateUrls(targetTrack);
      // If track has no direct audio URL and uses YouTube Music Direct module, switch to YouTube engine
      if (candidates.length === 0 && targetTrack.youtubeVideoId) {
        audioRef.current?.pause();
        setActiveEngine('youtube');
        setActiveYouTubeId(targetTrack.youtubeVideoId);

        if (options?.isAutoStart) {
          setIsBuffering(true);
          setIsPlaying(false);
          awaitingGestureRef.current = true;
          setAwaitingGesture(true);
          ytAutoplayTimeoutRef.current = window.setTimeout(() => {
            if (playSessionIdRef.current !== sessionId || userPausedRef.current) return;
            setIsBuffering(false);
          }, 1800);
        } else {
          setIsBuffering(false);
          setIsPlaying(true);
          awaitingGestureRef.current = false;
          setAwaitingGesture(false);
        }

        const fireYtPlay = () => {
          sendYouTubeCommand('setVolume', [volumeRef.current]);
          if (isMutedRef.current) {
            sendYouTubeCommand('mute');
          } else {
            sendYouTubeCommand('unMute');
          }
          sendYouTubeCommand('playVideo');
        };
        if (ytIframeRef.current?.contentWindow) {
          fireYtPlay();
        }
        ytPlayTimerRef.current = window.setTimeout(() => {
          ytPlayTimerRef.current = null;
          if (playSessionIdRef.current !== sessionId || userPausedRef.current) return;
          fireYtPlay();
        }, 150);
        return;
      }

      const el = audioRef.current;
      if (!el) return;

      setActiveEngine('audio');
      setActiveYouTubeId(null);

      const targetSrc = candidates[candidateIndexRef.current] || targetTrack.streamUrl;
      setActiveStreamUrl(targetSrc);

      if (el.getAttribute('src') !== targetSrc && el.src !== targetSrc) {
        el.src = targetSrc;
        el.load();
      } else if (!el.src) {
        el.src = targetSrc;
        el.load();
      }

      try {
        setIsBuffering(true);
        await el.play();
        if (playSessionIdRef.current !== sessionId) return;
        setIsPlaying(true);
        setIsBuffering(false);
        awaitingGestureRef.current = false;
        setAwaitingGesture(false);
        failAttemptCountRef.current = 0;
      } catch (err) {
        if (playSessionIdRef.current !== sessionId) return;
        const errName = err instanceof Error ? err.name : '';
        const msg = err instanceof Error ? err.message : String(err);

        if (errName === 'AbortError') {
          return;
        }

        if (errName === 'NotAllowedError' || /NotAllowedError|gesture/i.test(msg)) {
          setIsPlaying(false);
          setIsBuffering(false);
          awaitingGestureRef.current = true;
          setAwaitingGesture(true);
          if (!options?.isAutoStart) {
            setPlaybackNotice('Tap Play once to allow audio on your browser.');
          }
          return;
        }

        // Non-gesture stream/codec errors silently cycle through mirrors & proxy up to 20 times
        scheduleSilentRetry(targetTrack, sessionId);
      }
    },
    [clearRetryTimer, scheduleSilentRetry, sendYouTubeCommand, unlockBrowserAudioContext]
  );

  const handlePlay = useCallback(() => {
    if (activeEngineRef.current === 'youtube' && activeYouTubeId) {
      userPausedRef.current = false;
      awaitingGestureRef.current = false;
      setAwaitingGesture(false);
      sendYouTubeCommand('setVolume', [volumeRef.current]);
      if (!isMutedRef.current) sendYouTubeCommand('unMute');
      sendYouTubeCommand('playVideo');
      setIsPlaying(true);
      setIsBuffering(false);
      return;
    }
    void startAudioElement(activeTrackRef.current, { isAutoStart: false, resetRetries: true });
  }, [activeYouTubeId, sendYouTubeCommand, startAudioElement]);

  const handlePause = useCallback(() => {
    userPausedRef.current = true;
    awaitingGestureRef.current = false;
    setAwaitingGesture(false);
    playSessionIdRef.current += 1;
    clearRetryTimer();
    const el = audioRef.current;
    if (el) {
      el.pause();
    }
    if (activeEngineRef.current === 'youtube') {
      sendYouTubeCommand('pauseVideo');
    }
    setIsPlaying(false);
    setIsBuffering(false);
  }, [clearRetryTimer, sendYouTubeCommand]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
  }, [isPlaying, handlePlay, handlePause]);

  // Silently sync https://8spine-modules.pages.dev/index.json (including youtube-music-direct)
  // and open & start Live Lo-Fi music automatically at the start of the website.
  useEffect(() => {
    void fetch('/api/music/modules').catch(() => {});
    void startAudioElement(CURATED_MUSIC_PRESETS[0], { isAutoStart: true, resetRetries: true });

    const handleFirstInteraction = (e: Event) => {
      if (
        !awaitingGestureRef.current ||
        userPausedRef.current ||
        isPlayingRef.current
      ) {
        return;
      }
      if (e.target instanceof Element && e.target.closest('[data-music-player-root="true"]')) {
        return;
      }
      awaitingGestureRef.current = false;
      setAwaitingGesture(false);
      void startAudioElement(activeTrackRef.current, { isAutoStart: false, resetRetries: true });
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { capture: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction, { capture: true });
      window.removeEventListener('keydown', handleFirstInteraction, { capture: true });
      clearRetryTimer();
    };
  }, [startAudioElement, clearRetryTimer]);

  const selectTrack = useCallback(
    (track: MusicTrack, index?: number) => {
      failAttemptCountRef.current = 0;
      candidateIndexRef.current = 0;
      activeTrackRef.current = track;
      setCurrentTrack(track);
      setActiveStreamUrl(track.streamUrl);
      setCurrentTime(0);
      setDuration(track.durationSeconds || 0);
      if (typeof index === 'number') {
        setCurrentTrackIndex(index);
      } else {
        const foundIdx = tracks.findIndex((t) => t.id === track.id);
        if (foundIdx >= 0) setCurrentTrackIndex(foundIdx);
      }
      void startAudioElement(track, { isAutoStart: false, resetRetries: true });
    },
    [tracks, startAudioElement]
  );

  const nextTrackObj = useMemo(() => {
    if (tracks.length === 0) return currentTrack;
    const nextIdx = (currentTrackIndex + 1) % tracks.length;
    return tracks[nextIdx];
  }, [tracks, currentTrackIndex, currentTrack]);

  const handleNext = useCallback(() => {
    if (tracks.length === 0) return;
    if (shuffle && tracks.length > 1) {
      let nextIdx = Math.floor(Math.random() * tracks.length);
      if (nextIdx === currentTrackIndex) {
        nextIdx = (nextIdx + 1) % tracks.length;
      }
      selectTrack(tracks[nextIdx], nextIdx);
      return;
    }
    const nextIdx = (currentTrackIndex + 1) % tracks.length;
    selectTrack(tracks[nextIdx], nextIdx);
  }, [tracks, currentTrackIndex, shuffle, selectTrack]);

  const handlePrev = useCallback(() => {
    if (activeEngineRef.current === 'youtube' && currentTime > 4) {
      sendYouTubeCommand('seekTo', [0, true]);
      setCurrentTime(0);
      return;
    }
    const el = audioRef.current;
    if (el && el.currentTime > 4) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (tracks.length === 0) return;
    const prevIdx = (currentTrackIndex - 1 + tracks.length) % tracks.length;
    selectTrack(tracks[prevIdx], prevIdx);
  }, [tracks, currentTrackIndex, currentTime, selectTrack, sendYouTubeCommand]);

  const handleSeek = useCallback(
    (nextSeconds: number) => {
      if (activeEngineRef.current === 'youtube') {
        const clamped = Math.max(0, Math.min(duration || 0, nextSeconds));
        setCurrentTime(clamped);
        sendYouTubeCommand('seekTo', [clamped, true]);
        return;
      }
      const el = audioRef.current;
      const maxDur = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
      const clamped = Math.max(0, Math.min(maxDur || 0, nextSeconds));
      setCurrentTime(clamped);
      if (el && Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = clamped;
      }
    },
    [duration, sendYouTubeCommand]
  );

  // Sync YouTube IFrame JS API events (playerState, currentTime, duration, ended)
  useEffect(() => {
    if (activeEngine !== 'youtube' || !activeYouTubeId) return;

    const handleYtMessage = (event: MessageEvent) => {
      if (!String(event.origin || '').includes('youtube.com')) return;
      try {
        const payload =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!payload || typeof payload !== 'object') return;
        if (payload.event === 'infoDelivery' && payload.info) {
          const info = payload.info as {
            playerState?: number;
            currentTime?: number;
            duration?: number;
          };
          if (isExpandedRef.current && typeof info.duration === 'number' && info.duration > 0) {
            setDuration(info.duration);
          }
          if (isExpandedRef.current && typeof info.currentTime === 'number') {
            setCurrentTime(info.currentTime);
          }
          if (info.playerState === 1) {
            if (ytAutoplayTimeoutRef.current !== null) {
              window.clearTimeout(ytAutoplayTimeoutRef.current);
              ytAutoplayTimeoutRef.current = null;
            }
            setIsPlaying(true);
            setIsBuffering(false);
            awaitingGestureRef.current = false;
            setAwaitingGesture(false);
          } else if (info.playerState === 2) {
            setIsPlaying(false);
            setIsBuffering(false);
          } else if (info.playerState === 3) {
            setIsBuffering(true);
          } else if (info.playerState === -1 || info.playerState === 5) {
            setIsBuffering(false);
          } else if (info.playerState === 0) {
            if (repeatRef.current) {
              sendYouTubeCommand('seekTo', [0, true]);
              sendYouTubeCommand('playVideo');
            } else {
              handleNext();
            }
          }
        }
      } catch {
        // ignore non-JSON messages
      }
    };

    window.addEventListener('message', handleYtMessage);
    return () => {
      window.removeEventListener('message', handleYtMessage);
    };
  }, [activeEngine, activeYouTubeId, handleNext, sendYouTubeCommand]);

  const handleVolumeChange = useCallback((newVol: number) => {
    setVolume(newVol);
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(newVol));
    } catch {
      // ignore storage errors
    }
    if (newVol > 0) {
      setIsMuted(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const toggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [...prev, trackId];
      try {
        localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleLocalFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const added: MusicTrack[] = Array.from(files).map((file, idx) => {
      const objectUrl = URL.createObjectURL(file);
      localObjectUrlsRef.current.push(objectUrl);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      return {
        id: `local-${Date.now()}-${idx}`,
        title: cleanName,
        author: 'Local Audio File',
        duration: 'LOCAL',
        thumbnail: '/pwa-512x512.png',
        streamUrl: objectUrl,
        category: 'local',
        badge: 'LOCAL FILE',
        moduleName: 'LOCAL FILES',
      };
    });

    setLocalTracks((prev) => [...added, ...prev]);
    setTracks((prev) => [...added, ...prev]);
    setActiveCategory('local');
    selectTrack(added[0], 0);
    setActiveView('player');
    e.target.value = '';
  };

  const performSearch = useCallback(
    async (query: string, category: string) => {
      if (category === 'local') {
        const filtered = localTracks.filter(
          (t) =>
            !query ||
            t.title.toLowerCase().includes(query.toLowerCase()) ||
            t.author.toLowerCase().includes(query.toLowerCase())
        );
        setTracks(filtered.length > 0 ? filtered : localTracks);
        return;
      }
      if (category === 'favorites') {
        const pool = [...localTracks, ...CURATED_MUSIC_PRESETS];
        const favs = pool.filter((t) => favoriteIds.includes(t.id));
        const filtered = favs.filter(
          (t) =>
            !query ||
            t.title.toLowerCase().includes(query.toLowerCase()) ||
            t.author.toLowerCase().includes(query.toLowerCase())
        );
        setTracks(filtered.length > 0 ? filtered : favs);
        return;
      }
      setIsSearching(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set('q', query.trim());
        if (category && category !== 'all') params.set('category', category);

        const res = await fetch(`/api/music/search?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { tracks?: MusicTrack[] };
          if (data.tracks && data.tracks.length > 0) {
            setTracks(data.tracks);
          } else {
            setTracks(CURATED_MUSIC_PRESETS);
          }
        }
      } catch {
        setTracks(CURATED_MUSIC_PRESETS);
      } finally {
        setIsSearching(false);
      }
    },
    [favoriteIds, localTracks]
  );

  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (searchTimeoutRef.current) {
      window.clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = window.setTimeout(() => {
      void performSearch(val, activeCategory);
    }, 400);
  };

  const handleCategorySelect = (catId: string) => {
    setActiveCategory(catId);
    void performSearch(searchQuery, catId);
  };

  // Native iOS Safari & Android Chrome Media Session API integration
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      const artSrc = currentTrack.thumbnail.startsWith('/')
        ? `${window.location.origin}${currentTrack.thumbnail}`
        : currentTrack.thumbnail;

      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.author,
        album: currentTrack.moduleName || 'Music Player',
        artwork: [{ src: artSrc, sizes: '480x480', type: 'image/png' }],
      });
      ms.playbackState = isPlaying ? 'playing' : 'paused';

      ms.setActionHandler('play', handlePlay);
      ms.setActionHandler('pause', handlePause);
      ms.setActionHandler('previoustrack', handlePrev);
      ms.setActionHandler('nexttrack', handleNext);
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          handleSeek(details.seekTime);
        }
      });
    } catch {
      // Ignore partial MediaSession support on older browsers
    }
  }, [currentTrack, isPlaying, handlePlay, handlePause, handlePrev, handleNext, handleSeek]);

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) window.clearTimeout(searchTimeoutRef.current);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      for (const url of localObjectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      localObjectUrlsRef.current = [];
    };
  }, []);

  const isLiveStream =
    currentTrack.duration?.toUpperCase().includes('LIVE') ||
    !Number.isFinite(duration) ||
    duration === 0;
  const progressPct =
    !isLiveStream && duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const isFavorited = favoriteIds.includes(currentTrack.id);

  const showNowPlayingCard = isOpen && !isDismissedPill && activeView === 'player';

  return (
    <div
      className={`fixed bottom-[calc(58px+env(safe-area-inset-bottom))] md:bottom-3 left-0 right-0 z-30 pointer-events-none ${className}`}
    >
      {/* Persistent Native HTML5 <audio> Engine */}
      <audio
        ref={audioRef}
        src={activeStreamUrl}
        preload="none"
        playsInline
        onPlay={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          setPlaybackNotice(null);
          awaitingGestureRef.current = false;
          setAwaitingGesture(false);
          failAttemptCountRef.current = 0;
        }}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          setPlaybackNotice(null);
          failAttemptCountRef.current = 0;
        }}
        onCanPlay={() => setIsBuffering(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          } else if (currentTrack.durationSeconds) {
            setDuration(currentTrack.durationSeconds);
          }
        }}
        onTimeUpdate={(e) => {
          if (!isExpandedRef.current) return;
          setCurrentTime(e.currentTarget.currentTime);
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={() => {
          if (repeat) {
            const el = audioRef.current;
            if (el) {
              el.currentTime = 0;
              void el.play();
            }
          } else {
            handleNext();
          }
        }}
        onError={() => {
          if (!userPausedRef.current && activeEngineRef.current === 'audio') {
            scheduleSilentRetry(activeTrackRef.current, playSessionIdRef.current);
          }
        }}
      />

      {/* YouTube Music Direct Hidden JS Audio Engine (fallback / YT search playback) */}
      {activeEngine === 'youtube' && activeYouTubeId && (
        <iframe
          ref={ytIframeRef}
          title="YouTube Music Audio Stream"
          src={`https://www.youtube.com/embed/${encodeURIComponent(
            activeYouTubeId
          )}?enablejsapi=1&autoplay=1&playsinline=1&rel=0&controls=0&origin=${encodeURIComponent(
            typeof window !== 'undefined' ? window.location.origin : ''
          )}`}
          allow="autoplay; encrypted-media"
          onLoad={() => {
            const win = ytIframeRef.current?.contentWindow;
            if (!win) return;
            win.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
            sendYouTubeCommand('setVolume', [volume]);
            if (isMuted) sendYouTubeCommand('mute');
            if (!userPausedRef.current) sendYouTubeCommand('playVideo');
          }}
          className="fixed -left-[9999px] -top-[9999px] w-px h-px opacity-0 pointer-events-none"
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        multiple
        onChange={handleLocalFilesSelected}
        className="hidden"
      />

      <div
        data-music-player-root="true"
        className={`${
          isOpen && !isDismissedPill ? 'max-w-[520px]' : 'max-w-[430px] sm:max-w-[460px]'
        } mx-auto px-2 sm:px-3 pb-1.5 md:pb-0 w-full pointer-events-auto transition-[max-width] duration-200`}
      >
        {/* Expanded Now Playing Card */}
        {showNowPlayingCard && (
          <div className="mb-2 rounded-2xl overflow-hidden bg-[#0D1113] text-white border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.65)] grid grid-cols-1 sm:grid-cols-[44%_56%] min-h-[270px]">
            {/* Left Full-Bleed Artwork Panel */}
            <div className="relative h-48 sm:h-auto min-h-[190px] bg-black overflow-hidden">
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = '/pwa-512x512.png';
                }}
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D1113] via-transparent to-black/25 sm:bg-gradient-to-r sm:from-transparent sm:via-[#0D1113]/45 sm:to-[#0D1113]"
              />

              <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-white/15 text-[10px] font-mono font-bold text-white/90">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPlaying ? 'bg-[#58CC02] animate-pulse' : 'bg-slate-400'
                  }`}
                />
                <span>MUSIC PLAYER</span>
              </div>

              {playbackNotice && (
                <div className="absolute bottom-3 inset-x-3 z-10 rounded-xl bg-black/85 border border-[#F5D042]/45 px-3 py-1.5 text-[11px] font-medium text-[#F5D042] text-center">
                  {playbackNotice}
                </div>
              )}
            </div>

            {/* Right Controls Column */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#0D1113]">
              <div className="flex items-center justify-between text-slate-400">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Minimize music player"
                  className="p-1.5 -ml-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <span className="text-[11px] font-semibold tracking-wide text-slate-400">
                  Now Playing
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveView('library')}
                    aria-label="Browse queue and search"
                    title="Queue & Search"
                    className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <ListMusic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDismissedPill(true)}
                    aria-label="Dock as compact pill"
                    title="Collapse to pill"
                    className="p-1.5 -mr-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Artist, Title & Favorite Heart */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-400 truncate">
                    {currentTrack.author}
                  </div>
                  <div
                    className="text-base sm:text-lg font-display font-bold text-white leading-snug line-clamp-1"
                    title={currentTrack.title}
                  >
                    {currentTrack.title}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFavorite(currentTrack.id)}
                  aria-label={isFavorited ? 'Remove from favorites' : 'Save to favorites'}
                  className="p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <Heart
                    className={`w-4 h-4 transition-colors ${
                      isFavorited ? 'text-[#E5484D] fill-[#E5484D]' : 'text-slate-400'
                    }`}
                  />
                </button>
              </div>

              {/* Scrubbable Warm-Gold Progress Bar */}
              <div className="space-y-1.5">
                <div className="relative h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#F5D042] transition-all duration-200"
                    style={{ width: isLiveStream ? (isPlaying ? '100%' : '0%') : `${progressPct}%` }}
                  />
                  {!isLiveStream && duration > 0 && (
                    <input
                      type="range"
                      min={0}
                      max={Math.floor(duration)}
                      value={Math.floor(currentTime)}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      aria-label="Seek track position"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
                  <span>
                    {isLiveStream ? (isPlaying ? 'Live' : 'Paused') : formatClock(currentTime)}
                  </span>
                  <span>
                    {isLiveStream
                      ? currentTrack.duration || 'Stream'
                      : duration > 0
                        ? `-${formatClock(Math.max(0, duration - currentTime))}`
                        : currentTrack.duration || '0:00'}
                  </span>
                </div>
              </div>

              {/* Main Transport Controls */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setShuffle((s) => !s)}
                  aria-label="Toggle shuffle"
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    shuffle ? 'text-[#F5D042]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous Track"
                  className="p-2 rounded-full text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-12 h-12 rounded-full bg-white hover:bg-slate-100 text-[#0D1113] flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                >
                  {isBuffering ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next Track"
                  className="p-2 rounded-full text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={() => setRepeat((r) => !r)}
                  aria-label="Toggle repeat"
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    repeat ? 'text-[#F5D042]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                </button>
              </div>

              {/* Up Next Mini Pill */}
              <button
                type="button"
                onClick={handleNext}
                className="w-full rounded-xl bg-[#181E21] hover:bg-[#1F272B] border border-white/8 p-2 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={nextTrackObj.thumbnail}
                    alt={nextTrackObj.title}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.src = '/pwa-512x512.png';
                    }}
                    className="w-8 h-8 rounded-lg object-cover shrink-0 bg-black/40"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-400 truncate">
                      Up Next · {nextTrackObj.author}
                    </div>
                    <div className="text-xs font-semibold text-white truncate">
                      {nextTrackObj.title}
                    </div>
                  </div>
                </div>
                <Play className="w-3.5 h-3.5 text-slate-300 fill-current shrink-0 mr-1" />
              </button>
            </div>
          </div>
        )}

        {/* Queue, Audio Search & Local File View */}
        {isOpen && !isDismissedPill && activeView === 'library' && (
          <div className="mb-2 rounded-2xl overflow-hidden bg-[#0D1113] text-white border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <button
                type="button"
                onClick={() => setActiveView('player')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Now Playing</span>
              </button>
              <span className="text-xs font-display font-bold text-white">Music Library &amp; Search</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Import local audio files"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#F5D042]" />
                  <span>Local</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Minimize music player"
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearchInputChange}
                placeholder="Search YouTube Music, songs, artists, or paste URL..."
                className="w-full pl-10 pr-9 py-2 rounded-xl bg-[#181E21] border border-white/10 focus:border-[#F5D042] text-xs sm:text-sm font-medium text-white placeholder:text-slate-500 focus:outline-none"
              />
              {isSearching ? (
                <Loader2 className="w-4 h-4 text-[#F5D042] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              ) : searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    void performSearch('', activeCategory);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
              {[
                ...MUSIC_CATEGORIES,
                { id: 'local', name: `Local (${localTracks.length})`, icon: '📁', tagline: '' },
                { id: 'favorites', name: 'Favorites', icon: '❤️', tagline: '' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategorySelect(cat.id)}
                  className={`px-3 py-1.5 rounded-xl font-display font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                    activeCategory === cat.id
                      ? 'bg-white text-[#0D1113]'
                      : 'bg-[#181E21] text-slate-300 hover:bg-[#222A2E] hover:text-white'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.name}</span>
                </button>
              ))}
            </div>

            <div className="max-h-[240px] overflow-y-auto space-y-1 pr-1 divide-y divide-white/5">
              {tracks.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-slate-400">No tracks found.</p>
                  {activeCategory === 'local' && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-white text-[#0D1113] text-xs font-bold cursor-pointer"
                    >
                      Choose Audio Files (.mp3, .m4a, .flac)
                    </button>
                  )}
                </div>
              ) : (
                tracks.map((t, idx) => {
                  const isCurrent = currentTrack.id === t.id;
                  return (
                    <div
                      key={`${t.id}-${idx}`}
                      onClick={() => {
                        selectTrack(t, idx);
                        setActiveView('player');
                      }}
                      className={`flex items-center justify-between gap-3 p-2 rounded-xl cursor-pointer transition-colors ${
                        isCurrent ? 'bg-white/10' : 'hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={t.thumbnail}
                          alt={t.title}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.src = '/pwa-512x512.png';
                          }}
                          className="w-10 h-10 rounded-lg object-cover shrink-0 bg-black/40"
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-display font-bold truncate ${
                              isCurrent ? 'text-[#F5D042]' : 'text-white'
                            }`}
                          >
                            {t.title}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {t.author}
                          </div>
                        </div>
                      </div>
                      {t.duration && (
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {t.duration}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Compact Bottom Mini-Bar or Collapsed Pill */}
        {isDismissedPill ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setIsDismissedPill(false);
                setIsOpen(true);
                setActiveView('player');
              }}
              aria-label="Open Music Player"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[#0D1113] text-white border border-white/15 shadow-xl text-xs font-display font-bold cursor-pointer hover:bg-[#171E22] transition-colors"
            >
              <Music className={`w-3.5 h-3.5 ${isPlaying ? 'text-[#F5D042]' : 'text-slate-300'}`} />
              <span>{isPlaying ? 'Playing' : 'Music'}</span>
            </button>
          </div>
        ) : (
          <div className="bg-[#0D1113]/95 text-white border border-white/10 rounded-2xl shadow-xl px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setIsOpen((v) => !v);
                setActiveView('player');
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
            >
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = '/pwa-512x512.png';
                }}
                className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/10 bg-black/40"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-white truncate">
                  {isLiveStream && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isPlaying ? 'bg-[#58CC02] animate-pulse' : 'bg-[#F5D042]'
                      }`}
                    />
                  )}
                  <span className="truncate">{currentTrack.title}</span>
                </div>
                <div className="text-[10.5px] text-slate-400 truncate">
                  {awaitingGesture && !isPlaying
                    ? 'Tap Play or anywhere to start music'
                    : playbackNotice || currentTrack.author}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous Track"
                className="hidden sm:inline-flex p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 text-[#0D1113] flex items-center justify-center shadow cursor-pointer"
              >
                {isBuffering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Next Track"
                className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen((v) => !v);
                  setActiveView('library');
                }}
                aria-label="Search and Library"
                title="Search and Library"
                className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>

              <div className="hidden md:flex items-center gap-1 pl-1">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#E5484D]" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="w-14 h-1 rounded-lg bg-white/20 accent-[#F5D042] cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsOpen((v) => !v);
                  setActiveView('player');
                }}
                aria-label={isOpen ? 'Collapse player' : 'Expand Now Playing'}
                className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

SpineModulePlayer.displayName = 'SpineModulePlayer';
