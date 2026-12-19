export interface LichessGameSummary {
  id: string;
  url: string;
  speed: string;
  rated: boolean;
  createdAt: number;
  whiteName: string;
  whiteRating?: number;
  blackName: string;
  blackRating?: number;
  winner?: 'white' | 'black';
  resultCode?: 'win' | 'loss' | 'draw';
  openingName?: string;
  eco?: string;
  pgn: string;
}

export interface LichessUserProfile {
  id: string;
  username: string;
  title?: string;
  url: string;
  rapidRating?: number;
  blitzRating?: number;
  bulletRating?: number;
  classicalRating?: number;
  totalGames?: number;
}

interface RawLichessUserResponse {
  id?: string;
  username?: string;
  title?: string;
  url?: string;
  perfs?: {
    rapid?: { rating?: number; games?: number };
    blitz?: { rating?: number; games?: number };
    bullet?: { rating?: number; games?: number };
    classical?: { rating?: number; games?: number };
  };
  count?: { all?: number };
}

interface RawLichessNdjsonGame {
  id?: string;
  speed?: string;
  rated?: boolean;
  status?: string;
  createdAt?: number;
  winner?: 'white' | 'black';
  opening?: { eco?: string; name?: string };
  pgn?: string;
  players?: {
    white?: { user?: { name?: string; id?: string }; rating?: number };
    black?: { user?: { name?: string; id?: string }; rating?: number };
  };
}

const MAX_LICHESS_RETRIES = 6;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchLichessUserProfile(username: string): Promise<LichessUserProfile> {
  const clean = username.trim();
  if (!clean) {
    throw new Error('Please enter a Lichess username.');
  }

  const res = await fetch(`https://lichess.org/api/user/${encodeURIComponent(clean)}`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) {
    throw new Error(`Player "${clean}" not found on Lichess.`);
  }
  if (!res.ok) {
    throw new Error(`Lichess profile lookup error (${res.status}).`);
  }

  const data = (await res.json()) as RawLichessUserResponse;
  return {
    id: data.id || clean.toLowerCase(),
    username: data.username || clean,
    title: data.title,
    url: data.url || `https://lichess.org/@/${encodeURIComponent(clean)}`,
    rapidRating: data.perfs?.rapid?.rating,
    blitzRating: data.perfs?.blitz?.rating,
    bulletRating: data.perfs?.bullet?.rating,
    classicalRating: data.perfs?.classical?.rating,
    totalGames: data.count?.all,
  };
}

export async function fetchLichessUserGames(
  username: string,
  max = 12
): Promise<LichessGameSummary[]> {
  const clean = username.trim();
  if (!clean) {
    throw new Error('Please enter a Lichess username.');
  }

  const safeMax = Math.max(1, Math.min(120, Math.round(max)));
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?max=${safeMax}&pgnInJson=true&opening=true&perfType=ultraBullet,bullet,blitz,rapid,classical`;
  let res: Response | null = null;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_LICHESS_RETRIES; attempt++) {
    try {
      const attemptRes = await fetch(url, {
        headers: {
          Accept: 'application/x-ndjson',
        },
      });
      if (attemptRes.status === 404) {
        throw new Error(`Player "${clean}" not found on Lichess.`);
      }
      if (attemptRes.ok) {
        res = attemptRes;
        break;
      }
      lastError = new Error(`Lichess API error (${attemptRes.status}). Please try again.`);
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found on Lichess')) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error('Unable to reach Lichess right now.');
    }

    if (attempt < MAX_LICHESS_RETRIES) {
      await sleep(Math.min(750, 140 + attempt * 90));
    }
  }

  if (!res) {
    throw lastError ?? new Error('Unable to reach Lichess right now.');
  }

  const text = await res.text();
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const cleanLower = clean.toLowerCase();
  const games: LichessGameSummary[] = [];
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line) as RawLichessNdjsonGame;
      if (!parsed.pgn || !parsed.id) continue;
      const whiteName = parsed.players?.white?.user?.name || 'White';
      const blackName = parsed.players?.black?.user?.name || 'Black';
      const isWhite = whiteName.toLowerCase() === cleanLower;
      let resultCode: 'win' | 'loss' | 'draw' | undefined;
      if (!parsed.winner) {
        resultCode = 'draw';
      } else if ((parsed.winner === 'white' && isWhite) || (parsed.winner === 'black' && !isWhite)) {
        resultCode = 'win';
      } else {
        resultCode = 'loss';
      }

      games.push({
        id: parsed.id,
        url: `https://lichess.org/${parsed.id}`,
        speed: parsed.speed || 'rapid',
        rated: Boolean(parsed.rated),
        createdAt: parsed.createdAt || Date.now(),
        whiteName,
        whiteRating: parsed.players?.white?.rating,
        blackName,
        blackRating: parsed.players?.black?.rating,
        winner: parsed.winner,
        resultCode,
        openingName: parsed.opening?.name,
        eco: parsed.opening?.eco,
        pgn: parsed.pgn,
      });
    } catch {
      // skip malformed ndjson line
    }
  }

  if (games.length === 0) {
    throw new Error(`No public standard games found for "${clean}" on Lichess.`);
  }

  return games;
}
