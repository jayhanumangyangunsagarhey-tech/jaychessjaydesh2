import { useCallback, useEffect, useState } from 'react';
import {
  CHESS_NEWS_CATEGORIES,
  ChessNewsCategory,
  ChessNewsItem,
  validateChessNewsList,
} from '../types/news';
import {
  SITE_SETTINGS_EVENT,
  SiteSettings,
  loadSiteSettings,
  readCachedSiteSettings,
} from '../services/siteSettingsService';

interface UseChessNewsState {
  items: ChessNewsItem[];
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
  reload: () => void;
}

const VALID_CATEGORIES = new Set<string>(CHESS_NEWS_CATEGORIES);
let cachedBaseItems: ChessNewsItem[] | null = null;

function buildBroadcastItem(settings: SiteSettings): ChessNewsItem | null {
  const bn = settings.broadcastNews;
  if (!bn || !bn.active || !bn.title?.trim()) return null;
  const cat = (
    bn.category && VALID_CATEGORIES.has(bn.category) ? bn.category : 'Championships'
  ) as ChessNewsCategory;
  let safeUrl = 'https://lovechess.in.net';
  if (bn.sourceUrl) {
    try {
      const parsed = new URL(bn.sourceUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeUrl = parsed.toString();
      }
    } catch {
      // keep default
    }
  }
  const publishedAt =
    bn.publishedAt && !Number.isNaN(Date.parse(bn.publishedAt))
      ? new Date(bn.publishedAt).toISOString()
      : new Date().toISOString();

  const broadcastImages: Record<ChessNewsCategory, string> = {
    '2500+ Elite': '/src/assets/images/news_elite_2700_1797670431642.jpg',
    Prodigies: '/src/assets/images/news_chess_prodigy_1797670433101.jpg',
    Championships: '/src/assets/images/news_super_rapid_1797670431456.jpg',
    Tournaments: '/src/assets/images/news_london_masters_1797670428293.jpg',
  };

  return {
    id: bn.id || 'broadcast-latest',
    title: bn.title.trim(),
    category: cat,
    summary: (bn.summary || bn.title).trim(),
    imageUrl: broadcastImages[cat] || '/src/assets/images/news_elite_2700_1797670431642.jpg',
    imageAlt: bn.title.trim(),
    sourceName: bn.sourceName?.trim() || 'LOVE CHESS Desk',
    sourceUrl: safeUrl,
    publishedAt,
  };
}

function mergeWithBroadcast(base: ChessNewsItem[], settings: SiteSettings): ChessNewsItem[] {
  const broadcast = buildBroadcastItem(settings);
  if (!broadcast) return base;
  return [broadcast, ...base.filter((item) => item.id !== broadcast.id)];
}

export function useChessNews(): UseChessNewsState {
  const [items, setItems] = useState<ChessNewsItem[]>(() =>
    cachedBaseItems ? mergeWithBroadcast(cachedBaseItems, readCachedSiteSettings()) : []
  );
  const [loading, setLoading] = useState<boolean>(cachedBaseItems === null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    setError(null);
    if (!force && cachedBaseItems && cachedBaseItems.length > 0) {
      const settings = await loadSiteSettings();
      setItems(mergeWithBroadcast(cachedBaseItems, settings));
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const apiUrl = force ? '/api/news/daily?refresh=1' : '/api/news/daily';
      const [apiRes, settings] = await Promise.all([
        fetch(apiUrl, { cache: 'no-cache' }).catch(() => null),
        loadSiteSettings(),
      ]);

      let rawList: unknown = null;
      if (apiRes && apiRes.ok) {
        const apiJson = (await apiRes.json().catch(() => null)) as { items?: unknown } | null;
        if (apiJson && Array.isArray(apiJson.items) && apiJson.items.length > 0) {
          rawList = apiJson.items;
        }
      }

      if (!rawList) {
        const fallbackRes = await fetch('/data/chess-news.json', { cache: 'no-cache' });
        if (!fallbackRes.ok) {
          throw new Error(`Unable to load daily digest (${fallbackRes.status}).`);
        }
        rawList = await fallbackRes.json();
      }

      const validated = validateChessNewsList(rawList);
      if (!validated.valid) {
        throw new Error('Daily digest format could not be verified.');
      }
      const sorted = [...validated.items].sort(
        (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
      );
      cachedBaseItems = sorted;
      setItems(mergeWithBroadcast(sorted, settings));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load chess news.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    const onSettingsUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<SiteSettings>).detail ?? readCachedSiteSettings();
      if (cachedBaseItems) {
        setItems(mergeWithBroadcast(cachedBaseItems, detail));
      }
    };
    window.addEventListener(SITE_SETTINGS_EVENT, onSettingsUpdate);
    return () => window.removeEventListener(SITE_SETTINGS_EVENT, onSettingsUpdate);
  }, []);

  const lastUpdated = items.length > 0 ? items[0].publishedAt : null;

  return {
    items,
    loading,
    error,
    lastUpdated,
    reload: () => void load(true),
  };
}

export interface ChessResultsTournamentData {
  id: string;
  tnrId: string;
  title: string;
  url: string;
  federation: string;
  timeControl: string;
  timeControlLabel: string;
  updatedAgo: string;
  isFide: boolean;
}

interface ChessResultsState {
  fide: ChessResultsTournamentData[];
  recent: ChessResultsTournamentData[];
  updatedAt: string | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

let cachedTournaments: {
  fide: ChessResultsTournamentData[];
  recent: ChessResultsTournamentData[];
  updatedAt: string;
  fetchedAt: number;
} | null = null;

export function useChessResultsTournaments(): ChessResultsState {
  const [fide, setFide] = useState<ChessResultsTournamentData[]>(
    () => cachedTournaments?.fide ?? []
  );
  const [recent, setRecent] = useState<ChessResultsTournamentData[]>(
    () => cachedTournaments?.recent ?? []
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    () => cachedTournaments?.updatedAt ?? null
  );
  const [loading, setLoading] = useState<boolean>(cachedTournaments === null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    const isFresh =
      cachedTournaments && Date.now() - cachedTournaments.fetchedAt < 10 * 60 * 1000;
    if (!force && isFresh && cachedTournaments) {
      setFide(cachedTournaments.fide);
      setRecent(cachedTournaments.recent);
      setUpdatedAt(cachedTournaments.updatedAt);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const url = force
        ? '/api/tournaments/chess-results?refresh=1'
        : '/api/tournaments/chess-results';
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`Unable to fetch Chess-Results tournaments (${res.status}).`);
      }
      const data = (await res.json()) as {
        fide?: ChessResultsTournamentData[];
        recent?: ChessResultsTournamentData[];
        updatedAt?: string;
      };
      const fideList = Array.isArray(data.fide) ? data.fide : [];
      const recentList = Array.isArray(data.recent) ? data.recent : [];
      const ts = data.updatedAt || new Date().toISOString();
      cachedTournaments = {
        fide: fideList,
        recent: recentList,
        updatedAt: ts,
        fetchedAt: Date.now(),
      };
      setFide(fideList);
      setRecent(recentList);
      setUpdatedAt(ts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Chess-Results tournaments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return {
    fide,
    recent,
    updatedAt,
    loading,
    error,
    reload: () => void load(true),
  };
}
