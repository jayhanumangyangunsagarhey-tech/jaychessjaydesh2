import { auth, signOutFirebase } from '../lib/firebase';
import { fetchChessComCountryLabel, fetchChessComPlayer } from './chessComApi';
import { fetchLichessUserProfile } from './lichessApi';
import { PlayerStudyReport, studyChessComPlayerProfile } from './playerStudy';
import {
  AppUserProfile,
  LichessRatingsMap,
  PreferredFormat,
  isValidChessComId,
  isValidLichessId,
  loadUserProfile,
  sanitizeChessComId,
  sanitizeLichessId,
  syncAndSaveUserProfile,
  syncUserPuzzleProgress,
} from './userProfileService';

const TOKEN_KEY = 'love_chess_session_token_v1';

function savedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

// Kept across page refreshes; removed on logout or when the server rejects it
let inMemoryToken: string | null = savedToken();

function setToken(token: string | null) {
  inMemoryToken = token;
  try {
    if (token && !token.startsWith('local:')) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage unavailable
  }
}
let pendingVerificationToken: string | null = null;

const LOCAL_ACCOUNTS_KEY = 'love_chess_local_accounts_v1';
const LOCAL_SESSION_KEY = 'love_chess_local_session_v1';
const LOCAL_LOAD_KEY = 'love_chess_local_load_v1';
const LOCAL_VISITS_KEY = 'love_chess_local_visits_v1';
const LOCAL_SOLVED_IDS_KEY = 'love_chess_solved_puzzle_ids_v1';
const ADMIN_UID = 'admin-ashimshrestha';
const ADMIN_USERNAME = 'ashimshrestha';
const STATIC_ADMIN_PBKDF2_HASH =
  'pbkdf2:c21c2eb1ce8e28e58a2ca6b3ac6f6250:df037416881b08709582a79b852b8e402d0a718b5aa4466f933abe2f3363ed21';
const COOLDOWN_MS = 240_000;

export interface AdminStatsResponse {
  totalVisitors: number;
  uniqueVisitors: number;
  todayVisitors: number;
  todaySignups: number;
  totalSignedUpAccounts: number;
  activeSolversCount: number;
  chessComSyncedCount: number;
  totalPuzzlesSolved: number;
  dailySeries: Array<{
    date: string;
    dayLabel: string;
    visits: number;
    signups: number;
  }>;
  recentAccounts: AppUserProfile[];
}

export class ServerCooldownError extends Error {
  cooldownSecondsRemaining: number;
  retryUntil: number;

  constructor(message: string, cooldownSecondsRemaining: number, retryUntil: number) {
    super(message);
    this.name = 'ServerCooldownError';
    this.cooldownSecondsRemaining = cooldownSecondsRemaining;
    this.retryUntil = retryUntil;
  }
}

export interface AuthChallengeInfo {
  challengeToken: string;
  issuedAt: number;
  minDelayMs: number;
  turnstileSiteKey: string;
  cooldownSecondsRemaining: number;
  retryUntil: number;
}

const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmailAddress(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 160 && VALID_EMAIL_REGEX.test(clean);
}

interface LocalStoredUser extends AppUserProfile {
  emailKey: string;
  usernameKey?: string;
  passwordHash: string;
}

interface LocalRateBucket {
  timestamps: number[];
  cooldownUntil: number;
}

const usedLocalChallenges = new Set<string>();

function readLocalAccounts(): LocalStoredUser[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalStoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: LocalStoredUser[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

interface LocalAnalyticsStore {
  totalVisits: number;
  uniqueVisitorIds: string[];
  daily: Record<string, { visits: number; signups: number }>;
}

function localDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function readLocalAnalytics(): LocalAnalyticsStore {
  try {
    const raw = localStorage.getItem(LOCAL_VISITS_KEY);
    if (!raw) return { totalVisits: 0, uniqueVisitorIds: [], daily: {} };
    const parsed = JSON.parse(raw) as Partial<LocalAnalyticsStore>;
    return {
      totalVisits: typeof parsed.totalVisits === 'number' ? parsed.totalVisits : 0,
      uniqueVisitorIds: Array.isArray(parsed.uniqueVisitorIds) ? parsed.uniqueVisitorIds : [],
      daily: parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {},
    };
  } catch {
    return { totalVisits: 0, uniqueVisitorIds: [], daily: {} };
  }
}

function writeLocalAnalytics(store: LocalAnalyticsStore): void {
  try {
    localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(store));
  } catch {
    // Ignore
  }
}

function getLocalAdminProfile(): AppUserProfile {
  return {
    uid: ADMIN_UID,
    emailVerified: true,
    displayName: 'Ashim Shrestha',
    chessComUsername: ADMIN_USERNAME,
    preferredFormat: 'rapid',
    goal: 'Platform Administration',
    role: 'admin',
    puzzleSolvedCount: 0,
    puzzleStreak: 0,
    syncedAt: new Date().toISOString(),
  };
}

function readLocalSolvedIds(): number[] {
  try {
    const raw = localStorage.getItem(LOCAL_SOLVED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n) => typeof n === 'number' && Number.isInteger(n) && n > 0);
  } catch {
    return [];
  }
}

