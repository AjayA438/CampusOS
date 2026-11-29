/**
 * Class + enrollment service (create / join / edit / roster).
 *
 * Server-backed: mutations hit the API, reads are synchronous over the
 * local cache that refreshAll()/login populate. The server already scopes
 * GET /api/classes to what the signed-in user may see (enrolled for
 * students, taught for faculty), so the read side is a straight mirror.
 */
import { read, write } from './storage';
import { apiRequest } from './api';

function fail(message, field) {
  const err = new Error(message);
  if (field) err.field = field;
  return err;
}

export function allClasses() {
  return read('classes', []);
}

export function getClass(classId) {
  return allClasses().find((c) => c.id === classId) || null;
}

/** Professor attached to the class payload ({id, name, idNumber, avatar, role}). */
export function professorOf(classId) {
  const cls = getClass(classId);
  return cls?.professor || null;
}

/** Classes visible to the signed-in user (server-scoped cache mirror). */
export function classesFor(user) {
  if (!user) return [];
  return allClasses();
}

function enrollmentRows() {
  return allClasses().flatMap((c) =>
    (c.memberIds || []).map((studentId) => ({ studentId, classId: c.id })),
  );
}

export function isEnrolled(studentId, classId) {
  return enrollmentRows().some(
    (e) => e.studentId === studentId && e.classId === classId,
  );
}

/** Roster of a class — member briefs ({id, name, idNumber, avatar, role}). */
export function rosterOf(classId) {
  return getClass(classId)?.members || [];
}

/** Insert or replace one class in the cache. */
async function putClass(cls) {
  const classes = allClasses();
  const exists = classes.some((c) => c.id === cls.id);
  await write(
    'classes',
    exists ? classes.map((c) => (c.id === cls.id ? cls : c)) : [...classes, cls],
  );
  return cls;
}

/** Faculty: create a class and get back its auto-generated join code. */
export async function createClass(facultyUser, payload) {
  if (!facultyUser || facultyUser.role !== 'faculty') {
    throw fail('Only faculty can create classes.');
  }
  const cls = await apiRequest('/classes', {
    method: 'POST',
    body: {
      courseName: payload.courseName,
      room: payload.room,
      term: payload.term,
      days: payload.days,
    },
  });
  return putClass(cls);
}

/** Faculty: edit an existing class (join code stays stable). */
export async function updateClass(classId, payload) {
  const body = {};
  if (payload.courseName !== undefined) body.courseName = payload.courseName;
  if (payload.room !== undefined) body.room = payload.room;
  if (payload.term !== undefined) body.term = payload.term;
  if (payload.days !== undefined) body.days = payload.days;

  const cls = await apiRequest(`/classes/${classId}`, {
    method: 'PATCH',
    body,
  });
  return putClass(cls);
}

/** Student: join a class by code. */
export async function joinClass(student, rawCode) {
  if (!student || student.role !== 'student') {
    throw fail('Only students can join classes.');
  }
  const code = String(rawCode || '').trim().toUpperCase();
  const cls = await apiRequest('/classes/join', {
    method: 'POST',
    body: { code },
  });
  return putClass(cls);
}
