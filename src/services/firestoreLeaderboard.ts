import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, type FirestoreErrorInfo, OperationType } from '../firebase';
import type { LeaderboardEntry, RunnerId } from '../game/types';
import {
  getCountryIsoCode,
  sanitizeAvatarId,
  sanitizeAvatarOrPresetUrl,
} from './profileHelpers';
import { sanitizeDisplayName } from './progression';

export const LEADERBOARD_COLLECTION = 'leaderboard';
export const LEADERBOARD_QUERY_LIMIT = 10;

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_RUNNERS = new Set<RunnerId>(['abebe', 'selam', 'dawit']);
const SYNTHETIC_FIXTURE_ID_RE =
  /^(?:tg_)?(?:9000|9999|9888|9955|test[_-]|seed[_-]|mock[_-]|demo[_-]|fake[_-]|fixture[_-])/i;
const SYNTHETIC_FIXTURE_NAMES = new Set([
  'legacy runner',
  'top runner',
  'mid runner',
  'tie one',
  'tie two',
  'runner one',
  'runner two',
  'telegram runner a',
  'telegram runner b',
  'sync runner',
  'multidevice runner',
  'reset tester',
  'unit runner',
  'pb runner',
]);

export interface LeaderboardDiagnosticInfo {
  projectId: string | null;
  databaseId: string | null;
  collection: string;
  docCount?: number;
  operation: OperationType;
  errorCode: string | null;
  errorMessage?: string | null;
  docId?: string | null;
  authUid?: string | null;
}

export class LeaderboardFirestoreError extends Error {
  code: string;
  projectId: string | null;
  databaseId: string | null;
  collection: string;
  operation: OperationType;

  constructor(
    code: string,
    message: string,
    operation: OperationType,
    details?: { projectId?: string | null; databaseId?: string | null },
  ) {
    super(message);
    this.name = 'LeaderboardFirestoreError';
    this.code = code;
    this.operation = operation;
    this.projectId = details?.projectId ?? (firebaseConfig.projectId || null);
    this.databaseId = details?.databaseId ?? (firebaseConfig.firestoreDatabaseId || null);
    this.collection = LEADERBOARD_COLLECTION;
  }
}

export function getFirestoreLeaderboardConfig(): {
  projectId: string | null;
  databaseId: string | null;
  apiKeyPresent: boolean;
  collection: string;
} {
  return {
    projectId: firebaseConfig.projectId?.trim() || null,
    databaseId: firebaseConfig.firestoreDatabaseId?.trim() || null,
    apiKeyPresent: Boolean(firebaseConfig.apiKey?.trim()),
    collection: LEADERBOARD_COLLECTION,
  };
}

function assertFirebaseConfigured(operation: OperationType): {
  projectId: string;
  databaseId: string;
} {
  const cfg = getFirestoreLeaderboardConfig();
  const missing: string[] = [];
  if (!cfg.projectId) missing.push('projectId');
  if (!cfg.databaseId) missing.push('firestoreDatabaseId');
  if (!cfg.apiKeyPresent) missing.push('apiKey');
  if (missing.length > 0) {
    const err = new LeaderboardFirestoreError(
      'missing-config',
      `Missing Firebase config fields: ${missing.join(', ')}.`,
      operation,
      cfg,
    );
    console.error('[leaderboard:firestore] Missing configuration:', {
      projectId: cfg.projectId,
      databaseId: cfg.databaseId,
      collection: LEADERBOARD_COLLECTION,
      errorCode: err.code,
      missing,
    });
    throw err;
  }
  return { projectId: cfg.projectId!, databaseId: cfg.databaseId! };
}

function extractFirestoreErrorCode(err: unknown): string {
  if (err instanceof LeaderboardFirestoreError) {
    return err.code;
  }
  if (err && typeof err === 'object' && 'code' in err) {
    const rawCode = (err as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return rawCode.trim();
    }
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
      return 'permission-denied';
    }
    if (msg.includes('failed-precondition')) {
      return 'failed-precondition';
    }
    if (msg.includes('unavailable') || msg.includes('client is offline')) {
      return 'unavailable';
    }
    if (msg.includes('unauthenticated')) {
      return 'unauthenticated';
    }
    if (msg.includes('resource-exhausted') || msg.includes('quota exceeded')) {
      return 'resource-exhausted';
    }
  }
  return 'unknown';
}

function logStructuredFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string,
  extra?: Partial<LeaderboardDiagnosticInfo>,
): LeaderboardFirestoreError {
  const code = extractFirestoreErrorCode(error);
  const message = error instanceof Error ? error.message : String(error);
  const cfg = getFirestoreLeaderboardConfig();
  const errInfo: FirestoreErrorInfo = {
    error: message,
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  };
  console.error('[leaderboard:firestore] Error:', {
    projectId: cfg.projectId,
    databaseId: cfg.databaseId,
    collection: LEADERBOARD_COLLECTION,
    operation: operationType,
    errorCode: code,
    docId: extra?.docId ?? null,
    docCount: extra?.docCount ?? null,
    errorInfo: errInfo,
  });
  return new LeaderboardFirestoreError(
    code,
    message,
    operationType,
    { projectId: cfg.projectId, databaseId: cfg.databaseId },
  );
}

function toEpochMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value);
  }
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    const ms = (value as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  }
  return 0;
}

export interface UpsertLeaderboardBestParams {
  userId: string;
  runnerName: string;
  username?: string | null;
  bestScore: number;
  avatarId?: string | null;
  country?: string | null;
  countryCode?: string | null;
  characterId?: RunnerId;
  achievedAtMs?: number | null;
}

export async function upsertLeaderboardBestScore(
  params: UpsertLeaderboardBestParams,
): Promise<{ wrote: boolean; docId: string; bestScore: number }> {
  const { projectId, databaseId } = assertFirebaseConfigured(OperationType.WRITE);
  const docId = String(params.userId ?? '').trim();
  const safeBestScore = Math.max(0, Math.floor(Number(params.bestScore) || 0));

  if (!docId || !VALID_DOC_ID_RE.test(docId) || safeBestScore <= 0) {
    return { wrote: false, docId, bestScore: safeBestScore };
  }

  const safeRunnerName = sanitizeDisplayName(params.runnerName || params.username || 'Runner', 32);
  const rawUsername = typeof params.username === 'string' ? params.username.trim().replace(/^@+/, '') : '';
  const safeUsername = rawUsername ? rawUsername.slice(0, 32) : safeRunnerName.slice(0, 32);
  const safeAvatarId = sanitizeAvatarId(params.avatarId ?? null);
  const rawCountry = typeof params.country === 'string' && params.country.trim() ? params.country.trim().slice(0, 80) : null;
  const derivedIso =
    typeof params.countryCode === 'string' && /^[a-zA-Z]{2}$/.test(params.countryCode.trim())
      ? params.countryCode.trim().toUpperCase()
      : getCountryIsoCode(rawCountry);
  const safeCountryCode = derivedIso ? derivedIso.toUpperCase() : null;
  const nowMs = Date.now();
  const path = `${LEADERBOARD_COLLECTION}/${docId}`;

  const payload: Record<string, unknown> = {
    userId: docId,
    runnerName: safeRunnerName,
    username: safeUsername,
    bestScore: safeBestScore,
    score: safeBestScore,
    avatarId: safeAvatarId,
    countryCode: safeCountryCode,
    country: rawCountry,
    characterId:
      params.characterId && VALID_RUNNERS.has(params.characterId)
        ? params.characterId
        : 'abebe',
    updatedAt: serverTimestamp(),
    updatedAtMs: nowMs,
    achievedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, LEADERBOARD_COLLECTION, docId), payload, { merge: true });
    console.info('[leaderboard:firestore:write] Upserted bestScore:', {
      projectId,
      databaseId,
      collection: LEADERBOARD_COLLECTION,
      docId,
      bestScore: safeBestScore,
      errorCode: null,
    });
    return { wrote: true, docId, bestScore: safeBestScore };
  } catch (err) {
    throw logStructuredFirestoreError(err, OperationType.WRITE, path, { docId });
  }
}

