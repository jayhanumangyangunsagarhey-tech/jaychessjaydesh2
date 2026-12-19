import { Chess } from 'chess.js';
import { detectOpeningFromMoves } from '../engine/openings';

export interface FidePlayerRecord {
  id: number;
  name: string;
  federation?: string;
  year?: number | null;
  title?: string;
  standard?: number;
  rapid?: number;
  blitz?: number;
  gender?: string;
  inactive?: boolean;
  photo?: {
    small?: string;
    medium?: string;
    credit?: string;
  };
  fedMatch?: boolean;
  yearMatch?: boolean;
  score?: number;
}

export interface FideRatingPoint {
  date: string;
  rating: number;
}

export interface FidePublicGame {
  id: string;
  event: string;
  date: string;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  result: string;
  eco: string;
  opening: string;
  timeControl: string;
  source: 'FIDE Broadcast' | 'Chess.com';
  url?: string;
  pgn: string;
}

export interface FideSearchResponse {
  query: {
    name: string;
    country: string;
    federation: string | null;
    dob: string | null;
    birthYear: number | null;
  };
  matched: FidePlayerRecord | null;
  candidates: FidePlayerRecord[];
}

export interface FideProfileResponse {
  profile: FidePlayerRecord;
  ratingHistory: {
    standard: FideRatingPoint[];
    rapid: FideRatingPoint[];
    blitz: FideRatingPoint[];
  };
  games: FidePublicGame[];
  sources: {
    fideDirectory: string;
    gamesChecked: string[];
  };
}

export interface FideCoachMarkAnalysis {
  gamesAnalyzed: number;
  wins: number;
  draws: number;
  losses: number;
  winRatePct: number;
  avgGameLengthMoves: number;
  topOpenings: Array<{ name: string; eco: string; count: number; winPct: number }>;
  peakStandard: number | null;
  peakRapid: number | null;
  peakBlitz: number | null;
  ratingTrendText: string;
  styleLabel: string;
  coachHeadline: string;
  coachNarrative: string;
  actionableTips: string[];
}

const MAX_FIDE_RETRIES = 20;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchFideJsonWithRetry<T>(url: string, fallbackError: string): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_FIDE_RETRIES; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;

      if (resp.ok) {
        return data as T;
      }

      const msg = typeof data.error === 'string' ? data.error : fallbackError;
      if (resp.status === 400 || resp.status === 404) {
        throw new Error(msg);
      }
      lastError = new Error(msg);
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('not found') ||
          err.message.includes('Enter a player name') ||
          err.message.includes('Invalid'))
      ) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error(fallbackError);
    }

    if (attempt < MAX_FIDE_RETRIES) {
      await sleep(Math.min(700, 100 + attempt * 30));
    }
  }

  throw lastError ?? new Error(fallbackError);
}

export async function searchFideProfiles(params: {
  name: string;
  country?: string;
  dob?: string;
  fideId?: string;
}): Promise<FideSearchResponse> {
  const qs = new URLSearchParams();
  if (params.name.trim()) qs.set('name', params.name.trim());
  if (params.country?.trim()) qs.set('country', params.country.trim());
  if (params.dob?.trim()) qs.set('dob', params.dob.trim());
  if (params.fideId?.trim()) qs.set('fideId', params.fideId.trim());

  return fetchFideJsonWithRetry<FideSearchResponse>(
    `/api/fide/search?${qs.toString()}`,
    'Unable to search FIDE registry.'
  );
}

