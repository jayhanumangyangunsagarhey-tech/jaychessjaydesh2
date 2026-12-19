import {
  ChessComDailyPuzzle,
  ChessComGame,
  ChessComProfile,
  ChessComStats,
} from '../types/chess';

const BASE = 'https://api.chess.com/pub';
const MAX_FETCH_RETRIES = 20;

let cachedDailyPuzzle: { data: ChessComDailyPuzzle; fetchedAt: number } | null = null;
const memoryCache = new Map<string, { data: unknown; fetchedAt: number }>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson<T>(
  url: string,
  options: { cacheTtlMs?: number; retries?: number } = {}
): Promise<T> {
  const { cacheTtlMs = 0, retries = MAX_FETCH_RETRIES } = options;

  if (cacheTtlMs > 0) {
    const cached = memoryCache.get(url);
    if (cached && Date.now() - cached.fetchedAt < cacheTtlMs) {
      return cached.data as T;
    }
  }

  let lastError: Error | null = null;
  const isChessComPub = url.startsWith('https://api.chess.com/pub/');
  const proxyUrl = isChessComPub ? `/api/chesscom/pub?url=${encodeURIComponent(url)}` : null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    // Alternate between direct Chess.com API and same-origin relay when network/CORS fails
    const targetUrl =
      proxyUrl && attempt > 0 && attempt % 2 === 1 ? proxyUrl : url;

    try {
      const res = await fetch(targetUrl, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Player or resource not found on Chess.com.');
        } else if (res.status === 429) {
          lastError = new Error('Chess.com API rate limit reached. Please wait a moment and try again.');
        } else {
          lastError = new Error(`Chess.com API error (${res.status}).`);
        }
      } else {
        const json = (await res.json()) as T;
        if (cacheTtlMs > 0) {
          memoryCache.set(url, { data: json, fetchedAt: Date.now() });
        }
        return json;
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'Player or resource not found on Chess.com.') {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error('Network error while contacting Chess.com.');
    }

    if (attempt < retries) {
      const delayMs = Math.min(750, 90 + attempt * 35);
      await sleep(delayMs);
    }
  }

  throw lastError ?? new Error('Unable to reach Chess.com right now.');
}

export interface ChessComClubSummary {
  name: string;
  url: string;
  icon?: string;
  joined?: number;
  last_activity?: number;
}

export interface ChessComCurrentDailyGame {
  url: string;
  fen: string;
  turn: 'white' | 'black';
  move_by?: number;
  white: string;
  black: string;
  time_control?: string;
}

export async function fetchChessComPlayer(username: string): Promise<{
  profile: ChessComProfile;
  stats: ChessComStats;
}> {
  const clean = username.trim().toLowerCase();
  if (!clean) {
    throw new Error('Please enter a Chess.com username.');
  }

  const [profile, stats] = await Promise.all([
    fetchJson<ChessComProfile>(`${BASE}/player/${encodeURIComponent(clean)}`, {
      cacheTtlMs: 60_000,
    }),
    fetchJson<ChessComStats>(`${BASE}/player/${encodeURIComponent(clean)}/stats`, {
      cacheTtlMs: 60_000,
    }).catch(() => ({} as ChessComStats)),
  ]);

  return { profile, stats };
}

export async function fetchChessComArchives(username: string): Promise<string[]> {
  const clean = username.trim().toLowerCase();
  const data = await fetchJson<{ archives?: string[] }>(
    `${BASE}/player/${encodeURIComponent(clean)}/games/archives`,
    { cacheTtlMs: 60_000 }
  );
  return (data.archives ?? []).slice().reverse(); // Newest months first
}

export async function fetchChessComArchiveGames(archiveUrl: string): Promise<ChessComGame[]> {
  const data = await fetchJson<{ games?: ChessComGame[] }>(archiveUrl, {
    cacheTtlMs: 60_000,
  });
  const games = (data.games ?? []).filter((g) => g.rules === 'chess' && Boolean(g.pgn));
  return games.sort((a, b) => b.end_time - a.end_time);
}

export async function fetchChessComPlayerClubs(username: string): Promise<ChessComClubSummary[]> {
  const clean = username.trim().toLowerCase();
  try {
    const data = await fetchJson<{ clubs?: ChessComClubSummary[] }>(
      `${BASE}/player/${encodeURIComponent(clean)}/clubs`,
      { cacheTtlMs: 120_000 }
    );
    return data.clubs ?? [];
  } catch {
    return [];
  }
}

export async function fetchChessComCurrentDailyGames(
  username: string
): Promise<ChessComCurrentDailyGame[]> {
  const clean = username.trim().toLowerCase();
  try {
    const data = await fetchJson<{ games?: ChessComCurrentDailyGame[] }>(
      `${BASE}/player/${encodeURIComponent(clean)}/games`,
      { cacheTtlMs: 45_000 }
    );
    return data.games ?? [];
  } catch {
    return [];
  }
}

