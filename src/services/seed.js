/**
 * First-launch demo seed — every screen is populated before the user
 * does anything. Idempotent: runs once (flagged by the `seeded` key).
 *
 * Due dates are computed relative to today so the due badges always show
 * a realistic spread: late / due today / "N days left" / no date.
 */
import { read, write, clearAll } from './storage';
import { uid, joinCode } from '../utils/ids';
import { hashPassword } from '../utils/hash';
import { addDays, todayISO } from '../utils/dates';

const TERM = '2026 - 1st Semester';

function seedUsers() {
  const pwd = hashPassword('student123');
  const facPwd = hashPassword('faculty123');
  const base = (idNumber, name, email, role, passwordHash) => ({
    id: uid('user'),
    idNumber,
    name,
    email,
    passwordHash,
    role,
    avatar: null,
    createdAt: new Date().toISOString(),
  });

  return [
    base('11-22-333', 'Juan Dela Cruz', 'juan@campusos.app', 'student', pwd),
    base('FAC-001', 'Ms. Maria Corazon Adriano', 'adriano@campusos.app', 'faculty', facPwd),
    base('FAC-002', 'Mr. Palmer De Leon', 'deleon@campusos.app', 'faculty', facPwd),
    base('11-22-334', 'Ana Reyes', 'ana@campusos.app', 'student', pwd),
    base('11-22-335', 'Ben Cruz', 'ben@campusos.app', 'student', pwd),
    base('11-22-336', 'Carla Lim', 'carla@campusos.app', 'student', pwd),
    base('11-22-337', 'Dan Santos', 'dan@campusos.app', 'student', pwd),
    base('11-22-338', 'Ella Torres', 'ella@campusos.app', 'student', pwd),
  ];
}

function seedClasses(users) {
  const profAdriano = users.find((u) => u.idNumber === 'FAC-001');
  const profDeLeon = users.find((u) => u.idNumber === 'FAC-002');
  const mk = (courseName, professorId, room, days, code) => ({
    id: uid('class'),
    courseName,
    professorId,
    room,
    term: TERM,
    days, // 1 = Mon … 7 = Sun
    joinCode: code,
    createdAt: new Date().toISOString(),
  });
  return [
    mk('Fundamentals of Programming', profAdriano.id, 'Room 302', [1, 2, 3, 4], 'K7QF2M'),
    mk('Introduction to Computing', profDeLeon.id, 'Room 105', [2, 3], 'R3TP9B'),
    mk('Web Developing', profAdriano.id, 'Tech Lab 4', [4, 5], 'W8DL4K'),
  ];
}

function seedEnrollments(users, classes) {
  const students = users.filter((u) => u.role === 'student');
  const enrollments = [];
  const add = (studentId, classId) => enrollments.push({ studentId, classId });

  // Juan is in all three classes (the demo account).
  const juan = students.find((u) => u.idNumber === '11-22-333');
  classes.forEach((c) => add(juan.id, c.id));

  // Classmates spread across the classes for a realistic roster.
  students.filter((u) => u.id !== juan.id).forEach((s, i) => {
    add(s.id, classes[0].id); // everyone takes Fundamentals
    if (i % 2 === 0) add(s.id, classes[1].id);
    if (i % 3 === 0) add(s.id, classes[2].id);
  });
  return enrollments;
}

function seedTasks(users, classes) {
  const juan = users.find((u) => u.idNumber === '11-22-333');
  const profAdriano = users.find((u) => u.idNumber === 'FAC-001');
  const profDeLeon = users.find((u) => u.idNumber === 'FAC-002');

  const mk = (classId, createdBy, title, dueOffset) => ({
    id: uid('task'),
    classId,
    createdBy,
    title,
    dueDate: dueOffset === null ? null : addDays(todayISO(), dueOffset),
    createdAt: new Date().toISOString(),
  });

  const [c1, c2, c3] = classes;
  return [
    // Fundamentals of Programming (prof Adriano)
    mk(c1.id, profAdriano.id, 'Compile all programs for the whole semester', 1),
    mk(c1.id, profAdriano.id, 'Finish the pointers exercise set', 0),
    mk(c1.id, profAdriano.id, 'Submit lab report 1', -2),
    // Introduction to Computing (prof De Leon)
    mk(c2.id, profDeLeon.id, 'Final Exam on thursday', -4),
    mk(c2.id, profDeLeon.id, 'Read chapter 3: data representation', 3),
    // Web Developing (prof Adriano)
    mk(c3.id, profAdriano.id, 'Build the portfolio landing page', 5),
    mk(c3.id, profAdriano.id, 'Style the navbar with flexbox', 8),
    // Juan's personal tasks (no class)
    mk(null, juan.id, 'Renew library card', -2),
    mk(null, juan.id, 'Buy a lab notebook', null),
  ];
}

function seedCompletions(tasks, users) {
  const juan = users.find((u) => u.idNumber === '11-22-333');
  const ana = users.find((u) => u.idNumber === '11-22-334');
  const ben = users.find((u) => u.idNumber === '11-22-335');
  const done = (taskId, studentId) => ({
    taskId,
    studentId,
    completedAt: new Date().toISOString(),
  });
  const labReport = tasks.find((t) => t.title === 'Submit lab report 1');
  const pointers = tasks.find((t) => t.title === 'Finish the pointers exercise set');
  const library = tasks.find((t) => t.title === 'Renew library card');
  return [
    done(labReport.id, juan.id),
    done(labReport.id, ana.id),
    done(labReport.id, ben.id),
    done(pointers.id, ana.id),
    done(library.id, juan.id),
  ];
}

function seedAnnouncements(classes, users) {
  const profAdriano = users.find((u) => u.idNumber === 'FAC-001');
  const profDeLeon = users.find((u) => u.idNumber === 'FAC-002');
  const mk = (classId, createdBy, text, dayOffset) => ({
    id: uid('ann'),
    classId,
    createdBy,
    text,
    createdAt: new Date(Date.now() + dayOffset * 86400000).toISOString(),
  });
  const [c1, c2] = classes;
  return [
    mk(c1.id, profAdriano.id, 'Welcome to the class! Bring your laptop every meeting.', -6),
    mk(c1.id, profAdriano.id, 'Midterm coverage: chapters 1–5. Review your lab reports.', -1),
    mk(c2.id, profDeLeon.id, 'Drill binary conversions before the exam on thursday.', -2),
  ];
}

function seedNotes(users) {
  const juan = users.find((u) => u.idNumber === '11-22-333');
  return [
    {
      id: uid('note'),
      ownerId: juan.id,
      text: 'This is all notes from the lessons — pointers, arrays, and a reminder to ask Sir about the lab schedule.',
      createdAt: new Date().toISOString(),
    },
  ];
}

/** Build and persist the whole demo dataset. */
export async function ensureSeed() {
  if (read('seeded')) return;

  const users = seedUsers();
  const classes = seedClasses(users);
  const enrollments = seedEnrollments(users, classes);
  const tasks = seedTasks(users, classes);
  const completions = seedCompletions(tasks, users);
  const announcements = seedAnnouncements(classes, users);
  const notes = seedNotes(users);

  await write('users', users);
  await write('classes', classes);
  await write('enrollments', enrollments);
  await write('tasks', tasks);
  await write('completions', completions);
  await write('announcements', announcements);
  await write('notes', notes);
  await write('settings', { theme: 'light', notifications: true });
  await write('seeded', true);
}

/** Settings → Reset demo data: wipe everything and reseed fresh. */
export async function resetDemo() {
  await clearAll();
  await ensureSeed();
}

export { joinCode };
