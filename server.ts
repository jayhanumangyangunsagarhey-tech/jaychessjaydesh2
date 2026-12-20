import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import express from 'express';
import type { Request, Response } from 'express';
import { Resend } from 'resend';
import { isDeepStrictEqual } from 'node:util';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { Chess } from 'chess.js';
import { getAudioStatus, initBackendAudio, synthesizeAudioWav } from './server/audioService.ts';
import {
  getBookJobStatus,
  getCachedBookData,
  getOrFetchBookScan,
  startBookPrepare,
} from './server/bookService.ts';
import {
  askLoveChessAi,
  LoveChessAiError,
  runNatashaManagerCommand,
  streamLoveChessAi,
  warmLoveChessAi,
  type NatashaManagerAction,
  type NatashaManagerTrackInfo,
} from './server/loveChessAiService.ts';
import { moderateChatContent } from './server/chatModeration.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const IS_VERCEL = Boolean(process.env.VERCEL);
const COOLDOWN_MS = 240_000; // 240 seconds server-load cooldown
const CHALLENGE_TTL_MS = 10 * 60_000;
const TOKEN_TTL_MS = 7 * 24 * 3600_000;

const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'love-chess-data')
  : path.resolve(process.cwd(), '.data');

function loadOrCreateAuthSecrets(): { sessionSecret: string; challengeSecret: string } {
  const envSession = (process.env.AUTH_SESSION_SECRET || '').trim();
  const envChallenge = (process.env.AUTH_CHALLENGE_SECRET || '').trim();
  if (envSession && envChallenge) {
    return { sessionSecret: envSession, challengeSecret: envChallenge };
  }
  const secretFile = path.join(DATA_DIR, '.auth_secrets.json');
  try {
    if (fs.existsSync(secretFile)) {
      const raw = JSON.parse(fs.readFileSync(secretFile, 'utf8')) as {
        sessionSecret?: string;
        challengeSecret?: string;
      };
      const sessionSecret = envSession || (typeof raw.sessionSecret === 'string' && raw.sessionSecret.length >= 32 ? raw.sessionSecret : '');
      const challengeSecret = envChallenge || (typeof raw.challengeSecret === 'string' && raw.challengeSecret.length >= 32 ? raw.challengeSecret : '');
      if (sessionSecret && challengeSecret) {
        return { sessionSecret, challengeSecret };
      }
    }
  } catch {
    // Regenerate below if unreadable
  }
  // On serverless hosts (e.g., Vercel) where /tmp is ephemeral per instance,
  // derive stable secrets from FIREBASE_SERVICE_ACCOUNT if explicit env secrets aren't set.
  const svcRaw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (svcRaw.length > 0) {
    const derive = (purpose: string) =>
      crypto.createHmac('sha256', svcRaw).update(`lovechess:${purpose}:v1`).digest('hex');
    return {
      sessionSecret: envSession || derive('session'),
      challengeSecret: envChallenge || derive('challenge'),
    };
  }
  const generated = {
    sessionSecret: envSession || crypto.randomBytes(32).toString('hex'),
    challengeSecret: envChallenge || crypto.randomBytes(32).toString('hex'),
  };
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(secretFile, JSON.stringify(generated), { mode: 0o600 });
  } catch {
    // Non-fatal in read-only runtimes
  }
  return generated;
}

const { sessionSecret: SESSION_SECRET, challengeSecret: CHALLENGE_SECRET } =
  loadOrCreateAuthSecrets();
const OTP_TTL_MS = 10 * 60_000;
const OTP_MAX_ATTEMPTS = 5;

const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'ashimshrestha').trim().toLowerCase();
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const DEFAULT_ADMIN_SCRYPT_HASH =
  '2070bd583ab11332e107ef7eda431147:0239cbc22df1bdd6a76b2385f3471d1e993be7cfd41df9fcf2a1c79a3285426b1625e39993cf195d8f82a22d4c77f5f69a811efc9df3acfc9f9de971c2b45d57';

const VALID_CHESS_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_FORMATS = new Set(['rapid', 'blitz', 'bullet', 'daily']);

interface StoredUser {
  uid: string;
  email?: string;
  emailKey: string;
  emailVerified: boolean;
  usernameKey?: string;
  displayName: string;
  chessComUsername: string;
  lichessUsername?: string;
  lichessTitle?: string;
  lichessUrl?: string;
  lichessRatings?: Record<string, number>;
  lichessTotalGames?: number;
  primaryPlatform?: 'chesscom' | 'lichess';
  preferredFormat: 'rapid' | 'blitz' | 'bullet' | 'daily';
  goal: string;
  passwordHash: string;
  role?: 'user' | 'admin';
  avatarUrl?: string;
  chessComTitle?: string;
  chessComFollowers?: number;
  chessComCountry?: string;
  chessComUrl?: string;
  ratings?: Record<string, number>;
  studySummary?: Record<string, string | number>;
  solvedPuzzleIds?: number[];
  puzzleSolvedCount: number;
  puzzleStreak: number;
  syncedAt: string;
  createdAt: string;
  updatedAt: string;
}

type PublicUserProfile = Omit<StoredUser, 'passwordHash' | 'usernameKey' | 'emailKey'>;

interface EmailOtpRecord {
  emailKey: string;
  purpose: 'verify' | 'reset';
  codeHash: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

interface BroadcastNewsData {
  id: string;
  title: string;
  summary: string;
  active: boolean;
  publishedAt: string;
  category: 'Championships' | 'Tournaments';
  sourceName: string;
  sourceUrl?: string;
}

interface NatashaChatReplyRecord {
  id: string;
  room: 'general' | 'openings' | 'tactics' | 'endgames';
  text: string;
  createdAt: string;
  postedToFirestore: boolean;
}

interface SiteSettingsData {
  storeLinks: {
    android: string;
    microsoft: string;
    macos: string;
  };
  defaultMusicTrackId: string;
  hiddenPuzzleIds: number[];
  broadcastNews: BroadcastNewsData | null;
  natashaChatReplies?: NatashaChatReplyRecord[];
  updatedAt: string;
}

interface NatashaActionLogEntry {
  id: string;
  timestamp: string;
  prompt: string;
  reply: string;
  actions: NatashaManagerAction[];
  executedSummaries: string[];
  undoSnapshot?: {
    defaultMusicTrackId: string;
    hiddenPuzzleIds: number[];
    broadcastNews: BroadcastNewsData | null;
    storeLinks: SiteSettingsData['storeLinks'];
  };
  undone?: boolean;
}

interface AnalyticsData {
  totalVisits: number;
  uniqueVisitorIds: string[];
  daily: Record<string, { visits: number; signups: number }>;
  siteSettings?: SiteSettingsData;
  natashaActionLog?: NatashaActionLogEntry[];
}




// Data is stored in Firestore (server-only access). Local files are used only on your own computer.
let firestore: Firestore | null = null;

function getDb(): Firestore | null {
  if (firestore) return firestore;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    if (IS_VERCEL) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');
    return null;
  }
  const account = JSON.parse(raw);
  const fbApp = getApps()[0] || initializeApp({ credential: cert(account) });
  let databaseId = process.env.FIREBASE_DATABASE_ID?.trim() || '';
  if (!databaseId) {
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
          projectId?: string;
          firestoreDatabaseId?: string;
        };
        if (cfg.projectId === account.project_id && cfg.firestoreDatabaseId) {
          databaseId = cfg.firestoreDatabaseId;
        }
      }
    } catch {
      // ignore config lookup errors
    }
  }
  databaseId = databaseId || '(default)';
  console.log(`[DB] project=${account.project_id} database=${databaseId}`);
  firestore = getFirestore(fbApp, databaseId);
  firestore.settings({ ignoreUndefinedProperties: true });
  return firestore;
}

function getAdminAuth() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const account = JSON.parse(raw);
  const fbApp = getApps()[0] || initializeApp({ credential: cert(account) });
  return getAuth(fbApp);
}

let cachedWebFirebaseApiKey: string | null = null;
function getWebFirebaseApiKey(): string {
  if (cachedWebFirebaseApiKey !== null) return cachedWebFirebaseApiKey;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      cachedWebFirebaseApiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey : '';
      return cachedWebFirebaseApiKey;
    }
  } catch {
    // ignore
  }
  cachedWebFirebaseApiKey = '';
  return '';
}

