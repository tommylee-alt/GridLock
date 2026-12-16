import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../firebase';
import type {
  AIDifficulty,
  FeedbackCategory,
  FeedbackPlatform,
  FeedbackSource,
  GameMode,
  PlayerProfileRecord,
} from '../types/game';
import {generatePlayerId} from './storageMigration';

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

function docToPlayerRecord(data: Record<string, unknown>): PlayerProfileRecord {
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
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : undefined,
  };
}

export async function registerUniquePlayerProfile(
  rawUsername: string,
  preferredId?: string
): Promise<PlayerProfileRecord> {
  const err = validateUsernameInput(rawUsername);
  if (err) throw new Error(err);

  const username = rawUsername.trim().slice(0, 16);
  const slug = toUsernameSlug(username);

  const usernameRef = doc(db, 'usernames', slug);
  let existingClaimSnap;
  try {
    existingClaimSnap = await getDoc(usernameRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${slug}`);
  }

  if (existingClaimSnap.exists()) {
    const claimedById = String(existingClaimSnap.data().playerId || '');
    if (preferredId && claimedById === preferredId) {
      try {
        const existingProfileSnap = await getDoc(doc(db, 'players', preferredId));
        if (existingProfileSnap.exists()) {
          return docToPlayerRecord(existingProfileSnap.data() as Record<string, unknown>);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `players/${preferredId}`);
      }
    }
    throw new Error(`Username "${username}" is already taken. Please pick another.`);
  }

  // Generate a collision-free XO-XXXX ID
  let playerId =
    preferredId && /^XO-[A-Z0-9]{4}$/.test(preferredId) ? preferredId : generatePlayerId();
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const idCheck = await getDoc(doc(db, 'players', playerId));
      if (!idCheck.exists()) break;
      playerId = generatePlayerId();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `players/${playerId}`);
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
  batch.set(doc(db, 'players', playerId), profilePayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `players/${playerId}`);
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

  const playerRef = doc(db, 'players', playerId);
  let playerSnap;
  try {
    playerSnap = await getDoc(playerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `players/${playerId}`);
  }

  if (!playerSnap.exists()) {
    const created = await registerUniquePlayerProfile(username, playerId);
    return {username: created.username, usernameSlug: created.usernameSlug};
  }

  const existingData = playerSnap.data();
  if (existingData.usernameSlug === newSlug) {
    return {username, usernameSlug: newSlug};
  }

  const usernameRef = doc(db, 'usernames', newSlug);
  let claimSnap;
  try {
    claimSnap = await getDoc(usernameRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${newSlug}`);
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
  batch.update(playerRef, {
    username,
    usernameSlug: newSlug,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `players/${playerId}`);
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
  aiDifficulty?: AIDifficulty;
}): Promise<PlayerProfileRecord | null> {
  if (!/^XO-[A-Z0-9]{4}$/.test(params.playerId)) return null;
  if (params.mode === 'local') return null;

  const playerRef = doc(db, 'players', params.playerId);
  let snap;
  try {
    snap = await getDoc(playerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `players/${params.playerId}`);
  }

  if (!snap.exists()) {
    try {
      await registerUniquePlayerProfile(params.username || `Player ${params.playerId.slice(3)}`, params.playerId);
      snap = await getDoc(playerRef);
    } catch {
      return null;
    }
  }

  if (!snap.exists()) return null;
  const cur = docToPlayerRecord(snap.data() as Record<string, unknown>);
  const nextStreak = params.outcome === 'win' ? cur.currentStreak + 1 : 0;
  const bestStreak = Math.max(cur.bestStreak, nextStreak);
  const delta = computeRankDelta(params.outcome, params.mode, nextStreak, params.aiDifficulty);
  const nextRankScore = Math.max(100, Math.min(10000, cur.rankScore + delta));

  const nextWins = cur.wins + (params.outcome === 'win' ? 1 : 0);
  const nextLosses = cur.losses + (params.outcome === 'loss' ? 1 : 0);
  const nextDraws = cur.draws + (params.outcome === 'draw' ? 1 : 0);
  const nextMatchesPlayed = cur.matchesPlayed + 1;

  try {
    await updateDoc(playerRef, {
      wins: nextWins,
      losses: nextLosses,
      draws: nextDraws,
      matchesPlayed: nextMatchesPlayed,
      currentStreak: nextStreak,
      bestStreak,
      rankScore: nextRankScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `players/${params.playerId}`);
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
  };
}

export async function fetchPlayerProfile(playerId: string): Promise<PlayerProfileRecord | null> {
  if (!/^XO-[A-Z0-9]{4}$/.test(playerId)) return null;
  try {
    const snap = await getDoc(doc(db, 'players', playerId));
    if (!snap.exists()) return null;
    return docToPlayerRecord(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `players/${playerId}`);
  }
}

export function subscribeLeaderboard(
  onData: (players: PlayerProfileRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'players';
  const q = query(collection(db, path), orderBy('rankScore', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => docToPlayerRecord(d.data() as Record<string, unknown>));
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
    appVersion: '2.1.0',
    createdAt: serverTimestamp(),
  };

  if (auth.currentUser?.uid) {
    payload.ownerUid = auth.currentUser.uid;
  }

  try {
    await setDoc(doc(db, 'feedback', feedbackId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `feedback/${feedbackId}`);
  }

  return feedbackId;
}
