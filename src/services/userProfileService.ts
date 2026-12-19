import { User } from 'firebase/auth';
import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  fetchChessComCountryLabel,
  fetchChessComPlayer,
} from './chessComApi';
import { fetchLichessUserProfile } from './lichessApi';
import { PlayerStudyReport, studyChessComPlayerProfile } from './playerStudy';

export type PreferredFormat = 'rapid' | 'blitz' | 'bullet' | 'daily';

export interface SyncedRatingsMap {
  rapid?: number;
  blitz?: number;
  bullet?: number;
  daily?: number;
  bestRapid?: number;
  bestBlitz?: number;
  bestBullet?: number;
}

export interface SyncedStudySummaryMap {
  gamesStudied: number;
  winRate: number;
  whiteWinRate: number;
  blackWinRate: number;
  topWhiteOpening: string;
  topBlackOpening: string;
  mostMistakePhase: string;
  coachTip: string;
}

export interface LichessRatingsMap {
  rapid?: number;
  blitz?: number;
  bullet?: number;
  classical?: number;
}

export interface AppUserProfile {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  displayName: string;
  chessComUsername: string;
  lichessUsername?: string;
  lichessTitle?: string;
  lichessUrl?: string;
  lichessRatings?: LichessRatingsMap;
  lichessTotalGames?: number;
  primaryPlatform?: 'chesscom' | 'lichess';
  preferredFormat: PreferredFormat;
  goal: string;
  avatarUrl?: string;
  chessComTitle?: string;
  chessComFollowers?: number;
  chessComCountry?: string;
  chessComUrl?: string;
  ratings?: SyncedRatingsMap;
  studySummary?: SyncedStudySummaryMap;
  role?: 'user' | 'admin';
  solvedPuzzleIds?: number[];
  puzzleSolvedCount: number;
  puzzleStreak: number;
  syncedAt: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function sanitizeChessComId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

export function isValidChessComId(raw: string): boolean {
  return raw.length >= 1 && raw.length <= 64 && VALID_ID_REGEX.test(raw);
}

export function sanitizeLichessId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

export function isValidLichessId(raw: string): boolean {
  return raw.length >= 1 && raw.length <= 64 && VALID_ID_REGEX.test(raw);
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampNum(val: number | undefined, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || Number.isNaN(val)) return undefined;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export async function loadUserProfile(uid: string): Promise<AppUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as AppUserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureGoogleUserProfile(
  fbUser: User,
  localProgress?: { solved: number; streak: number; solvedIds: number[] }
): Promise<AppUserProfile> {
  const path = `users/${fbUser.uid}`;
  const docRef = doc(db, 'users', fbUser.uid);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as AppUserProfile;
      if (localProgress) {
        const mergedIds = Array.from(
          new Set([...(existing.solvedPuzzleIds || []), ...localProgress.solvedIds])
        ).slice(-2000);
        const nextSolved = Math.max(
          existing.puzzleSolvedCount ?? 0,
          localProgress.solved,
          mergedIds.length
        );
        const nextStreak = Math.max(existing.puzzleStreak ?? 0, localProgress.streak);
        if (
          nextSolved > (existing.puzzleSolvedCount ?? 0) ||
          nextStreak > (existing.puzzleStreak ?? 0) ||
          mergedIds.length > (existing.solvedPuzzleIds?.length ?? 0)
        ) {
          await updateDoc(docRef, {
            puzzleSolvedCount: Math.min(1_000_000, nextSolved),
            puzzleStreak: Math.min(100_000, nextStreak),
            solvedPuzzleIds: mergedIds,
            updatedAt: serverTimestamp(),
          });
          return {
            ...existing,
            puzzleSolvedCount: nextSolved,
            puzzleStreak: nextStreak,
            solvedPuzzleIds: mergedIds,
          };
        }
      }
      return existing;
    }

    const nowIso = new Date().toISOString().slice(0, 40);
    const emailClean = clampStr(fbUser.email ?? undefined, 160).toLowerCase();
    const fallbackName =
      clampStr(fbUser.displayName ?? undefined, 80) ||
      (emailClean ? emailClean.split('@')[0]?.slice(0, 80) : '') ||
      'Player';

    const createPayload: Record<string, unknown> = {
      uid: fbUser.uid,
      displayName: fallbackName,
      chessComUsername: '',
      preferredFormat: 'rapid',
      goal: 'Reach the next rating milestone',
      puzzleSolvedCount: Math.max(0, Math.min(1_000_000, Math.round(localProgress?.solved ?? 0))),
      puzzleStreak: Math.max(0, Math.min(100_000, Math.round(localProgress?.streak ?? 0))),
      syncedAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (emailClean) createPayload.email = emailClean;
    createPayload.emailVerified = Boolean(fbUser.emailVerified);
    if (fbUser.photoURL) {
      createPayload.avatarUrl = clampStr(fbUser.photoURL, 500);
    }
    if (localProgress?.solvedIds?.length) {
      createPayload.solvedPuzzleIds = localProgress.solvedIds.slice(-2000);
    }

    await setDoc(docRef, createPayload);
    const freshSnap = await getDoc(docRef);
    return (freshSnap.data() as AppUserProfile) ?? ({
      ...createPayload,
      preferredFormat: 'rapid',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as AppUserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SyncAndSaveProfileInput {
  uid: string;
  displayName: string;
  chessComUsername: string;
  lichessUsername?: string;
  primaryPlatform?: 'chesscom' | 'lichess';
  preferredFormat: PreferredFormat;
  goal: string;
  existingProfile: AppUserProfile | null;
  puzzleSolvedCount: number;
  puzzleStreak: number;
}

export async function syncAndSaveUserProfile(
  input: SyncAndSaveProfileInput
): Promise<{
  profile: AppUserProfile;
  studyReport: PlayerStudyReport | null;
}> {
  const rawChessId = input.chessComUsername.trim();
  const cleanChessId = sanitizeChessComId(rawChessId);
  if (rawChessId.length > 0 && !isValidChessComId(cleanChessId)) {
    throw new Error('Enter a valid Chess.com ID (letters, numbers, underscores, or hyphens).');
  }

  let syncedAvatar: string | undefined;
  let syncedTitle: string | undefined;
  let syncedFollowers: number | undefined;
  let syncedCountry: string | undefined;
  let syncedUrl: string | undefined;
  let ratings: SyncedRatingsMap | undefined;
  let studySummary: SyncedStudySummaryMap | undefined;
  let studyReport: PlayerStudyReport | null = null;
  let resolvedName = clampStr(input.displayName, 80);
  let canonicalUsername = '';

  if (cleanChessId) {
    const { profile: cProf, stats: cStats } = await fetchChessComPlayer(cleanChessId);
    canonicalUsername = sanitizeChessComId(cProf.username) || cleanChessId;
    if (!resolvedName) {
      resolvedName = clampStr(cProf.name || cProf.username, 80) || cProf.username;
    }
    if (cProf.avatar) syncedAvatar = clampStr(cProf.avatar, 500);
    if (cProf.title) syncedTitle = clampStr(cProf.title, 16);
    if (typeof cProf.followers === 'number') {
      syncedFollowers = clampNum(cProf.followers, 0, 100_000_000);
    }
    if (cProf.url) syncedUrl = clampStr(cProf.url, 300);

    const countryName = await fetchChessComCountryLabel(cProf.country);
    if (countryName) syncedCountry = clampStr(countryName, 120);

    const rMap: SyncedRatingsMap = {};
    const addRating = (key: keyof SyncedRatingsMap, val?: number) => {
      const n = clampNum(val, 0, 4000);
      if (n !== undefined) rMap[key] = n;
    };
    addRating('rapid', cStats.chess_rapid?.last?.rating);
    addRating('blitz', cStats.chess_blitz?.last?.rating);
    addRating('bullet', cStats.chess_bullet?.last?.rating);
    addRating('daily', cStats.chess_daily?.last?.rating);
    addRating('bestRapid', cStats.chess_rapid?.best?.rating);
    addRating('bestBlitz', cStats.chess_blitz?.best?.rating);
    addRating('bestBullet', cStats.chess_bullet?.best?.rating);
    if (Object.keys(rMap).length > 0) ratings = rMap;

    try {
      studyReport = await studyChessComPlayerProfile(cProf.username, { maxGames: 100 });
      studySummary = {
        gamesStudied: Math.min(100, Math.max(0, studyReport.gamesStudied)),
        winRate: Math.min(100, Math.max(0, studyReport.winRate)),
        whiteWinRate: Math.min(100, Math.max(0, studyReport.whiteWinRate)),
        blackWinRate: Math.min(100, Math.max(0, studyReport.blackWinRate)),
        topWhiteOpening: clampStr(studyReport.mostPlayedWhite[0]?.name || 'Standard 1. e4', 120),
        topBlackOpening: clampStr(studyReport.mostPlayedBlack[0]?.name || 'Standard Defense', 120),
        mostMistakePhase: clampStr(studyReport.mostMistakePhase, 32),
        coachTip: clampStr(
          studyReport.improvementGuide[0]?.detail || 'Keep analyzing your critical moments.',
          360
        ),
      };
    } catch {
      // Profile has no standard games yet — still save synced account info cleanly
    }
  }

  const rawLichessId = (input.lichessUsername || '').trim();
  const cleanLichessId = sanitizeLichessId(rawLichessId);
  if (rawLichessId.length > 0 && !isValidLichessId(cleanLichessId)) {
    throw new Error('Enter a valid Lichess ID (letters, numbers, underscores, or hyphens).');
  }

  let canonicalLichess = '';
  let lichessTitle: string | undefined;
  let lichessUrl: string | undefined;
  let lichessRatings: LichessRatingsMap | undefined;
  let lichessTotalGames: number | undefined;

  if (cleanLichessId) {
    const lProf = await fetchLichessUserProfile(cleanLichessId);
    canonicalLichess = sanitizeLichessId(lProf.username) || cleanLichessId;
    if (!resolvedName) {
      resolvedName = clampStr(lProf.username, 80);
    }
    if (lProf.title) lichessTitle = clampStr(lProf.title, 16);
    if (lProf.url) lichessUrl = clampStr(lProf.url, 300);
    if (typeof lProf.totalGames === 'number') {
      lichessTotalGames = clampNum(lProf.totalGames, 0, 10_000_000);
    }
    const lr: LichessRatingsMap = {};
    const addL = (k: keyof LichessRatingsMap, v?: number) => {
      const n = clampNum(v, 0, 4000);
      if (n !== undefined) lr[k] = n;
    };
    addL('rapid', lProf.rapidRating);
    addL('blitz', lProf.blitzRating);
    addL('bullet', lProf.bulletRating);
    addL('classical', lProf.classicalRating);
    if (Object.keys(lr).length > 0) lichessRatings = lr;
  }

  const nowIso = new Date().toISOString().slice(0, 40);
  const path = `users/${input.uid}`;
  const docRef = doc(db, 'users', input.uid);

  const optionalFields: Record<string, unknown> = {
    lichessUsername: canonicalLichess,
  };
  if (input.primaryPlatform) optionalFields.primaryPlatform = input.primaryPlatform;
  if (lichessTitle) optionalFields.lichessTitle = lichessTitle;
  if (lichessUrl) optionalFields.lichessUrl = lichessUrl;
  if (lichessRatings) optionalFields.lichessRatings = lichessRatings;
  if (lichessTotalGames !== undefined) optionalFields.lichessTotalGames = lichessTotalGames;
  if (syncedAvatar) optionalFields.avatarUrl = syncedAvatar;
  if (syncedTitle) optionalFields.chessComTitle = syncedTitle;
  if (syncedFollowers !== undefined) optionalFields.chessComFollowers = syncedFollowers;
  if (syncedCountry) optionalFields.chessComCountry = syncedCountry;
  if (syncedUrl) optionalFields.chessComUrl = syncedUrl;
  if (ratings) optionalFields.ratings = ratings;
  if (studySummary) optionalFields.studySummary = studySummary;

  try {
    if (!input.existingProfile) {
      const createPayload = {
        uid: input.uid,
        displayName: resolvedName || canonicalUsername || 'Player',
        chessComUsername: canonicalUsername,
        preferredFormat: input.preferredFormat,
        goal: clampStr(input.goal, 160),
        puzzleSolvedCount: Math.max(0, Math.min(1_000_000, Math.round(input.puzzleSolvedCount))),
        puzzleStreak: Math.max(0, Math.min(100_000, Math.round(input.puzzleStreak))),
        syncedAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...optionalFields,
      };
      await setDoc(docRef, createPayload);
    } else {
      const updatePayload = {
        displayName: resolvedName || canonicalUsername || input.existingProfile.displayName,
        chessComUsername: canonicalUsername,
        preferredFormat: input.preferredFormat,
        goal: clampStr(input.goal, 160),
        syncedAt: nowIso,
        updatedAt: serverTimestamp(),
        ...optionalFields,
      };
      await updateDoc(docRef, updatePayload);
    }

    const freshSnap = await getDoc(docRef);
    return {
      profile: (freshSnap.data() as AppUserProfile) ?? {
        uid: input.uid,
        displayName: resolvedName || canonicalUsername || 'Player',
        chessComUsername: canonicalUsername,
        preferredFormat: input.preferredFormat,
        goal: clampStr(input.goal, 160),
        puzzleSolvedCount: input.puzzleSolvedCount,
        puzzleStreak: input.puzzleStreak,
        syncedAt: nowIso,
        ...optionalFields,
      },
      studyReport,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      input.existingProfile ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function syncUserPuzzleProgress(
  uid: string,
  puzzleSolvedCount: number,
  puzzleStreak: number,
  solvedPuzzleIds?: number[]
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      puzzleSolvedCount: Math.max(0, Math.min(1_000_000, Math.round(puzzleSolvedCount))),
      puzzleStreak: Math.max(0, Math.min(100_000, Math.round(puzzleStreak))),
      ...(Array.isArray(solvedPuzzleIds) ? { solvedPuzzleIds: solvedPuzzleIds.slice(-2000) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
