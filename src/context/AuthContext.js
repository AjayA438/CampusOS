import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { initStorage, subscribe } from '../services/storage';
import { ensureSeed } from '../services/seed';
import * as authService from '../services/auth';

const AuthContext = createContext(null);

/**
 * Boots storage + demo seed, restores the session, and exposes the
 * auth actions to the whole app.
 */
export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await initStorage();
        await ensureSeed();
        const session = await authService.getSession();
        if (!cancelled) {
          setUser(session?.user || null);
          setRemember(!!session?.remember);
        }
      } catch (e) {
        console.warn('boot failed', e);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (payload) => {
    const u = await authService.login(payload);
    setUser(u);
    setRemember(!!payload.remember);
    return u;
  }, []);

  const register = useCallback(async (payload) => {
    const u = await authService.register(payload);
    setUser(u);
    setRemember(true);
    return u;
  }, []);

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