async function loadList<T>(name: string): Promise<T[]> {
  const db = getDb();
  if (db) return (await db.collection(name).get()).docs.map((d) => d.data() as T);
  const file = path.join(DATA_DIR, `${name}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) : [];
}

async function saveList<T>(name: string, items: T[], idOf: (item: T) => string, prune: boolean) {
  const db = getDb();
  if (!db) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(path.join(DATA_DIR, `${name}.json`), JSON.stringify(items, null, 2));
    return;
  }
  const col = db.collection(name);
  const current = new Map((await col.get()).docs.map((d) => [d.id, d.data()]));
  const writes: Promise<unknown>[] = [];
  for (const item of items) {
    const id = idOf(item);
    const clean = JSON.parse(JSON.stringify(item));
    if (!isDeepStrictEqual(current.get(id), clean)) writes.push(col.doc(id).set(clean));
    current.delete(id);
  }
  if (prune) for (const id of current.keys()) writes.push(col.doc(id).delete());
  await Promise.all(writes);
}

async function loadDoc<T>(
  name: string,
  id: string,
  idOf: (item: T) => string
): Promise<T | null> {
  const db = getDb();
  if (db) {
    const snap = await db.collection(name).doc(id).get();
    return snap.exists ? (snap.data() as T) : null;
  }
  const items = await loadList<T>(name);
  return items.find((item) => idOf(item) === id) ?? null;
}

async function saveDoc<T>(
  name: string,
  id: string,
  item: T,
  idOf: (item: T) => string
): Promise<void> {
  const db = getDb();
  const clean = JSON.parse(JSON.stringify(item)) as Record<string, unknown>;
  if (db) {
    await db.collection(name).doc(id).set(clean);
    return;
  }
  const items = await loadList<T>(name);
  const idx = items.findIndex((existing) => idOf(existing) === id);
  if (idx >= 0) items[idx] = clean as T;
  else items.push(clean as T);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, `${name}.json`), JSON.stringify(items, null, 2));
}

const readUsers = () => loadList<StoredUser>('server_users');
const readUserById = (uid: string) => loadDoc<StoredUser>('server_users', uid, (u) => u.uid);
const writeUsers = (users: StoredUser[]) => saveList('server_users', users, (u) => u.uid, false);

const readEmailOtps = async () =>
  (await loadList<EmailOtpRecord>('server_email_otps')).filter((r) => r.expiresAt > Date.now());
const writeEmailOtps = (records: EmailOtpRecord[]) =>
  saveList(
    'server_email_otps',
    records,
    (r) => crypto.createHash('sha256').update(`${r.purpose}:${r.emailKey}`).digest('hex'),
    true
  );

async function readAnalytics(): Promise<AnalyticsData> {
  const [saved] = await loadList<AnalyticsData>('server_analytics');
  return saved || { totalVisits: 0, uniqueVisitorIds: [], daily: {} };
}
const writeAnalytics = (data: AnalyticsData) =>
  saveList(
    'server_analytics',
    [{ ...data, uniqueVisitorIds: data.uniqueVisitorIds.slice(-5000) }],
    () => 'summary',
    false
  );

function todayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}





function hashEmailOtp(emailKey: string, purpose: 'verify' | 'reset', code: string): string {
  return crypto
    .createHmac('sha256', CHALLENGE_SECRET)
    .update(`${purpose}:${emailKey}:${code}`)
    .digest('hex');
}

const VALID_OTP_PURPOSES = new Set<'verify' | 'reset'>(['verify', 'reset']);

function getResendApiKey(): string {
  return (process.env.RESEND_API_KEY || '').trim();
}

function getEmailFromAddress(): string {
  return (process.env.EMAIL_FROM || '').replace(/[\r\n]/g, '').trim();
}

function isEmailDeliveryConfigured(): boolean {
  return Boolean(getResendApiKey() && getEmailFromAddress());
}

type OtpDeliveryState = {
  status: 'sending' | 'sent' | 'failed';
  reason?: string;
  updatedAt: number;
};

const otpDeliveryStatusMap = new Map<string, OtpDeliveryState>();

function dispatchVerificationEmailAsync(params: {
  toEmail: string;
  purpose: 'verify' | 'reset';
  code: string;
}) {
  const key = `${params.purpose}:${params.toEmail.trim().toLowerCase()}`;
  otpDeliveryStatusMap.set(key, { status: 'sending', updatedAt: Date.now() });
  void sendVerificationEmail(params)
    .then((res) => {
      otpDeliveryStatusMap.set(key, {
        status: res.sent ? 'sent' : 'failed',
        reason: res.reason,
        updatedAt: Date.now(),
      });
    })
    .catch((err) => {
      otpDeliveryStatusMap.set(key, {
        status: 'failed',
        reason: err instanceof Error ? err.message : 'Unable to send verification email.',
        updatedAt: Date.now(),
      });
    });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendVerificationEmail(params: {
  toEmail: string;
  purpose: 'verify' | 'reset';
  code: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const safeTo = typeof params.toEmail === 'string' ? params.toEmail.replace(/[\r\n]/g, '').trim() : '';
  if (!safeTo || !VALID_EMAIL_REGEX.test(safeTo)) {
    return { sent: false, reason: 'Invalid recipient email address.' };
  }

  if (!VALID_OTP_PURPOSES.has(params.purpose)) {
    return { sent: false, reason: 'Invalid verification email purpose.' };
  }

  const safeCode = typeof params.code === 'string' ? params.code.replace(/[^0-9]/g, '').slice(0, 6) : '';
  if (!/^\d{6}$/.test(safeCode)) {
    return { sent: false, reason: 'Invalid 6-digit verification code.' };
  }

  const apiKey = getResendApiKey();
  const fromAddress = getEmailFromAddress();
  if (!apiKey || !fromAddress) {
    console.warn('[Resend] Missing RESEND_API_KEY or EMAIL_FROM environment variable.');
    return {
      sent: false,
      reason: 'Email delivery is not configured yet. Add RESEND_API_KEY and EMAIL_FROM in environment variables.',
    };
  }

  const isReset = params.purpose === 'reset';
  const subject = isReset
    ? `Your Love Chess password reset code: ${safeCode}`
    : `Your Love Chess verification code: ${safeCode}`;
  const heading = isReset ? 'Password reset code' : 'Confirm your email address';
  const description = isReset
    ? 'Use the code below to reset your password on Love Chess.'
    : 'Use the code below to confirm your email address on Love Chess.';

  const textBody = [
    'Hello,',
    '',
    description,
    '',
    `Code: ${safeCode}`,
    '',
    'This code expires in 10 minutes.',
    'If you did not request this email, you can ignore it.',
    '',
    'Love Chess',
  ].join('\n');

  const safeHeading = escapeHtml(heading);
  const safeDescription = escapeHtml(description);
  const safeCodeHtml = escapeHtml(safeCode);

  const htmlBody = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;color:#1e293b;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 16px;font-size:16px;font-weight:700;color:#0f172a;">Love Chess</p>
          <h1 style="margin:0 0 12px;font-size:18px;font-weight:600;color:#0f172a;">${safeHeading}</h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">Hello,</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#334155;">${safeDescription}</p>
          <p style="margin:0 0 20px;padding:12px 16px;background:#f1f5f9;border-radius:6px;font-size:24px;font-weight:700;letter-spacing:4px;color:#0f172a;text-align:center;">${safeCodeHtml}</p>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#475569;">This code expires in 10 minutes.</p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#64748b;">If you did not request this email, you can ignore it.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const replyTo = (process.env.EMAIL_REPLY_TO || '').replace(/[\r\n]/g, '').trim();

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: [safeTo],
      ...(replyTo && VALID_EMAIL_REGEX.test(replyTo) ? { replyTo } : {}),
      subject,
      text: textBody,
      html: htmlBody,
    });
    if (error) {
      console.error('[Resend] API returned error:', error);
      return {
        sent: false,
        reason: error.message || 'Email delivery provider rejected the message.',
      };
    }
    if (data?.id) {
      console.info(`[Resend] Dispatched ${params.purpose} email (${data.id}).`);
    }
    return { sent: true };
  } catch (err) {
    console.error('[Resend] Request failed:', err instanceof Error ? err.message : String(err));
    return {
      sent: false,
      reason: err instanceof Error ? err.message : 'Unable to reach Resend email delivery service.',
    };
  }
}

function getAdminPublicProfile(): PublicUserProfile {
  const nowIso = new Date().toISOString();
  return {
    uid: `admin-${ADMIN_USERNAME}`,
    email: ADMIN_EMAIL || undefined,
    emailVerified: true,
    displayName: 'Ashim Shrestha',
    chessComUsername: ADMIN_USERNAME,
    preferredFormat: 'rapid',
    goal: 'Platform Administration',
    role: 'admin',
    puzzleSolvedCount: 0,
    puzzleStreak: 0,
    solvedPuzzleIds: [],
    syncedAt: nowIso,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: nowIso,
  };
}

function verifyAdminPassword(password: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE;
  if (envPass && envPass.trim().length > 0) {
    return safeEqualStrings(password, envPass);
  }
  return verifyPassword(password, DEFAULT_ADMIN_SCRYPT_HASH);
}

function toPublicUser(u: StoredUser): PublicUserProfile {
  const { passwordHash: _ph, usernameKey: _uk, emailKey: _ek, ...rest } = u;
  return {
    ...rest,
    emailVerified: Boolean(u.emailVerified),
    role: u.role || 'user',
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf-8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf-8');
}

function signHmac(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

function safeEqualStrings(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf-8');
  const bb = Buffer.from(b, 'utf-8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

type AuthTokenScope = 'session' | 'verify';

function issueSessionToken(
  user: {
    uid: string;
    chessComUsername: string;
    role?: 'user' | 'admin';
  },
  scope: AuthTokenScope = 'session'
): string {
  const payload = base64UrlEncode(
    JSON.stringify({
      uid: user.uid,
      chessComUsername: user.chessComUsername,
      role: user.role || 'user',
      scope,
      exp: Date.now() + TOKEN_TTL_MS,
    })
  );
  const sig = signHmac(payload, SESSION_SECRET);
  return `${payload}.${sig}`;
}

function verifySessionToken(
  token: string
): { uid: string; chessComUsername: string; role: 'user' | 'admin'; scope: AuthTokenScope } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = signHmac(payload, SESSION_SECRET);
  if (!safeEqualStrings(sig, expected)) return null;
  try {
    const data = JSON.parse(base64UrlDecode(payload)) as {
      uid?: string;
      chessComUsername?: string;
      role?: 'user' | 'admin';
      scope?: AuthTokenScope;
      exp?: number;
    };
    if (!data.uid || !data.exp || data.exp < Date.now()) return null;
    return {
      uid: data.uid,
      chessComUsername: data.chessComUsername || '',
      role: data.role === 'admin' ? 'admin' : 'user',
      scope: data.scope === 'verify' ? 'verify' : 'session',
    };
  } catch {
    return null;
  }
}

interface ChallengePayload {
  id: string;
  iat: number;
  ip: string;
}

const usedChallengeIds = new Map<string, number>();

function issueBotChallenge(ip: string) {
  const now = Date.now();
  for (const [cid, exp] of usedChallengeIds.entries()) {
    if (exp < now) usedChallengeIds.delete(cid);
  }
  const payload: ChallengePayload = {
    id: crypto.randomBytes(16).toString('hex'),
    iat: now,
    ip,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = signHmac(encoded, CHALLENGE_SECRET);
  return {
    challengeToken: `${encoded}.${sig}`,
    issuedAt: now,
    minDelayMs: 650,
    turnstileSiteKey: process.env.VITE_TURNSTILE_SITE_KEY || '',
  };
}

function verifyBotChallenge(
  token: string,
  ip: string
): { ok: true } | { ok: false; reason: string } {
  if (!token || typeof token !== 'string') {
    return { ok: false, reason: 'Please complete the human verification check.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, reason: 'Invalid verification token.' };
  }
  const [encoded, sig] = parts;
  const expected = signHmac(encoded, CHALLENGE_SECRET);
  if (!safeEqualStrings(sig, expected)) {
    return { ok: false, reason: 'Verification signature mismatch.' };
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as ChallengePayload;
    const now = Date.now();
    if (!parsed.id || !parsed.iat || now - parsed.iat > CHALLENGE_TTL_MS) {
      return { ok: false, reason: 'Verification expired. Please refresh the check.' };
    }
    if (parsed.ip !== ip) {
      return { ok: false, reason: 'Verification mismatch. Please refresh the check.' };
    }
    if (now - parsed.iat < 600) {
      return { ok: false, reason: 'Submission was too fast. Please verify you are human.' };
    }
    if (usedChallengeIds.has(parsed.id)) {
      return { ok: false, reason: 'Verification already used. Please check the box again.' };
    }
    usedChallengeIds.set(parsed.id, now + CHALLENGE_TTL_MS);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Malformed verification token.' };
  }
}

async function verifyTurnstileIfConfigured(
  cfToken: string | undefined,
  remoteIp: string
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !secret.trim()) return true;
  if (!cfToken || typeof cfToken !== 'string') return false;

  try {
    const body = new URLSearchParams();
    body.set('secret', secret.trim());
    body.set('response', cfToken);
    body.set('remoteip', remoteIp);
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!resp.ok) return false;
    const result = (await resp.json()) as { success?: boolean };
    return Boolean(result.success);
  } catch {
    return false;
  }
}

interface RateBucket {
  timestamps: number[];
  cooldownUntil: number;
}

const rateBuckets = new Map<string, RateBucket>();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getBucketKeys(req: Request, playerKey?: string): string[] {
  const ip = getClientIp(req);
  const keys = [`ip:${ip}`];
  const cleanPlayer = (playerKey || '').trim().toLowerCase();
  if (cleanPlayer) keys.push(`player:${cleanPlayer}`);
  return keys;
}

function checkCooldown(keys: string[]): { active: boolean; remainingSec: number; retryUntil: number } {
  const now = Date.now();
  let maxUntil = 0;
  for (const key of keys) {
    const b = rateBuckets.get(key);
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

function recordLoadAndCheck(
  keys: string[],
  maxRequestsInWindow: number,
  windowMs: number
): { limited: boolean; remainingSec: number; retryUntil: number } {
  const existing = checkCooldown(keys);
  if (existing.active) {
    return { limited: true, remainingSec: existing.remainingSec, retryUntil: existing.retryUntil };
  }

  const now = Date.now();
  let tripped = false;

  for (const key of keys) {
    const b = rateBuckets.get(key) ?? { timestamps: [], cooldownUntil: 0 };
    b.timestamps = b.timestamps.filter((t) => now - t <= windowMs);
    b.timestamps.push(now);
    if (b.timestamps.length > maxRequestsInWindow) {
      b.cooldownUntil = now + COOLDOWN_MS;
      b.timestamps = [];
      tripped = true;
    }
    rateBuckets.set(key, b);
  }

  if (tripped) {
    const retryUntil = now + COOLDOWN_MS;
    return { limited: true, remainingSec: 240, retryUntil };
  }

  return { limited: false, remainingSec: 0, retryUntil: 0 };
}

function imposeCooldown(keys: string[]): { remainingSec: number; retryUntil: number } {
  const now = Date.now();
  const retryUntil = now + COOLDOWN_MS;
  for (const key of keys) {
    rateBuckets.set(key, { timestamps: [], cooldownUntil: retryUntil });
  }
  return { remainingSec: 240, retryUntil };
}

function clampStr(val: unknown, max: number): string {
  return typeof val === 'string' ? val.trim().slice(0, max) : '';
}

function clampInt(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || Number.isNaN(val)) return undefined;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeRatings(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const allowed = ['rapid', 'blitz', 'bullet', 'daily', 'bestRapid', 'bestBlitz', 'bestBullet'];
  const out: Record<string, number> = {};
  for (const k of allowed) {
    const v = clampInt((raw as Record<string, unknown>)[k], 0, 4000);
    if (v !== undefined) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeStudySummary(raw: unknown): Record<string, string | number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: Record<string, string | number> = {
    gamesStudied: clampInt(r.gamesStudied, 0, 100) ?? 0,
    winRate: clampInt(r.winRate, 0, 100) ?? 0,
    whiteWinRate: clampInt(r.whiteWinRate, 0, 100) ?? 0,
    blackWinRate: clampInt(r.blackWinRate, 0, 100) ?? 0,
    topWhiteOpening: clampStr(r.topWhiteOpening, 120),
    topBlackOpening: clampStr(r.topBlackOpening, 120),
    mostMistakePhase: clampStr(r.mostMistakePhase, 32),
    coachTip: clampStr(r.coachTip, 360),
  };
  return out;
}

function sendCooldownResponse(res: Response, remainingSec: number, retryUntil: number) {
  return res.status(429).json({
    error: `Too much server load detected. Please wait ${remainingSec}s before trying again.`,
    cooldownSecondsRemaining: remainingSec,
    retryUntil,
  });
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

interface AuthenticatedActor {
  uid: string;
  displayName: string;
  avatarUrl: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  source: 'session' | 'firebase';
}

async function resolveAuthenticatedUser(req: Request): Promise<AuthenticatedActor | null> {
  const token = getBearerToken(req);
  if (!token) return null;

  // 1. Try Love Chess email/password or Admin HMAC session token
  const session = verifySessionToken(token);
  if (session && session.scope === 'session') {
    if (session.uid === 'admin-ashimshrestha' || session.role === 'admin') {
      return {
        uid: session.uid,
        displayName: 'Ashim Shrestha',
        avatarUrl: '',
        role: 'admin',
        emailVerified: true,
        source: 'session',
      };
    }
    const u = await readUserById(session.uid);
    if (!u) return null;
    return {
      uid: u.uid,
      displayName: (u.displayName || u.chessComUsername || u.email?.split('@')[0] || 'Player').slice(0, 60),
      avatarUrl: typeof u.avatarUrl === 'string' ? u.avatarUrl.slice(0, 400) : '',
      role: u.role === 'admin' ? 'admin' : 'user',
      emailVerified: Boolean(u.emailVerified),
      source: 'session',
    };
  }

  // 2. Try Firebase ID token (for Continue with Google accounts)
  if (token.split('.').length === 3) {
    try {
      const adminAuth = getAdminAuth();
      if (adminAuth) {
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          const fallbackName =
            (typeof decoded.name === 'string' && decoded.name) ||
            (typeof decoded.email === 'string' ? decoded.email.split('@')[0] : '') ||
            'Player';
          return {
            uid: decoded.uid,
            displayName: fallbackName.slice(0, 60),
            avatarUrl: typeof decoded.picture === 'string' ? decoded.picture.slice(0, 400) : '',
            role: 'user',
            emailVerified: Boolean(decoded.email_verified),
            source: 'firebase',
          };
        } catch (verifyErr) {
          console.error('[AUTH] adminAuth.verifyIdToken failed:', verifyErr);
        }
      }

      // Fallback: verify directly with Google Identity Toolkit using the project's public Web API key
      const apiKey = getWebFirebaseApiKey();
      if (apiKey) {
        const resp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: token }),
          }
        );
        if (resp.ok) {
          const body = (await resp.json()) as {
            users?: Array<{
              localId?: string;
              displayName?: string;
              email?: string;
              photoUrl?: string;
              emailVerified?: boolean;
            }>;
          };
          const fbUser = body.users?.[0];
          if (fbUser?.localId) {
            const fallbackName =
              fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : '') || 'Player';
            return {
              uid: fbUser.localId,
              displayName: fallbackName.slice(0, 60),
              avatarUrl: typeof fbUser.photoUrl === 'string' ? fbUser.photoUrl.slice(0, 400) : '',
              role: 'user',
              emailVerified: Boolean(fbUser.emailVerified),
              source: 'firebase',
            };
          }
        } else {
          console.error('[AUTH] accounts:lookup rejected token with HTTP', resp.status);
        }
      }
    } catch (err) {
      console.error('[AUTH] Firebase token resolution failed:', err);
      return null;
    }
  }

  return null;
}

const app = express();

const handle =
  (fn: (req: Request, res: Response) => unknown) => async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error('[API] Request failed:', err);
      if (!res.headersSent) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'FIREBASE_SERVICE_ACCOUNT is not set.') {
          res.status(503).json({
            error:
              'Backend database is not configured yet. Add FIREBASE_SERVICE_ACCOUNT in Vercel Environment Variables and redeploy.',
          });
          return;
        }
        res.status(500).json({ error: 'Server error. Please try again.' });
      }
    }
  };
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

  // Issue human verification challenge & report any active 240s cooldown
  app.get('/api/auth/challenge', handle(async (req, res) => {
    const ip = getClientIp(req);
    const playerHint = clampStr(req.query.player, 64);
    const keys = getBucketKeys(req, playerHint);
    const cd = checkCooldown(keys);
    const challenge = issueBotChallenge(ip);
    res.json({
      ...challenge,
      cooldownSecondsRemaining: cd.remainingSec,
      retryUntil: cd.retryUntil,
    });
  }));

  // Heavy profile sync / server load guard endpoint
  app.post('/api/load-guard', handle(async (req, res) => {
    const playerKey = clampStr(req.body?.playerKey, 64);
    const keys = getBucketKeys(req, playerKey);
    const load = recordLoadAndCheck(keys, 8, 60_000);
    if (load.limited) {
      return sendCooldownResponse(res, load.remainingSec, load.retryUntil);
    }
    return res.json({ ok: true, cooldownSecondsRemaining: 0 });
  }));

  // Record a site visit for real Admin Panel analytics
  app.post('/api/analytics/visit', handle(async (req, res) => {
    const visitorId = clampStr(req.body?.visitorId, 80);
    const analytics = await readAnalytics();
    analytics.totalVisits += 1;
    const key = todayKey();
    if (!analytics.daily[key]) {
      analytics.daily[key] = { visits: 0, signups: 0 };
    }
    analytics.daily[key].visits += 1;

    if (visitorId && !analytics.uniqueVisitorIds.includes(visitorId)) {
      analytics.uniqueVisitorIds.push(visitorId);
      if (analytics.uniqueVisitorIds.length > 50000) {
        analytics.uniqueVisitorIds = analytics.uniqueVisitorIds.slice(-50000);
      }
    }
    await writeAnalytics(analytics);
    return res.json({ ok: true });
  }));

  // Sign Up with Email Address + LOVE CHESS password (Chess.com ID is optional & profile-check only)
  app.post('/api/auth/signup', handle(async (req, res) => {
    const rawEmail = clampStr(req.body?.email, 160).toLowerCase();
    const rawChessId = clampStr(req.body?.chessComUsername, 64);
    const keys = getBucketKeys(req, rawEmail || rawChessId);

    const loadCheck = recordLoadAndCheck(keys, 5, 60_000);
    if (loadCheck.limited) {
      return sendCooldownResponse(res, loadCheck.remainingSec, loadCheck.retryUntil);
    }

    // Honeypot check: bots fill hidden fields
    const honeypot = clampStr(req.body?.website, 120);
    if (honeypot.length > 0) {
      const cd = imposeCooldown(keys);
      return sendCooldownResponse(res, cd.remainingSec, cd.retryUntil);
    }

    if (!rawEmail || !VALID_EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({
        error: 'Enter a valid email address to create your account.',
      });
    }

    if (rawChessId && !VALID_CHESS_ID_REGEX.test(rawChessId)) {
      return res.status(400).json({
        error: 'Optional Chess.com ID may only contain letters, numbers, underscores, or hyphens.',
      });
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        error: 'Password must be between 8 and 128 characters (never reuse your Chess.com password).',
      });
    }

    const emailLocalPart = rawEmail.split('@')[0]?.replace(/[^a-zA-Z0-9 _.-]/g, '').trim() || 'Player';
    const displayName = clampStr(req.body?.displayName, 80) || rawChessId || emailLocalPart;
    const preferredFormatRaw = clampStr(req.body?.preferredFormat, 16);
    const preferredFormat = VALID_FORMATS.has(preferredFormatRaw)
      ? (preferredFormatRaw as 'rapid' | 'blitz' | 'bullet' | 'daily')
      : 'rapid';
    const goal = clampStr(req.body?.goal, 160) || 'Improve tactical calculation';

    const users = await readUsers();
    if (
      (ADMIN_EMAIL && rawEmail === ADMIN_EMAIL) ||
      users.some((u) => (u.emailKey || '').toLowerCase() === rawEmail)
    ) {
      return res.status(409).json({
        error: 'An account with this email address already exists. Please use Log In or Forgot Password.',
      });
    }

    const rawSolvedIds = Array.isArray(req.body?.solvedPuzzleIds)
      ? req.body.solvedPuzzleIds
          .filter((n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0)
          .slice(-2000)
      : [];

    const nowIso = new Date().toISOString();
    const newUser: StoredUser = {
      uid: crypto.randomUUID(),
      email: rawEmail,
      emailKey: rawEmail,
      emailVerified: false,
      displayName,
      chessComUsername: rawChessId,
      lichessUsername: clampStr(req.body?.lichessUsername, 64) || undefined,
      primaryPlatform: req.body?.primaryPlatform === 'lichess' ? 'lichess' : 'chesscom',
      preferredFormat,
      goal,
      role: 'user',
      passwordHash: hashPassword(password),
      avatarUrl: clampStr(req.body?.avatarUrl, 500) || undefined,
      chessComTitle: clampStr(req.body?.chessComTitle, 16) || undefined,
      chessComFollowers: clampInt(req.body?.chessComFollowers, 0, 100_000_000),
      chessComCountry: clampStr(req.body?.chessComCountry, 120) || undefined,
      chessComUrl: clampStr(req.body?.chessComUrl, 300) || undefined,
      ratings: sanitizeRatings(req.body?.ratings),
      studySummary: sanitizeStudySummary(req.body?.studySummary),
      solvedPuzzleIds: rawSolvedIds,
      puzzleSolvedCount: clampInt(req.body?.puzzleSolvedCount, 0, 1_000_000) ?? 0,
      puzzleStreak: clampInt(req.body?.puzzleStreak, 0, 100_000) ?? 0,
      syncedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (!isEmailDeliveryConfigured()) {
      return res.status(503).json({
        error: 'Email verification is not configured on the server yet. Add RESEND_API_KEY and EMAIL_FROM in environment variables.',
      });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const previousOtps = await readEmailOtps();
    const otps = previousOtps.filter(
      (r) => !(r.emailKey === rawEmail && r.purpose === 'verify')
    );
    otps.push({
      emailKey: rawEmail,
      purpose: 'verify',
      codeHash: hashEmailOtp(rawEmail, 'verify', code),
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      createdAt: Date.now(),
    });
    await writeEmailOtps(otps);

    const latestUsers = await readUsers();
    if (latestUsers.some((u) => (u.emailKey || '').toLowerCase() === rawEmail)) {
      return res.status(409).json({
        error: 'An account with this email address already exists. Please use Log In or Forgot Password.',
      });
    }
    latestUsers.push(newUser);
    await writeUsers(latestUsers);

    // Fire verification email asynchronously so signup returns immediately while OTP arrives
    dispatchVerificationEmailAsync({
      toEmail: rawEmail,
      purpose: 'verify',
      code,
    });

    // Track daily signup metric without blocking signup response
    void readAnalytics()
      .then((analytics) => {
        const tKey = todayKey();
        if (!analytics.daily[tKey]) analytics.daily[tKey] = { visits: 0, signups: 0 };
        analytics.daily[tKey].signups += 1;
        return writeAnalytics(analytics);
      })
      .catch(() => {});

    const verificationToken = issueSessionToken(newUser, 'verify');
    return res.status(201).json({
      requiresEmailVerification: true,
      verificationToken,
      user: toPublicUser(newUser),
      verificationEmailSent: true,
      emailDelivery: 'sending',
      message: `Account ready! We are sending a 6-digit code to ${rawEmail} — Coach Mark can analyze your games while it arrives.`,
    });
  }));

  // Log In strictly with Email Address + LOVE CHESS password (never via Chess.com ID), or Admin credentials
  app.post('/api/auth/login', handle(async (req, res) => {
    const identifier = clampStr(req.body?.identifier, 160);
    const keys = getBucketKeys(req, identifier);

    const loadCheck = recordLoadAndCheck(keys, 5, 60_000);
    if (loadCheck.limited) {
      return sendCooldownResponse(res, loadCheck.remainingSec, loadCheck.retryUntil);
    }

    const honeypot = clampStr(req.body?.website, 120);
    if (honeypot.length > 0) {
      const cd = imposeCooldown(keys);
      return sendCooldownResponse(res, cd.remainingSec, cd.retryUntil);
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Enter both your email address and password.' });
    }

    const idLower = identifier.toLowerCase();

    // Check reserved Admin credentials first (verified via scrypt hash / env override)
    if (
      (idLower === ADMIN_USERNAME || (ADMIN_EMAIL && idLower === ADMIN_EMAIL)) &&
      verifyAdminPassword(password)
    ) {
      const adminProfile = getAdminPublicProfile();
      const token = issueSessionToken({
        uid: adminProfile.uid,
        chessComUsername: adminProfile.chessComUsername,
        role: 'admin',
      });
      return res.json({
        token,
        user: adminProfile,
      });
    }

    // Block logging in using a Chess.com ID or Display Name
    if (!VALID_EMAIL_REGEX.test(idLower)) {
      return res.status(401).json({
        error: 'Sign in with your registered email address. Chess.com IDs are for checking profiles only.',
      });
    }

    const users = await readUsers();
    const found = users.find((u) => (u.emailKey || '').toLowerCase() === idLower);

    if (!found || !verifyPassword(password, found.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email address or password.' });
    }

    if (!found.emailVerified) {
      if (!isEmailDeliveryConfigured()) {
        return res.status(503).json({
          error: 'Email verification is required before signing in. Add RESEND_API_KEY and EMAIL_FROM in environment variables.',
        });
      }

      const emailKey = (found.emailKey || found.email || '').toLowerCase();
      const targetEmail = found.email || emailKey;
      const code = String(crypto.randomInt(100000, 1000000));
      const previousOtps = await readEmailOtps();
      const otps = previousOtps.filter(
        (r) => !(r.emailKey === emailKey && r.purpose === 'verify')
      );
      otps.push({
        emailKey,
        purpose: 'verify',
        codeHash: hashEmailOtp(emailKey, 'verify', code),
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
        createdAt: Date.now(),
      });
      await writeEmailOtps(otps);

      dispatchVerificationEmailAsync({
        toEmail: targetEmail,
        purpose: 'verify',
        code,
      });

      return res.json({
        requiresEmailVerification: true,
        verificationToken: issueSessionToken(found, 'verify'),
        user: toPublicUser(found),
        emailDelivery: 'sending',
        message: `Please verify your email address before logging in. Sending a 6-digit code to ${targetEmail}.`,
      });
    }

    const token = issueSessionToken(found, 'session');
    return res.json({
      token,
      user: toPublicUser(found),
    });
  }));

  // Send 6-digit email verification code for authenticated user
  app.post('/api/auth/send-verification', handle(async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    if (verified.role === 'admin') {
      return res.json({ ok: true, message: 'Administrator account is already verified.' });
    }

    const users = await readUsers();
    const user = users.find((u) => u.uid === verified.uid);
    if (!user || !user.emailKey) {
      return res.status(404).json({ error: 'Registered email address not found.' });
    }
    if (user.emailVerified) {
      return res.json({ ok: true, message: 'Your email address is already verified.' });
    }

    const keys = getBucketKeys(req, user.emailKey);
    const loadCheck = recordLoadAndCheck(keys, 4, 60_000);
    if (loadCheck.limited) {
      return sendCooldownResponse(res, loadCheck.remainingSec, loadCheck.retryUntil);
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const otps = (await readEmailOtps()).filter(
      (r) => !(r.emailKey === user.emailKey && r.purpose === 'verify')
    );
    otps.push({
      emailKey: user.emailKey,
      purpose: 'verify',
      codeHash: hashEmailOtp(user.emailKey, 'verify', code),
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      createdAt: Date.now(),
    });
    await writeEmailOtps(otps);

    if (!isEmailDeliveryConfigured()) {
      return res.status(503).json({
        error: 'Email verification is not configured yet. Add RESEND_API_KEY and EMAIL_FROM in environment variables.',
      });
    }

    const targetEmail = user.email || user.emailKey;
    const sent = await sendVerificationEmail({
      toEmail: targetEmail,
      purpose: 'verify',
      code,
    });
    otpDeliveryStatusMap.set(`verify:${user.emailKey}`, {
      status: sent.sent ? 'sent' : 'failed',
      reason: sent.reason,
      updatedAt: Date.now(),
    });
    if (!sent.sent) {
      return res.status(502).json({
        error: sent.reason || 'Unable to send verification email.',
      });
    }

    return res.json({
      ok: true,
      emailDelivery: 'sent',
      message: `Sent a fresh 6-digit verification code to ${targetEmail}.`,
    });
  }));

  app.get('/api/auth/verification-status', handle(async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    const users = await readUsers();
    const user = users.find((u) => u.uid === verified.uid);
    if (!user || !user.emailKey) {
      return res.json({ status: 'unknown' });
    }
    if (user.emailVerified) {
      return res.json({ status: 'sent' });
    }
    const entry = otpDeliveryStatusMap.get(`verify:${user.emailKey}`);
    return res.json(entry || { status: 'sending', updatedAt: Date.now() });
  }));

  // Confirm 6-digit email verification code for authenticated user
  app.post('/api/auth/verify-email', handle(async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }

    const code = clampStr(req.body?.code, 12).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
    }

    const users = await readUsers();
    const idx = users.findIndex((u) => u.uid === verified.uid);
    if (idx < 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const user = users[idx];
    const emailKey = (user.emailKey || '').toLowerCase();

    const verifyKeys = getBucketKeys(req, verified.uid);
    const verifyLoad = recordLoadAndCheck(verifyKeys, 6, 60_000);
    if (verifyLoad.limited) {
      return sendCooldownResponse(res, verifyLoad.remainingSec, verifyLoad.retryUntil);
    }

    const otps = await readEmailOtps();
    const recIdx = otps.findIndex((r) => r.emailKey === emailKey && r.purpose === 'verify');
    if (recIdx < 0) {
      return res.status(400).json({ error: 'Verification code expired or not requested. Request a new code.' });
    }

    const rec = otps[recIdx];
    const expectedHash = hashEmailOtp(emailKey, 'verify', code);
    if (!safeEqualStrings(rec.codeHash, expectedHash)) {
      rec.attempts += 1;
      if (rec.attempts >= OTP_MAX_ATTEMPTS) {
        otps.splice(recIdx, 1);
      }
      await writeEmailOtps(otps);
      return res.status(400).json({ error: 'Incorrect verification code. Please check your inbox and try again.' });
    }

    otps.splice(recIdx, 1);
    await writeEmailOtps(otps);

    const updated: StoredUser = {
      ...user,
      emailVerified: true,
      updatedAt: new Date().toISOString(),
    };
    users[idx] = updated;
    await writeUsers(users);
    const sessionToken = issueSessionToken(updated, 'session');
    return res.json({
      token: sessionToken,
      user: toPublicUser(updated),
    });
  }));

  // Forgot Password Step 1: Request 6-digit email verification code
  app.post('/api/auth/forgot-password', handle(async (req, res) => {
    const rawEmail = clampStr(req.body?.email, 160).toLowerCase();
    const keys = getBucketKeys(req, rawEmail);

    const loadCheck = recordLoadAndCheck(keys, 4, 60_000);
    if (loadCheck.limited) {
      return sendCooldownResponse(res, loadCheck.remainingSec, loadCheck.retryUntil);
    }

    const honeypot = clampStr(req.body?.website, 120);
    if (honeypot.length > 0) {
      const cd = imposeCooldown(keys);
      return sendCooldownResponse(res, cd.remainingSec, cd.retryUntil);
    }

    if (!rawEmail || !VALID_EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: 'Enter a valid registered email address.' });
    }

    if (!isEmailDeliveryConfigured()) {
      return res.status(503).json({
        error: 'Password recovery email is not configured on the server yet. Add RESEND_API_KEY and EMAIL_FROM in environment variables.',
      });
    }

    const users = await readUsers();
    const found = users.find((u) => (u.emailKey || '').toLowerCase() === rawEmail);
    if (found) {
      const code = String(crypto.randomInt(100000, 1000000));
      const otps = (await readEmailOtps()).filter(
        (r) => !(r.emailKey === rawEmail && r.purpose === 'reset')
      );
      otps.push({
        emailKey: rawEmail,
        purpose: 'reset',
        codeHash: hashEmailOtp(rawEmail, 'reset', code),
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
        createdAt: Date.now(),
      });
      await writeEmailOtps(otps);

      const sent = await sendVerificationEmail({
        toEmail: found.email || found.emailKey,
        purpose: 'reset',
        code,
      });
      if (!sent.sent) {
        return res.status(503).json({
          error: sent.reason || 'Unable to send password recovery email.',
        });
      }
    }

    // Generic response prevents account email enumeration
    return res.json({
      ok: true,
      message:
        'If an account exists for that email address, a 6-digit verification code has been sent.',
    });
  }));

  // Forgot Password Step 2: Verify 6-digit email code and set new password
  app.post('/api/auth/reset-password', handle(async (req, res) => {
    const rawEmail = clampStr(req.body?.email, 160).toLowerCase();
    const code = clampStr(req.body?.code, 12).replace(/\s+/g, '');
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const keys = getBucketKeys(req, rawEmail);

    const loadCheck = recordLoadAndCheck(keys, 5, 60_000);
    if (loadCheck.limited) {
      return sendCooldownResponse(res, loadCheck.remainingSec, loadCheck.retryUntil);
    }

    if (!rawEmail || !VALID_EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    }

    const otps = await readEmailOtps();
    const recIdx = otps.findIndex((r) => r.emailKey === rawEmail && r.purpose === 'reset');
    if (recIdx < 0) {
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }

    const rec = otps[recIdx];
    const expectedHash = hashEmailOtp(rawEmail, 'reset', code);
    if (!safeEqualStrings(rec.codeHash, expectedHash)) {
      rec.attempts += 1;
      if (rec.attempts >= OTP_MAX_ATTEMPTS) {
        otps.splice(recIdx, 1);
      }
      await writeEmailOtps(otps);
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }

    const users = await readUsers();
    const userIdx = users.findIndex((u) => (u.emailKey || '').toLowerCase() === rawEmail);
    if (userIdx < 0) {
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }

    // Consume single-use token and save new password
    otps.splice(recIdx, 1);
    await writeEmailOtps(otps);

    const updated: StoredUser = {
      ...users[userIdx],
      passwordHash: hashPassword(newPassword),
      emailVerified: true,
      updatedAt: new Date().toISOString(),
    };
    users[userIdx] = updated;
    await writeUsers(users);

    return res.json({
      ok: true,
      message: 'Your password has been reset. You can now log in with your email address.',
    });
  }));

  // Get current authenticated user
  app.get('/api/auth/me', handle(async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Missing authorization token.' });
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }
    if (verified.scope !== 'session') {
      return res.status(403).json({ error: 'Please complete email verification first.' });
    }
    if (verified.role === 'admin') {
      return res.json({ user: getAdminPublicProfile() });
    }
    const users = await readUsers();
    const user = users.find((u) => u.uid === verified.uid);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (!user.emailVerified) {
      return res.status(403).json({ error: 'Please verify your email address before accessing your account.' });
    }
    return res.json({ user: toPublicUser(user) });
  }));

  // Protected Admin Analytics Endpoint (Admin role only)
  app.get('/api/admin/stats', handle(async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Admin sign-in required.' });
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    if (verified.scope !== 'session' || verified.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: Administrator access required.' });
    }

    const analytics = await readAnalytics();
    const users = await readUsers();
    const tKey = todayKey();
    const todayBucket = analytics.daily[tKey] || { visits: 0, signups: 0 };

    // Build last 7 days series chronologically
    const dailySeries: Array<{
      date: string;
      dayLabel: string;
      visits: number;
      signups: number;
    }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(Date.now() - offset * 86_400_000);
      const k = todayKey(d);
      const bucket = analytics.daily[k] || { visits: 0, signups: 0 };
      const accountSignupsOnDay = users.filter(
        (u) => u.createdAt && u.createdAt.slice(0, 10) === k
      ).length;
      dailySeries.push({
        date: k,
        dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
        visits: bucket.visits,
        signups: Math.max(bucket.signups, accountSignupsOnDay),
      });
    }

    const totalPuzzlesSolved = users.reduce((sum, u) => sum + (u.puzzleSolvedCount || 0), 0);
    const activeSolversCount = users.filter((u) => (u.puzzleSolvedCount || 0) > 0).length;
    const chessComSyncedCount = users.filter((u) => Boolean(u.studySummary)).length;

    const recentAccounts = [...users]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 20)
      .map(toPublicUser);

    return res.json({
      totalVisitors: analytics.totalVisits,
      uniqueVisitors: analytics.uniqueVisitorIds.length,
      todayVisitors: todayBucket.visits,
      todaySignups: dailySeries[dailySeries.length - 1]?.signups ?? 0,
      totalSignedUpAccounts: users.length,
      activeSolversCount,
      chessComSyncedCount,
      totalPuzzlesSolved,
      dailySeries,
      recentAccounts,
    });
  }));

  const DEFAULT_SITE_SETTINGS: SiteSettingsData = {
    storeLinks: {
      android: '',
      microsoft: '',
      macos: '',
    },
    defaultMusicTrackId: 'yt-lofi-girl-chesscom-synthwave',
    hiddenPuzzleIds: [],
    broadcastNews: null,
    natashaChatReplies: [],
    updatedAt: '',
  };

  const CURATED_MUSIC_CATALOG: NatashaManagerTrackInfo[] = [
    { id: 'yt-lofi-girl-chesscom-synthwave', title: 'Lofi Girl x Chess.com - Synthwave beats to play chess to', author: 'Lofi Girl', category: 'youtube' },
    { id: 'live-lofi-chillhop', title: 'Live Lo-Fi Beats · 24/7 Chillhop Radio', author: 'Live Lo-Fi', category: 'lofi' },
    { id: 'yt-lofi-girl-live', title: 'Lofi Hip Hop Radio · Beats to Relax/Study to', author: 'Lofi Girl', category: 'youtube' },
    { id: 'yt-synthwave-live', title: 'Synthwave Radio · Beats to Chill/Game to', author: 'Lofi Girl', category: 'youtube' },
    { id: 'live-lofi-study', title: 'Lo-Fi Study Radio · 24/7 Live Stream', author: 'StreamAfrica Lo-Fi', category: 'lofi' },
    { id: 'live-ilove-chillhop', title: 'I Love Chillhop · 24/7 Live Beats', author: 'Chillhop Live Radio', category: 'lofi' },
    { id: 'live-reyfm-lofi', title: 'ReyFM Lo-Fi · 320kbps Live Radio', author: 'ReyFM', category: 'lofi' },
    { id: '3R2oJ', title: 'LofiSet Chill Jazz & Study Beats', author: 'Lofi Army', category: 'lofi' },
    { id: 'Q71Vw', title: 'Lofi Hip Hop Mix · Study & Chess Beats', author: 'iconoschill', category: 'lofi' },
    { id: 'pk41X', title: 'Fantaisie Impromptu, Op. 66', author: 'Frédéric Chopin', category: 'classical' },
    { id: 'Y9gRy', title: 'Nocturne No. 1 · Quiet Endgame Focus', author: 'Zachary Roth', category: 'classical' },
    { id: '0gmgk', title: 'Prelude in E Minor, Op. 28 No. 4', author: 'Chopin', category: 'classical' },
    { id: 'ZbBvQ', title: 'Midnight Zone · Blitz Synthwave', author: "Lucille de L'amour", category: 'synthwave' },
    { id: 'vYy6qpm', title: 'Linda · Neon Night Pulse', author: 'Aura Night', category: 'synthwave' },
    { id: 'radio-paradise-mellow', title: 'Radio Paradise · Mellow Mix Live', author: 'Radio Paradise', category: 'focus' },
    { id: 'radio-paradise-main', title: 'Radio Paradise · Eclectic Studio Stream', author: 'Radio Paradise', category: 'radio' },
  ];

  const VALID_NEWS_CATS = new Set<string>([
    'Championships',
    'Tournaments',
  ]);

  function sanitizeStoreUrl(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim().slice(0, 500);
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  }

  function sanitizeHiddenPuzzleIds(raw: unknown): number[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<number>();
    const out: number[] = [];
    for (const item of raw) {
      const n = typeof item === 'number' ? item : parseInt(String(item), 10);
      if (Number.isInteger(n) && n >= 1 && n <= 100000 && !seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
      if (out.length >= 500) break;
    }
    return out;
  }

  function sanitizeBroadcastNews(raw: unknown): BroadcastNewsData | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const title = clampStr(obj.title, 140);
    if (!title) return null;
    const summary = clampStr(obj.summary, 320) || title;
    const rawCat = typeof obj.category === 'string' ? obj.category.trim() : 'Championships';
    const category = (
      VALID_NEWS_CATS.has(rawCat) ? rawCat : 'Championships'
    ) as BroadcastNewsData['category'];
    const publishedAt =
      typeof obj.publishedAt === 'string' && !Number.isNaN(Date.parse(obj.publishedAt))
        ? new Date(obj.publishedAt).toISOString()
        : new Date().toISOString();
    const sourceUrl = sanitizeStoreUrl(obj.sourceUrl);
    return {
      id: clampStr(obj.id, 80) || `broadcast-${Date.now()}`,
      title,
      summary,
      active: Boolean(obj.active ?? true),
      publishedAt,
      category,
      sourceName: clampStr(obj.sourceName, 80) || 'LOVE CHESS Desk',
      sourceUrl: sourceUrl || undefined,
    };
  }

  function normalizeSiteSettings(s?: Partial<SiteSettingsData>): SiteSettingsData {
    return {
      storeLinks: {
        android: sanitizeStoreUrl(s?.storeLinks?.android),
        microsoft: sanitizeStoreUrl(s?.storeLinks?.microsoft),
        macos: sanitizeStoreUrl(s?.storeLinks?.macos),
      },
      defaultMusicTrackId:
        clampStr(s?.defaultMusicTrackId, 120) || DEFAULT_SITE_SETTINGS.defaultMusicTrackId,
      hiddenPuzzleIds: sanitizeHiddenPuzzleIds(s?.hiddenPuzzleIds),
      broadcastNews: sanitizeBroadcastNews(s?.broadcastNews),
      natashaChatReplies: Array.isArray(s?.natashaChatReplies)
        ? s.natashaChatReplies.slice(-30)
        : [],
      updatedAt: typeof s?.updatedAt === 'string' ? s.updatedAt : '',
    };
  }

  function requireAdminSession(req: Request, res: Response): boolean {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Admin sign-in required.' });
      return false;
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return false;
    }
    if (verified.scope !== 'session' || verified.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Administrator access required.' });
      return false;
    }
    return true;
  }

  // Public site settings endpoint (store links, opening music, hidden puzzles, featured news, manager notices)
  app.get('/api/site-settings', handle(async (_req, res) => {
    const analytics = await readAnalytics();
    return res.json(normalizeSiteSettings(analytics.siteSettings));
  }));

  // Daily auto-updating chess news endpoint (Chess.com news, 2500+ GMs, prodigies, & Chess-Results tournaments)
  interface DailyNewsCacheDoc {
    id: string;
    dateKey: string;
    updatedAt: string;
    source: 'live-daily' | 'curated-daily';
    items: Array<{
      id: string;
      title: string;
      category: '2500+ Elite' | 'Prodigies' | 'Championships' | 'Tournaments';
      summary: string;
      imageUrl: string | null;
      imageAlt: string;
      sourceName: string;
      sourceUrl: string;
      publishedAt: string;
    }>;
  }

  interface ChessResultsTournamentRecord {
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

  const VALID_DAILY_NEWS_CATS = new Set<string>([
    '2500+ Elite',
    'Prodigies',
    'Championships',
    'Tournaments',
  ]);

  function decodeXmlEntities(raw: string): string {
    return raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&nbsp;/gi, ' ')
      .replace(/&uuml;/g, 'ü')
      .replace(/&Uuml;/g, 'Ü')
      .replace(/&ouml;/g, 'ö')
      .replace(/&Ouml;/g, 'Ö')
      .replace(/&auml;/g, 'ä')
      .replace(/&Auml;/g, 'Ä')
      .replace(/&ccedil;/g, 'ç')
      .replace(/&Ccedil;/g, 'Ç')
      .replace(/&ntilde;/g, 'ñ')
      .replace(/&Ntilde;/g, 'Ñ')
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const cp = parseInt(hex, 16);
        return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_m, n) => {
        const cp = Number(n);
        return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function classifyChessNewsCategory(
    title: string,
    summary: string,
    hint: '2500+ Elite' | 'Prodigies' | 'Championships' | 'Tournaments'
  ): DailyNewsCacheDoc['items'][number]['category'] {
    const hay = `${title} ${summary}`.toLowerCase();
    if (
      /\b(prodigy|prodigies|youngest|teen|teenage|u10|u12|u14|u16|u18|youth|junior|wonderkid|child|im norm|gm norm|faustino oro|shogdzhiev|bodhana|alice lee|ashwath|mishra)\b/.test(
        hay
      )
    ) {
      return 'Prodigies';
    }
    if (
      /\b(2500|2600|2700|2800|super gm|super-gm|carlsen|gukesh|sindarov|abdusattorov|caruana|nakamura|firouzja|praggnanandhaa|arjun|erigaisi|wei yi|keymer|nepomniachtchi|ding liren|so |anand|duda|nihal sarin|mvl|grandmaster|freestyle chess|norway chess|tata steel)\b/.test(
        hay
      )
    ) {
      return '2500+ Elite';
    }
    if (/\b(world championship|world rapid|world blitz|candidates|title match|olympiad)\b/.test(hay)) {
      return 'Championships';
    }
    if (/\b(tournament|open|swiss|pairing|standings|round|cup|festival|grand prix|masters)\b/.test(hay)) {
      return 'Tournaments';
    }
    return hint;
  }

  const NEWS_CATEGORY_IMAGES: Record<DailyNewsCacheDoc['items'][number]['category'], string[]> = {
    '2500+ Elite': [
      '/src/assets/images/news_elite_2700_1797670431642.jpg',
      '/news/rapid-blitz-istanbul-2026.webp',
      '/src/assets/images/news_super_rapid_1797670431456.jpg',
    ],
    Prodigies: [
      '/src/assets/images/news_chess_prodigy_1797670433101.jpg',
      '/news/sunway-sitges-2026.webp',
      '/src/assets/images/news_riyadh_games_1797670431441.jpg',
    ],
    Championships: [
      '/news/world-championship-2026.webp',
      '/src/assets/images/news_super_rapid_1797670431456.jpg',
    ],
    Tournaments: [
      '/src/assets/images/news_london_masters_1797670428293.jpg',
      '/src/assets/images/news_riyadh_games_1797670431441.jpg',
      '/news/sunway-sitges-2026.webp',
    ],
  };

  function extractRssImageUrl(block: string): string | null {
    const mediaContent = block.match(/<media:content[^>]+url=["']([^"']+)["']/i);
    if (mediaContent && /^https?:\/\//i.test(mediaContent[1])) return mediaContent[1];
    const mediaThumb = block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
    if (mediaThumb && /^https?:\/\//i.test(mediaThumb[1])) return mediaThumb[1];
    const enclosure = block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\//i);
    if (enclosure && /^https?:\/\//i.test(enclosure[1])) return enclosure[1];
    const imgInDesc = block.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (imgInDesc && /^https?:\/\//i.test(imgInDesc[1])) return imgInDesc[1];
    return null;
  }

  function parseRssNewsItems(
    xml: string,
    fallbackSource: string,
    hint: '2500+ Elite' | 'Prodigies' | 'Championships' | 'Tournaments',
    options?: { forceSourceName?: string; maxAgeDays?: number }
  ): DailyNewsCacheDoc['items'] {
    const out: DailyNewsCacheDoc['items'] = [];
    const itemBlocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
    const nowMs = Date.now();
    const maxAgeMs =
      options?.maxAgeDays && options.maxAgeDays > 0
        ? options.maxAgeDays * 86_400_000
        : Infinity;

    for (const block of itemBlocks.slice(0, 16)) {
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
      const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
      const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const srcMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

      const rawTitle = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      const rawLink = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
      if (!rawTitle || !/^https?:\/\//i.test(rawLink)) continue;

      let cleanTitle = rawTitle;
      let sourceName =
        options?.forceSourceName || (srcMatch ? decodeXmlEntities(srcMatch[1]) : fallbackSource);
      const dashSplit = rawTitle.lastIndexOf(' - ');
      if (dashSplit > 15) {
        const trailing = rawTitle.slice(dashSplit + 3).trim();
        if (!srcMatch || trailing.toLowerCase() === sourceName.toLowerCase()) {
          cleanTitle = rawTitle.slice(0, dashSplit).trim();
          if (!options?.forceSourceName && !srcMatch && trailing) {
            sourceName = trailing;
          }
        }
      }

      const parsedDate = dateMatch ? Date.parse(decodeXmlEntities(dateMatch[1])) : NaN;
      if (
        !Number.isNaN(parsedDate) &&
        maxAgeMs < Infinity &&
        nowMs - parsedDate > maxAgeMs
      ) {
        continue;
      }

      let rawSummary = descMatch ? decodeXmlEntities(descMatch[1]) : '';
      if (
        !rawSummary ||
        rawSummary.toLowerCase().startsWith(cleanTitle.toLowerCase().slice(0, 32))
      ) {
        rawSummary = `${sourceName} coverage: ${cleanTitle}.`;
      }
      const summary =
        rawSummary.length > 260 ? `${rawSummary.slice(0, 257).trim()}…` : rawSummary;

      const publishedAt = Number.isNaN(parsedDate)
        ? new Date().toISOString()
        : new Date(parsedDate).toISOString();

      const slug = cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);

      const category = classifyChessNewsCategory(cleanTitle, summary, hint);
      const pool = NEWS_CATEGORY_IMAGES[category] || NEWS_CATEGORY_IMAGES.Tournaments;
      const imageUrl = extractRssImageUrl(block) || pool[out.length % pool.length];

      out.push({
        id: `rss-${slug || out.length}-${Math.abs(parsedDate || Date.now()).toString(36).slice(-5)}`,
        title: cleanTitle,
        category,
        summary,
        imageUrl,
        imageAlt: `${cleanTitle} news photo`,
        sourceName: sourceName.slice(0, 48),
        sourceUrl: rawLink,
        publishedAt,
      });
    }
    return out;
  }

  async function fetchRssFeedWithTimeout(
    url: string,
    fallbackSource: string,
    hint: '2500+ Elite' | 'Prodigies' | 'Championships' | 'Tournaments',
    options?: { forceSourceName?: string; maxAgeDays?: number }
  ): Promise<DailyNewsCacheDoc['items']> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'LoveChessDailyDesk/1.0 (+https://www.lovechess.in.net)' },
      });
      if (!resp.ok) return [];
      const xml = await resp.text();
      return parseRssNewsItems(xml, fallbackSource, hint, options);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  function mapChessResultsTcLabel(code: string): string {
    const c = code.trim().toUpperCase();
    if (c === 'ST') return 'Classical';
    if (c === 'RP') return 'Rapid';
    if (c === 'BZ') return 'Blitz';
    return 'Tournament';
  }

  function parseChessResultsHtml(html: string, isFide: boolean): ChessResultsTournamentRecord[] {
    const rows = html.replace(/[\r\n]+/g, ' ').match(/<tr[^>]*class="CRg[12][^"]*"[^>]*>.*?<\/tr>/gi) || [];
    const results: ChessResultsTournamentRecord[] = [];
    const seen = new Set<string>();

    for (const row of rows) {
      const linkMatch = row.match(/<a[^>]+href=["'](https?:\/\/chess-results\.com\/tnr(\d+)\.aspx\?lan=\d+)["'][^>]*>([\s\S]*?)<\/a>/i);
      if (!linkMatch) continue;
      const url = linkMatch[1];
      const tnrId = linkMatch[2];
      const title = decodeXmlEntities(linkMatch[3]);
      if (!title || seen.has(tnrId)) continue;
      seen.add(tnrId);

      const fedMatch = row.match(/<td[^>]*class=["']CR["'][^>]*>\s*([A-Z]{2,4})\s*<\/td>/i);
      const federation = fedMatch ? fedMatch[1].toUpperCase() : isFide ? 'FIDE' : 'INT';

      const tcMatch = row.match(/<small>([A-Za-z]*)<\/small>\s*([^<]*?)<\/td>/i);
      const tcCode = tcMatch ? tcMatch[1].trim() : '';
      const updatedAgo = tcMatch ? decodeXmlEntities(tcMatch[2]) : '';

      results.push({
        id: `cr-${tnrId}`,
        tnrId,
        title,
        url,
        federation,
        timeControl: tcCode || (isFide ? 'Rp' : 'St'),
        timeControlLabel: mapChessResultsTcLabel(tcCode),
        updatedAgo,
        isFide,
      });
      if (results.length >= 20) break;
    }

    return results;
  }

  let chessResultsCache: {
    updatedAt: string;
    fetchedAt: number;
    fide: ChessResultsTournamentRecord[];
    recent: ChessResultsTournamentRecord[];
  } | null = null;

  async function fetchChessResultsTournaments(force = false): Promise<{
    updatedAt: string;
    fide: ChessResultsTournamentRecord[];
    recent: ChessResultsTournamentRecord[];
  }> {
    if (!force && chessResultsCache && Date.now() - chessResultsCache.fetchedAt < 15 * 60 * 1000) {
      return {
        updatedAt: chessResultsCache.updatedAt,
        fide: chessResultsCache.fide,
        recent: chessResultsCache.recent,
      };
    }

    const fetchPage = async (url: string, isFide: boolean): Promise<ChessResultsTournamentRecord[]> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; LoveChessBot/1.0; +https://www.lovechess.in.net)',
            Accept: 'text/html,application/xhtml+xml',
          },
        });
        if (!resp.ok) return [];
        const html = await resp.text();
        return parseChessResultsHtml(html, isFide);
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    const [fide, recent] = await Promise.all([
      fetchPage('https://chess-results.com/fed.aspx?lan=1&fed=FID', true),
      fetchPage('https://chess-results.com/fed.aspx?lan=1', false),
    ]);

    const updatedAt = new Date().toISOString();
    if (fide.length > 0 || recent.length > 0) {
      chessResultsCache = {
        updatedAt,
        fetchedAt: Date.now(),
        fide,
        recent,
      };
    }

    return {
      updatedAt: chessResultsCache?.updatedAt || updatedAt,
      fide: fide.length > 0 ? fide : (chessResultsCache?.fide || []),
      recent: recent.length > 0 ? recent : (chessResultsCache?.recent || []),
    };
  }

  app.get('/api/tournaments/chess-results', handle(async (req, res) => {
    const force = req.query.refresh === '1';
    const data = await fetchChessResultsTournaments(force);
    return res.json({
      updatedAt: data.updatedAt,
      source: 'chess-results.com',
      fide: data.fide,
      recent: data.recent,
    });
  }));

  app.get('/api/news/daily', handle(async (req, res) => {
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const forceRefresh = req.query.refresh === '1';

    const cachedRows = await loadList<DailyNewsCacheDoc>('daily_chess_news');
    const cached = cachedRows.find((r) => r.id === 'latest-v2') ?? null;
    const cacheAgeMs = cached?.updatedAt ? now.getTime() - Date.parse(cached.updatedAt) : Infinity;
    const cacheHasOnlyValidCats = Boolean(
      cached &&
      Array.isArray(cached.items) &&
      cached.items.length > 0 &&
      cached.items.every((it) => Boolean(it.imageUrl) && VALID_DAILY_NEWS_CATS.has(it.category))
    );

    if (
      cached &&
      cached.dateKey === todayKey &&
      cacheHasOnlyValidCats &&
      (!forceRefresh || cacheAgeMs < 5 * 60 * 1000)
    ) {
      return res.json(cached);
    }

    // Load curated fallback JSON from disk (only allowed categories)
    let curatedItems: DailyNewsCacheDoc['items'] = [];
    try {
      const rawJson = fs.readFileSync(path.join(process.cwd(), 'public', 'data', 'chess-news.json'), 'utf8');
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        curatedItems = parsed.filter((it) => it && VALID_DAILY_NEWS_CATS.has(it.category));
      }
    } catch {
      curatedItems = [];
    }

    // Fetch live Chess.com news, 2500+ elite GM feed, prodigies feed, ChessBase, and Chess-Results.com tournaments
    const [chessComFeed, eliteFeed, prodigyFeed, cbFeed, crData] = await Promise.all([
      fetchRssFeedWithTimeout(
        'https://news.google.com/rss/search?q=site%3Achess.com%2Fnews+chess+when%3A30d&hl=en-US&gl=US&ceid=US:en',
        'Chess.com',
        '2500+ Elite',
        { forceSourceName: 'Chess.com', maxAgeDays: 120 }
      ),
      fetchRssFeedWithTimeout(
        'https://news.google.com/rss/search?q=chess+grandmaster+(2700+OR+2600+OR+2500+OR+Carlsen+OR+Gukesh+OR+Sindarov+OR+Abdusattorov+OR+Caruana+OR+Arjun)&hl=en-US&gl=US&ceid=US:en',
        'Google Chess News',
        '2500+ Elite',
        { maxAgeDays: 120 }
      ),
      fetchRssFeedWithTimeout(
        'https://news.google.com/rss/search?q=%22chess+prodigy%22+OR+%22youngest+grandmaster%22+OR+%22GM+norm%22+OR+%22IM+norm%22+chess&hl=en-US&gl=US&ceid=US:en',
        'Prodigy Watch',
        'Prodigies',
        { maxAgeDays: 120 }
      ),
      fetchRssFeedWithTimeout('https://en.chessbase.com/feed', 'ChessBase', 'Championships'),
      fetchChessResultsTournaments(forceRefresh),
    ]);

    const chessResultsNewsItems: DailyNewsCacheDoc['items'] = crData.fide.slice(0, 4).map((t, idx) => {
      const cat: DailyNewsCacheDoc['items'][number]['category'] =
        /\b(world|championship|olympiad|grand prix|candidates)\b/i.test(t.title)
          ? 'Championships'
          : 'Tournaments';
      const pool = NEWS_CATEGORY_IMAGES[cat];
      return {
        id: `news-${t.id}`,
        title: t.title,
        category: cat,
        summary: `Live ${t.timeControlLabel} pairings, standings, and round-by-round results from ${t.federation} on Chess-Results.com${t.updatedAgo ? ` (updated ${t.updatedAgo} ago)` : ''}.`,
        imageUrl: pool[idx % pool.length],
        imageAlt: `${t.title} tournament results`,
        sourceName: 'Chess-Results.com',
        sourceUrl: t.url,
        publishedAt: new Date(now.getTime() - idx * 15 * 60 * 1000).toISOString(),
      };
    });

    const seenTitles = new Set<string>();
    const dedupe = (list: DailyNewsCacheDoc['items']) =>
      list.filter((it) => {
        const key = it.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42);
        if (!key || seenTitles.has(key) || !VALID_DAILY_NEWS_CATS.has(it.category)) return false;
        seenTitles.add(key);
        return true;
      });

    const liveChessCom = dedupe(chessComFeed).slice(0, 4);
    const liveElite = dedupe(eliteFeed).slice(0, 3);
    const liveProdigy = dedupe(prodigyFeed).slice(0, 3);
    const liveGeneral = dedupe(cbFeed).slice(0, 2);
    const liveTournaments = dedupe(chessResultsNewsItems).slice(0, 3);
    const liveCombined = [
      ...liveChessCom,
      ...liveTournaments,
      ...liveElite,
      ...liveProdigy,
      ...liveGeneral,
    ];

    let finalItems: DailyNewsCacheDoc['items'];
    let source: DailyNewsCacheDoc['source'];

    if (liveCombined.length >= 4) {
      source = 'live-daily';
      finalItems = [...liveCombined];
      for (const ci of curatedItems) {
        if (finalItems.length >= 12) break;
        const key = ci.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42);
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          finalItems.push(ci);
        }
      }
      finalItems = finalItems
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, 12);
    } else {
      source = 'curated-daily';
      finalItems = curatedItems
        .slice(0, 12)
        .map((it) => ({
          ...it,
          publishedAt:
            Date.parse(it.publishedAt) > now.getTime() - 48 * 3600 * 1000
              ? it.publishedAt
              : now.toISOString(),
        }))
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    }

    const doc: DailyNewsCacheDoc = {
      id: 'latest-v2',
      dateKey: todayKey,
      updatedAt: now.toISOString(),
      source,
      items: finalItems,
    };

    if (finalItems.length > 0) {
      await saveList<DailyNewsCacheDoc>('daily_chess_news', [doc], (d) => d.id, true).catch(() => {});
    }
    return res.json(doc);
  }));

  // Protected Admin site settings update endpoint (Admin role only)
  app.put('/api/admin/site-settings', handle(async (req, res) => {
    if (!requireAdminSession(req, res)) return;

    const body = (req.body || {}) as Partial<SiteSettingsData>;
    const rawLinks = (body.storeLinks || {}) as Partial<SiteSettingsData['storeLinks']>;

    for (const [k, val] of Object.entries(rawLinks)) {
      if (typeof val === 'string' && val.trim() !== '' && !sanitizeStoreUrl(val)) {
        return res.status(400).json({
          error: `Invalid ${k} URL. Please enter a full http:// or https:// link.`,
        });
      }
    }

    const analytics = await readAnalytics();
    const existing = normalizeSiteSettings(analytics.siteSettings);

    const nextSettings: SiteSettingsData = {
      storeLinks: {
        android:
          rawLinks.android !== undefined
            ? sanitizeStoreUrl(rawLinks.android)
            : existing.storeLinks.android,
        microsoft:
          rawLinks.microsoft !== undefined
            ? sanitizeStoreUrl(rawLinks.microsoft)
            : existing.storeLinks.microsoft,
        macos:
          rawLinks.macos !== undefined
            ? sanitizeStoreUrl(rawLinks.macos)
            : existing.storeLinks.macos,
      },
      defaultMusicTrackId:
        clampStr(body.defaultMusicTrackId, 120) || existing.defaultMusicTrackId,
      hiddenPuzzleIds:
        body.hiddenPuzzleIds !== undefined
          ? sanitizeHiddenPuzzleIds(body.hiddenPuzzleIds)
          : existing.hiddenPuzzleIds,
      broadcastNews:
        body.broadcastNews !== undefined
          ? sanitizeBroadcastNews(body.broadcastNews)
          : existing.broadcastNews,
      natashaChatReplies: existing.natashaChatReplies ?? [],
      updatedAt: new Date().toISOString(),
    };

    analytics.siteSettings = nextSettings;
    await writeAnalytics(analytics);

    return res.json(nextSettings);
  }));

  // Admin-only Natasha Website Manager: fetch action log & current state
  app.get('/api/admin/natasha-manager/log', handle(async (req, res) => {
    if (!requireAdminSession(req, res)) return;
    const analytics = await readAnalytics();
    return res.json({
      siteSettings: normalizeSiteSettings(analytics.siteSettings),
      actionLog: Array.isArray(analytics.natashaActionLog)
        ? analytics.natashaActionLog.slice(-40).reverse()
        : [],
    });
  }));

  // Admin-only Natasha Website Manager: execute natural-language fixing/management prompt
  app.post('/api/admin/natasha-manager', handle(async (req, res) => {
    if (!requireAdminSession(req, res)) return;

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1500) : '';
    if (!prompt) {
      return res.status(400).json({ error: 'Please enter a prompt for Natasha.' });
    }

    const analytics = await readAnalytics();
    const current = normalizeSiteSettings(analytics.siteSettings);

    // Optional recent live chat context when Firestore admin SDK is configured
    let recentChatMessages: Array<{ room: string; authorName: string; text: string }> = [];
    const db = getDb();
    if (db) {
      try {
        const snap = await db
          .collection('community_messages')
          .orderBy('createdAt', 'desc')
          .limit(12)
          .get();
        recentChatMessages = snap.docs.map((d) => {
          const data = d.data() || {};
          return {
            room: typeof data.room === 'string' ? data.room : 'general',
            authorName: typeof data.authorName === 'string' ? data.authorName : 'Player',
            text: typeof data.text === 'string' ? data.text.slice(0, 200) : '',
          };
        });
      } catch {
        // Non-fatal if composite index or empty collection
      }
    }

    try {
      const result = await runNatashaManagerCommand(prompt, {
        defaultMusicTrackId: current.defaultMusicTrackId,
        hiddenPuzzleIds: current.hiddenPuzzleIds,
        broadcastNews: current.broadcastNews,
        storeLinks: current.storeLinks,
        tracks: CURATED_MUSIC_CATALOG,
        recentChatMessages,
      });

      const undoSnapshot = {
        defaultMusicTrackId: current.defaultMusicTrackId,
        hiddenPuzzleIds: [...current.hiddenPuzzleIds],
        broadcastNews: current.broadcastNews ? { ...current.broadcastNews } : null,
        storeLinks: { ...current.storeLinks },
      };

      const next: SiteSettingsData = {
        storeLinks: { ...current.storeLinks },
        defaultMusicTrackId: current.defaultMusicTrackId,
        hiddenPuzzleIds: [...current.hiddenPuzzleIds],
        broadcastNews: current.broadcastNews ? { ...current.broadcastNews } : null,
        natashaChatReplies: [...(current.natashaChatReplies ?? [])],
        updatedAt: current.updatedAt,
      };

      const executedSummaries: string[] = [];
      let mutated = false;

      for (const action of result.actions) {
        if (action.type === 'hide_puzzle') {
          if (!next.hiddenPuzzleIds.includes(action.puzzleId)) {
            next.hiddenPuzzleIds.push(action.puzzleId);
            mutated = true;
          }
          executedSummaries.push(`Removed Puzzle #${action.puzzleId} from the live Puzzle Vault`);
        } else if (action.type === 'restore_puzzle') {
          const before = next.hiddenPuzzleIds.length;
          next.hiddenPuzzleIds = next.hiddenPuzzleIds.filter((id) => id !== action.puzzleId);
          if (next.hiddenPuzzleIds.length !== before) mutated = true;
          executedSummaries.push(`Restored Puzzle #${action.puzzleId} to the live Puzzle Vault`);
        } else if (action.type === 'set_opening_music') {
          const track = CURATED_MUSIC_CATALOG.find((t) => t.id === action.trackId);
          if (track) {
            next.defaultMusicTrackId = track.id;
            mutated = true;
            executedSummaries.push(`Set opening music to "${track.title}"`);
          }
        } else if (action.type === 'set_news') {
          next.broadcastNews = {
            id: `broadcast-${Date.now()}`,
            title: action.title,
            summary: action.summary,
            category: action.category,
            active: action.active,
            publishedAt: new Date().toISOString(),
            sourceName: 'LOVE CHESS Desk',
          };
          mutated = true;
          executedSummaries.push(`Published featured news: "${action.title}"`);
        } else if (action.type === 'hide_news') {
          if (next.broadcastNews) {
            next.broadcastNews = { ...next.broadcastNews, active: false };
            mutated = true;
          }
          executedSummaries.push('Cleared the active featured news story');
        } else if (action.type === 'post_chat_reply') {
          let postedToFirestore = false;
          if (db) {
            try {
              await db.collection('community_messages').add({
                uid: 'natasha-manager',
                authorName: 'Natasha (Manager)',
                authorAvatar: '',
                text: action.message,
                room: action.room,
                createdAt: FieldValue.serverTimestamp(),
              });
              postedToFirestore = true;
            } catch (err) {
              console.error('[NatashaManager] Firestore chat reply failed:', err);
            }
          }
          const replyRec: NatashaChatReplyRecord = {
            id: `natasha-msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            room: action.room,
            text: action.message,
            createdAt: new Date().toISOString(),
            postedToFirestore,
          };
          next.natashaChatReplies = [...(next.natashaChatReplies ?? []), replyRec].slice(-30);
          mutated = true;
          executedSummaries.push(
            postedToFirestore
              ? `Posted reply in #${action.room} live chat`
              : `Saved official manager reply for #${action.room} chat`
          );
        } else if (action.type === 'update_store_link') {
          next.storeLinks[action.platform] = action.url;
          mutated = true;
          executedSummaries.push(
            action.url
              ? `Updated ${action.platform} release link`
              : `Cleared ${action.platform} release link`
          );
        }
      }

      if (mutated) {
        next.updatedAt = new Date().toISOString();
        analytics.siteSettings = next;
      }

      const logEntry: NatashaActionLogEntry = {
        id: `nm-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        timestamp: new Date().toISOString(),
        prompt,
        reply: result.reply,
        actions: result.actions,
        executedSummaries,
        undoSnapshot: mutated ? undoSnapshot : undefined,
        undone: false,
      };

      const prevLog = Array.isArray(analytics.natashaActionLog) ? analytics.natashaActionLog : [];
      analytics.natashaActionLog = [...prevLog, logEntry].slice(-40);
      await writeAnalytics(analytics);

      return res.json({
        reply: result.reply,
        actions: result.actions,
        executedSummaries,
        siteSettings: mutated ? next : current,
        logEntry,
        actionLog: [...analytics.natashaActionLog].reverse(),
      });
    } catch (err) {
      if (err instanceof LoveChessAiError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('[NatashaManager] error:', err);
      return res.status(502).json({
        error: 'Natasha could not connect to the management engine right now. Please try again.',
      });
    }
  }));

  // Admin-only Undo for a Natasha Manager action
  app.post('/api/admin/natasha-manager/undo', handle(async (req, res) => {
    if (!requireAdminSession(req, res)) return;
    const entryId = typeof req.body?.entryId === 'string' ? req.body.entryId.trim() : '';
    if (!entryId) {
      return res.status(400).json({ error: 'Missing action ID to undo.' });
    }

    const analytics = await readAnalytics();
    const log = Array.isArray(analytics.natashaActionLog) ? analytics.natashaActionLog : [];
    const target = log.find((item) => item.id === entryId);
    if (!target || !target.undoSnapshot) {
      return res.status(404).json({ error: 'This action cannot be undone.' });
    }
    if (target.undone) {
      return res.status(400).json({ error: 'This action has already been undone.' });
    }

    const current = normalizeSiteSettings(analytics.siteSettings);
    const restored: SiteSettingsData = {
      storeLinks: { ...target.undoSnapshot.storeLinks },
      defaultMusicTrackId: target.undoSnapshot.defaultMusicTrackId,
      hiddenPuzzleIds: [...target.undoSnapshot.hiddenPuzzleIds],
      broadcastNews: target.undoSnapshot.broadcastNews
        ? { ...target.undoSnapshot.broadcastNews }
        : null,
      natashaChatReplies: current.natashaChatReplies ?? [],
      updatedAt: new Date().toISOString(),
    };

    target.undone = true;
    analytics.siteSettings = restored;
    analytics.natashaActionLog = log;
    await writeAnalytics(analytics);

    return res.json({
      siteSettings: restored,
      actionLog: [...log].reverse(),
    });
  }));

  // Sync Chess.com ratings, study summary, and puzzle progress for authenticated user
  app.post('/api/auth/sync', handle(async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    if (verified.scope !== 'session') {
      return res.status(403).json({ error: 'Please complete email verification first.' });
    }

    if (verified.role === 'admin') {
      return res.json({ user: getAdminPublicProfile() });
    }

    const keys = getBucketKeys(req, verified.uid);
    const loadCheck = recordLoadAndCheck(keys, 6, 60_000);
    if (loadCheck.limited) {
      return sendCooldownResponse(res, loadCheck.remainingSec, loadCheck.retryUntil);
    }

    const users = await readUsers();
    const idx = users.findIndex((u) => u.uid === verified.uid);
    if (idx < 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const existing = users[idx];
    if (!existing.emailVerified) {
      return res.status(403).json({ error: 'Please verify your email address before syncing.' });
    }
    const hasChessField = typeof req.body?.chessComUsername === 'string';
    const nextChessId = hasChessField
      ? clampStr(req.body.chessComUsername, 64)
      : existing.chessComUsername;
    if (nextChessId && !VALID_CHESS_ID_REGEX.test(nextChessId)) {
      return res.status(400).json({ error: 'Invalid Chess.com ID.' });
    }

    const preferredRaw = clampStr(req.body?.preferredFormat, 16);
    const preferredFormat = VALID_FORMATS.has(preferredRaw)
      ? (preferredRaw as 'rapid' | 'blitz' | 'bullet' | 'daily')
      : existing.preferredFormat;

    const mergedSolvedIds = Array.isArray(req.body?.solvedPuzzleIds)
      ? Array.from(
          new Set([
            ...(existing.solvedPuzzleIds || []),
            ...req.body.solvedPuzzleIds.filter(
              (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0
            ),
          ])
        ).slice(-2000)
      : existing.solvedPuzzleIds;

    const hasLichessField = typeof req.body?.lichessUsername === 'string';
    const nextLichessId = hasLichessField
      ? clampStr(req.body.lichessUsername, 64)
      : existing.lichessUsername || '';
    if (nextLichessId && !VALID_CHESS_ID_REGEX.test(nextLichessId)) {
      return res.status(400).json({ error: 'Invalid Lichess ID.' });
    }
    const nextPrimaryPlatform: 'chesscom' | 'lichess' =
      req.body?.primaryPlatform === 'lichess'
        ? 'lichess'
        : req.body?.primaryPlatform === 'chesscom'
          ? 'chesscom'
          : existing.primaryPlatform || 'chesscom';

    const updated: StoredUser = {
      ...existing,
      displayName: clampStr(req.body?.displayName, 80) || existing.displayName,
      chessComUsername: nextChessId,
      lichessUsername: nextLichessId,
      primaryPlatform: nextPrimaryPlatform,
      lichessTitle: clampStr(req.body?.lichessTitle, 16) || existing.lichessTitle,
      lichessUrl: clampStr(req.body?.lichessUrl, 300) || existing.lichessUrl,
      lichessRatings: sanitizeRatings(req.body?.lichessRatings) ?? existing.lichessRatings,
      lichessTotalGames:
        clampInt(req.body?.lichessTotalGames, 0, 10_000_000) ?? existing.lichessTotalGames,
      preferredFormat,
      goal: clampStr(req.body?.goal, 160) || existing.goal,
      avatarUrl: clampStr(req.body?.avatarUrl, 500) || existing.avatarUrl,
      chessComTitle: clampStr(req.body?.chessComTitle, 16) || existing.chessComTitle,
      chessComFollowers:
        clampInt(req.body?.chessComFollowers, 0, 100_000_000) ?? existing.chessComFollowers,
      chessComCountry: clampStr(req.body?.chessComCountry, 120) || existing.chessComCountry,
      chessComUrl: clampStr(req.body?.chessComUrl, 300) || existing.chessComUrl,
      ratings: sanitizeRatings(req.body?.ratings) ?? existing.ratings,
      studySummary: sanitizeStudySummary(req.body?.studySummary) ?? existing.studySummary,
      solvedPuzzleIds: mergedSolvedIds,
      puzzleSolvedCount:
        clampInt(req.body?.puzzleSolvedCount, 0, 1_000_000) ?? existing.puzzleSolvedCount,
      puzzleStreak:
        clampInt(req.body?.puzzleStreak, 0, 100_000) ?? existing.puzzleStreak,
      syncedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

  users[idx] = updated;
  await writeUsers(users);
  return res.json({ user: toPublicUser(updated) });
}));

// Backend Auto-Downloaded Audio (Kokoro TTS) Endpoints
app.get('/api/audio/status', (_req, res) => {
  initBackendAudio();
  return res.json(getAudioStatus());
});

app.post('/api/audio/tts', handle(async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const voice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'am_michael';
  if (!text) {
    return res.status(400).json({ error: 'Missing text for audio synthesis.' });
  }
  const result = await synthesizeAudioWav(text, voice);
  if (result.kind === 'wav') {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Audio-Cache', result.cached ? 'HIT' : 'MISS');
    return res.send(result.buffer);
  }
  if (result.kind === 'pending') {
    return res.status(202).json({ status: 'downloading', progress: result.progress });
  }
  return res.status(503).json({ status: 'unavailable', error: result.reason });
}));

// Backend Book Download, Typesetting & Cached Page Scans Endpoints
app.post('/api/books/prepare', handle(async (req, res) => {
  const bookId = typeof req.body?.bookId === 'string' ? req.body.bookId.trim() : '';
  const iaId = typeof req.body?.iaId === 'string' ? req.body.iaId.trim() : undefined;
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : 'Chess Book';
  const author = typeof req.body?.author === 'string' ? req.body.author.trim().slice(0, 120) : 'Master Author';
  const year = typeof req.body?.year === 'string' ? req.body.year.trim().slice(0, 20) : '';
  const pageCount = clampInt(req.body?.pageCount, 1, 3000) ?? 120;
  const fallbackChapters = Array.isArray(req.body?.fallbackChapters) ? req.body.fallbackChapters.slice(0, 20) : [];

  if (!/^[a-z0-9-]{2,80}$/.test(bookId)) {
    return res.status(400).json({ error: 'Invalid bookId.' });
  }

  const status = await startBookPrepare({
    bookId,
    iaId,
    title,
    author,
    year,
    pageCount,
    fallbackChapters,
  });
  return res.json(status);
}));

app.get('/api/books/:bookId/status', (req, res) => {
  const bookId = String(req.params.bookId || '').trim();
  if (!/^[a-z0-9-]{2,80}$/.test(bookId)) {
    return res.status(400).json({ error: 'Invalid bookId.' });
  }
  return res.json(getBookJobStatus(bookId));
});

app.get('/api/books/:bookId/content', (req, res) => {
  const bookId = String(req.params.bookId || '').trim();
  if (!/^[a-z0-9-]{2,80}$/.test(bookId)) {
    return res.status(400).json({ error: 'Invalid bookId.' });
  }
  const book = getCachedBookData(bookId);
  if (!book) {
    return res.status(404).json({ error: 'Book has not been downloaded to the website yet.' });
  }
  return res.json(book);
});

app.get('/api/books/:bookId/scan/:pageIndex', handle(async (req, res) => {
  const bookId = String(req.params.bookId || '').trim();
  const pageIndex = Number(req.params.pageIndex);
  if (!/^[a-z0-9-]{2,80}$/.test(bookId) || !Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex > 2000) {
    return res.status(400).json({ error: 'Invalid book page request.' });
  }
  const cachedBook = getCachedBookData(bookId);
  const iaId = cachedBook?.iaId || (typeof req.query.iaId === 'string' ? req.query.iaId.trim() : '');
  if (!iaId) {
    return res.status(404).json({ error: 'Archive source unavailable for page scan.' });
  }
  const buffer = await getOrFetchBookScan(bookId, iaId, pageIndex);
  if (!buffer) {
    return res.status(404).json({ error: 'Scanned page not available.' });
  }
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(buffer);
}));

// ============================================================
// FIDE Profile Chess Search, Official Ratings & Games Proxy
// ============================================================
const FIDE_ALLOWED_HOSTS = new Set(['lichess.org', 'api.chess.com']);

const COUNTRY_TO_FIDE_FED: Record<string, string> = {
  afghanistan: 'AFG', albania: 'ALB', algeria: 'ALG', andorra: 'AND', argentina: 'ARG',
  armenia: 'ARM', australia: 'AUS', austria: 'AUT', azerbaijan: 'AZE', bangladesh: 'BAN',
  belarus: 'BLR', belgium: 'BEL', bolivia: 'BOL', bosnia: 'BIH', brazil: 'BRA',
  bulgaria: 'BUL', canada: 'CAN', chile: 'CHI', china: 'CHN', colombia: 'COL',
  croatia: 'CRO', cuba: 'CUB', cyprus: 'CYP', czech: 'CZE', czechia: 'CZE',
  'czech republic': 'CZE', denmark: 'DEN', ecuador: 'ECU', egypt: 'EGY', england: 'ENG',
  estonia: 'EST', finland: 'FIN', france: 'FRA', georgia: 'GEO', germany: 'GER',
  greece: 'GRE', hungary: 'HUN', iceland: 'ISL', india: 'IND', indonesia: 'INA',
  iran: 'IRI', iraq: 'IRQ', ireland: 'IRL', israel: 'ISR', italy: 'ITA',
  japan: 'JPN', kazakhstan: 'KAZ', kenya: 'KEN', korea: 'KOR', 'south korea': 'KOR',
  latvia: 'LAT', lithuania: 'LTU', luxembourg: 'LUX', malaysia: 'MAS', mexico: 'MEX',
  moldova: 'MDA', mongolia: 'MGL', montenegro: 'MNE', morocco: 'MAR', nepal: 'NEP',
  netherlands: 'NED', holland: 'NED', 'new zealand': 'NZL', nigeria: 'NGR',
  norway: 'NOR', pakistan: 'PAK', peru: 'PER', philippines: 'PHI', poland: 'POL',
  portugal: 'POR', qatar: 'QAT', romania: 'ROU', russia: 'RUS', scotland: 'SCO',
  serbia: 'SRB', singapore: 'SGP', slovakia: 'SVK', slovenia: 'SLO',
  'south africa': 'RSA', spain: 'ESP', 'sri lanka': 'SRI', sweden: 'SWE',
  switzerland: 'SUI', taiwan: 'TPE', thailand: 'THA', tunisia: 'TUN', turkey: 'TUR',
  ukraine: 'UKR', uae: 'UAE', 'united arab emirates': 'UAE', uk: 'ENG',
  'united kingdom': 'ENG', usa: 'USA', 'united states': 'USA', us: 'USA',
  uruguay: 'URU', uzbekistan: 'UZB', venezuela: 'VEN', vietnam: 'VIE', wales: 'WLS',
  in: 'IND', no: 'NOR', np: 'NEP', gb: 'ENG', de: 'GER', fr: 'FRA', es: 'ESP',
  cn: 'CHN', ua: 'UKR', uz: 'UZB', nl: 'NED', pl: 'POL', ru: 'RUS',
};

function normalizeFideFederationInput(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!clean) return '';
  if (COUNTRY_TO_FIDE_FED[clean]) return COUNTRY_TO_FIDE_FED[clean];
  const upper = raw.trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(upper)) return upper;
  for (const [k, fed] of Object.entries(COUNTRY_TO_FIDE_FED)) {
    if (clean.includes(k) || k.includes(clean)) return fed;
  }
  return upper.slice(0, 3);
}

function extractBirthYearInput(dobOrYear: string): number | null {
  const clean = dobOrYear.trim();
  if (!clean) return null;
  const match = clean.match(/\b(19\d{2}|20[0-2]\d)\b/);
  if (!match) return null;
  const yr = Number(match[1]);
  return Number.isInteger(yr) ? yr : null;
}

interface RawLichessFidePlayer {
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
  photo?: { small?: string; medium?: string; credit?: string };
}

async function fetchAllowlistedJson<T>(urlStr: string, headers: Record<string, string> = {}): Promise<T | null> {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'https:' || !FIDE_ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error('Blocked non-allowlisted outbound host.');
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(parsed.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'LoveChessStudio/1.0', ...headers },
        signal: AbortSignal.timeout(7500),
      });
      if (resp.ok) return (await resp.json()) as T;
      if (resp.status === 404 || resp.status === 400) return null;
    } catch {
      // retry transient network errors
    }
    await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
  }
  return null;
}

async function fetchAllowlistedText(urlStr: string): Promise<string | null> {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'https:' || !FIDE_ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error('Blocked non-allowlisted outbound host.');
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'LoveChessStudio/1.0' },
        signal: AbortSignal.timeout(7500),
      });
      if (resp.ok) return await resp.text();
      if (resp.status === 404 || resp.status === 400) return null;
    } catch {
      // retry transient network errors
    }
    await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
  }
  return null;
}

function decodeLichessFideSeries(arr: unknown): Array<{ date: string; rating: number }> {
  if (!Array.isArray(arr)) return [];
  const points: Array<{ date: string; rating: number }> = [];
  for (const val of arr) {
    if (typeof val !== 'number' || !Number.isInteger(val)) continue;
    const str = String(val);
    if (str.length < 10) continue;
    const year = str.slice(0, 4);
    const month = str.slice(4, 6);
    const rating = Number(str.slice(6));
    if (rating >= 800 && rating <= 3500) {
      points.push({ date: `${year}-${month}`, rating });
    }
  }
  return points;
}

function splitPgnGames(pgnBundle: string): string[] {
  return pgnBundle
    .replace(/\r\n/g, '\n')
    .split(/\n(?=\[Event\s+")/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 20 && chunk.includes('1.'));
}

function readPgnTag(pgn: string, tag: string): string {
  const re = new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`, 'i');
  const m = pgn.match(re);
  return m?.[1]?.trim() || '';
}

function normalizeNameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[,.'"-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function doesPgnMatchFidePlayer(pgn: string, fideId: string, playerName: string): boolean {
  const wFide = readPgnTag(pgn, 'WhiteFideId');
  const bFide = readPgnTag(pgn, 'BlackFideId');
  if (wFide === fideId || bFide === fideId) return true;

  const tokens = normalizeNameTokens(playerName);
  if (tokens.length === 0) return false;
  const whiteName = readPgnTag(pgn, 'White').toLowerCase();
  const blackName = readPgnTag(pgn, 'Black').toLowerCase();
  return (
    tokens.every((t) => whiteName.includes(t)) ||
    tokens.every((t) => blackName.includes(t))
  );
}

app.get('/api/fide/search', handle(async (req, res) => {
  const name = clampStr(req.query.name, 80);
  const country = clampStr(req.query.country, 64);
  const dob = clampStr(req.query.dob, 32);
  const fideId = clampStr(req.query.fideId, 16);

  if (!name && !fideId) {
    return res.status(400).json({ error: 'Enter a player name or FIDE ID to search.' });
  }
  if (fideId && !/^\d{3,12}$/.test(fideId)) {
    return res.status(400).json({ error: 'FIDE ID must contain 3 to 12 digits.' });
  }

  const targetFed = normalizeFideFederationInput(country);
  const targetYear = extractBirthYearInput(dob);
  const candidateMap = new Map<number, RawLichessFidePlayer>();

  if (fideId) {
    const exact = await fetchAllowlistedJson<RawLichessFidePlayer>(
      `https://lichess.org/api/fide/player/${encodeURIComponent(fideId)}`
    );
    if (exact && exact.id) {
      candidateMap.set(exact.id, exact);
    }
  }

  if (name) {
    const qPrimary = await fetchAllowlistedJson<RawLichessFidePlayer[]>(
      `https://lichess.org/api/fide/player?q=${encodeURIComponent(name)}`
    );
    if (Array.isArray(qPrimary)) {
      for (const p of qPrimary) {
        if (p && p.id) candidateMap.set(p.id, p);
      }
    }

    // If full "First Last" returned few hits, also try last token / reversed format
    const tokens = normalizeNameTokens(name);
    if (candidateMap.size < 4 && tokens.length >= 2) {
      const reversed = `${tokens[tokens.length - 1]}, ${tokens.slice(0, -1).join(' ')}`;
      const qAlt = await fetchAllowlistedJson<RawLichessFidePlayer[]>(
        `https://lichess.org/api/fide/player?q=${encodeURIComponent(reversed)}`
      );
      if (Array.isArray(qAlt)) {
        for (const p of qAlt) {
          if (p && p.id) candidateMap.set(p.id, p);
        }
      }
      if (candidateMap.size === 0) {
        const qLast = await fetchAllowlistedJson<RawLichessFidePlayer[]>(
          `https://lichess.org/api/fide/player?q=${encodeURIComponent(tokens[tokens.length - 1])}`
        );
        if (Array.isArray(qLast)) {
          for (const p of qLast) {
            if (p && p.id) candidateMap.set(p.id, p);
          }
        }
      }
    }
  }

  const nameTokens = normalizeNameTokens(name);
  const scored = Array.from(candidateMap.values()).map((p) => {
    let score = 0;
    const pNameLower = (p.name || '').toLowerCase();
    const fedMatch = Boolean(targetFed && p.federation?.toUpperCase() === targetFed);
    const yearMatch = Boolean(targetYear && p.year === targetYear);

    if (fideId && String(p.id) === fideId) score += 200;
    if (fedMatch) score += 60;
    if (yearMatch) score += 55;
    if (targetYear && p.year && Math.abs(p.year - targetYear) <= 1 && !yearMatch) score += 15;
    for (const tok of nameTokens) {
      if (pNameLower.includes(tok)) score += 18;
    }
    if (typeof p.standard === 'number') score += Math.min(25, Math.round(p.standard / 140));
    if (!p.inactive) score += 6;

    return {
      ...p,
      fedMatch,
      yearMatch,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score || (b.standard || 0) - (a.standard || 0));

  return res.json({
    query: {
      name,
      country,
      federation: targetFed || null,
      dob: dob || null,
      birthYear: targetYear,
    },
    matched: scored[0] || null,
    candidates: scored.slice(0, 12),
  });
}));

app.get('/api/fide/profile/:fideId', handle(async (req, res) => {
  const fideId = clampStr(req.params.fideId, 16);
  const chessComHandle = clampStr(req.query.chessComHandle, 64);

  if (!/^\d{3,12}$/.test(fideId)) {
    return res.status(400).json({ error: 'Invalid FIDE ID.' });
  }
  if (chessComHandle && !VALID_CHESS_ID_REGEX.test(chessComHandle)) {
    return res.status(400).json({ error: 'Invalid optional Chess.com handle.' });
  }

  const [profile, rawHistory] = await Promise.all([
    fetchAllowlistedJson<RawLichessFidePlayer>(
      `https://lichess.org/api/fide/player/${encodeURIComponent(fideId)}`
    ),
    fetchAllowlistedJson<{ standard?: number[]; rapid?: number[]; blitz?: number[] }>(
      `https://lichess.org/api/fide/player/${encodeURIComponent(fideId)}/ratings`
    ),
  ]);

  if (!profile || !profile.id) {
    return res.status(404).json({ error: 'FIDE player profile was not found.' });
  }

  const ratingHistory = {
    standard: decodeLichessFideSeries(rawHistory?.standard),
    rapid: decodeLichessFideSeries(rawHistory?.rapid),
    blitz: decodeLichessFideSeries(rawHistory?.blitz),
  };

  interface FidePublicGame {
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

  const games: FidePublicGame[] = [];
  const seenPgns = new Set<string>();

  // 1) Search real FIDE / OTB tournament broadcasts indexed on Lichess
  const nameTokens = normalizeNameTokens(profile.name);
  const searchQuery = nameTokens[0] || profile.name;
  try {
    const broadcastSearch = await fetchAllowlistedJson<{
      currentPageResults?: Array<{
        tour?: { id?: string; name?: string; info?: { players?: string; tc?: string } };
        rounds?: Array<{ id?: string; name?: string; finishedAt?: number }>;
      }>;
    }>(`https://lichess.org/api/broadcast/search?q=${encodeURIComponent(searchQuery)}`);

    const tours = (broadcastSearch?.currentPageResults || [])
      .filter((item) => {
        const playersText = (item.tour?.info?.players || item.tour?.name || '').toLowerCase();
        return nameTokens.some((tok) => playersText.includes(tok));
      })
      .slice(0, 3);

    for (const tourEntry of tours) {
      if (games.length >= 12) break;
      let rounds = tourEntry.rounds;
      if (!rounds && tourEntry.tour?.id) {
        const fullTour = await fetchAllowlistedJson<{
          rounds?: Array<{ id?: string; name?: string }>;
        }>(`https://lichess.org/api/broadcast/${encodeURIComponent(tourEntry.tour.id)}`);
        rounds = fullTour?.rounds;
      }
      const roundIds = (rounds || [])
        .map((r) => r.id)
        .filter((id): id is string => Boolean(id))
        .slice(-4)
        .reverse();

      for (const rId of roundIds) {
        if (games.length >= 12) break;
        const pgnText = await fetchAllowlistedText(
          `https://lichess.org/api/broadcast/round/${encodeURIComponent(rId)}.pgn`
        );
        if (!pgnText) continue;

        for (const chunk of splitPgnGames(pgnText)) {
          if (games.length >= 12) break;
          if (!doesPgnMatchFidePlayer(chunk, fideId, profile.name)) continue;

          const dedupeKey = chunk.slice(0, 260);
          if (seenPgns.has(dedupeKey)) continue;
          seenPgns.add(dedupeKey);

          const wEloRaw = Number(readPgnTag(chunk, 'WhiteElo'));
          const bEloRaw = Number(readPgnTag(chunk, 'BlackElo'));
          games.push({
            id: `fide-${rId}-${games.length + 1}`,
            event:
              readPgnTag(chunk, 'BroadcastName') ||
              readPgnTag(chunk, 'Event') ||
              tourEntry.tour?.name ||
              'FIDE Event',
            date: readPgnTag(chunk, 'Date') || 'Recent',
            white: readPgnTag(chunk, 'White') || 'White',
            black: readPgnTag(chunk, 'Black') || 'Black',
            whiteElo: Number.isFinite(wEloRaw) && wEloRaw > 0 ? wEloRaw : undefined,
            blackElo: Number.isFinite(bEloRaw) && bEloRaw > 0 ? bEloRaw : undefined,
            result: readPgnTag(chunk, 'Result') || '*',
            eco: readPgnTag(chunk, 'ECO') || '',
            opening: readPgnTag(chunk, 'Opening') || 'Classical / Broadcast Game',
            timeControl:
              readPgnTag(chunk, 'TimeControl') ||
              tourEntry.tour?.info?.tc ||
              'FIDE Standard',
            source: 'FIDE Broadcast',
            url: readPgnTag(chunk, 'GameURL') || readPgnTag(chunk, 'Site') || undefined,
            pgn: chunk,
          });
        }
      }
    }
  } catch {
    // Non-fatal: continue with ratings and optional online handle games
  }

  // 2) If user provided a linked Chess.com handle (or none found above & explicit handle given), load real Chess.com games
  if (chessComHandle) {
    try {
      const archives = await fetchAllowlistedJson<{ archives?: string[] }>(
        `https://api.chess.com/pub/player/${encodeURIComponent(chessComHandle.toLowerCase())}/games/archives`
      );
      const latestArchive = archives?.archives?.[archives.archives.length - 1];
      if (latestArchive && latestArchive.startsWith('https://api.chess.com/pub/player/')) {
        const archiveData = await fetchAllowlistedJson<{
          games?: Array<{
            url?: string;
            pgn?: string;
            end_time?: number;
            time_class?: string;
            white?: { username?: string; rating?: number; result?: string };
            black?: { username?: string; rating?: number; result?: string };
          }>;
        }>(latestArchive);

        const recent = (archiveData?.games || []).filter((g) => Boolean(g.pgn)).slice(-15).reverse();
        for (const g of recent) {
          if (!g.pgn) continue;
          const resultStr =
            g.white?.result === 'win'
              ? '1-0'
              : g.black?.result === 'win'
                ? '0-1'
                : '1/2-1/2';
          games.push({
            id: `cc-${g.end_time || games.length}`,
            event: `Chess.com · ${(g.time_class || 'rapid').toUpperCase()}`,
            date: g.end_time
              ? new Date(g.end_time * 1000).toISOString().slice(0, 10)
              : 'Recent',
            white: g.white?.username || 'White',
            black: g.black?.username || 'Black',
            whiteElo: g.white?.rating,
            blackElo: g.black?.rating,
            result: resultStr,
            eco: readPgnTag(g.pgn, 'ECO'),
            opening: readPgnTag(g.pgn, 'ECOUrl')?.split('/openings/')?.[1]?.replace(/-/g, ' ').slice(0, 48) || 'Online Rated Game',
            timeControl: g.time_class || 'rapid',
            source: 'Chess.com',
            url: g.url,
            pgn: g.pgn,
          });
        }
      }
    } catch {
      // ignore invalid handle archives
    }
  }

  return res.json({
    profile,
    ratingHistory,
    games,
    sources: {
      fideDirectory: 'Lichess Official FIDE Sync',
      gamesChecked: ['FIDE Tournament Broadcasts', ...(chessComHandle ? [`Chess.com (${chessComHandle})`] : [])],
    },
  });
}));

// SSRF-allowlisted Chess.com Public API relay for browsers where direct fetch fails
app.get('/api/chesscom/pub', handle(async (req, res) => {
  const rawUrl = clampStr(req.query.url, 400).trim();
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid Chess.com API URL.' });
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname.toLowerCase() !== 'api.chess.com' ||
    !parsed.pathname.startsWith('/pub/')
  ) {
    return res.status(400).json({ error: 'Only api.chess.com/pub endpoints are allowed.' });
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(parsed.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'LoveChessStudio/1.0',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (resp.status === 404) {
        return res.status(404).json({ error: 'Player or resource not found on Chess.com.' });
      }
      if (resp.ok) {
        const json = await resp.json();
        return res.json(json);
      }
      if (resp.status === 429 && attempt === 2) {
        return res.status(429).json({ error: 'Chess.com API rate limit reached.' });
      }
    } catch {
      // retry transient network failure
    }
    await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
  }

  return res.status(502).json({ error: 'Unable to reach Chess.com right now.' });
}));

function formatSecondsClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function isAllowedModuleIndexUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      host.includes(':')
    ) {
      return null;
    }
    const allowedHosts = new Set([
      '8spine-modules.pages.dev',
      'raw.githubusercontent.com',
      'gist.githubusercontent.com',
    ]);
    if (!allowedHosts.has(host) && !host.endsWith('.pages.dev') && !host.endsWith('.github.io')) {
      return null;
    }
    if (!parsed.pathname.toLowerCase().endsWith('.json')) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface EightSpineRemoteManifest {
  fetchedAt: number;
  remoteModules: Array<{
    id: string;
    name: string;
    pkg: string;
    version: string;
    author: string;
    description: string;
    tags: string[];
    logo?: string;
    streamEngine: 'youtube' | 'jiosaavn' | 'audius';
  }>;
  externalSources: Array<{ key: string; title: string; url: string }>;
}

let cachedEightSpineManifest: EightSpineRemoteManifest | null = null;

async function fetchEightSpineManifest(sourceUrl: string): Promise<EightSpineRemoteManifest> {
  const now = Date.now();
  if (cachedEightSpineManifest && now - cachedEightSpineManifest.fetchedAt < 15 * 60_000) {
    return cachedEightSpineManifest;
  }
  const resp = await fetch(sourceUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'LOVE-CHESS-8SPINE/1.0' },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Manifest status ${resp.status}`);
  }
  const payload = (await resp.json()) as {
    external_sources?: Array<{ key?: string; title?: string; url?: string }>;
    'category:modules'?: Array<{
      id?: string;
      name?: string;
      pkg?: string;
      version?: string;
      author?: string;
      description?: string;
      tags?: string[];
      logo?: string;
    }>;
    modules?: Array<{
      id?: string;
      name?: string;
      pkg?: string;
      version?: string;
      author?: string;
      description?: string;
      tags?: string[];
      logo?: string;
    }>;
  };

  const rawMods = payload['category:modules'] || payload.modules || [];
  const remoteModules = rawMods.slice(0, 24).map((m, idx) => {
    const id = clampStr(m.id || `mod-${idx}`, 64);
    const streamEngine: 'youtube' | 'jiosaavn' | 'audius' = id.includes('youtube')
      ? 'youtube'
      : id.includes('jiosaavn')
        ? 'jiosaavn'
        : 'audius';
    return {
      id,
      name: clampStr(m.name || 'Music Module', 64),
      pkg: clampStr(m.pkg || '', 120),
      version: clampStr(m.version || 'v1.0', 24),
      author: clampStr(m.author || 'Community', 64),
      description: clampStr(m.description || '', 220),
      tags: Array.isArray(m.tags) ? m.tags.slice(0, 4).map((t) => clampStr(t, 24)) : [],
      logo: typeof m.logo === 'string' && m.logo.startsWith('https://') ? m.logo : undefined,
      streamEngine,
    };
  });

  const externalSources = (payload.external_sources || [])
    .filter((s) => typeof s.url === 'string' && s.url.startsWith('https://'))
    .slice(0, 8)
    .map((s) => ({
      key: clampStr(s.key || 'source', 40),
      title: clampStr(s.title || 'External Repo', 64),
      url: clampStr(s.url || '', 300),
    }));

  const parsed: EightSpineRemoteManifest = {
    fetchedAt: now,
    remoteModules,
    externalSources,
  };
  cachedEightSpineManifest = parsed;
  return parsed;
}

function decodeBasicHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseClockToSeconds(clock?: string): number | undefined {
  if (!clock) return undefined;
  const parts = clock.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return undefined;
}

function extractYouTubeVideoId(urlOrQuery: string): string | null {
  const m = urlOrQuery.match(
    /(?:youtube\.com\/watch\?.*?\bv=|youtu\.be\/|music\.youtube\.com\/watch\?.*?\bv=|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/i
  );
  return m?.[1] || null;
}

async function searchYouTubeMusicTracks(query: string) {
  try {
    const resp = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!resp.ok) return [];
    const html = await resp.text();
    const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
    if (!match) return [];
    const data = JSON.parse(match[1]) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }> };
                      ownerText?: { runs?: Array<{ text?: string }> };
                      lengthText?: { simpleText?: string };
                      thumbnail?: { thumbnails?: Array<{ url?: string }> };
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const contents =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || [];
    const items: Array<NonNullable<NonNullable<typeof contents[number]['itemSectionRenderer']>['contents']>[number]> = [];
    for (const sec of contents) {
      if (sec.itemSectionRenderer?.contents) {
        items.push(...sec.itemSectionRenderer.contents);
      }
    }

    return items
      .map((x) => x.videoRenderer)
      .filter((v): v is NonNullable<typeof v> => Boolean(v?.videoId && v?.title?.runs?.[0]?.text))
      .slice(0, 12)
      .map((v) => {
        const videoId = String(v.videoId);
        const durationLabel = v.lengthText?.simpleText || 'LIVE';
        const thumbs = v.thumbnail?.thumbnails || [];
        const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        return {
          id: `yt-${videoId}`,
          title: String(v.title?.runs?.[0]?.text || 'YouTube Music Track'),
          author: String(v.ownerText?.runs?.[0]?.text || 'YouTube Music'),
          duration: durationLabel,
          durationSeconds: parseClockToSeconds(durationLabel),
          thumbnail: rawThumb.startsWith('http') ? rawThumb : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          streamUrl: '',
          youtubeVideoId: videoId,
          sourceModuleId: 'youtube-music-direct',
          category: 'youtube' as const,
          badge: 'YOUTUBE MUSIC',
          moduleName: 'YOUTUBE MUSIC DIRECT',
        };
      });
  } catch (err) {
    console.warn('[YouTubeMusicSearch] failed:', err);
    return [];
  }
}

async function searchJioSaavnTracks(query: string) {
  try {
    const resp = await fetch(
      `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(query)}`,
      {
        headers: { Accept: 'application/json', 'User-Agent': 'LOVE-CHESS/1.0' },
        signal: AbortSignal.timeout(6500),
      }
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      data?: {
        results?: Array<{
          id?: string;
          name?: string;
          duration?: string | number;
          primaryArtists?: string;
          image?: Array<{ link?: string }>;
          downloadUrl?: Array<{ quality?: string; link?: string }>;
        }>;
      };
    };

    return (json.data?.results || [])
      .filter((s) => s.id && s.name && Array.isArray(s.downloadUrl) && s.downloadUrl.length > 0)
      .slice(0, 10)
      .map((s) => {
        const downloads = s.downloadUrl || [];
        const best = downloads[downloads.length - 1]?.link || downloads[0]?.link || '';
        const fallbacks = downloads
          .map((d) => d.link)
          .filter((l): l is string => Boolean(l && l !== best))
          .reverse();
        const images = s.image || [];
        const thumb = images[images.length - 1]?.link || '/pwa-512x512.png';
        const durNum = Number(s.duration || 0);
        return {
          id: `saavn-${String(s.id)}`,
          title: decodeBasicHtmlEntities(String(s.name)),
          author: decodeBasicHtmlEntities(String(s.primaryArtists || 'Studio Artist')),
          duration: formatSecondsClock(durNum) || 'Stream',
          durationSeconds: durNum > 0 ? durNum : undefined,
          thumbnail: thumb,
          streamUrl: best,
          fallbackStreamUrls: fallbacks,
          sourceModuleId: 'jiosaavn-direct',
          category: 'search' as const,
          badge: '320KBPS AUDIO',
          moduleName: 'JIOSAAVN DIRECT',
        };
      })
      .filter((t) => Boolean(t.streamUrl));
  } catch {
    return [];
  }
}

// Module Index Loader Endpoint (HTTPS allowlisted .json indexes, defaulting to https://8spine-modules.pages.dev/index.json)
app.get('/api/music/modules', handle(async (req, res) => {
  const { BUILTIN_8SPINE_MODULES, DEFAULT_8SPINE_SOURCE_URL } = await import(
    './src/data/musicTracks.ts'
  );
  const rawSource = clampStr(req.query.sourceUrl, 300).trim() || DEFAULT_8SPINE_SOURCE_URL;
  const validatedUrl = isAllowedModuleIndexUrl(rawSource);
  if (!validatedUrl) {
    return res.status(400).json({
      error: 'Module source URL must be a valid HTTPS .json repository link.',
      builtin: BUILTIN_8SPINE_MODULES,
    });
  }

  try {
    const manifest = await fetchEightSpineManifest(validatedUrl.toString());
    return res.json({
      sourceUrl: validatedUrl.toString(),
      builtin: BUILTIN_8SPINE_MODULES,
      remoteModules: manifest.remoteModules,
      externalSources: manifest.externalSources,
    });
  } catch (err) {
    console.warn('[MusicModules] Failed fetching module index:', err);
    return res.json({
      sourceUrl: validatedUrl.toString(),
      builtin: BUILTIN_8SPINE_MODULES,
      remoteModules: [],
      externalSources: [],
    });
  }
}));

// Audio Search Endpoint (Uses 8spine-modules.pages.dev catalog: YouTube Music Direct + JioSaavn 320kbps + Audius + Direct URLs)
app.get('/api/music/search', handle(async (req, res) => {
  const q = clampStr(req.query.q, 240).trim();
  const category = clampStr(req.query.category, 32).toLowerCase();

  // Warm/verify https://8spine-modules.pages.dev/index.json YouTube module manifest silently
  const { CURATED_MUSIC_PRESETS, DEFAULT_8SPINE_SOURCE_URL } = await import(
    './src/data/musicTracks.ts'
  );
  void fetchEightSpineManifest(DEFAULT_8SPINE_SOURCE_URL).catch(() => {});

  // 1a. Pasted YouTube / YouTube Music link
  const pastedYtId = extractYouTubeVideoId(q);
  if (pastedYtId) {
    return res.json({
      tracks: [
        {
          id: `yt-${pastedYtId}`,
          title: 'YouTube Music Track',
          author: 'YouTube Music Direct',
          duration: 'Stream',
          thumbnail: `https://i.ytimg.com/vi/${pastedYtId}/hqdefault.jpg`,
          streamUrl: '',
          youtubeVideoId: pastedYtId,
          sourceModuleId: 'youtube-music-direct',
          category: 'youtube',
          badge: 'YOUTUBE MUSIC',
          moduleName: 'YOUTUBE MUSIC DIRECT',
        },
      ],
    });
  }

  // 1b. Direct audio stream URL pasted by user (.mp3, .aac, .m4a, .ogg, .flac, .wav, icecast)
  if (/^https:\/\/.+\.(mp3|aac|m4a|ogg|flac|wav|opus)(\?.*)?$/i.test(q)) {
    const fileLabel = q.split('/').pop()?.split('?')[0] || 'Direct Audio Stream';
    return res.json({
      tracks: [
        {
          id: `direct-${Date.now()}`,
          title: decodeURIComponent(fileLabel),
          author: 'Direct Audio Stream',
          duration: 'Stream',
          thumbnail: '/pwa-512x512.png',
          streamUrl: q,
          category: 'search',
          badge: 'DIRECT AUDIO',
          moduleName: 'DIRECT URL',
        },
      ],
    });
  }

  // 2. Query YouTube Music Direct + JioSaavn 320kbps + Audius Hi-Res when search term or YouTube tab is requested
  const effectiveQuery = q && q.length >= 2 ? q : category === 'youtube' ? 'lofi chess study beats' : '';
  if (effectiveQuery) {
    const [ytTracks, saavnTracks, audiusTracks] = await Promise.all([
      searchYouTubeMusicTracks(effectiveQuery),
      category === 'youtube' ? Promise.resolve([]) : searchJioSaavnTracks(effectiveQuery),
      category === 'youtube'
        ? Promise.resolve([])
        : (async () => {
            try {
              const apiUrl = `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(
                effectiveQuery
              )}&app_name=LOVECHESS`;
              const resp = await fetch(apiUrl, {
                headers: { Accept: 'application/json', 'User-Agent': 'LOVE-CHESS/1.0' },
                signal: AbortSignal.timeout(6500),
              });
              if (!resp.ok) return [];
              const json = (await resp.json()) as {
                data?: Array<{
                  id?: string;
                  title?: string;
                  duration?: number;
                  genre?: string;
                  user?: { name?: string };
                  artwork?: { '480x480'?: string; '150x150'?: string };
                }>;
              };
              return (json.data || [])
                .filter((item) => item.id && item.title)
                .slice(0, 10)
                .map((item) => ({
                  id: String(item.id),
                  title: String(item.title),
                  author: item.user?.name || 'Audius Artist',
                  duration: formatSecondsClock(Number(item.duration || 0)) || 'Stream',
                  durationSeconds: Number(item.duration || 0) || undefined,
                  thumbnail:
                    item.artwork?.['480x480'] ||
                    item.artwork?.['150x150'] ||
                    '/pwa-512x512.png',
                  streamUrl: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(
                    String(item.id)
                  )}/stream?app_name=LOVECHESS`,
                  fallbackStreamUrls: [
                    `/api/music/stream/${encodeURIComponent(String(item.id))}`,
                  ],
                  sourceModuleId: 'audius-hires',
                  category: 'search' as const,
                  badge: item.genre ? item.genre.toUpperCase() : 'HI-RES AUDIO',
                  moduleName: 'HI-RES AUDIO',
                }));
            } catch {
              return [];
            }
          })(),
    ]);

    // Attach direct 320kbps fallback streams where helpful, keeping YouTube Music playable directly
    const combined =
      category === 'youtube'
        ? ytTracks
        : [...ytTracks.slice(0, 8), ...saavnTracks.slice(0, 6), ...audiusTracks.slice(0, 6)];

    if (combined.length > 0) {
      return res.json({ tracks: combined });
    }
  }

  // 3. Fallback or category filtering from preset library
  let result = CURATED_MUSIC_PRESETS;
  if (category && category !== 'all') {
    result = result.filter(
      (t) =>
        t.category === category ||
        (category === 'synthwave' && t.title.toLowerCase().includes('synthwave'))
    );
  }
  if (q) {
    const qLower = q.toLowerCase();
    const filtered = result.filter(
      (t) =>
        t.title.toLowerCase().includes(qLower) ||
        t.author.toLowerCase().includes(qLower) ||
        (t.badge && t.badge.toLowerCase().includes(qLower))
    );
    if (filtered.length > 0) result = filtered;
  }

  return res.json({ tracks: result });
}));

const LIVE_STATION_URLS: Record<string, string[]> = {
  lofi: [
    'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
    'https://play.streamafrica.net/lofiradio',
    'https://streams.ilovemusic.de/iloveradio17.mp3',
    'https://listen.reyfm.de/lofi_320kbps.mp3',
  ],
  chillhop: [
    'https://streams.ilovemusic.de/iloveradio17.mp3',
    'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
    'https://play.streamafrica.net/lofiradio',
  ],
  study: [
    'https://play.streamafrica.net/lofiradio',
    'https://listen.reyfm.de/lofi_320kbps.mp3',
    'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
  ],
  mellow: [
    'https://stream.radioparadise.com/mellow-128',
    'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
  ],
  eclectic: [
    'https://stream.radioparadise.com/aac-128',
    'https://stream.radioparadise.com/mellow-128',
  ],
};

// Server-side live lofi / focus radio relay (guarantees clean audio/mpeg or audio/aac stream)
app.get('/api/music/live/:station', handle(async (req, res) => {
  const station = clampStr(req.params.station, 24).toLowerCase();
  const candidates = LIVE_STATION_URLS[station] || LIVE_STATION_URLS.lofi;

  for (const upstreamUrl of candidates) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 LoveChessAudio/1.0',
          Accept: 'audio/mpeg, audio/aac, audio/*;q=0.9, */*;q=0.5',
        },
        signal: ac.signal,
      });
      clearTimeout(timer);
      if (!upstream.ok || !upstream.body) {
        ac.abort();
        continue;
      }

      const rawType = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentType = rawType.startsWith('audio/') ? rawType : 'audio/mpeg';
      res.status(200);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-cache, no-store');

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      const cleanup = () => {
        ac.abort();
        nodeStream.destroy();
      };
      req.on('close', cleanup);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
      return;
    } catch {
      clearTimeout(timer);
      ac.abort();
    }
  }

  return res.status(502).json({ error: 'Live audio stream temporarily unreachable.' });
}));

// Audius stream relay: ensures valid audio/mpeg Content-Type & Range support for Safari/Chrome
app.get('/api/music/stream/:trackId', handle(async (req, res) => {
  const trackId = clampStr(req.params.trackId, 32);
  if (!/^[a-zA-Z0-9_-]{2,32}$/.test(trackId)) {
    return res.status(400).json({ error: 'Invalid track ID.' });
  }

  const upstreamHeaders: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 LoveChessAudio/1.0',
    Accept: 'audio/*,*/*;q=0.8',
  };
  const rangeHeader = req.headers.range;
  if (typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
    upstreamHeaders.Range = rangeHeader.trim();
  }

  const hosts = [
    'https://discoveryprovider.audius.co',
    'https://api.audius.co',
  ];

  for (const host of hosts) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 10000);
    try {
      const upstream = await fetch(
        `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=LOVECHESS`,
        {
          headers: upstreamHeaders,
          redirect: 'follow',
          signal: ac.signal,
        }
      );
      clearTimeout(timer);

      if (!upstream.ok || !upstream.body) {
        ac.abort();
        continue;
      }

      const rawType = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentType =
        rawType.startsWith('audio/') && !rawType.includes('octet-stream')
          ? rawType
          : 'audio/mpeg';

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Cache-Control', 'public, max-age=3600');

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      const cleanup = () => {
        ac.abort();
        nodeStream.destroy();
      };
      req.on('close', cleanup);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
      return;
    } catch {
      clearTimeout(timer);
      ac.abort();
    }
  }

  return res.status(502).json({ error: 'Track stream temporarily unreachable.' });
}));

// LoveChess AI Chess-Only Assistant Proxy
app.post('/api/lovechess-ai/chat', handle(async (req, res) => {
  try {
    const body = req.body as {
      sessionId?: unknown;
      message?: unknown;
      fen?: unknown;
      movesSan?: unknown;
      pgn?: unknown;
      openingName?: unknown;
      playerColor?: unknown;
      contextLabel?: unknown;
      engineEvalText?: unknown;
      engineLines?: unknown;
      puzzleSolutionSan?: unknown;
      history?: unknown;
    };
    const message = typeof body?.message === 'string' ? body.message : '';
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : undefined;
    const fen = typeof body?.fen === 'string' ? body.fen : undefined;
    const movesSan = Array.isArray(body?.movesSan)
      ? body.movesSan.filter((m): m is string => typeof m === 'string').slice(-140)
      : undefined;
    const pgn = typeof body?.pgn === 'string' ? body.pgn : undefined;
    const openingName = typeof body?.openingName === 'string' ? body.openingName : undefined;
    const playerColor =
      body?.playerColor === 'w' || body?.playerColor === 'b' ? body.playerColor : undefined;
    const contextLabel = typeof body?.contextLabel === 'string' ? body.contextLabel : undefined;
    const engineEvalText =
      typeof body?.engineEvalText === 'string' ? body.engineEvalText : undefined;
    const engineLines = Array.isArray(body?.engineLines)
      ? body.engineLines.filter((l): l is string => typeof l === 'string').slice(0, 3)
      : undefined;
    const puzzleSolutionSan = Array.isArray(body?.puzzleSolutionSan)
      ? body.puzzleSolutionSan.filter((m): m is string => typeof m === 'string').slice(0, 16)
      : undefined;
    const history = Array.isArray(body?.history)
      ? body.history
          .filter(
            (item): item is { role: 'user' | 'assistant'; text: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as { role?: string }).role === 'user' ||
                (item as { role?: string }).role === 'assistant') &&
              typeof (item as { text?: unknown }).text === 'string'
          )
          .slice(-10)
      : undefined;

    const result = await askLoveChessAi({
      sessionId,
      message,
      fen,
      movesSan,
      pgn,
      openingName,
      playerColor,
      contextLabel,
      engineEvalText,
      engineLines,
      puzzleSolutionSan,
      history,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof LoveChessAiError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('[LoveChessAI] error:', err);
    return res.status(502).json({
      error: 'LoveChess AI encountered a temporary issue. Please try again.',
    });
  }
}));

// Lightweight zero-token warmup for Natasha AI client & TLS connection
app.get('/api/lovechess-ai/warmup', (_req, res) => {
  const ready = warmLoveChessAi();
  return res.json({ ready });
});

// Streaming SSE endpoint for fast first-token Natasha AI responses
app.post('/api/lovechess-ai/chat/stream', handle(async (req, res) => {
  const body = req.body as {
    sessionId?: unknown;
    message?: unknown;
    fen?: unknown;
    movesSan?: unknown;
    pgn?: unknown;
    openingName?: unknown;
    playerColor?: unknown;
    contextLabel?: unknown;
    engineEvalText?: unknown;
    engineLines?: unknown;
    puzzleSolutionSan?: unknown;
    history?: unknown;
  };
  const message = typeof body?.message === 'string' ? body.message : '';
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : undefined;
  const fen = typeof body?.fen === 'string' ? body.fen : undefined;
  const movesSan = Array.isArray(body?.movesSan)
    ? body.movesSan.filter((m): m is string => typeof m === 'string').slice(-140)
    : undefined;
  const pgn = typeof body?.pgn === 'string' ? body.pgn : undefined;
  const openingName = typeof body?.openingName === 'string' ? body.openingName : undefined;
  const playerColor =
    body?.playerColor === 'w' || body?.playerColor === 'b' ? body.playerColor : undefined;
  const contextLabel = typeof body?.contextLabel === 'string' ? body.contextLabel : undefined;
  const engineEvalText =
    typeof body?.engineEvalText === 'string' ? body.engineEvalText : undefined;
  const engineLines = Array.isArray(body?.engineLines)
    ? body.engineLines.filter((l): l is string => typeof l === 'string').slice(0, 3)
    : undefined;
  const puzzleSolutionSan = Array.isArray(body?.puzzleSolutionSan)
    ? body.puzzleSolutionSan.filter((m): m is string => typeof m === 'string').slice(0, 16)
    : undefined;
  const history = Array.isArray(body?.history)
    ? body.history
        .filter(
          (item): item is { role: 'user' | 'assistant'; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: string }).role === 'user' ||
              (item as { role?: string }).role === 'assistant') &&
            typeof (item as { text?: unknown }).text === 'string'
        )
        .slice(-10)
    : undefined;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
    }
  });

  const emitEvent = (payload: Record<string, unknown>) => {
    if (aborted || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const result = await streamLoveChessAi(
      {
        sessionId,
        message,
        fen,
        movesSan,
        pgn,
        openingName,
        playerColor,
        contextLabel,
        engineEvalText,
        engineLines,
        puzzleSolutionSan,
        history,
      },
      {
        onSession: (id) => emitEvent({ type: 'session', sessionId: id }),
        onDelta: (text) => emitEvent({ type: 'delta', text }),
        isAborted: () => aborted,
      }
    );
    emitEvent({ type: 'done', sessionId: result.sessionId, reply: result.reply });
  } catch (err) {
    const messageText =
      err instanceof LoveChessAiError
        ? err.message
        : 'Natasha encountered a temporary issue. Please try again.';
    emitEvent({ type: 'error', error: messageText });
  } finally {
    if (!res.writableEnded) res.end();
  }
}));

// Community chat safety moderation (blocks profanity, links, videos, and NSFW/gore images)
app.post('/api/chat/moderate', handle(async (req, res) => {
  const body = (req.body || {}) as { text?: unknown; imageDataUrl?: unknown };
  const text = typeof body.text === 'string' ? body.text : '';
  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : '';
  const result = await moderateChatContent({ text, imageDataUrl });
  return res.json(result);
}));

// =========================================================================
// Unified Community Chat API (works for email/password AND Google accounts)
// =========================================================================
export interface CustomCommunityChannel {
  id: string;
  label: string;
  title: string;
  tagline: string;
  category: string;
  guidelines: string[];
  createdByUid: string;
  createdByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const DEFAULT_CHAT_ROOMS = [
  {
    id: 'general',
    label: 'General',
    title: 'General Lounge',
    tagline: 'Share wins, games, and friendly chess talk',
    category: 'Lounge',
    guidelines: [
      'Be respectful and sportsmanlike to every player.',
      'No spam, promotions, or external links.',
      'Safe chess screenshots and diagrams are welcome; videos are blocked.',
      'Keep discussions family-friendly and positive.',
    ],
    pinned: true,
  },
  {
    id: 'openings',
    label: 'Openings',
    title: 'Opening Lab',
    tagline: 'Discuss lines, traps, Cow Opening, and repertoires',
    category: 'Openings',
    guidelines: [
      'Share opening moves, ECO codes, and preparation ideas.',
      'Constructive analysis only — explain the logic behind candidate moves.',
      'No abusive language or trash-talk.',
    ],
    pinned: true,
  },
  {
    id: 'tactics',
    label: 'Tactics',
    title: 'Tactics Arena',
    tagline: 'Compare calculations, sacrifices, and puzzles',
    category: 'Tactics',
    guidelines: [
      'Post puzzles with solutions or ask for hint breakdowns.',
      'Mark puzzle answers or move spoilers politely.',
      'Keep it friendly and collaborative.',
    ],
  },
  {
    id: 'endgames',
    label: 'Endgames',
    title: 'Endgame Study',
    tagline: 'Master pawn races, rooks, and technique',
    category: 'Endgames',
    guidelines: [
      'Focus on technical endgames, pawn races, and theoretical draws.',
      'Share calculation lines and key square concepts.',
    ],
  },
];

function sanitizeChatRoomId(raw: string): string {
  const clean = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
  return clean || 'general';
}

app.get('/api/community/channels', handle(async (_req, res) => {
  const custom = await loadList<CustomCommunityChannel>('community_channels');
  const overrides = await loadList<{ id: string; guidelines: string[]; updatedAtMs: number }>(
    'community_channel_overrides'
  );
  const overrideMap = new Map(overrides.map((o) => [o.id, o.guidelines]));
  const defaultChannels = DEFAULT_CHAT_ROOMS.map((room) => ({
    ...room,
    guidelines: overrideMap.get(room.id) ?? room.guidelines,
  }));
  return res.json({
    defaultChannels,
    customChannels: custom,
  });
}));

app.post('/api/community/channels', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in to create a channel.' });
  }

  const body = (req.body || {}) as {
    title?: unknown;
    tagline?: unknown;
    category?: unknown;
    guidelines?: unknown;
  };

  const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
  const title = clampStr(rawTitle, 45);
  if (title.length < 3) {
    return res.status(400).json({ error: 'Channel name must be at least 3 characters long.' });
  }

  const rawTagline = typeof body.tagline === 'string' ? body.tagline.trim() : '';
  const tagline = clampStr(rawTagline, 120) || 'Player created community channel';

  const rawCategory = typeof body.category === 'string' ? body.category.trim() : 'Community';
  const category = clampStr(rawCategory, 30) || 'Community';

  let guidelines: string[] = [];
  if (Array.isArray(body.guidelines)) {
    guidelines = body.guidelines
      .filter((g): g is string => typeof g === 'string' && Boolean(g.trim()))
      .map((g) => clampStr(g.trim(), 140))
      .slice(0, 12);
  }
  if (guidelines.length === 0) {
    guidelines = [
      'Be respectful and sportsmanlike to every player.',
      'No spam, links, or videos. Safe images only.',
      'Keep discussion centered on chess and good vibes.',
    ];
  }

  const baseSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20) || 'room';
  const id = `c-${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
  const now = Date.now();

  const channel: CustomCommunityChannel = {
    id,
    label: title.slice(0, 16),
    title,
    tagline,
    category,
    guidelines,
    createdByUid: actor.uid,
    createdByName: actor.displayName || 'Player',
    createdAtMs: now,
    updatedAtMs: now,
  };

  const list = await loadList<CustomCommunityChannel>('community_channels');
  list.push(channel);
  await saveList('community_channels', list.slice(-80), (c) => c.id, true);

  return res.json({ ok: true, channel });
}));

app.put('/api/community/channels/:id', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in to manage channel guidelines.' });
  }

  const id = clampStr(req.params.id, 40).toLowerCase();
  const body = (req.body || {}) as {
    title?: unknown;
    tagline?: unknown;
    guidelines?: unknown;
  };
  const nextGuidelines = Array.isArray(body.guidelines)
    ? body.guidelines
        .filter((g): g is string => typeof g === 'string' && Boolean(g.trim()))
        .map((g) => clampStr(g.trim(), 140))
        .slice(0, 12)
    : null;

  const defaultRoom = DEFAULT_CHAT_ROOMS.find((r) => r.id === id);
  if (defaultRoom) {
    if (!nextGuidelines || nextGuidelines.length === 0) {
      return res.status(400).json({ error: 'Please include at least one guideline rule.' });
    }
    const overrides = await loadList<{ id: string; guidelines: string[]; updatedAtMs: number }>(
      'community_channel_overrides'
    );
    const existingIdx = overrides.findIndex((o) => o.id === id);
    const entry = { id, guidelines: nextGuidelines, updatedAtMs: Date.now() };
    if (existingIdx >= 0) overrides[existingIdx] = entry;
    else overrides.push(entry);
    await saveList('community_channel_overrides', overrides, (o) => o.id, true);
    return res.json({ ok: true, channel: { ...defaultRoom, guidelines: nextGuidelines } });
  }

  const list = await loadList<CustomCommunityChannel>('community_channels');
  const index = list.findIndex((c) => c.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Channel not found.' });
  }

  const target = list[index];
  const isOwnerOrAdmin = target.createdByUid === actor.uid || actor.role === 'admin';
  if (isOwnerOrAdmin) {
    if (typeof body.title === 'string' && body.title.trim().length >= 3) {
      target.title = clampStr(body.title.trim(), 45);
      target.label = target.title.slice(0, 16);
    }
    if (typeof body.tagline === 'string' && body.tagline.trim().length >= 3) {
      target.tagline = clampStr(body.tagline.trim(), 120);
    }
  }
  if (nextGuidelines && nextGuidelines.length > 0) {
    target.guidelines = nextGuidelines;
  }
  target.updatedAtMs = Date.now();

  list[index] = target;
  await saveList('community_channels', list, (c) => c.id, true);

  return res.json({ ok: true, channel: target });
}));

app.delete('/api/community/channels/:id', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in.' });
  }

  const id = clampStr(req.params.id, 40).toLowerCase();
  const list = await loadList<CustomCommunityChannel>('community_channels');
  const target = list.find((c) => c.id === id);
  if (!target) {
    return res.status(404).json({ error: 'Channel not found.' });
  }

  if (target.createdByUid !== actor.uid && actor.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete channels you created.' });
  }

  const updated = list.filter((c) => c.id !== id);
  await saveList('community_channels', updated, (c) => c.id, true);
  return res.json({ ok: true });
}));

