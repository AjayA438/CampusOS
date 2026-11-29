/**
 * ============================================================================
 *  CAMPUSOS — FILE 5 OF 12: THE POST OFFICE (every request to the server)
 * ============================================================================
 *
 *  PLAIN ENGLISH: This is the single doorway between the app and the server.
 *  Nothing else in the app is allowed to call `fetch()` — every screen goes
 *  through apiRequest(). That gives us one place to handle:
 *
 *    • the base URL        (http://localhost:4000/api)
 *    • the auth header     (Authorization: Bearer <token>)
 *    • token refresh       (401 → try refresh → retry once)
 *    • error shapes        (.status / .field / .offline)
 *
 *  ANALOGY — a mail courier:
 *    apiRequest() is a courier. You hand it a letter (path + body), it
 *    addresses the envelope (URL + headers), sends it, and brings back the
 *    reply. If the reply says "your pass expired" (401), the courier
 *    quietly gets a new pass (refresh token) and re-sends your letter ONCE
 *    — you never even notice.
 *
 *  WHAT A JWT LOOKS (access token) LIKE:
 *    eyJhbGciOi... . eyJzdWIiOi... . signature
 *    ──── header ─── ─── payload ───  ── HMAC proof the server signed it
 *    (base64)        (sub=user id, role, expiry — readable by anyone,
 *                     but TAMPER-EVIDENT: change a letter → signature dies)
 *
 *  TWO TOKENS, TWO JOBS:
 *    accessToken   short-lived (minutes)  → sent on every request
 *    refreshToken  long-lived (days)      → used ONLY to mint a new
 *                                           access token after it expires
 *
 *  REQUEST LIFECYCLE:
 *
 *    apiRequest('/classes')
 *        │
 *        ├─ build headers (+ Bearer if we have an access token)
 *        ├─ fetch(...)            ── network down? → err.offline = true
 *        │
 *        ├─ got 401?  ── yes ──► tryRefresh()  ── ok ──► replay request
 *        │                │                                (retry:false so
 *        │                └─ failed → clear tokens → 401   we loop only once)
 *        │
 *        ├─ parse JSON body
 *        └─ !res.ok ? throw Error(status, message, field) : return data
 *
 *  WHY `refreshAll()` EXISTS: after login (or app boot) we download the
 *  four feeds the UI shows — classes, tasks, notes, announcements — in
 *  PARALLEL (Promise.all = all four at once, like sending 4 couriers
 *  together instead of one-by-one). Only after ALL succeed do we overwrite
 *  the cache: a failed call therefore leaves the previous snapshot intact
 *  (this is called "replace-on-refresh").
 *
 * ============================================================================
 *  Base URL comes from EXPO_PUBLIC_API_URL (defaults to the local
 *  dev server: http://localhost:4000/api).
 *  `fetch` is injectable (setFetch) so src/tests can run a complete
 *  in-memory fake of the API without any network.
 *  Access/refresh tokens live in memory; a 401 response transparently
 *  refreshes once via POST /auth/refresh and retries the request.
 *  Network failures surface as `err.offline === true` with a friendly
 *  message so screens can distinguish "server said no" from
 *  "server unreachable".
 * ============================================================================
 */
import { read, write } from './storage';

const DEFAULT_BASE =
  (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_API_URL) ||
  'http://localhost:4000/api';

// ── Module-level state (there is exactly ONE of each, shared app-wide) ──
let baseUrl = String(DEFAULT_BASE).replace(/\/+$/, '');
let fetchImpl = null;   // test hook: inject a fake fetch (null = use real)
let accessToken = null; // JWT sent as `Authorization: Bearer ...`
let refreshToken = null;// JWT used only to mint a new access token

/** Inject a fetch implementation (tests). Pass null to restore the global. */
export function setFetch(fn) {
  fetchImpl = fn;
}

/** Override the API base URL (device testing, custom deploys). */
export function setBaseUrl(url) {
  baseUrl = String(url || DEFAULT_BASE).replace(/\/+$/, '');
}

export function getBaseUrl() {
  return baseUrl;
}

/** Install tokens (called by the auth service after login/restore). */
export function setTokens(tokens = {}) {
  accessToken = tokens.accessToken || null;
  refreshToken = tokens.refreshToken || null;
}

export function getTokens() {
  return { accessToken, refreshToken };
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
}