function readLocalLoadMap(): Record<string, LocalRateBucket> {
  try {
    const raw = localStorage.getItem(LOCAL_LOAD_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalRateBucket>) : {};
  } catch {
    return {};
  }
}

function writeLocalLoadMap(map: Record<string, LocalRateBucket>): void {
  try {
    localStorage.setItem(LOCAL_LOAD_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

function getLocalLoadKeys(playerKey?: string): string[] {
  const keys = ['browser:global'];
  const clean = (playerKey || '').trim().toLowerCase();
  if (clean) keys.push(`player:${clean}`);
  return keys;
}

function checkLocalCooldown(keys: string[]): {
  active: boolean;
  remainingSec: number;
  retryUntil: number;
} {
  const map = readLocalLoadMap();
  const now = Date.now();
  let maxUntil = 0;
  for (const k of keys) {
    const b = map[k];
    if (b && b.cooldownUntil > now && b.cooldownUntil > maxUntil) {
      maxUntil = b.cooldownUntil;
    }
  }
  if (maxUntil > now) {
    return {
      active: true,
      remainingSec: Math.max(1, Math.ceil((maxUntil - now) / 1000)),
      retryUntil: maxUntil,
    };
  }
  return { active: false, remainingSec: 0, retryUntil: 0 };
}

function recordLocalLoadAndCheck(
  keys: string[],
  maxRequestsInWindow: number,
  windowMs: number
): void {
  const existing = checkLocalCooldown(keys);
  if (existing.active) {
    throw new ServerCooldownError(
      `Too much server load detected. Please wait ${existing.remainingSec}s before trying again.`,
      existing.remainingSec,
      existing.retryUntil
    );
  }

  const map = readLocalLoadMap();
  const now = Date.now();
  let tripped = false;

  for (const k of keys) {
    const b = map[k] ?? { timestamps: [], cooldownUntil: 0 };
    b.timestamps = b.timestamps.filter((t) => now - t <= windowMs);
    b.timestamps.push(now);
    if (b.timestamps.length > maxRequestsInWindow) {
      b.cooldownUntil = now + COOLDOWN_MS;
      b.timestamps = [];
      tripped = true;
    }
    map[k] = b;
  }

  writeLocalLoadMap(map);

  if (tripped) {
    const retryUntil = now + COOLDOWN_MS;
    throw new ServerCooldownError(
      'Too much server load detected. Please wait 240s before trying again.',
      240,
      retryUntil
    );
  }
}

function imposeLocalCooldown(keys: string[]): never {
  const map = readLocalLoadMap();
  const retryUntil = Date.now() + COOLDOWN_MS;
  for (const k of keys) {
    map[k] = { timestamps: [], cooldownUntil: retryUntil };
  }
  writeLocalLoadMap(map);
  throw new ServerCooldownError(
    'Too much server load detected. Please wait 240s before trying again.',
    240,
    retryUntil
  );
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPasswordBrowser(password: string, existingSaltHex?: string): Promise<string> {
  const saltBytes = existingSaltHex
    ? new Uint8Array(existingSaltHex.match(/.{1,2}/g)?.map((h) => parseInt(h, 16)) || [])
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = existingSaltHex || toHex(saltBytes);
  const enc = new TextEncoder().encode(password);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const keyMaterial = await crypto.subtle.importKey('raw', enc, 'PBKDF2', false, [
        'deriveBits',
      ]);
      const bits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBytes,
          iterations: 100_000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return `pbkdf2:${saltHex}:${toHex(new Uint8Array(bits))}`;
    } catch {
      // Fallback below
    }
  }

  let acc = 2166136261;
  const combined = `${saltHex}:${password}`;
  for (let i = 0; i < combined.length; i++) {
    acc ^= combined.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return `f2:${saltHex}:${(acc >>> 0).toString(16)}`;
}

async function verifyPasswordBrowser(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, saltHex] = parts;
  if (!saltHex) return false;
  const candidate = await hashPasswordBrowser(password, saltHex);
  return candidate === stored;
}

function issueLocalChallenge(playerHint = ''): AuthChallengeInfo {
  const cd = checkLocalCooldown(getLocalLoadKeys(playerHint));
  const id =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const issuedAt = Date.now();
  const payload = btoa(JSON.stringify({ id, iat: issuedAt }));
  return {
    challengeToken: `local:${payload}`,
    issuedAt,
    minDelayMs: 650,
    turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY || '',
    cooldownSecondsRemaining: cd.remainingSec,
    retryUntil: cd.retryUntil,
  };
}

function verifyLocalChallenge(_token: string): void {
  // Cloudflare human verification disabled for now per user request
}

function toPublicLocalUser(u: LocalStoredUser): AppUserProfile {
  const { passwordHash: _ph, usernameKey: _uk, emailKey: _ek, ...rest } = u;
  return rest;
}

async function tryBackendJson<T>(
  url: string,
  init?: RequestInit
): Promise<{ mode: 'backend'; data: T } | { mode: 'static' }> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { mode: 'static' };
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    if (res.status >= 500) {
      throw new Error(`Backend server error (${res.status}). Check Vercel Function logs and environment variables.`);
    }
    return { mode: 'static' };
  }
  if (res.status === 404 || res.status === 405) {
    return { mode: 'static' };
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (res.status === 429) {
      const rem =
        typeof data.cooldownSecondsRemaining === 'number' ? data.cooldownSecondsRemaining : 240;
      const retryUntil =
        typeof data.retryUntil === 'number' ? data.retryUntil : Date.now() + rem * 1000;
      throw new ServerCooldownError(
        typeof data.error === 'string'
          ? data.error
          : `Too much server load. Please wait ${rem}s before trying again.`,
        rem,
        retryUntil
      );
    }
    throw new Error(typeof data.error === 'string' ? data.error : 'Request failed.');
  }

  return { mode: 'backend', data: data as T };
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryToken;
}