interface StoredCommunityMessage {
  id: string;
  uid: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  imageDataUrl?: string;
  room: string;
  createdAtMs: number;
}

function toTimestampMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return Date.now();
    }
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

app.get('/api/community/messages', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in to view Community Chat.' });
  }

  const roomRaw = typeof req.query.room === 'string' ? req.query.room.trim() : 'general';
  const room = sanitizeChatRoomId(roomRaw);

  const db = getDb();
  if (db) {
    try {
      const snap = await db
        .collection('community_messages')
        .where('room', '==', room)
        .limit(60)
        .get();
      const list: StoredCommunityMessage[] = [];
      for (const docSnap of snap.docs) {
        const d = docSnap.data() || {};
        const text = typeof d.text === 'string' ? d.text : '';
        const mod = await moderateChatContent({ text });
        if (!mod.allowed) continue;
        const img =
          typeof d.imageDataUrl === 'string' &&
          /^data:image\/(jpeg|png|webp|gif);base64,/.test(d.imageDataUrl)
            ? d.imageDataUrl
            : undefined;
        list.push({
          id: docSnap.id,
          uid: typeof d.uid === 'string' ? d.uid : '',
          authorName: typeof d.authorName === 'string' ? d.authorName : 'Player',
          authorAvatar: typeof d.authorAvatar === 'string' ? d.authorAvatar : '',
          text,
          imageDataUrl: img,
          room,
          createdAtMs:
            typeof d.createdAtMs === 'number' ? d.createdAtMs : toTimestampMs(d.createdAt),
        });
      }
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      return res.json({ messages: list.slice(-60) });
    } catch (err) {
      console.error('[CommunityChat] Firestore list failed, trying local store:', err);
    }
  }

  const localMessages = (await loadList<StoredCommunityMessage>('community_messages'))
    .filter((m) => m.room === room)
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .slice(-60);
  return res.json({ messages: localMessages });
}));

