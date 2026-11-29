/**
 * ============================================================================
 *  CAMPUSOS — FILE 4 OF 12: LOGIN / LOGOUT / THE SESSION
 * ============================================================================
 *
 *  PLAIN ENGLISH: This file is the "front desk" of the app. Screens never
 *  talk to the network themselves — they call login() / register() /
 *  logout() from here, and this file talks to the server (via api.js).
 *
 *  THE LOGIN JOURNEY (the most important function in the project):
 *
 *    LoginScreen ──► login({identifier, password})
 *                        │
 *                        ├─ 1. POST /api/auth/login  (api.js, file 5)
 *                        │      server checks the password in the DB
 *                        │      server replies with { accessToken,
 *                        │        refreshToken, user }
 *                        │
 *                        ├─ 2. persistSession(...)  ← save session
 *                        │      • always kept in MEMORY (memorySession)
 *                        │      • ALSO written to localStorage if the
 *                        │        user ticked "Remember me"
 *                        │      • setTokens(...) hands the two JWTs to
 *                        │        api.js so future requests carry them
 *                        │
 *                        ├─ 3. mirrorUser(...)      ← keep a local copy
 *                        │
 *                        ├─ 4. refreshAll()         ← download classes,
 *                        │      tasks, notes, announcements so Home isn't
 *                        │      empty when it renders
 *                        │
 *                        └─ 5. return the public user
 *                              AuthContext sets `user` → app swaps
 *                              LoginScreen for the main tabs. Done.
 *
 *  TWO KINDS OF SESSION:
 *    memorySession  → lives only in RAM; gone when you close the tab
 *                     (this is what "Remember me" OFF means)
 *    read('session')→ persisted in localStorage; survives restarts
 *                     (only written when remember === true)
 *    currentSession() returns whichever exists — memory wins.
 *
 *  NEVER TRUST THE CLIENT: password lives ONLY on the server. The client
 *  sends it once over HTTPS-ish local HTTP, and never stores it — only the
 *  tokens and the "public" profile (see publicUser() below).
 *
 *  Talks to the Campus OS API through services/api.js. The session (user +
 *  tokens) lives in memory; when "Remember me" is on it is also persisted
 *  through storage.js so the app restores it at boot. Without a connection
 *  the cached session still restores — mutations then fail with
 *  `err.offline === true`.
 */
import { read, write } from './storage';
import {
  apiRequest, refreshAll, setTokens, clearTokens,
} from './api';

/** Session kept in memory when "Remember me" is off (lost on app restart). */
let memorySession = null;

function fail(message, field) {
  const err = new Error(message);
  if (field) err.field = field;
  return err;
}

/**
 * Strip a user down to the fields the UI is allowed to see.
 * WHY: the server user object may contain hashes/roles we don't want to
 * keep around client-side. This is a whitelist — anything NOT listed here
 * (password hash!) simply never enters the session.
 */
export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    idNumber: user.idNumber,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar || null,
  };
}

export function findUserById(id) {
  return read('users', []).find((u) => u.id === id) || null;
}

export function findUserByField(field, value, excludeId) {
  const v = String(value || '').trim().toLowerCase();
  return (
    read('users', []).find(
      (u) => u.id !== excludeId && String(u[field] || '').trim().toLowerCase() === v,
    ) || null
  );
}

/** Mirror a server user into the local users cache (read helpers + tests). */
async function mirrorUser(user) {
  if (!user?.id) return;
  const users = read('users', []);
  const idx = users.findIndex((u) => u.id === user.id);
  await write(
    'users',
    idx >= 0 ? users.map((u, i) => (i === idx ? { ...u, ...user } : u)) : [...users, user],
  );
}

function currentSession() {
  return memorySession || read('session', null);
}

/**
 * Save the session after a successful login/register.
 *
 *   remember ON  → written to localStorage (survives closing the browser)
 *   remember OFF → memorySession ONLY; refreshing the page = logged out
 *
 * setTokens() is the crucial side-effect: it installs the two JWTs inside
 * api.js (file 5) so EVERY future request automatically sends
 * `Authorization: Bearer <accessToken>` without screens thinking about it.
 */
async function persistSession(session) {
  memorySession = session;
  // "Remember me" off → memory only; nothing survives an app restart.
  await write('session', session.remember ? session : null);
  setTokens({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
  });
}

