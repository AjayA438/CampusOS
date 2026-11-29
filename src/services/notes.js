/** Personal notes service (server-scoped to the signed-in user). */
import { read, write } from './storage';
import { apiRequest } from './api';

function fail(message, field) {
  const err = new Error(message);
  if (field) err.field = field;
  return err;
}

export function notesFor(ownerId) {
  return read('notes', [])
    .filter((n) => n.ownerId === ownerId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function latestNote(ownerId) {
  return notesFor(ownerId)[0] || null;
}

async function putNote(note) {
  const notes = read('notes', []);
  const exists = notes.some((n) => n.id === note.id);
  await write(
    'notes',
    exists ? notes.map((n) => (n.id === note.id ? note : n)) : [note, ...notes],
  );
  return note;
}

/** Create or update a note. `id` present → update. */
export async function saveNote({ id, ownerId, text }) {
  const body = String(text || '').trim();
  if (!body) throw fail('Write something first.', 'text');

  const note = id
    ? await apiRequest(`/notes/${id}`, { method: 'PATCH', body: { text: body } })
    : await apiRequest('/notes', { method: 'POST', body: { text: body } });

  return putNote(note);
}

export async function deleteNote(noteId, ownerId) {
  await apiRequest(`/notes/${noteId}`, { method: 'DELETE' });
  await write('notes', read('notes', []).filter((n) => n.id !== noteId));
}