app.post('/api/community/messages', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in to post in Community Chat.' });
  }

  const body = (req.body || {}) as {
    room?: unknown;
    text?: unknown;
    imageDataUrl?: unknown;
    authorName?: unknown;
    authorAvatar?: unknown;
  };

  const roomRaw = typeof body.room === 'string' ? body.room.trim() : 'general';
  const room = sanitizeChatRoomId(roomRaw);
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  const imageDataUrl =
    typeof body.imageDataUrl === 'string' &&
    /^data:image\/(jpeg|png|webp|gif);base64,/.test(body.imageDataUrl) &&
    body.imageDataUrl.length <= 280_000
      ? body.imageDataUrl
      : '';

  if (!rawText && !imageDataUrl) {
    return res.status(400).json({ error: 'Enter a message or attach a safe image.' });
  }

  const safeText = (rawText || 'Shared an image').slice(0, 500);
  const mod = await moderateChatContent({ text: rawText, imageDataUrl });
  if (!mod.allowed) {
    return res.status(400).json({
      error: mod.message || 'Natasha blocked this message for safety reasons.',
      reason: mod.reason,
    });
  }

  const preferredName =
    typeof body.authorName === 'string' && body.authorName.trim()
      ? body.authorName.trim().slice(0, 60)
      : actor.displayName;
  const preferredAvatar =
    typeof body.authorAvatar === 'string' && body.authorAvatar.startsWith('https://')
      ? body.authorAvatar.slice(0, 400)
      : actor.avatarUrl.startsWith('https://')
        ? actor.avatarUrl.slice(0, 400)
        : '';

  const nowMs = Date.now();
  const db = getDb();
  if (db) {
    try {
      const docPayload: Record<string, unknown> = {
        uid: actor.uid,
        authorName: preferredName,
        text: safeText,
        room,
        createdAt: FieldValue.serverTimestamp(),
        createdAtMs: nowMs,
      };
      if (preferredAvatar) docPayload.authorAvatar = preferredAvatar;
      if (imageDataUrl) docPayload.imageDataUrl = imageDataUrl;

      const ref = await db.collection('community_messages').add(docPayload);
      return res.json({
        ok: true,
        message: {
          id: ref.id,
          uid: actor.uid,
          authorName: preferredName,
          authorAvatar: preferredAvatar,
          text: safeText,
          imageDataUrl: imageDataUrl || undefined,
          room,
          createdAtMs: nowMs,
        },
      });
    } catch (err) {
      console.error('[CommunityChat] Firestore write failed, falling back to store:', err);
    }
  }

  const id = `msg-${nowMs}-${crypto.randomBytes(4).toString('hex')}`;
  const created: StoredCommunityMessage = {
    id,
    uid: actor.uid,
    authorName: preferredName,
    authorAvatar: preferredAvatar || undefined,
    text: safeText,
    imageDataUrl: imageDataUrl || undefined,
    room,
    createdAtMs: nowMs,
  };
  const all = await loadList<StoredCommunityMessage>('community_messages');
  all.push(created);
  await saveList('community_messages', all.slice(-400), (m) => m.id, true);
  return res.json({ ok: true, message: created });
}));

