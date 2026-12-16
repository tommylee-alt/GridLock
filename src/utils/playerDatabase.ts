import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../firebase';
import type {
  AIDifficulty,
  FeedbackCategory,
  FeedbackEntryRecord,
  FeedbackPlatform,
  FeedbackSource,
  FeedbackStatus,
  FirestoreMatchRequest,
  GameMode,
  MatchRequestStatus,
  PlayerProfileRecord,
  RuleVariant,
  UserMatchRecord,
} from '../types/game';
import {generatePlayerId} from './storageMigration';
import {APP_VERSION} from './version';

const USERS_COLLECTION = 'users';
const LEGACY_PLAYERS_COLLECTION = 'players';
const USERNAMES_COLLECTION = 'usernames';
const FEEDBACKS_COLLECTION = 'feedbacks';

export function toUsernameSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
}

export function validateUsernameInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2) {
    return 'Username must be at least 2 characters.';
  }
  if (trimmed.length > 16) {
    return 'Username must be 16 characters or fewer.';
  }
  const slug = toUsernameSlug(trimmed);
  if (slug.length < 2 || !/^[a-z0-9_-]{2,20}$/.test(slug)) {
    return 'Use at least 2 letters or numbers in your username.';
  }
  return null;
}

export function detectFeedbackPlatform(): FeedbackPlatform {
  if (typeof window === 'undefined') return 'desktop';
  const cap = (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  if (cap?.isNativePlatform?.()) return 'android-apk';
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  return isTouch ? 'mobile' : 'desktop';
}

export function getRankTier(rankScore: number): {name: string; colorClass: string} {
  if (rankScore >= 1600) {
    return {name: 'Grandmaster', colorClass: 'text-amber-600 dark:text-amber-400'};
  }
  if (rankScore >= 1400) {
    return {name: 'Platinum', colorClass: 'text-cyan-600 dark:text-cyan-400'};
  }
  if (rankScore >= 1200) {
    return {name: 'Gold', colorClass: 'text-yellow-600 dark:text-yellow-400'};
  }
  if (rankScore >= 1050) {
    return {name: 'Silver', colorClass: 'text-slate-600 dark:text-slate-300'};
  }
  return {name: 'Bronze', colorClass: 'text-orange-700 dark:text-orange-400'};
}

function docToUserRecord(data: Record<string, unknown>): PlayerProfileRecord {
  return {
    playerId: String(data.playerId || ''),
    username: String(data.username || 'Player'),
    usernameSlug: String(data.usernameSlug || ''),
    wins: typeof data.wins === 'number' ? data.wins : 0,
    losses: typeof data.losses === 'number' ? data.losses : 0,
    draws: typeof data.draws === 'number' ? data.draws : 0,
    matchesPlayed: typeof data.matchesPlayed === 'number' ? data.matchesPlayed : 0,
    currentStreak: typeof data.currentStreak === 'number' ? data.currentStreak : 0,
    bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
    rankScore: typeof data.rankScore === 'number' ? data.rankScore : 1000,
    lastMode: typeof data.lastMode === 'string' ? (data.lastMode as GameMode) : undefined,
    appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : undefined,
  };
}

function toTimestampMs(val: unknown): number | undefined {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as {toMillis: unknown}).toMillis === 'function') {
    return (val as {toMillis: () => number}).toMillis();
  }
  return undefined;
}

function docToFeedbackRecord(id: string, data: Record<string, unknown>): FeedbackEntryRecord {
  const rawStatus = data.status;
  const status: FeedbackStatus =
    rawStatus === 'reviewed' || rawStatus === 'resolved' ? rawStatus : 'open';
  return {
    id,
    playerId: String(data.playerId || ''),
    username: String(data.username || 'Player'),
    category: (typeof data.category === 'string' ? data.category : 'general') as FeedbackCategory,
    rating: typeof data.rating === 'number' ? data.rating : 5,
    message: String(data.message || ''),
    source: data.source === 'site' ? 'site' : 'app',
    platform: (typeof data.platform === 'string' ? data.platform : 'desktop') as FeedbackPlatform,
    appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
    status,
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
    createdAtMs: toTimestampMs(data.createdAt),
  };
}