function callFetch(url, options) {
  const fn = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fn) {
    const err = offlineError(new Error('fetch is unavailable'));
    throw err;
  }
  return fn(url, options);
}

function offlineError(cause) {
  const err = new Error(
    'Cannot reach the Campus OS server. Check your connection and try again.',
  );
  err.offline = true;
  err.cause = cause;
  return err;
}

function apiError(status, message, field) {
  const err = new Error(message || `Request failed (${status}).`);
  err.status = status;
  if (field) err.field = field;
  return err;
}

/**
 * REFRESH — exchange the long-lived refresh token for a fresh access token.
 * Called automatically when a request comes back 401.
 *
 * Returns true  → we got a new access token (caller should retry)
 * Returns false → refresh failed (tokens dead → user must log in again)
 *
 * Side-effect worth noticing: if "Remember me" was on, the NEW tokens are
 * also written back to localStorage — otherwise the persisted session would
 * keep the OLD (now-dead) tokens and the next app start would log out.
 */
async function tryRefresh() {
  if (!refreshToken) return false;
  try {
    const res = await callFetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      clearTokens(); // refresh token rejected → force a clean state
      return false;
    }
    const data = await res.json();
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });

    // Keep the persisted copy in sync (only if the user chose to be remembered)
    const session = read('session', null);
    if (session?.remember) {
      await write('session', {
        ...session,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
    }
    return !!data.accessToken;
  } catch {
    return false; // network blip during refresh → treat as failure
  }
}

/**
 * Perform an API request.
 *
 * @param {string} path  e.g. "/classes" (appended to the base URL)
 * @param {object} [opts]
 * @param {string} [opts.method]  HTTP method (default GET)
 * @param {any}    [opts.body]    JSON-serialised when given
 * @param {boolean}[opts.auth]    send the bearer token (default true)
 * @param {boolean}[opts.retry]   allow one transparent refresh (default true)
 * @returns {Promise<any>} parsed JSON body (null for 204/empty)
 * @throws  Error with `.status` / `.field` (server) or `.offline` (network)
 */
export async function apiRequest(path, opts = {}) {
  const { method = 'GET', body, auth = true, retry = true } = opts;

  // Build the envelope. The Bearer scheme = "the token below proves who I am"
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  // ── SEND ──────────────────────────────────────────────────────────────
  let res;
  try {
    res = await callFetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    // fetch() throws on DNS failure / no network / server refused —
    // that is NOT the same as the server saying "no" (401/403).
    // Tag it .offline so screens can show "you're offline" instead of
    // a scary error.
    throw offlineError(e);
  }

  // ── AUTO-RENEW (the 401 dance) ───────────────────────────────────────
  // 401 = "I don't recognize your access token" (it expired).
  // We still have the refresh token → ask for a new access token →
  // REPLAY this exact request. `retry: false` on the replay guarantees
  // we never recurse more than once (an infinite retry loop would melt
  // the app if the refresh endpoint itself kept returning 401).
  if (res.status === 401 && auth && refreshToken && retry) {
    if (await tryRefresh()) {
      return apiRequest(path, { method, body, auth, retry: false });
    }
    // refresh failed → fall through; the 401 below will surface normally
    // and AuthContext will sign the user out.
  }

  // ── PARSE ─────────────────────────────────────────────────────────────
  // res.text() first (not res.json()) so empty bodies (204) don't throw.
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null; // non-JSON body → callers get null, not a crash
    }
  }

  // ── REPORT ────────────────────────────────────────────────────────────
  // Server said no: attach status/message/field so LoginScreen can show
  // "Wrong password" next to the right input box (data.field).
  if (!res.ok) {
    throw apiError(res.status, data?.message, data?.field);
  }
  return data;
}

/**
 * Pull every feed the app renders and REPLACE the local cache with it
 * (replace-on-refresh: a failed call leaves the previous snapshot intact
 * because the writes only happen after all requests succeed).
 */
export async function refreshAll() {
  const [classes, tasks, notes, announcements] = await Promise.all([
    apiRequest('/classes'),
    apiRequest('/tasks'),
    apiRequest('/notes'),
    apiRequest('/announcements'),
  ]);

  await write('classes', classes || []);
  await write('tasks', tasks || []);
  await write('notes', notes || []);
  await write('announcements', announcements || []);
  return true;
}