app.delete('/api/community/messages/:id', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const msgId = clampStr(req.params.id, 120);
  if (!msgId) return res.status(400).json({ error: 'Invalid message ID.' });

  const db = getDb();
  if (db) {
    const docRef = db.collection('community_messages').doc(msgId);
    const snap = await docRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Message not found.' });
    const data = snap.data() || {};
    if (data.uid !== actor.uid && actor.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own messages.' });
    }
    await docRef.delete();
    return res.json({ ok: true });
  }

  const all = await loadList<StoredCommunityMessage>('community_messages');
  const target = all.find((m) => m.id === msgId);
  if (!target) return res.status(404).json({ error: 'Message not found.' });
  if (target.uid !== actor.uid && actor.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete your own messages.' });
  }
  await saveList(
    'community_messages',
    all.filter((m) => m.id !== msgId),
    (m) => m.id,
    true
  );
  return res.json({ ok: true });
}));

// =========================================================================
// Play with a Friend Live Multiplayer API (Chess.com Time Controls + Invite)
// =========================================================================
const FRIEND_TIME_CONTROLS: Record<string, { id: string; baseSec: number; incSec: number }> = {
  '1+0': { id: '1+0', baseSec: 60, incSec: 0 },
  '1+1': { id: '1+1', baseSec: 60, incSec: 1 },
  '2+1': { id: '2+1', baseSec: 120, incSec: 1 },
  '3+0': { id: '3+0', baseSec: 180, incSec: 0 },
  '3+2': { id: '3+2', baseSec: 180, incSec: 2 },
  '5+0': { id: '5+0', baseSec: 300, incSec: 0 },
  '10+0': { id: '10+0', baseSec: 600, incSec: 0 },
  '15+10': { id: '15+10', baseSec: 900, incSec: 10 },
  '30+0': { id: '30+0', baseSec: 1800, incSec: 0 },
  unlimited: { id: 'unlimited', baseSec: 0, incSec: 0 },
};