export function hasServerSessionToken(): boolean {
  return Boolean(inMemoryToken && !inMemoryToken.startsWith('local:'));
}

export async function getCombinedAuthToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && inMemoryToken && !inMemoryToken.startsWith('local:')) {
    return inMemoryToken;
  }
  const fbUser = auth.currentUser;
  if (fbUser) {
    try {
      return await fbUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }
  if (forceRefresh && inMemoryToken && !inMemoryToken.startsWith('local:')) {
    return inMemoryToken;
  }
  return null;
}

export function clearInMemoryAuthToken(): void {
  setToken(null);
  pendingVerificationToken = null;
  void signOutFirebase();
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // Ignore
  }
}

export async function fetchAuthChallenge(playerHint = ''): Promise<AuthChallengeInfo> {
  const q = playerHint ? `?player=${encodeURIComponent(playerHint)}` : '';
  const result = await tryBackendJson<AuthChallengeInfo>(`/api/auth/challenge${q}`, {
    headers: { Accept: 'application/json' },
  });
  if (result.mode === 'backend') {
    return result.data;
  }
  return issueLocalChallenge(playerHint);
}

export async function guardServerLoad(playerKey: string): Promise<void> {
  const result = await tryBackendJson<{ ok: boolean }>('/api/load-guard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerKey }),
  });
  if (result.mode === 'static') {
    recordLocalLoadAndCheck(getLocalLoadKeys(playerKey), 8, 60_000);
  }
}

