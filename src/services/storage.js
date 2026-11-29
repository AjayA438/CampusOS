/**
 * ============================================================================
 *  CAMPUSOS — FILE 6 OF 12: MEMORY vs DISK (the storage layer)
 * ============================================================================
 *
 *  PLAIN ENGLISH: Every piece of data the app remembers goes through this
 *  file. It has TWO layers, and understanding the difference is the whole
 *  point:
 *
 *    ┌──────────────┐  read()   ┌─────────────────────────┐
 *    │  RAM (cache) │ ◄──────── │  localStorage (disk)    │
 *    │  instant     │           │  survives closing the  │
 *    │  gone on     │  write()  │  browser/tab           │
 *    │  close       │ ────────► │  slower (real I/O)     │
 *    └──────────────┘  (async)  └─────────────────────────┘
 *
 *    • initStorage() loads EVERYTHING from disk into RAM once at boot —
 *      after that, read() never touches the disk again (that's why read()
 *      can be SYNCHRONOUS: it's just `cache[key]`).
 *    • write() updates RAM first (instant, so React re-renders right away),
 *      THEN saves to disk in the background. If the disk save fails we only
 *      warn — a failed save should never break the UI.
 *
 *  THE PUBLISH/SUBSCRIBE PATTERN:
 *    React components need to know WHEN data changes. Instead of every
 *    screen polling storage, write() calls notify() → every function that
 *    called subscribe(fn) gets pinged. AuthContext's useStorageVersion()
 *    subscribes like this: a write happens → version++ → React re-renders
 *    → screens show fresh data. (This is the Observer pattern.)
 *
 *  WHY IS THE BACKEND "INJECTABLE"?
 *    Real apps use React Native's AsyncStorage (disk). But the unit tests
 *    run in plain Node.js, where AsyncStorage doesn't exist. So tests call
 *    setBackend(fakeAdapter) FIRST, and getBackend() below uses whatever
 *    was installed. Same code, two worlds — this is "dependency injection".
 *
 * ============================================================================
 *  Every read/write in the app goes through the service modules (auth.js,
 *  classes.js, tasks.js, ...), which all sit on top of this file. Swapping in
 *  a real backend later means reimplementing only this module + the services'
 *  internals — no screen ever touches storage directly.
 *  The backend is injectable so the logic tests in src/tests can run in Node
 *  with a plain in-memory mock (no React Native runtime required).
 * ============================================================================
 */
const PREFIX = 'campusos.';   // namespace: every key becomes "campusos.classes" etc.

/** Known collections — kept in one place so init/reset can enumerate them. */
export const KEYS = [
  'users',
  'classes',
  'enrollments',
  'tasks',
  'completions',
  'notes',
  'announcements',
  'session',
  'settings',
  'seeded',
];

const cache = Object.create(null);   // the RAM copy of everything
const listeners = new Set();         // functions to ping on every write
let backend = null;                  // disk adapter (AsyncStorage or a test fake)
let ready = false;                   // true once initStorage() finished

/** Inject a storage backend (tests). Call before init(). */
export function setBackend(adapter) {
  backend = adapter;
}

async function getBackend() {
  // Lazy require: the Node test runner injects its own in-memory backend
  // (setBackend) before any read/write, so React Native's AsyncStorage is
  // never loaded there. Metro still bundles it (static require analysis),
  // and the `.default` unwrap mirrors the original `import` interop.
  if (!backend) {
    const mod = require('@react-native-async-storage/async-storage');
    backend = mod?.default ?? mod;
  }
  return backend;
}

/**
 * PING every subscriber. This is how React hears "data changed".
 * A subscriber that throws is skipped (and only warned in dev) — one bad
 * listener must never break a write for everyone else.
 */
function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      // never let a bad subscriber break writes
      if (process.env.NODE_ENV !== 'production') console.warn(e);
    }
  });
}

/** Subscribe to any data change. Returns an unsubscribe function. */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Load every known key from DISK into RAM. Runs ONCE at boot.
 * multiGet = one batched disk read for all keys (faster than 10 reads).
 * Corrupt JSON is tolerated (cache[key] = null) instead of crashing.
 */
export async function initStorage() {
  if (ready) return; // idempotent — calling twice does nothing
  const store = await getBackend();
  const pairs = await store.multiGet(KEYS.map((k) => PREFIX + k));
  pairs.forEach(([fullKey, raw]) => {
    const key = fullKey.slice(PREFIX.length); // "campusos.tasks" → "tasks"
    if (raw == null) return;
    try {
      cache[key] = JSON.parse(raw);
    } catch {
      cache[key] = null; // corrupt entry → treat as missing
    }
  });
  ready = true;
}

/**
 * READ — pure RAM lookup, so it's synchronous (no await needed).
 * That's the whole trick: initStorage() paid the disk cost once up front,
 * so reads are instant. Returns `fallback` if the key was never written.
 */
export function read(key, fallback = null) {
  const value = cache[key];
  return value === undefined ? fallback : value;
}

/**
 * WRITE — two steps in a careful order:
 *   1. cache[key] = value  → RAM updated NOW (any read() sees it instantly)
 *   2. notify()            → tell subscribers (React re-renders)
 *   3. await store.setItem → persist to disk in the BACKGROUND
 * If step 3 fails we only warn: the data is still in RAM and on screen —
 * a full disk should not make the app unusable.
 */
export async function write(key, value) {
  cache[key] = value;
  notify();
  const store = await getBackend();
  try {
    await store.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.warn('storage write failed', key, e);
  }
}

/** Clear every known key (used by Reset demo data). */
export async function clearAll() {
  const store = await getBackend();
  KEYS.forEach((k) => {
    delete cache[k];
  });
  notify();
  await store.multiRemove(KEYS.map((k) => PREFIX + k));
}
