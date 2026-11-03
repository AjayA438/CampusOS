/** Personal notes service. */
import { read, write } from './storage';
import { uid } from '../utils/ids';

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

export async function saveNote({ id, ownerId, text }) {
  const body = String(text || '').trim();
  if (!body) throw fail('Write something first.', 'text');
  const notes = read('notes', []);
  if (id) {
    const idx = notes.findIndex((n) => n.id === id && n.ownerId === ownerId);
    if (idx < 0) throw fail('Note not found.');
    const next = [...notes];
    next[idx] = { ...next[idx], text: body, updatedAt: new Date().toISOString() };
    await write('notes', next);
    return next[idx];
  }
  const note = {
    id: uid('note'),
    ownerId,
    text: body,
    createdAt: new Date().toISOString(),
  };
  await write('notes', [...notes, note]);
  return note;
}

export async function deleteNote(noteId, ownerId) {
  const notes = read('notes', []);
  await write('notes', notes.filter((n) => !(n.id === noteId && n.ownerId === ownerId)));
}