async function migrateLegacyPlayerIfPresent(playerId: string): Promise<PlayerProfileRecord | null> {
  if (!/^XO-[A-Z0-9]{4}$/.test(playerId)) return null;
  const legacySnap = await getDoc(doc(db, LEGACY_PLAYERS_COLLECTION, playerId)).catch(() => null);
  if (!legacySnap || !legacySnap.exists()) return null;

  const legacyData = legacySnap.data() as Record<string, unknown>;
  const record = docToUserRecord(legacyData);
  const slug = record.usernameSlug || toUsernameSlug(record.username);
  if (!slug) return null;

  const batch = writeBatch(db);
  const usernameRef = doc(db, USERNAMES_COLLECTION, slug);
  const claimSnap = await getDoc(usernameRef).catch(() => null);
  if (!claimSnap || !claimSnap.exists()) {
    batch.set(usernameRef, {
      usernameSlug: slug,
      playerId,
      createdAt: serverTimestamp(),
    });
  }

  const userPayload: Record<string, unknown> = {
    playerId,
    username: record.username,
    usernameSlug: slug,
    wins: record.wins,
    losses: record.losses,
    draws: record.draws,
    matchesPlayed: record.matchesPlayed,
    currentStreak: record.currentStreak,
    bestStreak: record.bestStreak,
    rankScore: record.rankScore,
    appVersion: APP_VERSION,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (auth.currentUser?.uid) {
    userPayload.ownerUid = auth.currentUser.uid;
  }

  batch.set(doc(db, USERS_COLLECTION, playerId), userPayload);
  await batch.commit().catch(() => {});

  const migratedSnap = await getDoc(doc(db, USERS_COLLECTION, playerId)).catch(() => null);
  if (migratedSnap?.exists()) {
    return docToUserRecord(migratedSnap.data() as Record<string, unknown>);
  }
  return record;
}

export async function registerUniquePlayerProfile(
  rawUsername: string,
  preferredId?: string
): Promise<PlayerProfileRecord> {
  const err = validateUsernameInput(rawUsername);
  if (err) throw new Error(err);

  const username = rawUsername.trim().slice(0, 16);
  const slug = toUsernameSlug(username);

  const usernameRef = doc(db, USERNAMES_COLLECTION, slug);
  let existingClaimSnap;
  try {
    existingClaimSnap = await getDoc(usernameRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${USERNAMES_COLLECTION}/${slug}`);
  }

  if (existingClaimSnap.exists()) {
    const claimedById = String(existingClaimSnap.data().playerId || '');
    if (preferredId && claimedById === preferredId) {
      try {
        const existingUserSnap = await getDoc(doc(db, USERS_COLLECTION, preferredId));
        if (existingUserSnap.exists()) {
          return docToUserRecord(existingUserSnap.data() as Record<string, unknown>);
        }
        const migrated = await migrateLegacyPlayerIfPresent(preferredId);
        if (migrated) return migrated;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `${USERS_COLLECTION}/${preferredId}`);
      }
    }
    throw new Error(`Username "${username}" is already taken. Please pick another.`);
  }

  // Generate a collision-free XO-XXXX ID across users & legacy players
  let playerId =
    preferredId && /^XO-[A-Z0-9]{4}$/.test(preferredId) ? preferredId : generatePlayerId();
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const [userCheck, legacyCheck] = await Promise.all([
        getDoc(doc(db, USERS_COLLECTION, playerId)),
        getDoc(doc(db, LEGACY_PLAYERS_COLLECTION, playerId)).catch(() => null),
      ]);
      if (!userCheck.exists() && !legacyCheck?.exists()) break;
      playerId = generatePlayerId();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${USERS_COLLECTION}/${playerId}`);
    }
  }

  const uid = auth.currentUser?.uid;
  const profilePayload: Record<string, unknown> = {
    playerId,
    username,
    usernameSlug: slug,
    wins: 0,
    losses: 0,
    draws: 0,
    matchesPlayed: 0,
    currentStreak: 0,
    bestStreak: 0,
    rankScore: 1000,
    appVersion: APP_VERSION,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (uid) {
    profilePayload.ownerUid = uid;
  }

  const batch = writeBatch(db);
  batch.set(usernameRef, {
    usernameSlug: slug,
    playerId,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, USERS_COLLECTION, playerId), profilePayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${USERS_COLLECTION}/${playerId}`);
  }

  return {
    playerId,
    username,
    usernameSlug: slug,
    wins: 0,
    losses: 0,
    draws: 0,
    matchesPlayed: 0,
    currentStreak: 0,
    bestStreak: 0,
    rankScore: 1000,
    appVersion: APP_VERSION,
    ownerUid: uid,
  };
}

export async function renamePlayerUsername(
  playerId: string,
  newRawUsername: string
): Promise<{username: string; usernameSlug: string}> {
  const err = validateUsernameInput(newRawUsername);
  if (err) throw new Error(err);

  const username = newRawUsername.trim().slice(0, 16);
  const newSlug = toUsernameSlug(username);

  const userRef = doc(db, USERS_COLLECTION, playerId);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${USERS_COLLECTION}/${playerId}`);
  }

  if (!userSnap.exists()) {
    const migrated = await migrateLegacyPlayerIfPresent(playerId);
    if (migrated) {
      userSnap = await getDoc(userRef).catch(() => null);
    }
  }

  if (!userSnap || !userSnap.exists()) {
    const created = await registerUniquePlayerProfile(username, playerId);
    return {username: created.username, usernameSlug: created.usernameSlug};
  }

  const existingData = userSnap.data();
  if (existingData.usernameSlug === newSlug) {
    return {username, usernameSlug: newSlug};
  }

  const usernameRef = doc(db, USERNAMES_COLLECTION, newSlug);
  let claimSnap;
  try {
    claimSnap = await getDoc(usernameRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${USERNAMES_COLLECTION}/${newSlug}`);
  }

  if (claimSnap.exists() && claimSnap.data().playerId !== playerId) {
    throw new Error(`Username "${username}" is already claimed by another player.`);
  }

  const batch = writeBatch(db);
  if (!claimSnap.exists()) {
    batch.set(usernameRef, {
      usernameSlug: newSlug,
      playerId,
      createdAt: serverTimestamp(),
    });
  }
  batch.update(userRef, {
    username,
    usernameSlug: newSlug,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${USERS_COLLECTION}/${playerId}`);
  }

  return {username, usernameSlug: newSlug};
}

