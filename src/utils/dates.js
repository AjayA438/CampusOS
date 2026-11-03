/** Date helpers used across Dashboard, Schedule and Profile.
 *  Ported from the original Campus OS frontend, plus the new due-badge copy.
 */

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** 'YYYY-MM-DD' for the device's current local day. */
export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISO(value) {
  if (!value) return null;
  const [y, m, d] = String(value).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/** Whole-day difference (target - base), ignoring time of day. */
export function daysBetween(baseISO, targetISO) {
  const a = parseISO(baseISO);
  const b = parseISO(targetISO);
  if (!a || !b) return null;
  return Math.round((b - a) / 86400000);
}

/**
 * Due badge copy required by the brief:
 *   "3 days left" · "1 day left" · "Due today" · "4 days late"
 * Returns { text, late, diff } (null when there is no due date).
 */
export function dueBadge(dueDate) {
  if (!dueDate) return null;
  const diff = daysBetween(todayISO(), dueDate);
  if (diff === null) return null;
  if (diff < 0) {
    const n = Math.abs(diff);
    return { text: `${n} day${n === 1 ? '' : 's'} late`, late: true, diff };
  }
  if (diff === 0) return { text: 'Due today', late: false, diff };
  if (diff === 1) return { text: '1 day left', late: false, diff };
  return { text: `${diff} days left`, late: false, diff };
}

/** Weekday (1 = Monday … 7 = Sunday) for a 'YYYY-MM-DD' value. */
export function isoWeekday(iso) {
  const d = parseISO(iso);
  if (!d) return 1;
  return ((d.getDay() + 6) % 7) + 1;
}

/** Monday-first index (0..6) of a Date. */
export function mondayIndex(date) {
  return (date.getDay() + 6) % 7;
}

/** The Monday of the week containing `date`. */
export function startOfWeek(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - mondayIndex(d));
  return d;
}

/** Add days to a date and return 'YYYY-MM-DD'. */
export function addDays(iso, days) {
  const d = parseISO(iso) || new Date();
  d.setDate(d.getDate() + days);
  return todayISO(d);
}

/** 'November 2026' for a Date. */
export function monthLabel(date) {
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** First day of the month `delta` months away, clamped to the current day. */
export function shiftMonth(date, delta) {
  const d = new Date(date.getFullYear(), date.getMonth() + delta, 1);
  return d;
}

/** e.g. 'Mon, 3 Nov' — compact list label. */
export function shortLabel(iso) {
  const d = parseISO(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** e.g. 'Monday, 3 November 2026' */
export function fullLabel(iso) {
  const d = parseISO(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-US', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}
