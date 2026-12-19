import { CURATED_MUSIC_PRESETS } from '../data/musicTracks';
import { getInMemoryAuthToken } from './authClient';

export interface BroadcastNews {
  id?: string;
  title: string;
  summary?: string;
  active: boolean;
  publishedAt: string;
  category?: string;
  sourceName?: string;
  sourceUrl?: string;
}

export interface NatashaChatReply {
  id: string;
  room: 'general' | 'openings' | 'tactics' | 'endgames';
  text: string;
  createdAt: string;
  postedToFirestore: boolean;
}

export interface NatashaActionLogItem {
  id: string;
  timestamp: string;
  prompt: string;
  reply: string;
  executedSummaries: string[];
  hasUndo?: boolean;
  undoSnapshot?: unknown;
  undone?: boolean;
}

export interface NatashaManagerResponse {
  reply: string;
  executedSummaries: string[];
  siteSettings: SiteSettings;
  actionLog: NatashaActionLogItem[];
}

export interface SiteSettings {
  storeLinks: {
    android: string;
    microsoft: string;
    macos: string;
  };
  defaultMusicTrackId: string;
  hiddenPuzzleIds: number[];
  broadcastNews?: BroadcastNews | null;
  natashaChatReplies?: NatashaChatReply[];
  updatedAt: string;
}

export const SITE_SETTINGS_EVENT = 'lovechess:site-settings-updated';
const STORAGE_SITE_SETTINGS_KEY = 'love_chess_site_settings_v1';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  storeLinks: {
    android: '',
    microsoft: '',
    macos: '',
  },
  defaultMusicTrackId: CURATED_MUSIC_PRESETS[0].id,
  hiddenPuzzleIds: [],
  broadcastNews: null,
  natashaChatReplies: [],
  updatedAt: '',
};

function safeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function normalizeSettings(raw: unknown): SiteSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SITE_SETTINGS;
  const obj = raw as Partial<SiteSettings>;
  const links = (obj.storeLinks || {}) as Partial<SiteSettings['storeLinks']>;
  const trackId =
    typeof obj.defaultMusicTrackId === 'string' && obj.defaultMusicTrackId.trim()
      ? obj.defaultMusicTrackId.trim()
      : DEFAULT_SITE_SETTINGS.defaultMusicTrackId;

  const rawHidden = Array.isArray(obj.hiddenPuzzleIds) ? obj.hiddenPuzzleIds : [];
  const hiddenPuzzleIds = rawHidden
    .map((x) => (typeof x === 'number' ? x : parseInt(String(x), 10)))
    .filter((n) => Number.isInteger(n) && n > 0);

  let broadcastNews: BroadcastNews | null = null;
  if (obj.broadcastNews && typeof obj.broadcastNews === 'object') {
    const bn = obj.broadcastNews as Partial<BroadcastNews>;
    if (typeof bn.title === 'string' && bn.title.trim()) {
      broadcastNews = {
        id: typeof bn.id === 'string' ? bn.id : 'broadcast-latest',
        title: bn.title.trim(),
        summary: typeof bn.summary === 'string' ? bn.summary.trim() : bn.title.trim(),
        active: Boolean(bn.active ?? true),
        publishedAt: typeof bn.publishedAt === 'string' ? bn.publishedAt : new Date().toISOString(),
        category: typeof bn.category === 'string' ? bn.category : 'Championships',
        sourceName: typeof bn.sourceName === 'string' ? bn.sourceName : 'LOVE CHESS Desk',
        sourceUrl: typeof bn.sourceUrl === 'string' ? bn.sourceUrl : '',
      };
    }
  }

  const validRooms = new Set(['general', 'openings', 'tactics', 'endgames']);
  const natashaChatReplies: NatashaChatReply[] = Array.isArray(obj.natashaChatReplies)
    ? obj.natashaChatReplies
        .filter((r): r is NatashaChatReply => Boolean(r && typeof r === 'object'))
        .map((raw) => {
          const r = raw as Partial<NatashaChatReply>;
          return {
            id: typeof r.id === 'string' ? r.id : `nm-${Date.now()}`,
            room: (validRooms.has(String(r.room)) ? r.room : 'general') as NatashaChatReply['room'],
            text: typeof r.text === 'string' ? r.text.trim() : '',
            createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
            postedToFirestore: Boolean(r.postedToFirestore),
          };
        })
        .filter((r) => r.text.length > 0)
        .slice(-30)
    : [];

  return {
    storeLinks: {
      android: safeUrl(links.android),
      microsoft: safeUrl(links.microsoft),
      macos: safeUrl(links.macos),
    },
    defaultMusicTrackId: trackId,
    hiddenPuzzleIds,
    broadcastNews,
    natashaChatReplies,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
  };
}