export async function fetchFirestoreLeaderboardTop10(): Promise<{
  entries: LeaderboardEntry[];
  docCount: number;
  projectId: string;
  databaseId: string;
  collection: string;
}> {
  const { projectId, databaseId } = assertFirebaseConfigured(OperationType.LIST);
  const path = LEADERBOARD_COLLECTION;
  try {
    const q = query(
      collection(db, LEADERBOARD_COLLECTION),
      orderBy('bestScore', 'desc'),
      limit(LEADERBOARD_QUERY_LIMIT),
    );
    const snapshot = await getDocs(q);
    const entries: LeaderboardEntry[] = [];
    for (const snap of snapshot.docs) {
      const data = snap.data() as Record<string, unknown>;
      const rawUserId =
        typeof data['userId'] === 'string' && data['userId'].trim()
          ? data['userId'].trim()
          : snap.id;
      const rawBest =
        typeof data['bestScore'] === 'number' && Number.isFinite(data['bestScore'])
          ? data['bestScore']
          : typeof data['score'] === 'number' && Number.isFinite(data['score'])
            ? data['score']
            : 0;
      const bestScore = Math.max(0, Math.floor(rawBest));
      const rawRunnerName =
        (typeof data['runnerName'] === 'string' && data['runnerName'].trim()) ||
        (typeof data['username'] === 'string' && data['username'].trim()) ||
        'Runner';
      if (bestScore <= 0 || !VALID_DOC_ID_RE.test(rawUserId)) {
        continue;
      }
      if (
        SYNTHETIC_FIXTURE_ID_RE.test(rawUserId) ||
        SYNTHETIC_FIXTURE_NAMES.has(rawRunnerName.toLowerCase())
      ) {
        continue;
      }
      const safeAvatarId = sanitizeAvatarId(
        typeof data['avatarId'] === 'string' ? data['avatarId'] : null,
      );
      const rawCountry =
        typeof data['country'] === 'string' && data['country'].trim()
          ? data['country'].trim().slice(0, 80)
          : null;
      const rawCountryCode =
        typeof data['countryCode'] === 'string' && /^[a-zA-Z]{2}$/.test(data['countryCode'].trim())
          ? data['countryCode'].trim().toUpperCase()
          : null;
      const rawChar = typeof data['characterId'] === 'string' ? data['characterId'] : 'abebe';
      const updatedAtMs =
        toEpochMs(data['updatedAtMs']) ||
        toEpochMs(data['updatedAt']) ||
        toEpochMs(data['achievedAt']);
      const achievedAtMs = toEpochMs(data['achievedAt']) || updatedAtMs;

      entries.push({
        userId: rawUserId,
        runnerName: rawRunnerName.slice(0, 32),
        username:
          typeof data['username'] === 'string' && data['username'].trim()
            ? data['username'].trim().slice(0, 32)
            : null,
        avatarId: safeAvatarId,
        photoUrl: safeAvatarId ? sanitizeAvatarOrPresetUrl(safeAvatarId) : null,
        country: rawCountry || rawCountryCode,
        countryCode: rawCountryCode,
        score: bestScore,
        bestScore,
        distance: typeof data['distance'] === 'number' && Number.isFinite(data['distance']) ? Math.max(0, Math.floor(data['distance'])) : 0,
        multiplier: typeof data['multiplier'] === 'number' && Number.isFinite(data['multiplier']) ? Math.max(1, Math.floor(data['multiplier'])) : 1,
        sini: typeof data['sini'] === 'number' && Number.isFinite(data['sini']) ? Math.max(0, Math.floor(data['sini'])) : 0,
        powerups: typeof data['powerups'] === 'number' && Number.isFinite(data['powerups']) ? Math.max(0, Math.floor(data['powerups'])) : 0,
        rekebots: typeof data['rekebots'] === 'number' && Number.isFinite(data['rekebots']) ? Math.max(0, Math.floor(data['rekebots'])) : 0,
        characterId: VALID_RUNNERS.has(rawChar as RunnerId) ? (rawChar as RunnerId) : 'abebe',
        updatedAtMs,
        achievedAtMs,
      });
    }

    console.info('[leaderboard:firestore:read] Query succeeded:', {
      projectId,
      databaseId,
      collection: LEADERBOARD_COLLECTION,
      docCount: snapshot.docs.length,
      validEntries: entries.length,
      errorCode: null,
    });

    return {
      entries,
      docCount: snapshot.docs.length,
      projectId,
      databaseId,
      collection: LEADERBOARD_COLLECTION,
    };
  } catch (err) {
    throw logStructuredFirestoreError(err, OperationType.LIST, path);
  }
}

export async function runLeaderboardSelfTest(
  upsertCandidate?: UpsertLeaderboardBestParams | null,
): Promise<{
  projectId: string | null;
  databaseId: string | null;
  collection: string;
  readOk: boolean;
  docCount: number;
  readErrorCode: string | null;
  writeAttempted: boolean;
  writeOk: boolean | null;
  writeErrorCode: string | null;
}> {
  const cfg = getFirestoreLeaderboardConfig();
  let writeAttempted = false;
  let writeOk: boolean | null = null;
  let writeErrorCode: string | null = null;

  if (upsertCandidate && upsertCandidate.bestScore > 0 && upsertCandidate.userId) {
    writeAttempted = true;
    try {
      await upsertLeaderboardBestScore(upsertCandidate);
      writeOk = true;
    } catch (err) {
      writeOk = false;
      writeErrorCode = extractFirestoreErrorCode(err);
    }
  }

  let readOk = false;
  let docCount = 0;
  let readErrorCode: string | null = null;
  try {
    const res = await fetchFirestoreLeaderboardTop10();
    readOk = true;
    docCount = res.docCount;
  } catch (err) {
    readErrorCode = extractFirestoreErrorCode(err);
  }

  const report = {
    projectId: cfg.projectId,
    databaseId: cfg.databaseId,
    collection: cfg.collection,
    readOk,
    docCount,
    readErrorCode,
    writeAttempted,
    writeOk,
    writeErrorCode,
  };
  console.info('[leaderboard:self-test]', report);
  return report;
}
