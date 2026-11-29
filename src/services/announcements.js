/**
 * Class announcements service (faculty post; author or class faculty delete).
 * Server-backed — the feed only contains announcements of classes the
 * signed-in user belongs to.
 */
import { read, write } from './storage';
import { apiRequest } from './api';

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

  const item = await apiRequest('/announcements', {
    method: 'POST',
    body: { classId, text: body },
  });
  await write('announcements', [item, ...read('announcements', [])]);
  return item;
}

/** Only the author (or the class faculty) may delete an announcement. */
export async function deleteAnnouncement(announcementId, requester) {
  await apiRequest(`/announcements/${announcementId}`, { method: 'DELETE' });
  await write(
    'announcements',
    read('announcements', []).filter((a) => a.id !== announcementId),
  );
}
