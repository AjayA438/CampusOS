/** Class + enrollment service (create / join / edit / roster). */
import { read, write } from './storage';
import { uid, joinCode } from '../utils/ids';
import { findUserById } from './auth';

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

export function professorOf(classId) {
  const cls = getClass(classId);
  if (!cls) return null;
  return findUserById(cls.professorId);
}

/** Classes visible to a user: enrolled (student) or teaching (faculty). */
export function classesFor(user) {
  if (!user) return [];
  if (user.role === 'faculty') {
    return allClasses().filter((c) => c.professorId === user.id);
  }
  const ids = read('enrollments', [])
    .filter((e) => e.studentId === user.id)
    .map((e) => e.classId);
  return allClasses().filter((c) => ids.includes(c.id));
}

export function isEnrolled(studentId, classId) {
  return read('enrollments', []).some(
    (e) => e.studentId === studentId && e.classId === classId,
  );
}

export function rosterOf(classId) {
  const ids = read('enrollments', [])
    .filter((e) => e.classId === classId)
    .map((e) => e.studentId);
  const users = read('users', []);
  return ids.map((id) => users.find((u) => u.id === id)).filter(Boolean);
}

/** Faculty: create a class and get back its auto-generated join code. */
export async function createClass(facultyUser, payload) {
  if (!facultyUser || facultyUser.role !== 'faculty') {
    throw fail('Only faculty can create classes.');
  }
  let code = joinCode();
  const existing = allClasses().map((c) => c.joinCode);
  while (existing.includes(code)) code = joinCode(); // (astronomically rare)

  const cls = {
    id: uid('class'),
    courseName: String(payload.courseName || '').trim(),
    professorId: facultyUser.id,
    room: String(payload.room || '').trim(),
    term: String(payload.term || '').trim(),
    days: [...(payload.days || [])].sort((a, b) => a - b),
    joinCode: code,
    createdAt: new Date().toISOString(),
  };
  await write('classes', [...allClasses(), cls]);
  return cls;
}

/** Faculty: edit an existing class (join code stays stable). */
export async function updateClass(classId, payload) {
  const classes = allClasses();
  const idx = classes.findIndex((c) => c.id === classId);
  if (idx < 0) throw fail('Class not found.');
  const next = [...classes];
  next[idx] = {
    ...next[idx],
    courseName: String(payload.courseName ?? next[idx].courseName).trim(),
    room: String(payload.room ?? next[idx].room).trim(),
    term: String(payload.term ?? next[idx].term).trim(),
    days: payload.days ? [...payload.days].sort((a, b) => a - b) : next[idx].days,
  };
  await write('classes', next);
  return next[idx];
}

/** Student: join a class by code. */
export async function joinClass(student, rawCode) {
  if (!student || student.role !== 'student') {
    throw fail('Only students can join classes.');
  }
  const code = String(rawCode || '').trim().toUpperCase();
  const cls = allClasses().find((c) => c.joinCode === code);
  if (!cls) throw fail('No class found with that code.', 'code');
  if (isEnrolled(student.id, cls.id)) {
    throw fail('You are already in that class.', 'code');
  }
  const enrollments = read('enrollments', []);
  await write('enrollments', [
    ...enrollments,
    { studentId: student.id, classId: cls.id },
  ]);
  return cls;
}