const SPECIAL_COUNTRY_NAMES: Record<string, string> = {
  XE: 'England',
  XS: 'Scotland',
  XW: 'Wales',
  XI: 'Northern Ireland',
  XX: 'International',
  EU: 'European Union',
  XA: 'Rest of World',
  XC: 'Catalonia',
  XG: 'Galicia',
  XB: 'Basque Country',
};

const SPECIAL_FLAGCDN_CODES: Record<string, string | null> = {
  XE: 'gb-eng',
  XS: 'gb-sct',
  XW: 'gb-wls',
  XI: 'gb-nir',
  EU: 'eu',
  XX: null,
  XA: null,
  XC: 'es-ct',
  XG: 'es-ga',
  XB: 'es-pv',
};

export function extractCountryCode(countryUrl?: string): string {
  if (!countryUrl) return '';
  const cleaned = countryUrl.trim().replace(/\/+$/, '');
  const code = cleaned.split('/').pop()?.toUpperCase() || '';
  return /^[A-Z]{2}$/.test(code) ? code : '';
}

export function getCountryFlagImageUrl(countryUrl?: string): string | null {
  const code = extractCountryCode(countryUrl);
  if (!code) return null;
  if (code in SPECIAL_FLAGCDN_CODES) {
    const mapped = SPECIAL_FLAGCDN_CODES[code];
    return mapped ? `https://flagcdn.com/w80/${mapped}.png` : null;
  }
  return `https://flagcdn.com/w80/${code.toLowerCase()}.png`;
}

export async function fetchChessComCountryLabel(countryUrl?: string): Promise<string | null> {
  if (!countryUrl) return null;
  const code = extractCountryCode(countryUrl);
  try {
    const data = await fetchJson<{ name?: string; code?: string }>(countryUrl, {
      cacheTtlMs: 3_600_000,
    });
    if (data.name) return data.name;
    if (code && SPECIAL_COUNTRY_NAMES[code]) return SPECIAL_COUNTRY_NAMES[code];
    return data.code || code || null;
  } catch {
    if (code && SPECIAL_COUNTRY_NAMES[code]) return SPECIAL_COUNTRY_NAMES[code];
    return code || null;
  }
}

export function countryUrlToFlagEmoji(countryUrl?: string): string {
  const code = extractCountryCode(countryUrl);
  if (!code) return '';
  if (code === 'XE' || code === 'XS' || code === 'XW' || code === 'XI') {
    return String.fromCodePoint(127468, 127463); // GB
  }
  if (code === 'XX' || code === 'XA') return '🌐';
  return String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
}

export async function fetchChessComDailyPuzzle(): Promise<ChessComDailyPuzzle> {
  if (cachedDailyPuzzle && Date.now() - cachedDailyPuzzle.fetchedAt < 300_000) {
    return cachedDailyPuzzle.data;
  }
  const data = await fetchJson<ChessComDailyPuzzle>(`${BASE}/puzzle`);
  cachedDailyPuzzle = { data, fetchedAt: Date.now() };
  return data;
}

export interface LeaderboardEntry {
  player_id: number;
  url: string;
  username: string;
  score: number;
  rank: number;
  title?: string;
  avatar?: string;
}

export interface ChessComLeaderboards {
  live_blitz?: LeaderboardEntry[];
  live_rapid?: LeaderboardEntry[];
  live_bullet?: LeaderboardEntry[];
}

export async function fetchChessComLeaderboards(): Promise<ChessComLeaderboards> {
  return fetchJson<ChessComLeaderboards>(`${BASE}/leaderboards`, { cacheTtlMs: 180_000 });
}

export function extractChessComGameId(input: string): string | null {
  const match = input.match(/chess\.com\/(?:game\/(?:live|daily)\/|analysis\/game\/live\/)(\d+)/i);
  return match ? match[1] : null;
}

export function formatChessComTimeControl(tc: string): string {
  if (!tc) return 'Standard';
  if (tc.includes('/')) {
    const days = Math.round(Number(tc.split('/')[1]) / 86400);
    return `${days}d`;
  }
  const parts = tc.split('+');
  const baseSec = Number(parts[0]);
  const inc = parts[1] ? Number(parts[1]) : 0;
  if (Number.isNaN(baseSec)) return tc;
  const mins = Math.floor(baseSec / 60);
  const secs = baseSec % 60;
  const baseLabel = mins > 0 ? (secs > 0 ? `${mins}m${secs}s` : `${mins}`) : `${secs}s`;
  return inc > 0 ? `${baseLabel}+${inc}` : `${baseLabel} min`;
}

export function formatChessComOutcome(resultCode: string): 'Win' | 'Loss' | 'Draw' {
  if (resultCode === 'win') return 'Win';
  if (
    resultCode === 'agreed' ||
    resultCode === 'repetition' ||
    resultCode === 'stalemate' ||
    resultCode === 'insufficient' ||
    resultCode === '50move' ||
    resultCode === 'timevsinsufficient'
  ) {
    return 'Draw';
  }
  return 'Loss';
}