export function readCachedSiteSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SITE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

function writeCachedSiteSettings(settings: SiteSettings): void {
  try {
    localStorage.setItem(STORAGE_SITE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<SiteSettings>(SITE_SETTINGS_EVENT, { detail: settings }));
  }
}

/**
 * Loads live site settings (store download links & default start music track)
 * from the server, falling back cleanly to cached localStorage values.
 */
export async function loadSiteSettings(): Promise<SiteSettings> {
  try {
    const res = await fetch('/api/site-settings', {
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = normalizeSettings(await res.json());
    // Prefer whichever has a newer timestamp so local fallback saves aren't clobbered
    const cached = readCachedSiteSettings();
    const chosen =
      cached.updatedAt && (!data.updatedAt || cached.updatedAt > data.updatedAt) ? cached : data;
    if (chosen === data) {
      writeCachedSiteSettings(data);
    }
    return chosen;
  } catch {
    return readCachedSiteSettings();
  }
}

/**
 * Saves site settings via the admin-protected endpoint, syncing local cache
 * and broadcasting to live Home & Player components immediately.
 */
export async function saveSiteSettings(next: {
  storeLinks?: SiteSettings['storeLinks'];
  defaultMusicTrackId?: string;
  hiddenPuzzleIds?: number[];
  broadcastNews?: BroadcastNews | null;
}): Promise<SiteSettings> {
  const current = readCachedSiteSettings();

  const links = next.storeLinks ?? current.storeLinks;
  for (const [key, val] of Object.entries(links)) {
    if (val.trim() && !safeUrl(val)) {
      throw new Error(`Invalid ${key} URL. Please enter a full https:// or http:// link.`);
    }
  }

  const normalizedPayload: SiteSettings = {
    storeLinks: {
      android: safeUrl(links.android),
      microsoft: safeUrl(links.microsoft),
      macos: safeUrl(links.macos),
    },
    defaultMusicTrackId:
      (next.defaultMusicTrackId ?? current.defaultMusicTrackId).trim() ||
      DEFAULT_SITE_SETTINGS.defaultMusicTrackId,
    hiddenPuzzleIds: next.hiddenPuzzleIds !== undefined ? next.hiddenPuzzleIds : current.hiddenPuzzleIds,
    broadcastNews: next.broadcastNews !== undefined ? next.broadcastNews : current.broadcastNews,
    updatedAt: new Date().toISOString(),
  };

  const token = getInMemoryAuthToken();
  if (token && !token.startsWith('local:')) {
    const res = await fetch('/api/admin/site-settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(normalizedPayload),
    });
    if (!res.ok) {
      let msg = 'Failed to save site settings.';
      try {
        const err = (await res.json()) as { error?: string };
        if (err?.error) msg = err.error;
      } catch {
        // ignore parse error
      }
      throw new Error(msg);
    }
    const saved = normalizeSettings(await res.json());
    writeCachedSiteSettings(saved);
    return saved;
  }

  // Local admin session fallback
  writeCachedSiteSettings(normalizedPayload);
  return normalizedPayload;
}

export function isPuzzleHidden(puzzleId: number): boolean {
  const settings = readCachedSiteSettings();
  return settings.hiddenPuzzleIds.includes(puzzleId);
}

export async function hidePuzzle(puzzleId: number): Promise<SiteSettings> {
  const current = readCachedSiteSettings();
  if (current.hiddenPuzzleIds.includes(puzzleId)) return current;
  const nextIds = [...current.hiddenPuzzleIds, puzzleId];
  return saveSiteSettings({ hiddenPuzzleIds: nextIds });
}

export async function restorePuzzle(puzzleId: number): Promise<SiteSettings> {
  const current = readCachedSiteSettings();
  const nextIds = current.hiddenPuzzleIds.filter((id) => id !== puzzleId);
  return saveSiteSettings({ hiddenPuzzleIds: nextIds });
}

export async function setOpeningMusic(trackId: string): Promise<SiteSettings> {
  return saveSiteSettings({ defaultMusicTrackId: trackId });
}

export async function setBroadcastNews(news: {
  title: string;
  summary?: string;
  category?: string;
  active?: boolean;
}): Promise<SiteSettings> {
  const broadcastNews: BroadcastNews = {
    id: `broadcast-${Date.now()}`,
    title: news.title.trim(),
    summary: (news.summary || news.title).trim(),
    category: news.category || 'Championships',
    active: news.active ?? true,
    publishedAt: new Date().toISOString(),
    sourceName: 'LOVE CHESS Desk',
  };
  return saveSiteSettings({ broadcastNews });
}

export async function fetchNatashaManagerLog(): Promise<{
  siteSettings: SiteSettings;
  actionLog: NatashaActionLogItem[];
}> {
  const token = getInMemoryAuthToken();
  if (!token || token.startsWith('local:')) {
    return { siteSettings: readCachedSiteSettings(), actionLog: [] };
  }
  const res = await fetch('/api/admin/natasha-manager/log', {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-cache',
  });
  if (!res.ok) {
    let msg = 'Could not load Natasha Manager history.';
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const data = (await res.json()) as { siteSettings?: unknown; actionLog?: unknown };
  const normalized = normalizeSettings(data.siteSettings);
  writeCachedSiteSettings(normalized);
  const actionLog = Array.isArray(data.actionLog) ? (data.actionLog as NatashaActionLogItem[]) : [];
  return { siteSettings: normalized, actionLog };
}

export async function runNatashaManagerPrompt(prompt: string): Promise<NatashaManagerResponse> {
  const token = getInMemoryAuthToken();
  if (!token || token.startsWith('local:')) {
    throw new Error('Sign in with your administrator server session to run Natasha Manager commands.');
  }
  const res = await fetch('/api/admin/natasha-manager', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt }),
  });
  if (!res.ok) {
    let msg = 'Natasha could not execute that request right now.';
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const data = (await res.json()) as {
    reply: string;
    executedSummaries?: string[];
    siteSettings?: unknown;
    actionLog?: NatashaActionLogItem[];
  };
  const saved = normalizeSettings(data.siteSettings);
  writeCachedSiteSettings(saved);
  return {
    reply: data.reply,
    executedSummaries: Array.isArray(data.executedSummaries) ? data.executedSummaries : [],
    siteSettings: saved,
    actionLog: Array.isArray(data.actionLog) ? data.actionLog : [],
  };
}

export async function undoNatashaManagerAction(entryId: string): Promise<{
  siteSettings: SiteSettings;
  actionLog: NatashaActionLogItem[];
}> {
  const token = getInMemoryAuthToken();
  if (!token || token.startsWith('local:')) {
    throw new Error('Administrator session required to undo actions.');
  }
  const res = await fetch('/api/admin/natasha-manager/undo', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ entryId }),
  });
  if (!res.ok) {
    let msg = 'Unable to undo this action.';
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const data = (await res.json()) as {
    siteSettings?: unknown;
    actionLog?: NatashaActionLogItem[];
  };
  const restored = normalizeSettings(data.siteSettings);
  writeCachedSiteSettings(restored);
  return {
    siteSettings: restored,
    actionLog: Array.isArray(data.actionLog) ? data.actionLog : [],
  };
}