export async function fetchCurrentSessionUser(): Promise<AppUserProfile | null> {
  if (inMemoryToken && !inMemoryToken.startsWith('local:')) {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${inMemoryToken}` },
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as { user: AppUserProfile };
        return data.user;
      }
      if (res.status === 401 || res.status === 403 || res.status === 404) setToken(null);
    } catch {
      // Fallback to local session below
    }
  }

  try {
    const localUid = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!localUid) return null;
    if (localUid === ADMIN_UID) {
      setToken(`local:${ADMIN_UID}`);
      return getLocalAdminProfile();
    }
    const found = readLocalAccounts().find((a) => a.uid === localUid);
    if (!found) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      return null;
    }
    setToken(`local:${found.uid}`);
    return toPublicLocalUser(found);
  } catch {
    return null;
  }
}

async function gatherChessComSyncData(chessComId: string): Promise<{
  canonicalUsername: string;
  resolvedDisplayName: string;
  avatarUrl?: string;
  chessComTitle?: string;
  chessComFollowers?: number;
  chessComCountry?: string;
  chessComUrl?: string;
  ratings?: Record<string, number>;
  studySummary?: AppUserProfile['studySummary'];
  studyReport: PlayerStudyReport | null;
}> {
  const { profile: cProf, stats: cStats } = await fetchChessComPlayer(chessComId);
  const countryName = await fetchChessComCountryLabel(cProf.country);

  const ratings: Record<string, number> = {};
  const addRating = (key: string, val?: number) => {
    if (typeof val === 'number' && !Number.isNaN(val)) {
      ratings[key] = Math.max(0, Math.min(4000, Math.round(val)));
    }
  };
  addRating('rapid', cStats.chess_rapid?.last?.rating);
  addRating('blitz', cStats.chess_blitz?.last?.rating);
  addRating('bullet', cStats.chess_bullet?.last?.rating);
  addRating('daily', cStats.chess_daily?.last?.rating);
  addRating('bestRapid', cStats.chess_rapid?.best?.rating);
  addRating('bestBlitz', cStats.chess_blitz?.best?.rating);
  addRating('bestBullet', cStats.chess_bullet?.best?.rating);

  let studySummary: AppUserProfile['studySummary'] | undefined;
  let studyReport: PlayerStudyReport | null = null;
  try {
    studyReport = await studyChessComPlayerProfile(cProf.username, { maxGames: 100 });
    studySummary = {
      gamesStudied: Math.min(100, Math.max(0, studyReport.gamesStudied)),
      winRate: Math.min(100, Math.max(0, studyReport.winRate)),
      whiteWinRate: Math.min(100, Math.max(0, studyReport.whiteWinRate)),
      blackWinRate: Math.min(100, Math.max(0, studyReport.blackWinRate)),
      topWhiteOpening: (studyReport.mostPlayedWhite[0]?.name || 'Standard 1. e4').slice(0, 120),
      topBlackOpening: (studyReport.mostPlayedBlack[0]?.name || 'Standard Defense').slice(0, 120),
      mostMistakePhase: studyReport.mostMistakePhase.slice(0, 32),
      coachTip: (
        studyReport.improvementGuide[0]?.detail || 'Keep analyzing your critical moments.'
      ).slice(0, 360),
    };
  } catch {
    // Allow sync even if player has zero standard games yet
  }

  return {
    canonicalUsername: sanitizeChessComId(cProf.username) || chessComId,
    resolvedDisplayName: (cProf.name || cProf.username).slice(0, 80),
    avatarUrl: cProf.avatar?.slice(0, 500),
    chessComTitle: cProf.title?.slice(0, 16),
    chessComFollowers: cProf.followers,
    chessComCountry: countryName?.slice(0, 120),
    chessComUrl: cProf.url?.slice(0, 300),
    ratings: Object.keys(ratings).length > 0 ? ratings : undefined,
    studySummary,
    studyReport,
  };
}

async function gatherLichessSyncData(lichessId: string): Promise<{
  canonicalUsername: string;
  lichessTitle?: string;
  lichessUrl: string;
  lichessRatings?: LichessRatingsMap;
  lichessTotalGames?: number;
}> {
  const lProf = await fetchLichessUserProfile(lichessId);
  const lichessRatings: LichessRatingsMap = {};
  if (typeof lProf.rapidRating === 'number') lichessRatings.rapid = Math.round(lProf.rapidRating);
  if (typeof lProf.blitzRating === 'number') lichessRatings.blitz = Math.round(lProf.blitzRating);
  if (typeof lProf.bulletRating === 'number') lichessRatings.bullet = Math.round(lProf.bulletRating);
  if (typeof lProf.classicalRating === 'number') lichessRatings.classical = Math.round(lProf.classicalRating);
  return {
    canonicalUsername: sanitizeLichessId(lProf.username) || lichessId,
    lichessTitle: lProf.title,
    lichessUrl: lProf.url,
    lichessRatings: Object.keys(lichessRatings).length > 0 ? lichessRatings : undefined,
    lichessTotalGames: lProf.totalGames,
  };
}

export async function signupWithAutoSync(params: {
  email: string;
  displayName: string;
  chessComId?: string;
  lichessId?: string;
  primaryPlatform?: 'chesscom' | 'lichess';
  password: string;
  preferredFormat: PreferredFormat;
  goal: string;
  challengeToken: string;
  cfTurnstileToken?: string;
  humanChecked: boolean;
  website: string;
  localSolvedCount: number;
  localStreak: number;
}): Promise<{
  user: AppUserProfile;
  studyReport: PlayerStudyReport | null;
  verificationEmailSent?: boolean;
  requiresEmailVerification?: boolean;
  message?: string;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Enter a valid email address to create your account.');
  }

  const cleanId = sanitizeChessComId(params.chessComId || '');
  if ((params.chessComId || '').trim().length > 0 && !isValidChessComId(cleanId)) {
    throw new Error(
      'Optional Chess.com ID may only contain letters, numbers, underscores, or hyphens.'
    );
  }

  const cleanLichessId = sanitizeLichessId(params.lichessId || '');
  if ((params.lichessId || '').trim().length > 0 && !isValidLichessId(cleanLichessId)) {
    throw new Error(
      'Optional Lichess ID may only contain letters, numbers, underscores, or hyphens.'
    );
  }

  const keys = getLocalLoadKeys(cleanEmail);
  if (params.website.trim().length > 0) {
    imposeLocalCooldown(keys);
  }

  const solvedIds = readLocalSolvedIds();
  const fallbackLocalName =
    cleanEmail.split('@')[0]?.replace(/[^a-zA-Z0-9 _.-]/g, '').trim() || 'Player';

  const payload = {
    email: cleanEmail,
    displayName: params.displayName.trim() || cleanId || cleanLichessId || fallbackLocalName,
    chessComUsername: cleanId || '',
    lichessUsername: cleanLichessId || '',
    primaryPlatform: params.primaryPlatform || (cleanLichessId && !cleanId ? 'lichess' : 'chesscom'),
    password: params.password,
    preferredFormat: params.preferredFormat,
    goal: params.goal.trim() || 'Improve tactical calculation',
    solvedPuzzleIds: solvedIds,
    puzzleSolvedCount: params.localSolvedCount,
    puzzleStreak: params.localStreak,
    challengeToken: params.challengeToken,
    cfTurnstileToken: params.cfTurnstileToken,
    humanChecked: params.humanChecked,
    website: params.website,
  };

  if (!params.challengeToken.startsWith('local:')) {
    const result = await tryBackendJson<{
      token?: string;
      verificationToken?: string;
      requiresEmailVerification?: boolean;
      message?: string;
      user: AppUserProfile;
      verificationEmailSent?: boolean;
    }>('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (result.mode === 'backend') {
      if (result.data.requiresEmailVerification || !result.data.token) {
        setToken(null);
        pendingVerificationToken = result.data.verificationToken || null;
        return {
          user: result.data.user,
          studyReport: null,
          verificationEmailSent: Boolean(result.data.verificationEmailSent),
          requiresEmailVerification: true,
          message: result.data.message,
        };
      }
      pendingVerificationToken = null;
      setToken(result.data.token);
      return {
        user: result.data.user,
        studyReport: null,
        verificationEmailSent: Boolean(result.data.verificationEmailSent),
      };
    }
  }

  // Static Vercel / browser-persistent signup flow
  recordLocalLoadAndCheck(keys, 5, 60_000);

  if (params.password.length < 8 || params.password.length > 128) {
    throw new Error(
      'Password must be between 8 and 128 characters (never reuse your Chess.com password).'
    );
  }

  const accounts = readLocalAccounts();
  if (accounts.some((a) => (a.emailKey || '').toLowerCase() === cleanEmail)) {
    throw new Error(
      'An account with this email address already exists. Please use Log In or Forgot Password.'
    );
  }

  const uid =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `usr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const nowIso = new Date().toISOString();
  const stored: LocalStoredUser = {
    uid,
    email: cleanEmail,
    emailKey: cleanEmail,
    emailVerified: false,
    displayName: payload.displayName,
    chessComUsername: payload.chessComUsername,
    lichessUsername: payload.lichessUsername,
    primaryPlatform: payload.primaryPlatform,
    preferredFormat: params.preferredFormat,
    goal: payload.goal,
    role: 'user',
    passwordHash: await hashPasswordBrowser(params.password),
    solvedPuzzleIds: solvedIds,
    puzzleSolvedCount: params.localSolvedCount,
    puzzleStreak: params.localStreak,
    syncedAt: nowIso,
    createdAt: nowIso,
  };

  accounts.push(stored);
  writeLocalAccounts(accounts);
  localStorage.setItem(LOCAL_SESSION_KEY, uid);
  setToken(`local:${uid}`);

  // Track local signup stat in mirror store
  const analytics = readLocalAnalytics();
  const tKey = localDayKey();
  if (!analytics.daily[tKey]) analytics.daily[tKey] = { visits: 0, signups: 0 };
  analytics.daily[tKey].signups += 1;
  writeLocalAnalytics(analytics);

  return { user: toPublicLocalUser(stored), studyReport: null };
}

export async function loginWithAccount(params: {
  identifier: string;
  password: string;
  challengeToken: string;
  cfTurnstileToken?: string;
  humanChecked: boolean;
  website: string;
}): Promise<{
  user: AppUserProfile;
  requiresEmailVerification?: boolean;
  message?: string;
}> {
  const identifier = params.identifier.trim();
  const keys = getLocalLoadKeys(identifier);
  if (params.website.trim().length > 0) {
    imposeLocalCooldown(keys);
  }

  const idLower = identifier.toLowerCase();
  if (!identifier || !params.password) {
    throw new Error('Enter both your email address and your password.');
  }

  // Prevent regular users from logging in with someone else's Chess.com ID
  if (idLower !== ADMIN_USERNAME && !isValidEmailAddress(identifier)) {
    throw new Error(
      'Sign in with your registered email address. Chess.com IDs are for checking profiles only.'
    );
  }

  const result = await tryBackendJson<{
    token?: string;
    verificationToken?: string;
    requiresEmailVerification?: boolean;
    message?: string;
    user: AppUserProfile;
  }>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier,
      password: params.password,
      challengeToken: params.challengeToken.startsWith('local:') ? '' : params.challengeToken,
      cfTurnstileToken: params.cfTurnstileToken,
      humanChecked: params.humanChecked,
      website: params.website,
    }),
  });
  if (result.mode === 'backend') {
    if (result.data.requiresEmailVerification || !result.data.token) {
      setToken(null);
      pendingVerificationToken = result.data.verificationToken || null;
      return {
        user: result.data.user,
        requiresEmailVerification: true,
        message: result.data.message,
      };
    }
    pendingVerificationToken = null;
    setToken(result.data.token);
    try {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    } catch {
      // ignore
    }
    return { user: result.data.user };
  }

  // Static Vercel / browser-persistent login flow
  recordLocalLoadAndCheck(keys, 5, 60_000);

  if (
    idLower === ADMIN_USERNAME &&
    (await verifyPasswordBrowser(params.password, STATIC_ADMIN_PBKDF2_HASH))
  ) {
    localStorage.setItem(LOCAL_SESSION_KEY, ADMIN_UID);
    setToken(`local:${ADMIN_UID}`);
    return { user: getLocalAdminProfile() };
  }

  const accounts = readLocalAccounts();
  const found = accounts.find((a) => (a.emailKey || '').toLowerCase() === idLower);

  if (!found || !(await verifyPasswordBrowser(params.password, found.passwordHash))) {
    throw new Error('Invalid email address or password.');
  }

  localStorage.setItem(LOCAL_SESSION_KEY, found.uid);
  setToken(`local:${found.uid}`);
  return { user: toPublicLocalUser(found) };
}