function computeRankDelta(
  outcome: 'win' | 'loss' | 'draw',
  mode: GameMode,
  nextStreak: number,
  aiDifficulty?: AIDifficulty
): number {
  if (mode === 'online' || mode === 'p2p' || mode === 'bluetooth') {
    if (outcome === 'win') return Math.min(50, 24 + Math.min(14, nextStreak * 2));
    if (outcome === 'draw') return 4;
    return -14;
  }
  if (mode === 'ai') {
    const scale =
      aiDifficulty === 'grandmaster'
        ? {win: 26, draw: 6, loss: -12}
        : aiDifficulty === 'tactician'
          ? {win: 18, draw: 3, loss: -10}
          : aiDifficulty === 'clever'
            ? {win: 12, draw: 2, loss: -7}
            : {win: 6, draw: 1, loss: -4};
    if (outcome === 'win') return Math.min(50, scale.win + Math.min(10, nextStreak));
    if (outcome === 'draw') return scale.draw;
    return scale.loss;
  }
  return 0;
}

export async function syncMatchOutcomeToLeaderboard(params: {
  playerId: string;
  username: string;
  outcome: 'win' | 'loss' | 'draw';
  mode: GameMode;
  variant?: RuleVariant;
  aiDifficulty?: AIDifficulty;
}): Promise<PlayerProfileRecord | null> {
  if (!/^XO-[A-Z0-9]{4}$/.test(params.playerId)) return null;
  if (params.mode === 'local') return null;

  const userRef = doc(db, USERS_COLLECTION, params.playerId);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${USERS_COLLECTION}/${params.playerId}`);
  }

  if (!snap.exists()) {
    const migrated = await migrateLegacyPlayerIfPresent(params.playerId);
    if (migrated) {
      snap = await getDoc(userRef).catch(() => null);
    } else {
      try {
        await registerUniquePlayerProfile(
          params.username || `Player ${params.playerId.slice(3)}`,
          params.playerId
        );
        snap = await getDoc(userRef);
      } catch {
        return null;
      }
    }
  }

  if (!snap || !snap.exists()) return null;
  const cur = docToUserRecord(snap.data() as Record<string, unknown>);
  const nextStreak = params.outcome === 'win' ? cur.currentStreak + 1 : 0;
  const bestStreak = Math.max(cur.bestStreak, nextStreak);
  const delta = computeRankDelta(params.outcome, params.mode, nextStreak, params.aiDifficulty);
  const nextRankScore = Math.max(100, Math.min(10000, cur.rankScore + delta));

  const nextWins = cur.wins + (params.outcome === 'win' ? 1 : 0);
  const nextLosses = cur.losses + (params.outcome === 'loss' ? 1 : 0);
  const nextDraws = cur.draws + (params.outcome === 'draw' ? 1 : 0);
  const nextMatchesPlayed = cur.matchesPlayed + 1;

  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const matchPayload: Record<string, unknown> = {
    playerId: params.playerId,
    mode: params.mode,
    variant: params.variant ?? 'classic',
    outcome: params.outcome,
    rankDelta: nextRankScore - cur.rankScore,
    rankAfter: nextRankScore,
    createdAt: serverTimestamp(),
  };
  if (params.mode === 'ai' && params.aiDifficulty) {
    matchPayload.aiDifficulty = params.aiDifficulty;
  }

  const batch = writeBatch(db);
  batch.update(userRef, {
    wins: nextWins,
    losses: nextLosses,
    draws: nextDraws,
    matchesPlayed: nextMatchesPlayed,
    currentStreak: nextStreak,
    bestStreak,
    rankScore: nextRankScore,
    lastMode: params.mode,
    appVersion: APP_VERSION,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, USERS_COLLECTION, params.playerId, 'matches', matchId), matchPayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${USERS_COLLECTION}/${params.playerId}`);
  }

  return {
    ...cur,
    wins: nextWins,
    losses: nextLosses,
    draws: nextDraws,
    matchesPlayed: nextMatchesPlayed,
    currentStreak: nextStreak,
    bestStreak,
    rankScore: nextRankScore,
    lastMode: params.mode,
    appVersion: APP_VERSION,
  };
}

