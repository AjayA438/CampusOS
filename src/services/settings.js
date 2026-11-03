/** App settings (theme + notifications) — persisted per device. */
import { read, write } from './storage';

const DEFAULTS = { theme: 'light', notifications: true };

export function getSettings() {
  return { ...DEFAULTS, ...(read('settings', {}) || {}) };
}

export async function updateSettings(patch) {
  const next = { ...getSettings(), ...patch };
  await write('settings', next);
  return next;
}
