/** Class announcements service (faculty post, owners delete). */
import { read, write } from './storage';
import { uid } from '../utils/ids';

function fail(message) {
  return new Error(message);
}

export function announcementsFor(classId) {
  return read('announcements', [])
    .filter((a) => a.classId === classId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function postAnnouncement({ classId, text, createdBy }) {
  const body = String(text || '').trim();
  if (!body) throw fail('Write an announcement first.');
  const item = {
    id: uid('ann'),
    classId,
    createdBy,
    text: body,
    createdAt: new Date().toISOString(),
  };
  await write('announcements', [...read('announcements', []), item]);
  return item;
}

/** Only the author (or the class professor) may delete an announcement. */
export async function deleteAnnouncement(announcementId, requester) {
  const items = read('announcements', []);
  const item = items.find((a) => a.id === announcementId);
  if (!item) return;
  if (item.createdBy !== requester.id) throw fail('You can only delete your own posts.');
  await write('announcements', items.filter((a) => a.id !== announcementId));
}