export async function fetchFideProfileAndGames(
  fideId: number,
  chessComHandle?: string
): Promise<FideProfileResponse> {
  const qs = new URLSearchParams();
  if (chessComHandle?.trim()) qs.set('chessComHandle', chessComHandle.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';

  return fetchFideJsonWithRetry<FideProfileResponse>(
    `/api/fide/profile/${encodeURIComponent(String(fideId))}${suffix}`,
    'Unable to load FIDE player profile.'
  );
}

function normalizeTokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[,.'"-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function buildCoachMarkFideAnalysis(
  bundle: FideProfileResponse,
  linkedChessComHandle?: string
): FideCoachMarkAnalysis {
  const { profile, ratingHistory, games } = bundle;
  const nameTokens = normalizeTokens(profile.name);
  const handleLower = (linkedChessComHandle || '').trim().toLowerCase();

  const peakOf = (series: FideRatingPoint[], current?: number): number | null => {
    const vals = series.map((p) => p.rating);
    if (typeof current === 'number') vals.push(current);
    return vals.length > 0 ? Math.max(...vals) : null;
  };

  const peakStandard = peakOf(ratingHistory.standard, profile.standard);
  const peakRapid = peakOf(ratingHistory.rapid, profile.rapid);
  const peakBlitz = peakOf(ratingHistory.blitz, profile.blitz);

  // Compute real rating delta over last 6 recorded FIDE rating lists
  const stdSeries = ratingHistory.standard;
  let ratingTrendText = 'Steady FIDE profile';
  if (stdSeries.length >= 2) {
    const latest = stdSeries[stdSeries.length - 1].rating;
    const prevIdx = Math.max(0, stdSeries.length - 7);
    const earlier = stdSeries[prevIdx].rating;
    const delta = latest - earlier;
    if (delta > 12) ratingTrendText = `+${delta} Elo momentum since ${stdSeries[prevIdx].date}`;
    else if (delta < -12) ratingTrendText = `${delta} Elo shift since ${stdSeries[prevIdx].date}`;
    else ratingTrendText = `Stable (${delta >= 0 ? `+${delta}` : delta} Elo since ${stdSeries[prevIdx].date})`;
  }

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let totalFullMoves = 0;
  let parsedGames = 0;
  let earlyDecisions = 0;
  let endgameGrinds = 0;
  const openingMap = new Map<string, { name: string; eco: string; count: number; wins: number; draws: number }>();

  for (const g of games) {
    const whiteLower = g.white.toLowerCase();
    const blackLower = g.black.toLowerCase();
    const isWhite =
      (handleLower && whiteLower === handleLower) ||
      (nameTokens.length > 0 && nameTokens.every((t) => whiteLower.includes(t)));
    const isBlack =
      !isWhite &&
      ((handleLower && blackLower === handleLower) ||
        (nameTokens.length > 0 && nameTokens.every((t) => blackLower.includes(t))));

    let outcome: 'w' | 'd' | 'l' | null = null;
    if (g.result === '1-0') outcome = isWhite ? 'w' : isBlack ? 'l' : null;
    else if (g.result === '0-1') outcome = isBlack ? 'w' : isWhite ? 'l' : null;
    else if (g.result === '1/2-1/2') outcome = 'd';

    if (outcome === 'w') wins += 1;
    else if (outcome === 'd') draws += 1;
    else if (outcome === 'l') losses += 1;

    try {
      const c = new Chess();
      c.loadPgn(g.pgn);
      const sans = c.history();
      if (sans.length > 0) {
        parsedGames += 1;
        const fullMoves = Math.ceil(sans.length / 2);
        totalFullMoves += fullMoves;
        if (fullMoves <= 30 && outcome !== 'd') earlyDecisions += 1;
        if (fullMoves >= 46) endgameGrinds += 1;

        const detected = detectOpeningFromMoves(sans);
        const openingName =
          detected.name && detected.name !== 'Unknown Opening'
            ? detected.name
            : g.opening || 'Classical Mainline';
        const eco = detected.eco || g.eco || 'A00';
        const key = `${eco}:${openingName}`;
        const prev = openingMap.get(key) || {
          name: openingName,
          eco,
          count: 0,
          wins: 0,
          draws: 0,
        };
        prev.count += 1;
        if (outcome === 'w') prev.wins += 1;
        else if (outcome === 'd') prev.draws += 1;
        openingMap.set(key, prev);
      }
    } catch {
      // Skip malformed PGN
    }
  }

  const totalDecided = wins + draws + losses;
  const winRatePct =
    totalDecided > 0 ? Math.round(((wins + draws * 0.5) / totalDecided) * 100) : 0;
  const avgGameLengthMoves =
    parsedGames > 0 ? Math.round(totalFullMoves / parsedGames) : 0;

  const topOpenings = Array.from(openingMap.values())
    .sort((a, b) => b.count - a.count || b.wins - a.wins)
    .slice(0, 4)
    .map((o) => ({
      name: o.name,
      eco: o.eco,
      count: o.count,
      winPct: Math.round(((o.wins + o.draws * 0.5) / o.count) * 100),
    }));

  const std = profile.standard || 0;
  const rap = profile.rapid || 0;
  const blz = profile.blitz || 0;

  let speedComparison = '';
  if (std > 0 && blz > 0) {
    const gap = blz - std;
    if (gap >= 50) {
      speedComparison = `Your Blitz rating (${blz}) runs ${gap} points above Classical (${std}), showing sharp tactical intuition under clock pressure.`;
    } else if (gap <= -50) {
      speedComparison = `Your Classical rating (${std}) leads Blitz (${blz}) by ${Math.abs(gap)} points—you thrive with deep calculation and strategic planning.`;
    } else {
      speedComparison = `Balanced across time controls (Classical ${std}, Rapid ${rap || 'NR'}, Blitz ${blz}).`;
    }
  } else if (std > 0) {
    speedComparison = `Official FIDE Classical rating stands at ${std}${peakStandard && peakStandard > std ? ` (career peak ${peakStandard})` : ''}.`;
  } else {
    speedComparison = `Active FIDE Federation player (${profile.federation || 'INT'}).`;
  }

  const styleLabel =
    games.length === 0
      ? std >= 2400
        ? 'Titled Tournament Tactician'
        : 'FIDE Tournament Competitor'
      : endgameGrinds >= earlyDecisions
        ? 'Technical Endgame Grinder'
        : 'Dynamic Initiative Player';

  const topOp = topOpenings[0];
  const coachHeadline =
    games.length > 0
      ? `${profile.title ? `${profile.title} ` : ''}${profile.name} · ${winRatePct}% Score Across ${games.length} Games`
      : `${profile.title ? `${profile.title} ` : ''}${profile.name} · FIDE ${std || rap || blz || 'Unrated'} Preview`;

  const coachNarrative =
    games.length > 0
      ? `${speedComparison} Across ${games.length} available public games (${wins}W-${draws}D-${losses}L, avg ${avgGameLengthMoves} moves), ${
          topOp ? `your anchor repertoire revolves around **${topOp.name}** (${topOp.winPct}% score).` : 'your games show clear thematic direction.'
        }`
      : `${speedComparison} No OTB broadcast PGNs were indexed in recent public FIDE broadcasts for this ID—link a Chess.com username above or click any game in Study Opening / Game Review for deeper move-by-move Coach Mark insights.`;

  const actionableTips: string[] = [
    speedComparison,
    topOp
      ? `Deepen preparation in **${topOp.name} (${topOp.eco})** where you score ${topOp.winPct}% across ${topOp.count} recent games.`
      : 'Check recent opening lines in Study Opening to sharpen early middlegame transitions.',
    std > 0 && blz > 0 && std - blz > 60
      ? 'Play 5+3 blitz or Blunder Rush drills to speed up your candidate-move pattern recall.'
      : 'Practice long-calculation endgames and conversion positions in Puzzle Vault to protect classical rating gains.',
  ];

  return {
    gamesAnalyzed: games.length,
    wins,
    draws,
    losses,
    winRatePct,
    avgGameLengthMoves,
    topOpenings,
    peakStandard,
    peakRapid,
    peakBlitz,
    ratingTrendText,
    styleLabel,
    coachHeadline,
    coachNarrative,
    actionableTips,
  };
}