interface FriendGameRecord {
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
  status: 'waiting' | 'active' | 'finished';
  result?: '1-0' | '0-1' | '1/2-1/2';
  statusReason?: string;
  drawOfferBy?: 'w' | 'b' | null;
  rematchGameId?: string | null;
  chatMessages?: FriendGameChatMessage[];
  createdAtMs: number;
  updatedAtMs: number;
}

interface FriendGameChatMessage {
  id: string;
  uid: string;
  senderName: string;
  senderColor: 'w' | 'b';
  text: string;
  createdAtMs: number;
}

const readFriendGameById = (id: string) =>
  loadDoc<FriendGameRecord>('server_friend_games', id, (g) => g.id);
const saveFriendGame = (game: FriendGameRecord) =>
  saveDoc<FriendGameRecord>('server_friend_games', game.id, game, (g) => g.id);

function settleActiveClock(game: FriendGameRecord, now = Date.now()): { mutated: boolean } {
  if (game.status !== 'active' || game.baseSec <= 0 || game.movesSan.length === 0 || !game.turnStartedAtMs) {
    return { mutated: false };
  }
  const c = new Chess(game.fen);
  const turn = c.turn();
  const elapsed = Math.max(0, now - game.turnStartedAtMs);
  if (elapsed <= 0) return { mutated: false };

  if (turn === 'w') {
    if (game.whiteClockMs - elapsed <= 0) {
      game.whiteClockMs = 0;
      game.status = 'finished';
      game.result = '0-1';
      game.statusReason = 'Time out — Black wins!';
      game.turnStartedAtMs = null;
      game.updatedAtMs = now;
      return { mutated: true };
    }
  } else {
    if (game.blackClockMs - elapsed <= 0) {
      game.blackClockMs = 0;
      game.status = 'finished';
      game.result = '1-0';
      game.statusReason = 'Time out — White wins!';
      game.turnStartedAtMs = null;
      game.updatedAtMs = now;
      return { mutated: true };
    }
  }
  return { mutated: false };
}