/** Wipe everything: memory + persisted copy + the tokens inside api.js. */
async function endSession() {
  memorySession = null;
  clearTokens();
  await write('session', null);
}

/**
 * Restore the current session at boot (memory first, then persisted).
 * Called by AuthContext Phase 3. Returns { user, remember } or null.
 * A "half session" (e.g. missing tokens) is treated as logged out —
 * better to force a clean login than to run with broken state.
 */
export async function getSession() {
  const session = currentSession();
  if (!session?.userId || !session?.user || !session?.accessToken) {
    if (session) await endSession(); // legacy/incomplete session → sign out
    return null;
  }
  setTokens({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
  });
  return { user: publicUser(session.user), remember: !!session.remember };
}

/** Synchronous session peek (for refreshing the in-memory user after edits). */
export function getSessionSync() {
  const session = currentSession();
  if (!session?.userId || !session?.user) return null;
  return { user: publicUser(session.user), remember: !!session.remember };
}

/**
 * SIGN IN — the full round trip (see header diagram).
 *
 * Steps: POST credentials → save session+tokens → download all feeds.
 * The feed download is wrapped in try/catch: if it fails (offline right
 * after login) we still consider the login successful — the screens will
 * show empty states instead of crashing.
 */
export async function login({ identifier, password, remember }) {
  // 1. Send credentials. auth:false = don't attach a Bearer token
  //    (obviously — we don't have one yet).
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    auth: false,
    body: { identifier, password },
  });

  // 2. Save the session + install the JWTs into api.js
  await persistSession({
    userId: data.user.id,
    user: data.user,
    remember: !!remember,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
  // 3. Keep a local copy of the profile (for offline read helpers)
  await mirrorUser(data.user);

  // 4. Pre-load every feed so the Dashboard has data immediately
  try {
    await refreshAll();
  } catch (e) {
    console.warn('feed refresh after login failed', e);
  }

  // 5. Return ONLY the public fields (no tokens — AuthContext just
  //    needs to know WHO is logged in)
  return publicUser(data.user);
}

/** Register a new account. Throws with `.field` for inline errors. */
export async function register({
  fullName, idNumber, email, password, role, remember = true,
}) {
  const data = await apiRequest('/auth/register', {
    method: 'POST',
    auth: false,
    body: { fullName, email, password, idNumber, role },
  });

  if (!data.accessToken) {
    // SMTP configured: the account awaits email verification (dev mode
    // auto-verifies and always returns tokens).
    throw fail(
      'Registration successful — check your email to verify your account, then sign in.',
      'email',
    );
  }

  await persistSession({
    userId: data.user.id,
    user: data.user,
    remember: !!remember,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
  await mirrorUser(data.user);

  try {
    await refreshAll();
  } catch (e) {
    console.warn('feed refresh after register failed', e);
  }

  return publicUser(data.user);
}

/**
 * SIGN OUT.
 *
 * Order matters: kill the LOCAL session FIRST, then (optionally) tell the
 * server. JWTs are "stateless" — the server doesn't track sessions, so
 * there's nothing to invalidate there; the tokens simply become unused.
 * That's why the server call is wrapped in try/catch: even if it fails,
 * the user is still logged out locally.
 */
export async function logout() {
  const hadSession = !!(memorySession || read('session', null));
  await endSession();
  if (hadSession) {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // stateless endpoint — the local session is already gone
    }
  }
}

/** Update profile fields (server enforces duplicate ID/email checks). */
export async function updateProfile(userId, { fullName, idNumber, email, avatar }) {
  const body = {};
  if (fullName !== undefined) body.fullName = fullName;
  if (idNumber !== undefined) body.idNumber = idNumber;
  if (email !== undefined) body.email = email;
  if (avatar !== undefined) body.avatar = avatar;

  const data = await apiRequest('/users/profile', {
    method: 'PATCH',
    body,
  });

  const session = currentSession();
  if (session && session.userId === userId) {
    const next = { ...session, user: data.user };
    if (next.remember) await write('session', next);
    else memorySession = next;
  }
  await mirrorUser(data.user);

  return publicUser(data.user);
}

/** Change password after verifying the current one. */
export async function changePassword(userId, { current, next }) {
  await apiRequest('/auth/change-password', {
    method: 'POST',
    body: { current, next },
  });
}