export async function fetchPlayerProfile(playerId: string): Promise<PlayerProfileRecord | null> {
  if (!/^XO-[A-Z0-9]{4}$/.test(playerId)) return null;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, playerId));
    if (snap.exists()) {
      return docToUserRecord(snap.data() as Record<string, unknown>);
    }
    return await migrateLegacyPlayerIfPresent(playerId);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${USERS_COLLECTION}/${playerId}`);
  }
}

export function subscribeLeaderboard(
  onData: (players: PlayerProfileRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = USERS_COLLECTION;
  const q = query(collection(db, path), orderBy('rankScore', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => docToUserRecord(d.data() as Record<string, unknown>));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeUserMatchHistory(
  playerId: string,
  onData: (matches: UserMatchRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `${USERS_COLLECTION}/${playerId}/matches`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: UserMatchRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          playerId: String(data.playerId || playerId),
          mode: (typeof data.mode === 'string' ? data.mode : 'ai') as UserMatchRecord['mode'],
          variant: data.variant === 'bolt' ? 'bolt' : 'classic',
          outcome: (typeof data.outcome === 'string' ? data.outcome : 'draw') as UserMatchRecord['outcome'],
          aiDifficulty: typeof data.aiDifficulty === 'string' ? (data.aiDifficulty as AIDifficulty) : undefined,
          rankDelta: typeof data.rankDelta === 'number' ? data.rankDelta : 0,
          rankAfter: typeof data.rankAfter === 'number' ? data.rankAfter : 1000,
          createdAtMs: toTimestampMs(data.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function submitFeedbackToDb(input: {
  playerId: string;
  username: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
  source: FeedbackSource;
}): Promise<string> {
  const cleanMsg = input.message.trim().slice(0, 1000);
  if (cleanMsg.length < 3) {
    throw new Error('Please write at least 3 characters of feedback.');
  }
  const cleanName = (input.username.trim() || 'Player').slice(0, 16);
  const cleanId = /^XO-[A-Z0-9]{4}$/.test(input.playerId) ? input.playerId : generatePlayerId();
  const rating = Math.max(1, Math.min(5, Math.round(input.rating)));
  const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const payload: Record<string, unknown> = {
    playerId: cleanId,
    username: cleanName,
    category: input.category,
    rating,
    message: cleanMsg,
    source: input.source,
    platform: detectFeedbackPlatform(),
    appVersion: APP_VERSION,
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (auth.currentUser?.uid) {
    payload.ownerUid = auth.currentUser.uid;
  }

  try {
    await setDoc(doc(db, FEEDBACKS_COLLECTION, feedbackId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${FEEDBACKS_COLLECTION}/${feedbackId}`);
  }

  return feedbackId;
}

