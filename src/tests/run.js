/**
 * CampusOs logic test suite — runs in plain Node, no React Native.
 *
 * Storage is swapped for an in-memory backend (services/storage.js
 * setBackend), so every service behaves exactly as it does on device.
 *
 * Run with:  npm test
 */
import { setBackend, initStorage, read, clearAll, KEYS } from '../services/storage';
import { ensureSeed, resetDemo } from '../services/seed';
import * as auth from '../services/auth';
import * as classes from '../services/classes';
import * as tasks from '../services/tasks';
import * as notes from '../services/notes';
import * as announcements from '../services/announcements';
import * as settings from '../services/settings';
import { dueBadge, addDays, todayISO, daysBetween, isoWeekday } from '../utils/dates';
import {
  validateLogin, validateRegister, validatePasswordChange,
  validateJoinCode, validateClassForm, validateTask, isEmail,
} from '../utils/validation';
import { hashPassword, verifyPassword } from '../utils/hash';

/* ------------------------------------------------------------------ */
/* tiny test harness                                                    */
/* ------------------------------------------------------------------ */
let passed = 0;
let failed = 0;
const failures = [];

function ok(condition, label) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`  ✗ ${label}`);
  }
}

function eq(actual, expected, label) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) console.log(`      expected: ${JSON.stringify(expected)}\n      actual:   ${JSON.stringify(actual)}`);
  ok(same, label);
}

async function throws(fn, label) {
  try {
    await fn();
    ok(false, `${label} (no error thrown)`);
  } catch (e) {
    ok(true, `${label} → "${e.message}"`);
    return e;
  }
  return null;
}

function section(name) {
  console.log(`\n${name}`);
}

/** In-memory AsyncStorage stand-in. */
function memoryBackend() {
  const map = new Map();
  return {
    multiGet: async (keys) => keys.map((k) => [k, map.has(k) ? map.get(k) : null]),
    setItem: async (k, v) => {
      map.set(k, v);
    },
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    getItem: async (k) => (map.has(k) ? map.get(k) : null),
    removeItem: async (k) => map.delete(k),
  };
}