export async function requestPasswordResetCode(
  email: string,
  website = ''
): Promise<{ message: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Enter a valid registered email address.');
  }

  const result = await tryBackendJson<{ ok: boolean; message: string }>(
    '/api/auth/forgot-password',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, website }),
    }
  );
  if (result.mode === 'backend') {
    return { message: result.data.message };
  }
  throw new Error('Password recovery via email requires the backend server with email delivery enabled.');
}

export async function confirmPasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ message: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Enter a valid email address.');
  }
  const cleanCode = params.code.trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Enter the 6-digit verification code sent to your email.');
  }
  if (params.newPassword.length < 8 || params.newPassword.length > 128) {
    throw new Error('New password must be between 8 and 128 characters.');
  }

  const result = await tryBackendJson<{ ok: boolean; message: string }>(
    '/api/auth/reset-password',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        code: cleanCode,
        newPassword: params.newPassword,
      }),
    }
  );
  if (result.mode === 'backend') {
    return { message: result.data.message };
  }
  throw new Error('Password recovery via email requires the backend server.');
}

export async function sendEmailVerificationCode(): Promise<{ message: string }> {
  const authToken = inMemoryToken || pendingVerificationToken;
  if (!authToken) {
    throw new Error('Please log in again to verify your email address.');
  }
  if (authToken.startsWith('local:')) {
    throw new Error('Email verification requires the backend server with email delivery enabled.');
  }
  const result = await tryBackendJson<{ ok: boolean; message: string }>(
    '/api/auth/send-verification',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    }
  );
  if (result.mode === 'backend') {
    return { message: result.data.message };
  }
  throw new Error('Unable to reach verification service.');
}