export function subscribeAdminFeedbacks(
  onData: (entries: FeedbackEntryRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = FEEDBACKS_COLLECTION;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => docToFeedbackRecord(d.id, d.data() as Record<string, unknown>)));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function updateFeedbackTriageAdmin(
  feedbackId: string,
  status: FeedbackStatus,
  adminNote?: string
): Promise<void> {
  const payload: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (typeof adminNote === 'string') {
    payload.adminNote = adminNote.trim().slice(0, 500);
  }
  try {
    await updateDoc(doc(db, FEEDBACKS_COLLECTION, feedbackId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${FEEDBACKS_COLLECTION}/${feedbackId}`);
  }
}

export async function deleteFeedbackAdmin(feedbackId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, FEEDBACKS_COLLECTION, feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${FEEDBACKS_COLLECTION}/${feedbackId}`);
  }
}

export const MATCH_REQUEST_TTL_MS = 120_000;

export async function createMatchRequestDoc(input: {
  requestId: string;
  fromId: string;
  fromName: string;
  toId: string;
  variant: RuleVariant;
}): Promise<void> {
  if (!/^XO-[A-Z0-9]{4}$/.test(input.fromId) || !/^XO-[A-Z0-9]{4}$/.test(input.toId)) return;
  if (input.fromId === input.toId) return;

  const cleanRequestId = input.requestId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (cleanRequestId.length < 4) return;

  const cleanFromName = (input.fromName.trim() || 'Player').slice(0, 16);

  try {
    await setDoc(doc(db, USERS_COLLECTION, input.toId, 'requests', cleanRequestId), {
      requestId: cleanRequestId,
      fromId: input.fromId,
      fromName: cleanFromName,
      toId: input.toId,
      variant: input.variant,
      status: 'pending',
      expiresAtMs: Date.now() + MATCH_REQUEST_TTL_MS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore silently if target hasn't synced to Firestore yet or offline; WS handles live delivery
  }
}

export async function markMatchRequestHandled(
  toId: string,
  requestId: string,
  status: Exclude<MatchRequestStatus, 'pending'>
): Promise<void> {
  if (!/^XO-[A-Z0-9]{4}$/.test(toId) || !requestId) return;
  const reqRef = doc(db, USERS_COLLECTION, toId, 'requests', requestId);
  try {
    await updateDoc(reqRef, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // May already be handled/deleted
  }
  try {
    await deleteDoc(reqRef);
  } catch {
    // Cleanup best-effort
  }
}

export async function cleanupStaleMatchRequests(playerId: string): Promise<void> {
  if (!/^XO-[A-Z0-9]{4}$/.test(playerId)) return;
  try {
    const snap = await getDocs(
      query(collection(db, USERS_COLLECTION, playerId, 'requests'), limit(25))
    );
    const now = Date.now();
    await Promise.all(
      snap.docs.map(async (d) => {
        const data = d.data() as Record<string, unknown>;
        const status = typeof data.status === 'string' ? data.status : 'pending';
        const expiresAtMs = typeof data.expiresAtMs === 'number' ? data.expiresAtMs : 0;
        if (status !== 'pending' || expiresAtMs <= now) {
          if (status === 'pending') {
            await markMatchRequestHandled(playerId, d.id, 'expired');
          } else {
            await deleteDoc(d.ref).catch(() => {});
          }
        }
      })
    );
  } catch {
    // Offline or non-critical
  }
}

export function subscribeIncomingMatchRequests(
  playerId: string,
  onRequests: (requests: FirestoreMatchRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!/^XO-[A-Z0-9]{4}$/.test(playerId)) {
    return () => {};
  }
  const colRef = collection(db, USERS_COLLECTION, playerId, 'requests');
  const q = query(colRef, where('status', '==', 'pending'), limit(20));

  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const active: FirestoreMatchRequest[] = [];

      for (const d of snapshot.docs) {
        const data = d.data() as Record<string, unknown>;
        const expiresAtMs = typeof data.expiresAtMs === 'number' ? data.expiresAtMs : 0;
        if (expiresAtMs <= now) {
          void markMatchRequestHandled(playerId, d.id, 'expired');
          continue;
        }
        active.push({
          requestId: String(data.requestId || d.id),
          fromId: String(data.fromId || ''),
          fromName: String(data.fromName || 'Player'),
          toId: String(data.toId || playerId),
          variant: data.variant === 'bolt' ? 'bolt' : 'classic',
          status: 'pending',
          expiresAtMs,
          createdAtMs: toTimestampMs(data.createdAt),
        });
      }

      active.sort((a, b) => b.expiresAtMs - a.expiresAtMs);
      onRequests(active);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}
