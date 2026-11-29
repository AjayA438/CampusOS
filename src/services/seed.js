/**
 * Demo seed — now server-owned.
 *
 * The app no longer fabricates local demo data: every feed comes from the
 * Campus OS API (services/api.js) after sign-in. This module keeps two
 * small jobs:
 *
 *   ensureSeed()  — non-throwing boot probe of GET /api/health so the UI
 *                   knows whether the server is reachable (returns a
 *                   boolean; never throws, safe while offline).
 *
 *   resetDemo()   — Settings → "Reset demo data": asks the server to
 *                   restore the pristine demo dataset (auth required),
 *                   then rebuilds the local cache from the snapshot the
 *                   server returns, in one round-trip.
 */
import { read, write, clearAll } from './storage';
import { apiRequest } from './api';
import { joinCode } from '../utils/ids';

/**
 * Probe the API. Returns true when the server answered and the database
 * is up; false for network failures, 4xx/5xx, or a degraded (db-down)
 * server. Never throws — boot must survive an offline start.
 */
export async function ensureSeed() {
  try {
    const health = await apiRequest('/health', { auth: false, retry: false });
    return health?.status === 'ok' && health?.db === 'up';
  } catch {
    return false;
  }
}

/**
 * Settings → Reset demo data.
 *
 * Requires a signed-in session (the endpoint is auth-guarded). Wipes the
 * local cache and rebuilds it from the server's fresh seed snapshot so the
 * app is demo-identical to a first launch. SettingsScreen logs out right
 * after calling this.
 */
export async function resetDemo() {
  const data = await apiRequest('/seed/reset', { method: 'POST' });
  const seed = data?.seed || {};

  await clearAll();

  await write('users', seed.users || []);
  await write('classes', seed.classes || []);
  await write('enrollments', seed.enrollments || []);
  await write('tasks', seed.tasks || []);
  await write('announcements', seed.announcements || []);
  await write('notes', seed.notes || []);
  await write('settings', { theme: 'light', notifications: true });
  await write('seeded', true);

  return true;
}

export { joinCode };