function presentFriendGame(game: FriendGameRecord, viewerUid?: string | null) {
  const now = Date.now();
  const c = new Chess(game.fen);
  const turn = c.turn();
  let whiteClockMs = game.whiteClockMs;
  let blackClockMs = game.blackClockMs;

  if (game.status === 'active' && game.baseSec > 0 && game.movesSan.length > 0 && game.turnStartedAtMs) {
    const elapsed = Math.max(0, now - game.turnStartedAtMs);
    if (turn === 'w') whiteClockMs = Math.max(0, whiteClockMs - elapsed);
    else blackClockMs = Math.max(0, blackClockMs - elapsed);
  }

  const yourColor: 'w' | 'b' | null =
    viewerUid && viewerUid === game.whiteUid
      ? 'w'
      : viewerUid && viewerUid === game.blackUid
        ? 'b'
        : null;

  return {
    ...game,
    chatMessages: Array.isArray(game.chatMessages) ? game.chatMessages : [],
    whiteClockMs,
    blackClockMs,
    turn,
    yourColor,
    serverNowMs: now,
  };
}

app.post('/api/friend-games', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Log in or create an account to invite a friend.' });
  }

  const body = (req.body || {}) as { timeControlId?: unknown; colorChoice?: unknown };
  const tcId = typeof body.timeControlId === 'string' ? body.timeControlId.trim() : '10+0';
  const tc = FRIEND_TIME_CONTROLS[tcId] ?? FRIEND_TIME_CONTROLS['10+0'];
  const rawChoice = typeof body.colorChoice === 'string' ? body.colorChoice : 'random';
  const creatorColor: 'w' | 'b' =
    rawChoice === 'w' ? 'w' : rawChoice === 'b' ? 'b' : Math.random() < 0.5 ? 'w' : 'b';

  const id = crypto.randomBytes(4).toString('hex');
  const startChess = new Chess();
  const now = Date.now();
  const startMs = tc.baseSec * 1000;

  const created: FriendGameRecord = {
    id,
    createdByUid: actor.uid,
    timeControlId: tc.id,
    baseSec: tc.baseSec,
    incSec: tc.incSec,
    whiteUid: creatorColor === 'w' ? actor.uid : null,
    whiteName: creatorColor === 'w' ? actor.displayName : null,
    whiteAvatar: creatorColor === 'w' ? actor.avatarUrl : undefined,
    blackUid: creatorColor === 'b' ? actor.uid : null,
    blackName: creatorColor === 'b' ? actor.displayName : null,
    blackAvatar: creatorColor === 'b' ? actor.avatarUrl : undefined,
    fen: startChess.fen(),
    pgn: startChess.pgn(),
    movesSan: [],
    lastMove: null,
    whiteClockMs: startMs,
    blackClockMs: startMs,
    turnStartedAtMs: null,
    status: 'waiting',
    drawOfferBy: null,
    rematchGameId: null,
    chatMessages: [],
    createdAtMs: now,
    updatedAtMs: now,
  };

  await saveFriendGame(created);
  return res.json({ game: presentFriendGame(created, actor.uid) });
}));