export type CoachMarkPreStudyBundle = Awaited<ReturnType<typeof gatherChessComSyncData>>;

export async function analyzeChessComAccountForCoachMark(
  chessComId: string
): Promise<CoachMarkPreStudyBundle> {
  const cleanId = sanitizeChessComId(chessComId);
  if (!cleanId || !isValidChessComId(cleanId)) {
    throw new Error('Enter a valid Chess.com ID so Coach Mark can study your games.');
  }
  return gatherChessComSyncData(cleanId);
}

export async function syncCompletedCoachMarkAnalysis(
  bundle: CoachMarkPreStudyBundle
): Promise<AppUserProfile | null> {
  if (!inMemoryToken || inMemoryToken.startsWith('local:')) return null;
  try {
    const result = await tryBackendJson<{ user: AppUserProfile }>('/api/auth/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryToken}`,
      },
      body: JSON.stringify({
        chessComUsername: bundle.canonicalUsername,
        avatarUrl: bundle.avatarUrl,
        chessComTitle: bundle.chessComTitle,
        chessComFollowers: bundle.chessComFollowers,
        chessComCountry: bundle.chessComCountry,
        chessComUrl: bundle.chessComUrl,
        ratings: bundle.ratings,
        studySummary: bundle.studySummary,
      }),
    });
    return result.mode === 'backend' ? result.data.user : null;
  } catch {
    return null;
  }
}

export async function checkVerificationEmailDelivery(): Promise<{
  status: 'sending' | 'sent' | 'failed' | 'unknown';
  reason?: string;
}> {
  const authToken = inMemoryToken || pendingVerificationToken;
  if (!authToken || authToken.startsWith('local:')) {
    return { status: 'unknown' };
  }
  try {
    const res = await fetch('/api/auth/verification-status', {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (!res.ok) return { status: 'unknown' };
    return (await res.json()) as {
      status: 'sending' | 'sent' | 'failed' | 'unknown';
      reason?: string;
    };
  } catch {
    return { status: 'unknown' };
  }
}

export async function verifyEmailWithCode(code: string): Promise<{ user: AppUserProfile }> {
  const authToken = inMemoryToken || pendingVerificationToken;
  if (!authToken) {
    throw new Error('Please log in again to verify your email address.');
  }
  const cleanCode = code.trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Enter the 6-digit verification code sent to your email.');
  }
  const result = await tryBackendJson<{ token?: string; user: AppUserProfile }>(
    '/api/auth/verify-email',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ code: cleanCode }),
    }
  );
  if (result.mode === 'backend') {
    if (result.data.token) {
      setToken(result.data.token);
    }
    pendingVerificationToken = null;
    return { user: result.data.user };
  }
  throw new Error('Unable to verify email code.');
}

