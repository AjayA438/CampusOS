/**
 * ============================================================================
 *  CAMPUSOS — FILE 3 OF 12: THE BRAIN THAT DECIDES "WHO AM I?"
 * ============================================================================
 *
 *  PLAIN ENGLISH: When the app opens, it must answer one question before
 *  showing anything: "Is there a logged-in user?" This file owns that answer.
 *
 *  WHAT "CONTEXT" MEANS:
 *    Normally, data flows from parent → child via props (like forwarding a
 *    note down a row of desks). With 10 screens that's tedious, so React
 *    Context is a "loudspeaker": AuthProvider SHOUTS the current user, and
 *    any screen can call useAuth() to grab it — no props needed.
 *
 *  THE BOOT SEQUENCE (runs ONCE when the app starts, the useEffect below):
 *
 *    Phase 1  initStorage()      load saved data from localStorage into RAM
 *    Phase 2  ensureSeed()       ping the server; if it's the first run,
 *                                ask it to seed demo classes/tasks
 *    Phase 3  getSession()       restore the saved session (who was logged in)
 *    Phase 4  refreshAll()       download fresh classes/tasks/notes/announcements
 *    Phase 5  setReady(true)     ← NOW the app may render screens
 *
 *    Each phase has its OWN try/catch on purpose: if one fails (e.g. you're
 *    offline), the app doesn't crash — it degrades gracefully and shows
 *    whatever cached data it has.
 *
 *  THE THREE AUTH ACTIONS exposed to every screen:
 *    login(payload)   → calls the API, stores the session, sets `user`
 *    register(payload)→ same, for new accounts
 *    logout()         → wipes the session, sets `user` back to null
 *    (All three live in services/auth.js — file 4.)
 *
 *  React hooks used here (quick glossary):
 *    useState      → remember a value that changes over time (user, ready)
 *    useEffect     → "run this code once when the component mounts"
 *    useCallback   → memoize a function so it doesn't get recreated every
 *                    render (stable identity for children)
 *    useMemo      → memoize the big `value` object so screens don't
 *                    re-render unless something actually changed
 */
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { initStorage, subscribe } from '../services/storage';
import { ensureSeed } from '../services/seed';
import { refreshAll } from '../services/api';
import * as authService from '../services/auth';

// Create the "loudspeaker" channel. The default null is a safety net:
// if someone calls useAuth() OUTSIDE the provider, we can throw a clear
// error instead of silently exploding somewhere else.
const AuthContext = createContext(null);

/**
 * Boots storage + the server probe, restores the session, refreshes the
 * feeds, and exposes the auth actions to the whole app.
 *
 * Every boot phase fails independently:
 *   • storage init fails  → warn, continue with an empty cache
 *   • server unreachable  → ensureSeed() returns false, cached data shows
 *   • session refresh 401 → tokens are dead → sign out
 *   • other refresh error → warn (offline keeps the cached session)
 */
export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [remember, setRemember] = useState(false);

  // ── BOOT: runs exactly once on app start ([] = no dependencies) ──────
  useEffect(() => {
    // `cancelled` guards against React's Strict Mode double-invoke and
    // against updating state after the component unmounted (React warns
    // about that). Every step below checks it before touching state.
    let cancelled = false;
    (async () => {            // ← wrap in an IIFE because useEffect can't be async
      try {
        // PHASE 1 — load localStorage into the in-memory cache (file 6)
        try {
          await initStorage();
        } catch (e) {
          // Non-fatal: app continues with an empty cache
          console.warn('storage init failed', e);
        }

        // PHASE 2 — probe the server (also seeds demo data on first run).
        // If the server is down this simply returns false; no crash.
        try {
          await ensureSeed();
        } catch (e) {
          console.warn('server probe failed', e);
        }

        // PHASE 3 — restore the saved session (who was logged in before?)
        let session = null;
        try {
          session = await authService.getSession();
        } catch (e) {
          console.warn('session restore failed', e);
        }

        if (cancelled) return;
        // Publish "who is logged in" to every screen (null = show login)
        setUser(session?.user || null);
        setRemember(!!session?.remember);

        // PHASE 4 — download fresh data for the feeds (classes, tasks…).
        // This is the ONLY phase where a failure means "log out":
        //   401 → the saved tokens are dead (expired/revoked) → sign out
        //   offline → keep the cached session, show stale data instead
        if (session) {
          try {
            await refreshAll();
          } catch (e) {
            if (e?.status === 401) {
              // refresh token dead too → sign out
              await authService.logout();
              if (!cancelled) {
                setUser(null);
                setRemember(false);
              }
            } else {
              console.warn(
                'feed refresh failed — showing cached data',
                e?.offline ? '(offline)' : e,
              );
            }
          }
        }
      } catch (e) {
        console.warn('boot failed', e);
      } finally {
        // PHASE 5 — no matter what happened above, stop showing the spinner.
        // (`finally` guarantees this runs even if a phase threw.)
        if (!cancelled) setReady(true);
      }
    })();
    // Cleanup: if the app unmounted mid-boot, flag it so no setState fires.
    return () => {
      cancelled = true;
    };
  }, []);

  // ── THE THREE ACTIONS every screen can call via useAuth() ────────────

  // LOGIN: services/auth.js does the network call + saves the session;
  // here we just publish the result to React state (user → not null),
  // which makes RootNavigator swap LoginScreen → main app automatically.
  const login = useCallback(async (payload) => {
    const u = await authService.login(payload);
    setUser(u);
    setRemember(!!payload.remember);
    return u;
  }, []);

  // REGISTER: same shape as login (server returns a session for new users)
  const register = useCallback(async (payload) => {
    const u = await authService.register(payload);
    setUser(u);
    setRemember(true);
    return u;
  }, []);

  // LOGOUT: clear the session everywhere, then user → null makes
  // RootNavigator show LoginScreen again (no manual navigation needed).
  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setRemember(false);
  }, []);

  /** Keep the in-memory user fresh after profile edits. */
  const refresh = useCallback(() => {
    const session = authService.getSessionSync();
    if (session?.user) setUser(session.user);
  }, []);

  // The value object handed to every consumer of useAuth().
  // useMemo ensures screens only re-render when one of these actually
  // changed — otherwise every render of App would re-render every screen.
  const value = useMemo(
    () => ({ ready, user, remember, login, register, logout, refresh, setUser }),
    [ready, user, remember, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Subscribe helper: rerender whenever any storage value changes. */
export function useStorageVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribe(() => setVersion((v) => v + 1)), []);
  return version;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;
