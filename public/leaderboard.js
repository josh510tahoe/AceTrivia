/**
 * AceTrivia Auth, Configurable Unique Usernames & Live Firestore Leaderboard service.
 *
 * Uses Firebase Auth (Google OAuth 2.0 / OIDC) with completely separate,
 * user-configurable usernames stored in Cloud Firestore (emails are never
 * stored publicly or exposed on leaderboards).
 */

import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  signInAnonymously,
  linkWithPopup,
  signOut,
  onAuthStateChanged,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from "/firebase-config.js";

const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$/;

export function validateUsername(raw) {
  const trimmed = (raw || "").trim();
  if (trimmed.length < 3 || trimmed.length > 20) {
    return { ok: false, error: "Username must be 3–20 characters." };
  }
  if (!USERNAME_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Start with a letter or number, and use only letters, numbers, _ or -."
    };
  }
  return { ok: true, username: trimmed, usernameLower: trimmed.toLowerCase() };
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    if (err && (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment")) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signInAsGuest() {
  const result = await signInAnonymously(auth);
  return result.user;
}

export async function linkGuestToGoogle() {
  if (!auth.currentUser || !auth.currentUser.isAnonymous) return null;
  const result = await linkWithPopup(auth.currentUser, googleProvider);
  return result.user;
}

export async function signOutUser() {
  await signOut(auth);
}

export async function fetchUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * Atomically claim or change a user's unique handle using a Firestore transaction.
 * Releases the old handle reservation if the user is renaming.
 */
export async function claimOrUpdateUsername(uid, rawUsername, localStats = {}, todayKey = null) {
  const check = validateUsername(rawUsername);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const { username, usernameLower } = check;

  const userRef = doc(db, "users", uid);
  const newHandleRef = doc(db, "usernames", usernameLower);

  const updatedProfile = await runTransaction(db, async (tx) => {
    const [userSnap, newHandleSnap] = await Promise.all([tx.get(userRef), tx.get(newHandleRef)]);
    const existingUser = userSnap.exists() ? userSnap.data() : null;
    const oldLower = existingUser ? existingUser.usernameLower : null;

    if (newHandleSnap.exists() && newHandleSnap.data().uid !== uid) {
      throw new Error(`"@${username}" is already taken. Try another handle.`);
    }

    if (oldLower && oldLower !== usernameLower) {
      tx.delete(doc(db, "usernames", oldLower));
    }

    if (!newHandleSnap.exists()) {
      tx.set(newHandleRef, {
        uid,
        username,
        claimedAt: serverTimestamp()
      });
    }

    const bestDaily = Math.max(Number(existingUser?.bestDaily) || 0, Number(localStats.bestDaily) || 0);
    const streak = Math.max(Number(existingUser?.streak) || 0, Number(localStats.streak) || 0);
    const gamesPlayed = Number(existingUser?.gamesPlayed) || 0;
    const totalPoints = Number(existingUser?.totalPoints) || 0;
    const acesTotal = Number(existingUser?.acesTotal) || 0;
    const openTotalPoints = Number(existingUser?.openTotalPoints) || 0;
    const openBestScore = Number(existingUser?.openBestScore) || 0;
    const openGamesPlayed = Number(existingUser?.openGamesPlayed) || 0;
    const openAcesTotal = Number(existingUser?.openAcesTotal) || 0;
    const lastDailyCompleted = existingUser?.lastDailyCompleted || localStats.lastDailyCompleted || null;

    const nextProfile = {
      uid,
      username,
      usernameLower,
      bestDaily,
      streak,
      lastDailyCompleted,
      gamesPlayed,
      totalPoints,
      acesTotal,
      openTotalPoints,
      openBestScore,
      openGamesPlayed,
      openAcesTotal,
      updatedAt: serverTimestamp()
    };

    tx.set(userRef, nextProfile);
    return {
      ...nextProfile,
      updatedAt: new Date().toISOString()
    };
  });

  // If the user already posted today's leaderboard score, keep their display handle in sync.
  if (todayKey) {
    try {
      const todayEntryRef = doc(db, "dailyLeaderboards", todayKey, "entries", uid);
      const entrySnap = await getDoc(todayEntryRef);
      if (entrySnap.exists() && entrySnap.data().username !== username) {
        await updateDoc(todayEntryRef, { username });
      }
    } catch {
      // Non-fatal if user hasn't posted today.
    }
  }

  return updatedProfile;
}

/**
 * Submit a signed-in user's completed daily/archive match score to Cloud Firestore.
 * Daily entries are create-only (first play counts); aggregate user stats update cleanly.
 */
export async function submitDailyScore({ uid, username, dateKey, score, correct, aces, localProfile }) {
  if (!uid || !username) return { submitted: false, reason: "no_profile" };

  const entryRef = doc(db, "dailyLeaderboards", dateKey, "entries", uid);
  const existing = await getDoc(entryRef);
  if (existing.exists()) {
    return { submitted: false, reason: "already_submitted", entry: existing.data() };
  }

  const entryData = {
    uid,
    username,
    score: Math.max(0, Math.min(700, Math.round(score))),
    correct: Math.max(0, Math.min(7, Math.round(correct))),
    aces: Math.max(0, Math.min(7, Math.round(aces))),
    dateKey,
    submittedAt: serverTimestamp()
  };

  await setDoc(entryRef, entryData);

  // Update aggregate player profile stats for All-Time Daily Leaderboard
  const userRef = doc(db, "users", uid);
  const userSnap = await getDoc(userRef);
  if (userSnap.exists()) {
    const cur = userSnap.data();
    const nextBest = Math.max(Number(cur.bestDaily) || 0, entryData.score, Number(localProfile?.bestDaily) || 0);
    const nextStreak = Math.max(Number(cur.streak) || 0, Number(localProfile?.streak) || 0);
    const nextLastDaily = localProfile?.lastDailyCompleted || cur.lastDailyCompleted || null;

    await setDoc(userRef, {
      uid,
      username: cur.username,
      usernameLower: cur.usernameLower,
      bestDaily: nextBest,
      streak: nextStreak,
      lastDailyCompleted: nextLastDaily,
      gamesPlayed: (Number(cur.gamesPlayed) || 0) + 1,
      totalPoints: (Number(cur.totalPoints) || 0) + entryData.score,
      acesTotal: (Number(cur.acesTotal) || 0) + entryData.aces,
      openTotalPoints: Number(cur.openTotalPoints) || 0,
      openBestScore: Number(cur.openBestScore) || 0,
      openGamesPlayed: Number(cur.openGamesPlayed) || 0,
      openAcesTotal: Number(cur.openAcesTotal) || 0,
      updatedAt: serverTimestamp()
    });
  }

  return { submitted: true, entry: entryData };
}

/**
 * Atomically add a completed Open Play match score to the user's cumulative Open Play total.
 */
export async function submitOpenPlayScore({ uid, username, score, aces }) {
  if (!uid || !username) return { submitted: false, reason: "no_profile" };

  const cleanScore = Math.max(0, Math.min(700, Math.round(score)));
  const cleanAces = Math.max(0, Math.min(7, Math.round(aces)));
  const userRef = doc(db, "users", uid);

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) {
      return null;
    }
    const cur = snap.data();
    const openTotalPoints = (Number(cur.openTotalPoints) || 0) + cleanScore;
    const openBestScore = Math.max(Number(cur.openBestScore) || 0, cleanScore);
    const openGamesPlayed = (Number(cur.openGamesPlayed) || 0) + 1;
    const openAcesTotal = (Number(cur.openAcesTotal) || 0) + cleanAces;

    tx.set(userRef, {
      uid,
      username: cur.username,
      usernameLower: cur.usernameLower,
      bestDaily: Number(cur.bestDaily) || 0,
      streak: Number(cur.streak) || 0,
      lastDailyCompleted: cur.lastDailyCompleted || null,
      gamesPlayed: Number(cur.gamesPlayed) || 0,
      totalPoints: Number(cur.totalPoints) || 0,
      acesTotal: Number(cur.acesTotal) || 0,
      openTotalPoints,
      openBestScore,
      openGamesPlayed,
      openAcesTotal,
      updatedAt: serverTimestamp()
    });

    return { openTotalPoints, openBestScore, openGamesPlayed, openAcesTotal };
  });

  if (!result) return { submitted: false, reason: "no_profile" };
  return { submitted: true, ...result };
}

export async function fetchDailyLeaderboard(dateKey, maxRows = 25) {
  const q = query(
    collection(db, "dailyLeaderboards", dateKey, "entries"),
    orderBy("score", "desc"),
    limit(maxRows)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

export async function fetchAllTimeLeaderboard(maxRows = 25) {
  const q = query(collection(db, "users"), orderBy("totalPoints", "desc"), limit(maxRows));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data()).filter((u) => (Number(u.totalPoints) || 0) > 0);
}

export async function fetchOpenPlayLeaderboard(maxRows = 25) {
  const q = query(collection(db, "users"), orderBy("openTotalPoints", "desc"), limit(maxRows));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data()).filter((u) => (Number(u.openTotalPoints) || 0) > 0);
}