export async function resyncCurrentAccount(params: {
  displayName: string;
  chessComId: string;
  lichessId?: string;
  primaryPlatform?: 'chesscom' | 'lichess';
  preferredFormat: PreferredFormat;
  goal: string;
  puzzleSolvedCount: number;
  puzzleStreak: number;
}): Promise<{ user: AppUserProfile }> {
  const fbUser = auth.currentUser;
  if (!inMemoryToken && !fbUser) {
    throw new Error('Please log in again to sync your profile.');
  }

  const rawId = params.chessComId.trim();
  const cleanId = sanitizeChessComId(rawId);
  if (rawId.length > 0 && !isValidChessComId(cleanId)) {
    throw new Error('Enter a valid Chess.com ID (letters, numbers, underscores, or hyphens).');
  }

  const rawLichessId = (params.lichessId || '').trim();
  const cleanLichessId = sanitizeLichessId(rawLichessId);
  if (rawLichessId.length > 0 && !isValidLichessId(cleanLichessId)) {
    throw new Error('Enter a valid Lichess ID (letters, numbers, underscores, or hyphens).');
  }

  if (!inMemoryToken) {
    if (!fbUser) {
      throw new Error('Please log in again to sync your profile.');
    }
    const existing = await loadUserProfile(fbUser.uid);
    const { profile } = await syncAndSaveUserProfile({
      uid: fbUser.uid,
      displayName: params.displayName.trim() || cleanId || cleanLichessId || existing?.displayName || 'Player',
      chessComUsername: cleanId,
      lichessUsername: cleanLichessId,
      primaryPlatform: params.primaryPlatform,
      preferredFormat: params.preferredFormat,
      goal: params.goal.trim(),
      existingProfile: existing,
      puzzleSolvedCount: params.puzzleSolvedCount,
      puzzleStreak: params.puzzleStreak,
    });
    return { user: profile };
  }

  let synced: Awaited<ReturnType<typeof gatherChessComSyncData>> | null = null;
  let syncedLichess: Awaited<ReturnType<typeof gatherLichessSyncData>> | null = null;
  if (cleanId) {
    await guardServerLoad(cleanId);
    synced = await gatherChessComSyncData(cleanId);
  }
  if (cleanLichessId) {
    syncedLichess = await gatherLichessSyncData(cleanLichessId);
  }

  if (!inMemoryToken.startsWith('local:')) {
    const result = await tryBackendJson<{ user: AppUserProfile }>('/api/auth/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryToken}`,
      },
      body: JSON.stringify({
        displayName:
          params.displayName.trim() ||
          synced?.canonicalUsername ||
          syncedLichess?.canonicalUsername ||
          'Player',
        chessComUsername: synced ? synced.canonicalUsername : '',
        lichessUsername: syncedLichess ? syncedLichess.canonicalUsername : '',
        primaryPlatform: params.primaryPlatform,
        lichessTitle: syncedLichess?.lichessTitle,
        lichessUrl: syncedLichess?.lichessUrl,
        lichessRatings: syncedLichess?.lichessRatings,
        lichessTotalGames: syncedLichess?.lichessTotalGames,
        preferredFormat: params.preferredFormat,
        goal: params.goal.trim(),
        avatarUrl: synced?.avatarUrl,
        chessComTitle: synced?.chessComTitle,
        chessComFollowers: synced?.chessComFollowers,
        chessComCountry: synced?.chessComCountry,
        chessComUrl: synced?.chessComUrl,
        ratings: synced?.ratings,
        studySummary: synced?.studySummary,
        puzzleSolvedCount: params.puzzleSolvedCount,
        puzzleStreak: params.puzzleStreak,
      }),
    });
    if (result.mode === 'backend') {
      return { user: result.data.user };
    }
  }

  const uid = inMemoryToken.replace(/^local:/, '');
  const accounts = readLocalAccounts();
  const idx = accounts.findIndex((a) => a.uid === uid);
  if (idx < 0) {
    throw new Error('Account not found.');
  }

  const existing = accounts[idx];
  const updated: LocalStoredUser = {
    ...existing,
    displayName: params.displayName.trim() || existing.displayName,
    chessComUsername: synced ? synced.canonicalUsername : '',
    lichessUsername: syncedLichess ? syncedLichess.canonicalUsername : '',
    primaryPlatform: params.primaryPlatform || existing.primaryPlatform,
    lichessTitle: syncedLichess ? syncedLichess.lichessTitle : existing.lichessTitle,
    lichessUrl: syncedLichess ? syncedLichess.lichessUrl : existing.lichessUrl,
    lichessRatings: syncedLichess ? syncedLichess.lichessRatings : existing.lichessRatings,
    lichessTotalGames: syncedLichess ? syncedLichess.lichessTotalGames : existing.lichessTotalGames,
    preferredFormat: params.preferredFormat,
    goal: params.goal.trim() || existing.goal,
    avatarUrl: synced ? synced.avatarUrl : existing.avatarUrl,
    chessComTitle: synced ? synced.chessComTitle : existing.chessComTitle,
    chessComFollowers: synced ? synced.chessComFollowers : existing.chessComFollowers,
    chessComCountry: synced ? synced.chessComCountry : existing.chessComCountry,
    chessComUrl: synced ? synced.chessComUrl : existing.chessComUrl,
    ratings: synced ? synced.ratings : existing.ratings,
    studySummary: synced ? synced.studySummary : existing.studySummary,
    puzzleSolvedCount: params.puzzleSolvedCount,
    puzzleStreak: params.puzzleStreak,
    syncedAt: new Date().toISOString(),
  };

  accounts[idx] = updated;
  writeLocalAccounts(accounts);
  return { user: toPublicLocalUser(updated) };
}