/* ------------------------------------------------------------------ */
/* tests                                                                */
/* ------------------------------------------------------------------ */
async function run() {
  setBackend(memoryBackend());
  await initStorage();

  section('1 · Seed data');
  await ensureSeed();
  const users = read('users', []);
  const classList = read('classes', []);
  eq(users.length, 8, '8 demo users seeded');
  eq(classList.length, 3, '3 demo classes seeded');
  ok(read('seeded') === true, 'seeded flag set');
  ok(read('tasks', []).length >= 9, `${read('tasks', []).length} tasks seeded`);
  ok(read('announcements', []).length === 3, '3 announcements seeded');
  ok(read('notes', []).length === 1, '1 note seeded');
  ok(read('enrollments', []).length > 0, 'enrollments seeded');
  ok(read('completions', []).length > 0, 'completions seeded');
  ok(read('settings', {}).theme === 'light', 'settings default to light theme');
  ok(classList.every((c) => /^[A-Z2-9]{6}$/.test(c.joinCode)), 'join codes are 6 chars (no 0/O/1/I)');
  await ensureSeed();
  eq(read('users', []).length, 8, 'ensureSeed is idempotent (no duplicate users)');

  section('2 · Demo logins');
  const juan = await auth.login({ identifier: '11-22-333', password: 'student123', remember: true });
  eq(juan.role, 'student', 'student demo account logs in');
  eq(juan.name, 'Juan Dela Cruz', 'student name matches');
  const viaEmail = await auth.login({ identifier: 'JUAN@campusos.app', password: 'student123' });
  eq(viaEmail.id, juan.id, 'login works with email (case-insensitive)');
  const prof = await auth.login({ identifier: 'FAC-001', password: 'faculty123', remember: true });
  eq(prof.role, 'faculty', 'faculty demo account logs in');
  eq(prof.name, 'Ms. Maria Corazon Adriano', 'faculty name matches');
  await throws(() => auth.login({ identifier: '11-22-333', password: 'wrongpass' }), 'wrong password rejected');
  await throws(() => auth.login({ identifier: 'nobody', password: 'student123' }), 'unknown account rejected');
  ok(read('session', null)?.userId === prof.id, 'remember-me session persisted');
  await auth.logout();
  ok(read('session', null) == null, 'logout clears the session');

  section('3 · Validation rules');
  eq(validateLogin({ identifier: '', password: '' }).identifier, 'Enter your ID number or email.', 'login requires identifier');
  eq(validateRegister({ fullName: 'A', idNumber: '', email: 'bad', password: 'short', confirm: 'x' }).password,
    'Password must be at least 8 characters.', 'register enforces 8+ chars');
  eq(validateRegister({ fullName: 'Juan D', idNumber: '11', email: 'a@b.co', password: 'longenough', confirm: 'nope' }).confirm,
    'Passwords do not match.', 'register checks password match');
  eq(validateJoinCode('ab').code, 'Enter the class code (e.g. K7QF2M).', 'join code needs 4+ chars');
  eq(validateClassForm({ courseName: '', room: '', term: '', days: [] }).days,
    'Pick at least one schedule day.', 'class form requires a day');
  eq(validateTask({ title: '', dueDate: 'not-a-date' }).title, 'Enter the task description.', 'task requires a title');
  ok(isEmail('a@b.co') && !isEmail('nope'), 'email format check');
  eq(validatePasswordChange({ current: '', next: '1234567', confirm: '1234567' }).next,
    'Password must be at least 8 characters.', 'password change enforces 8+ chars');

  section('4 · Hashing (demo only)');
  ok(verifyPassword('student123', hashPassword('student123')), 'hash round-trips');
  ok(!verifyPassword('wrong', hashPassword('student123')), 'hash rejects wrong password');

  section('5 · Registration');
  const fresh = await auth.register({
    fullName: 'Test Student', idNumber: '11-22-999', email: 'test@campusos.app',
    password: 'testing123', role: 'student',
  });
  eq(fresh.role, 'student', 'new account created as student');
  ok(auth.findUserByField('idNumber', '11-22-999') !== null, 'new account persisted');
  await throws(() => auth.register({
    fullName: 'Dup', idNumber: '11-22-333', email: 'dup@campusos.app', password: 'testing123', role: 'student',
  }), 'duplicate ID number rejected');
  await throws(() => auth.register({
    fullName: 'Dup', idNumber: '11-22-998', email: 'juan@campusos.app', password: 'testing123', role: 'student',
  }), 'duplicate email rejected');

  section('6 · Classes: create, join, roster');
  const fac = await auth.login({ identifier: 'FAC-001', password: 'faculty123' });
  const student = await auth.login({ identifier: '11-22-333', password: 'student123' });
  eq(classes.classesFor(student).length, 3, 'Juan is enrolled in 3 classes');
  eq(classes.classesFor(fac).length, 2, 'Prof. Adriano teaches 2 classes');
  const newClass = await classes.createClass(fac, {
    courseName: 'Networking 1', room: 'Lab 2', term: '2026 - 1st Semester', days: [1, 3],
  });
  ok(!!newClass.joinCode, 'created class has a join code');
  await throws(() => classes.createClass(student, {
    courseName: 'Hacking', room: 'x', term: 'y', days: [1],
  }), 'students cannot create classes');
  const ana = users.find((u) => u.idNumber === '11-22-334');
  const joined = await classes.joinClass(ana, newClass.joinCode.toLowerCase());
  eq(joined.id, newClass.id, 'student joins class by code (case-insensitive)');
  ok(classes.isEnrolled(ana.id, newClass.id), 'enrollment recorded');
  await classes.joinClass(student, newClass.joinCode);
  ok(classes.isEnrolled(student.id, newClass.id), 'demo student joins the new class too');
  await throws(() => classes.joinClass(ana, newClass.joinCode), 'joining same class twice rejected');
  await throws(() => classes.joinClass(ana, 'ZZZZZZ'), 'bad join code rejected');
  eq(classes.rosterOf(newClass.id).length, 2, 'roster lists both students');
  eq(classes.professorOf(newClass.id).name, fac.name, 'professor resolves from class');

  section('7 · Tasks: posting, visibility, due badges');
  const posted = await tasks.createTask({
    classId: newClass.id, title: 'Submit subnetting worksheet', dueDate: addDays(todayISO(), 3), createdBy: fac.id,
  });
  ok(tasks.tasksFor(ana).some((t) => t.id === posted.id), 'enrolled student sees the new task');
  const stranger = users.find((u) => u.idNumber === '11-22-338');
  ok(!tasks.tasksFor(stranger).some((t) => t.id === posted.id), 'non-enrolled student does not see it');
  ok(tasks.tasksFor(fac).some((t) => t.id === posted.id), 'faculty sees their own class task');
  eq(dueBadge(addDays(todayISO(), 3)).text, '3 days left', 'badge: 3 days left');
  eq(dueBadge(addDays(todayISO(), 1)).text, '1 day left', 'badge: 1 day left');
  eq(dueBadge(todayISO()).text, 'Due today', 'badge: Due today');
  eq(dueBadge(addDays(todayISO(), -4)).text, '4 days late', 'badge: 4 days late');
  eq(dueBadge(null), null, 'badge: null when no due date');
  const personal = await tasks.createTask({ classId: null, title: 'Buy snacks', dueDate: null, createdBy: student.id });
  ok(tasks.tasksFor(student).some((t) => t.id === personal.id), 'personal task visible to owner');
  ok(!tasks.tasksFor(fac).some((t) => t.id === personal.id), 'personal task hidden from others');

  section('8 · Completions + profile stats');
  const before = tasks.statsFor(student);
  const nowDone = await tasks.toggleCompletion(posted.id, student.id);
  ok(nowDone === true, 'toggle marks task done');
  ok(tasks.hasCompleted(posted.id, student.id), 'completion recorded');
  const after = tasks.statsFor(student);
  eq(after.done, before.done + 1, 'stats: Done count increments');
  eq(after.due, before.due - 1, 'stats: Due count decrements');
  eq(after.course, 4, 'stats: Course count = enrolled classes (3 seeded + 1 joined)');
  await tasks.toggleCompletion(posted.id, student.id);
  ok(!tasks.hasCompleted(posted.id, student.id), 'toggle marks task pending again');
  ok(tasks.statsFor(student).done === before.done, 'stats revert after untoggle');
  const alertNow = tasks.alertCount(student, todayISO());
  ok(alertNow >= 1, `alert count includes due-today/late tasks (${alertNow})`);

  section('9 · Announcements');
  const ann = await announcements.postAnnouncement({
    classId: newClass.id, text: 'Quiz on Friday.', createdBy: fac.id,
  });
  eq(announcements.announcementsFor(newClass.id).length, 1, 'announcement posted');
  await throws(() => announcements.deleteAnnouncement(ann.id, ana), 'students cannot delete announcements');
  await announcements.deleteAnnouncement(ann.id, fac);
  eq(announcements.announcementsFor(newClass.id).length, 0, 'author can delete announcement');
  await throws(() => announcements.postAnnouncement({ classId: newClass.id, text: '   ', createdBy: fac.id }),
    'empty announcement rejected');

  section('10 · Notes');
  const note = await notes.saveNote({ ownerId: student.id, text: 'First test note' });
  eq(notes.latestNote(student.id).id, note.id, 'latest note resolves');
  await notes.saveNote({ id: note.id, ownerId: student.id, text: 'Edited note' });
  eq(notes.latestNote(student.id).text, 'Edited note', 'note updated in place');
  await throws(() => notes.saveNote({ ownerId: student.id, text: '   ' }), 'empty note rejected');
  await notes.deleteNote(note.id, student.id);
  ok(!notes.notesFor(student.id).some((n) => n.id === note.id), 'note deleted');
  ok(notes.notesFor(student.id).length >= 1, 'seed note still intact after delete');

  section('11 · Profile edits');
  const updated = await auth.updateProfile(student.id, {
    fullName: 'Juan Dela Cruz Jr.', idNumber: student.idNumber, email: student.email,
  });
  eq(updated.name, 'Juan Dela Cruz Jr.', 'profile name updated');
  await throws(() => auth.updateProfile(student.id, {
    fullName: 'X', idNumber: 'FAC-002', email: student.email,
  }), 'taking another user ID rejected');
  await throws(() => auth.changePassword(student.id, { current: 'bad', next: 'brandnew1' }),
    'wrong current password rejected');
  await auth.changePassword(student.id, { current: 'student123', next: 'brandnew1' });
  const relogin = await auth.login({ identifier: '11-22-333', password: 'brandnew1' });
  eq(relogin.id, student.id, 'login works with the new password');
  await throws(() => auth.login({ identifier: '11-22-333', password: 'student123' }), 'old password no longer works');
  await auth.changePassword(student.id, { current: 'brandnew1', next: 'student123' });

  section('12 · Settings');
  await settings.updateSettings({ theme: 'dark', notifications: false });
  eq(settings.getSettings().theme, 'dark', 'theme saved');
  eq(settings.getSettings().notifications, false, 'notifications saved');
  await settings.updateSettings({ notifications: true });
  eq(settings.getSettings().notifications, true, 'notifications restored');

  section('13 · Reset demo data');
  await resetDemo();
  eq(read('users', []).length, 8, 'reset reseeds 8 users');
  eq(read('classes', []).length, 3, 'reset reseeds 3 classes');
  ok(read('session', null) == null, 'reset wipes the session (re-login required)');
  ok(read('settings', {}).theme === 'light', 'reset restores default settings');
  ok(read('tasks', []).length >= 9, 'reset reseeds tasks');
  ok(KEYS.includes('announcements') && KEYS.includes('settings'), 'storage keys cover all collections');

  await clearAll();
  eq(read('users', []), [], 'clearAll empties storage');
}

run()
  .then(() => {
    console.log(`\n${'─'.repeat(46)}`);
    console.log(`  ${passed} passed, ${failed} failed`);
    if (failed > 0) {
      failures.forEach((f) => console.log(`   ✗ ${f}`));
      process.exit(1);
    }
    console.log('  All logic tests green ✅');
  })
  .catch((e) => {
    console.error('\nTest suite crashed:\n', e);
    process.exit(1);
  });
