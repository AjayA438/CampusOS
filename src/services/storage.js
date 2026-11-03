/**
 * CampusOs data layer — localStorage-backed on the device, API-swappable.
 *
 * Every read/write in the app goes through the service modules (auth.js,
 * classes.js, tasks.js, ...), which all sit on top of this file. Swapping in
 * a real backend later means reimplementing only this module + the services'
 * internals — no screen ever touches storage directly.
 *
 * The backend is injectable so the logic tests in src/tests can run in Node
 * with a plain in-memory mock (no React Native runtime required).
 */
const PREFIX = 'campusos.';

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

const cache = Object.create(null);
const listeners = new Set();
let backend = null;
let ready = false;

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

/** Load every known key into memory (idempotent). */
export async function initStorage() {
  if (ready) return;
  const store = await getBackend();
  const pairs = await store.multiGet(KEYS.map((k) => PREFIX + k));
  pairs.forEach(([fullKey, raw]) => {
    const key = fullKey.slice(PREFIX.length);
    if (raw == null) return;
    try {
      cache[key] = JSON.parse(raw);
    } catch {
      cache[key] = null;
    }
  });
  ready = true;
}

/** Synchronous read from the in-memory cache (safe before init: returns fallback). */
export function read(key, fallback = null) {
  const value = cache[key];
  return value === undefined ? fallback : value;
}

/** Write a value: update cache, notify subscribers, persist in the background. */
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