export async function syncServerPuzzleStats(
  solved: number,
  streak: number,
  solvedIds?: number[]
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!inMemoryToken) {
    if (fbUser) {
      await syncUserPuzzleProgress(fbUser.uid, solved, streak, solvedIds).catch(() => {});
    }
    return;
  }
  if (!inMemoryToken.startsWith('local:')) {
    await fetch('/api/auth/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryToken}`,
      },
      body: JSON.stringify({
        puzzleSolvedCount: solved,
        puzzleStreak: streak,
        solvedPuzzleIds: solvedIds,
      }),
    }).catch(() => {});
    return;
  }

  const uid = inMemoryToken.replace(/^local:/, '');
  const accounts = readLocalAccounts();
  const idx = accounts.findIndex((a) => a.uid === uid);
  if (idx >= 0) {
    const mergedIds = solvedIds
      ? Array.from(new Set([...(accounts[idx].solvedPuzzleIds || []), ...solvedIds])).slice(-2000)
      : accounts[idx].solvedPuzzleIds;
    accounts[idx] = {
      ...accounts[idx],
      puzzleSolvedCount: solved,
      puzzleStreak: streak,
      solvedPuzzleIds: mergedIds,
    };
    writeLocalAccounts(accounts);
  }
}

export async function recordSiteVisit(visitorId: string): Promise<void> {
  const analytics = readLocalAnalytics();
  analytics.totalVisits += 1;
  const k = localDayKey();
  if (!analytics.daily[k]) analytics.daily[k] = { visits: 0, signups: 0 };
  analytics.daily[k].visits += 1;
  if (visitorId && !analytics.uniqueVisitorIds.includes(visitorId)) {
    analytics.uniqueVisitorIds.push(visitorId);
  }
  writeLocalAnalytics(analytics);

  await fetch('/api/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visitorId }),
  }).catch(() => {});
}

export async function fetchAdminStats(): Promise<AdminStatsResponse> {
  if (!inMemoryToken) {
    throw new Error('Administrator sign-in required.');
  }

  if (!inMemoryToken.startsWith('local:')) {
    const result = await tryBackendJson<AdminStatsResponse>('/api/admin/stats', {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${inMemoryToken}`,
      },
    });
    if (result.mode === 'backend') {
      return result.data;
    }
  }

  if (inMemoryToken !== `local:${ADMIN_UID}`) {
    throw new Error('Administrator access required.');
  }

  const analytics = readLocalAnalytics();
  const accounts = readLocalAccounts();
  const todayStr = localDayKey();
  const todayBucket = analytics.daily[todayStr] || { visits: 0, signups: 0 };

  const toIsoStr = (val: unknown): string => {
    if (typeof val === 'string') return val;
    if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate?: unknown }).toDate === 'function') {
      try {
        return (val as { toDate: () => Date }).toDate().toISOString();
      } catch {
        return '';
      }
    }
    return '';
  };

  const dailySeries: AdminStatsResponse['dailySeries'] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(Date.now() - offset * 86_400_000);
    const k = localDayKey(d);
    const bucket = analytics.daily[k] || { visits: 0, signups: 0 };
    const signupsFromCreated = accounts.filter(
      (a) => toIsoStr(a.createdAt).slice(0, 10) === k
    ).length;
    dailySeries.push({
      date: k,
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
      visits: bucket.visits,
      signups: Math.max(bucket.signups, signupsFromCreated),
    });
  }

  return {
    totalVisitors: analytics.totalVisits,
    uniqueVisitors: analytics.uniqueVisitorIds.length,
    todayVisitors: todayBucket.visits,
    todaySignups: dailySeries[dailySeries.length - 1]?.signups ?? 0,
    totalSignedUpAccounts: accounts.length,
    activeSolversCount: accounts.filter((u) => (u.puzzleSolvedCount || 0) > 0).length,
    chessComSyncedCount: accounts.filter((u) => Boolean(u.studySummary)).length,
    totalPuzzlesSolved: accounts.reduce((sum, u) => sum + (u.puzzleSolvedCount || 0), 0),
    dailySeries,
    recentAccounts: [...accounts]
      .sort((a, b) => toIsoStr(b.createdAt).localeCompare(toIsoStr(a.createdAt)))
      .slice(0, 20)
      .map(toPublicLocalUser),
  };
}