app.get('/api/friend-games/:id', handle(async (req, res) => {
  const id = clampStr(req.params.id, 32).toLowerCase();
  if (!/^[a-z0-9_-]{4,32}$/.test(id)) {
    return res.status(400).json({ error: 'Invalid invite code.' });
  }

  const actor = await resolveAuthenticatedUser(req);
  const game = await readFriendGameById(id);
  if (!game) {
    return res.status(404).json({ error: 'Friend challenge not found or expired.' });
  }

  const settled = settleActiveClock(game);
  if (settled.mutated) {
    await saveFriendGame(game);
  }

  return res.json({
    game: presentFriendGame(game, actor?.uid ?? null),
    authenticated: Boolean(actor),
  });
}));

app.post('/api/friend-games/:id/join', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in or sign up before joining this game.' });
  }

  const id = clampStr(req.params.id, 32).toLowerCase();
  const game = await readFriendGameById(id);
  if (!game) {
    return res.status(404).json({ error: 'Friend challenge not found or expired.' });
  }

  if (game.whiteUid === actor.uid || game.blackUid === actor.uid) {
    return res.json({ game: presentFriendGame(game, actor.uid) });
  }

  if (!game.whiteUid) {
    game.whiteUid = actor.uid;
    game.whiteName = actor.displayName;
    game.whiteAvatar = actor.avatarUrl;
  } else if (!game.blackUid) {
    game.blackUid = actor.uid;
    game.blackName = actor.displayName;
    game.blackAvatar = actor.avatarUrl;
  } else {
    return res.status(409).json({ error: 'This match already has two players.' });
  }

  if (game.whiteUid && game.blackUid && game.status === 'waiting') {
    game.status = 'active';
    game.turnStartedAtMs = Date.now();
  }
  game.updatedAtMs = Date.now();
  await saveFriendGame(game);

  return res.json({ game: presentFriendGame(game, actor.uid) });
}));

app.post('/api/friend-games/:id/move', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in to play.' });
  }

  const id = clampStr(req.params.id, 32).toLowerCase();
  const game = await readFriendGameById(id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found.' });
  }

  const settled = settleActiveClock(game);
  if (settled.mutated) {
    await saveFriendGame(game);
    return res.json({ game: presentFriendGame(game, actor.uid) });
  }

  if (game.status !== 'active') {
    return res.status(400).json({ error: game.status === 'waiting' ? 'Waiting for your friend to join first.' : 'This game has already finished.' });
  }

  const c = new Chess();
  if (game.pgn) {
    try {
      c.loadPgn(game.pgn);
    } catch {
      c.load(game.fen);
    }
  } else {
    c.load(game.fen);
  }

  const turn = c.turn();
  const expectedUid = turn === 'w' ? game.whiteUid : game.blackUid;
  if (expectedUid !== actor.uid) {
    return res.status(403).json({ error: 'It is not your turn.' });
  }

  const body = (req.body || {}) as { from?: unknown; to?: unknown; promotion?: unknown };
  const from = typeof body.from === 'string' ? body.from.trim().toLowerCase() : '';
  const to = typeof body.to === 'string' ? body.to.trim().toLowerCase() : '';
  const promotion = typeof body.promotion === 'string' ? body.promotion.trim().toLowerCase() : undefined;

  let moveResult;
  try {
    moveResult = c.move({ from, to, promotion });
  } catch {
    return res.status(400).json({ error: 'Illegal chess move.' });
  }
  if (!moveResult) {
    return res.status(400).json({ error: 'Illegal chess move.' });
  }

  const now = Date.now();
  if (game.baseSec > 0) {
    const elapsed = game.movesSan.length > 0 && game.turnStartedAtMs ? Math.max(0, now - game.turnStartedAtMs) : 0;
    if (turn === 'w') {
      game.whiteClockMs = Math.max(0, game.whiteClockMs - elapsed) + game.incSec * 1000;
    } else {
      game.blackClockMs = Math.max(0, game.blackClockMs - elapsed) + game.incSec * 1000;
    }
  }

  c.setHeader('White', game.whiteName || 'White');
  c.setHeader('Black', game.blackName || 'Black');
  c.setHeader('Event', 'Love Chess Friend Match');

  game.fen = c.fen();
  game.movesSan = c.history();
  game.lastMove = { from: moveResult.from, to: moveResult.to };
  game.drawOfferBy = null;
  game.turnStartedAtMs = now;
  game.updatedAtMs = now;

  if (c.isCheckmate()) {
    const winner = c.turn() === 'w' ? 'Black' : 'White';
    const resTag = c.turn() === 'w' ? '0-1' : '1-0';
    c.setHeader('Result', resTag);
    game.status = 'finished';
    game.result = resTag;
    game.statusReason = `Checkmate — ${winner} wins!`;
    game.turnStartedAtMs = null;
  } else if (c.isStalemate()) {
    c.setHeader('Result', '1/2-1/2');
    game.status = 'finished';
    game.result = '1/2-1/2';
    game.statusReason = 'Draw by stalemate.';
    game.turnStartedAtMs = null;
  } else if (c.isThreefoldRepetition()) {
    c.setHeader('Result', '1/2-1/2');
    game.status = 'finished';
    game.result = '1/2-1/2';
    game.statusReason = 'Draw by threefold repetition.';
    game.turnStartedAtMs = null;
  } else if (c.isInsufficientMaterial()) {
    c.setHeader('Result', '1/2-1/2');
    game.status = 'finished';
    game.result = '1/2-1/2';
    game.statusReason = 'Draw by insufficient material.';
    game.turnStartedAtMs = null;
  } else if (c.isDraw()) {
    c.setHeader('Result', '1/2-1/2');
    game.status = 'finished';
    game.result = '1/2-1/2';
    game.statusReason = 'Draw by 50-move rule.';
    game.turnStartedAtMs = null;
  }

  game.pgn = c.pgn();
  await saveFriendGame(game);
  return res.json({ game: presentFriendGame(game, actor.uid) });
}));

app.post('/api/friend-games/:id/action', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const id = clampStr(req.params.id, 32).toLowerCase();
  const game = await readFriendGameById(id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found.' });
  }

  const actorColor: 'w' | 'b' | null =
    actor.uid === game.whiteUid ? 'w' : actor.uid === game.blackUid ? 'b' : null;
  if (!actorColor) {
    return res.status(403).json({ error: 'Only players in this match can perform this action.' });
  }

  const action = typeof req.body?.action === 'string' ? req.body.action : '';
  const now = Date.now();

  if (action === 'resign' && game.status !== 'finished') {
    const winner = actorColor === 'w' ? 'Black' : 'White';
    const resTag = actorColor === 'w' ? '0-1' : '1-0';
    game.status = 'finished';
    game.result = resTag;
    game.statusReason = `${actor.displayName} resigned — ${winner} wins!`;
    game.turnStartedAtMs = null;
    game.updatedAtMs = now;
    await saveFriendGame(game);
    return res.json({ game: presentFriendGame(game, actor.uid) });
  }

  if (action === 'offer_draw' && game.status === 'active') {
    game.drawOfferBy = actorColor;
    game.updatedAtMs = now;
    await saveFriendGame(game);
    return res.json({ game: presentFriendGame(game, actor.uid) });
  }

  if (action === 'accept_draw' && game.status === 'active' && game.drawOfferBy && game.drawOfferBy !== actorColor) {
    game.status = 'finished';
    game.result = '1/2-1/2';
    game.statusReason = 'Draw by mutual agreement.';
    game.drawOfferBy = null;
    game.turnStartedAtMs = null;
    game.updatedAtMs = now;
    await saveFriendGame(game);
    return res.json({ game: presentFriendGame(game, actor.uid) });
  }

  if (action === 'decline_draw' && game.drawOfferBy) {
    game.drawOfferBy = null;
    game.updatedAtMs = now;
    await saveFriendGame(game);
    return res.json({ game: presentFriendGame(game, actor.uid) });
  }

  if (action === 'rematch' && game.status === 'finished') {
    if (game.rematchGameId) {
      const existingRematch = await readFriendGameById(game.rematchGameId);
      if (existingRematch) {
        return res.json({
          game: presentFriendGame(game, actor.uid),
          rematchGame: presentFriendGame(existingRematch, actor.uid),
        });
      }
    }
    const nextId = crypto.randomBytes(4).toString('hex');
    const freshChess = new Chess();
    const startMs = game.baseSec * 1000;
    const rematch: FriendGameRecord = {
      id: nextId,
      createdByUid: actor.uid,
      timeControlId: game.timeControlId,
      baseSec: game.baseSec,
      incSec: game.incSec,
      whiteUid: game.blackUid,
      whiteName: game.blackName,
      whiteAvatar: game.blackAvatar,
      blackUid: game.whiteUid,
      blackName: game.whiteName,
      blackAvatar: game.whiteAvatar,
      fen: freshChess.fen(),
      pgn: freshChess.pgn(),
      movesSan: [],
      lastMove: null,
      whiteClockMs: startMs,
      blackClockMs: startMs,
      turnStartedAtMs: now,
      status: game.whiteUid && game.blackUid ? 'active' : 'waiting',
      drawOfferBy: null,
      rematchGameId: null,
      chatMessages: [],
      createdAtMs: now,
      updatedAtMs: now,
    };
    game.rematchGameId = nextId;
    game.updatedAtMs = now;
    await Promise.all([saveFriendGame(game), saveFriendGame(rematch)]);
    return res.json({
      game: presentFriendGame(game, actor.uid),
      rematchGame: presentFriendGame(rematch, actor.uid),
    });
  }

  return res.status(400).json({ error: 'Action not allowed right now.' });
}));

app.post('/api/friend-games/:id/chat', handle(async (req, res) => {
  const actor = await resolveAuthenticatedUser(req);
  if (!actor) {
    return res.status(401).json({ error: 'Please log in to chat during the match.' });
  }

  const id = clampStr(req.params.id, 32).toLowerCase();
  const game = await readFriendGameById(id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found.' });
  }

  const actorColor: 'w' | 'b' | null =
    actor.uid === game.whiteUid ? 'w' : actor.uid === game.blackUid ? 'b' : null;
  if (!actorColor) {
    return res.status(403).json({ error: 'Join the match to send chat messages.' });
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const text = rawText.slice(0, 500);
  if (!text) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }

  const now = Date.now();
  const msg: FriendGameChatMessage = {
    id: crypto.randomBytes(6).toString('hex'),
    uid: actor.uid,
    senderName: actor.displayName || 'Player',
    senderColor: actorColor,
    text,
    createdAtMs: now,
  };

  if (!Array.isArray(game.chatMessages)) {
    game.chatMessages = [];
  }
  game.chatMessages.push(msg);
  if (game.chatMessages.length > 120) {
    game.chatMessages = game.chatMessages.slice(-120);
  }
  game.updatedAtMs = now;
  await saveFriendGame(game);

  return res.json({ game: presentFriendGame(game, actor.uid) });
}));

async function startLocalServer() {
  // Warm up Natasha AI singleton client immediately (zero token cost)
  warmLoveChessAi();
  // Auto-download & warm up Kokoro TTS audio model in the backend
  initBackendAudio();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LOVE CHESS server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startLocalServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
