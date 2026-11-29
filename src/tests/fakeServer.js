/**
 * In-memory fake of the Campus OS API for src/tests (run.js).
 *
 * Mirrors the real server (server/) route-for-route: the same status
 * codes, the same `{ message, field }` error bodies, the same payload
 * shapes and the same visibility rules (a feed only ever contains what
 * the signed-in user may see). run.js injects it with setFetch(fakeFetch),
 * so the whole service layer is exercised end-to-end with no network.
 *
 * Tokens:
 *   access  — `acc.<epoch>.<userId>`; invalidateAccess() bumps the epoch
 *             so every outstanding access token answers 401 (proves the
 *             transparent refresh-and-retry in services/api.js).
 *   refresh — `ref.<userId>`; stable per account so the four parallel
 *             requests inside refreshAll() cannot race each other.
 *
 * The fixture is the server's demo dataset: 8 users, 3 classes
 * (K7QF2M / R3TP9B / W8DL4K), 9 tasks with relative due dates,
 * 4 seeded completions, 3 announcements, 1 note.
 */
import { joinCode as makeCode } from '../utils/ids';

const TERM = '2026 - 1st Semester';

/* ------------------------------------------------------------------ */
/* fixture — mirrors server/database/seed.js                           */
/* ------------------------------------------------------------------ */

const USER_SEED = [
  ['a1000000-0000-4000-8000-000000000001', 'Juan Dela Cruz', '11-22-333', 'juan@campusos.app', 'student', 'student123'],
  ['a1000000-0000-4000-8000-000000000002', 'Ms. Maria Corazon Adriano', 'FAC-001', 'adriano@campusos.app', 'faculty', 'faculty123'],
  ['a1000000-0000-4000-8000-000000000003', 'Mr. Palmer De Leon', 'FAC-002', 'deleon@campusos.app', 'faculty', 'faculty123'],
  ['a1000000-0000-4000-8000-000000000004', 'Ana Reyes', '11-22-334', 'ana@campusos.app', 'student', 'student123'],
  ['a1000000-0000-4000-8000-000000000005', 'Ben Cruz', '11-22-335', 'ben@campusos.app', 'student', 'student123'],
  ['a1000000-0000-4000-8000-000000000006', 'Carla Lim', '11-22-336', 'carla@campusos.app', 'student', 'student123'],
  ['a1000000-0000-4000-8000-000000000007', 'Dan Santos', '11-22-337', 'dan@campusos.app', 'student', 'student123'],
  ['a1000000-0000-4000-8000-000000000008', 'Ella Torres', '11-22-338', 'ella@campusos.app', 'student', 'student123'],
];

/** Read-only identities for tests (role/label lookups without a login). */
export const FIXTURE = {
  users: USER_SEED.map(([id, name, idNumber, email, role]) => ({
    id, name, idNumber, email, role, avatar: null,
  })),
};

const [JUAN, ADRIANO, DELEON, ANA] = FIXTURE.users;

const CLASS_SEED = [
  ['b2000000-0000-4000-8000-000000000001', 'Fundamentals of Programming', ADRIANO.id, 'Room 302', [1, 2, 3, 4], 'K7QF2M',
    [JUAN.id, ANA.id, 'a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000007', 'a1000000-0000-4000-8000-000000000008']],
  ['b2000000-0000-4000-8000-000000000002', 'Introduction to Computing', DELEON.id, 'Room 105', [2, 3], 'R3TP9B',
    [JUAN.id, ANA.id, 'a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000008']],
  ['b2000000-0000-4000-8000-000000000003', 'Web Developing', ADRIANO.id, 'Tech Lab 4', [4, 5], 'W8DL4K',
    [JUAN.id, ANA.id, 'a1000000-0000-4000-8000-000000000007']],
];

const FUND = CLASS_SEED[0][0];
const COMPUTING = CLASS_SEED[1][0];

const CLASS_TASK_SEED = [
  [FUND, ADRIANO.id, 'Compile all programs for the whole semester', 1],
  [FUND, ADRIANO.id, 'Finish the pointers exercise set', 0],
  [FUND, ADRIANO.id, 'Submit lab report 1', -2],
  [COMPUTING, DELEON.id, 'Final Exam on thursday', -4],
  [COMPUTING, DELEON.id, 'Read chapter 3: data representation', 3],
  [CLASS_SEED[2][0], ADRIANO.id, 'Build the portfolio landing page', 5],
  [CLASS_SEED[2][0], ADRIANO.id, 'Style the navbar with flexbox', 8],
];

const PERSONAL_TASK_SEED = [
  [JUAN.id, 'Renew library card', -2],
  [JUAN.id, 'Buy a lab notebook', null],
];

const ANNOUNCEMENT_SEED = [
  [FUND, ADRIANO.id, 'Welcome to the class! Bring your laptop every meeting.', -6],
  [FUND, ADRIANO.id, 'Midterm coverage: chapters 1–5. Review your lab reports.', -1],
  [COMPUTING, DELEON.id, 'Drill binary conversions before the exam on thursday.', -2],
];

const NOTE_TEXT =
  'This is all notes from the lessons — pointers, arrays, and a reminder to ask Sir about the lab schedule.';

function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoAt(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

let seq = 0;
const nextId = (prefix) => `${prefix}-${(seq += 1)}`;

/** Fresh database — called at boot and by POST /seed/reset. */
function buildFixture() {
  const users = USER_SEED.map(([id, name, idNumber, email, role, password]) => ({
    id, name, idNumber, email, role, password, avatar: null,
    isEmailVerified: true, createdAt: isoAt(-30),
  }));

  const sections = CLASS_SEED.map(([id, courseName, professorId, room, days, joinCode, memberIds]) => ({
    id, courseName, professorId, room, days: [...days], joinCode,
    term: TERM, memberIds: [...memberIds], createdAt: isoAt(-30),
  }));

  const tasks = [
    ...CLASS_TASK_SEED.map(([classId, createdBy, title, offset]) => ({
      id: nextId('task'), classId, createdBy, title,
      dueDate: addDays(offset), createdAt: isoAt(-10), completions: [],
    })),
    ...PERSONAL_TASK_SEED.map(([createdBy, title, offset]) => ({
      id: nextId('task'), classId: null, createdBy, title,
      dueDate: offset === null ? null : addDays(offset), createdAt: isoAt(-10), completions: [],
    })),
  ];

  // Seeded completions (server: lab report → Juan/Ana/Ben, pointers → Ana,
  // renew library card → Juan).
  const byTitle = (t) => tasks.find((x) => x.title === t);
  byTitle('Submit lab report 1').completions = [JUAN.id, ANA.id, 'a1000000-0000-4000-8000-000000000005'];
  byTitle('Finish the pointers exercise set').completions = [ANA.id];
  byTitle('Renew library card').completions = [JUAN.id];

  const announcements = ANNOUNCEMENT_SEED.map(([classId, createdBy, text, offset]) => ({
    id: nextId('ann'), classId, createdBy, text, createdAt: isoAt(offset),
  }));

  const notes = [{
    id: nextId('note'), ownerId: JUAN.id, text: NOTE_TEXT,
    createdAt: isoAt(-5), updatedAt: isoAt(-5),
  }];

  return { users, sections, tasks, announcements, notes };
}

/* ------------------------------------------------------------------ */
/* state + tokens                                                       */
/* ------------------------------------------------------------------ */

let db = buildFixture();
let epoch = 0;

/** Invalidate every outstanding access token (401 → refresh tests). */
export function invalidateAccess() {
  epoch += 1;
}

/** Wipe and reseed the in-memory database (used by tests directly). */
export function resetServer() {
  db = buildFixture();
}

const access = (u) => `acc.${epoch}.${u.id}`;
const refresh = (u) => `ref.${u.id}`;

/* ------------------------------------------------------------------ */
/* mappers (server parity: services/class.service.js, controllers)      */
/* ------------------------------------------------------------------ */

const usr = (id) => db.users.find((u) => u.id === id) || null;
const isAdmin = (role) => role === 'admin' || role === 'super_admin';

const brief = (u) => ({
  id: u.id,
  name: u.name,
  idNumber: u.idNumber || null,
  avatar: u.avatar || null,
  role: u.role,
});

const apiUser = (u) => ({
  id: u.id,
  idNumber: u.idNumber || null,
  name: u.name,
  email: u.email,
  role: u.role,
  avatar: u.avatar || null,
  isEmailVerified: !!u.isEmailVerified,
});

const mapClass = (s) => {
  const professor = s.professorId ? usr(s.professorId) : null;
  return {
    id: s.id,
    courseName: s.courseName,
    room: s.room || '',
    term: s.term || '',
    days: [...s.days],
    joinCode: s.joinCode || null,
    professorId: professor ? professor.id : null,
    professor: professor ? brief(professor) : null,
    memberIds: [...s.memberIds],
    members: s.memberIds.map((id) => usr(id)).filter(Boolean).map(brief),
    createdAt: s.createdAt,
  };
};

const mapTask = (t) => ({
  id: t.id,
  classId: t.classId || null,
  title: t.title,
  dueDate: t.dueDate || null,
  createdBy: t.createdBy,
  createdAt: t.createdAt,
  completions: [...t.completions],
});

const mapAnnouncement = (a) => ({
  id: a.id,
  classId: a.classId,
  text: a.text,
  createdBy: a.createdBy,
  createdAt: a.createdAt,
  author: { id: a.createdBy, name: usr(a.createdBy)?.name || null },
});

const mapNote = (n) => ({
  id: n.id,
  ownerId: n.ownerId,
  text: n.text,
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
});

/** Sections the signed-in user may see (member, teacher, or admin). */
function visibleSections(user) {
  if (isAdmin(user.role)) return db.sections;
  return db.sections.filter(
    (s) => s.memberIds.includes(user.id) || s.professorId === user.id,
  );
}

const teaches = (section, user) =>
  !!section && (section.professorId === user.id || isAdmin(user.role));

const memberOf = (section, user) =>
  !!section && section.memberIds.includes(user.id);

/* ------------------------------------------------------------------ */
/* responses                                                            */
/* ------------------------------------------------------------------ */

const json = (status, data) => ({
  status,
  ok: status >= 200 && status < 300,
  text: async () => (data === undefined || data === null ? '' : JSON.stringify(data)),
  json: async () => data,
});

const fail = (status, message, field) =>
  json(status, field ? { message, field } : { message });

const noContent = () => ({
  status: 204,
  ok: true,
  text: async () => '',
  json: async () => null,
});

/* ------------------------------------------------------------------ */
/* routes                                                               */
/* ------------------------------------------------------------------ */

function readAuth(req) {
  const headers = req.headers || {};
  const raw = headers.Authorization || headers.authorization || '';
  const token = /^Bearer\s+(.+)$/i.exec(raw)?.[1];
  if (!token) return null;
  const [tag, epochStr, userId] = token.split('.');
  if (tag !== 'acc' || Number(epochStr) !== epoch) return null;
  return usr(userId);
}

function makeJoinCode() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const code = makeCode(); // frontend helper — same alphabet as the server
    if (!db.sections.some((s) => s.joinCode === code)) return code;
  }
  throw new Error('Could not allocate a unique join code.');
}

function route(method, path, req, body) {
  const user = req.user;

  /* ---------------- public routes ---------------- */
  if (method === 'GET' && path === '/health') {
    return json(200, { status: 'ok', db: 'up', version: '1.0.0', uptime: 1 });
  }

  if (method === 'POST' && path === '/auth/login') {
    const ident = String(body.identifier ?? '').trim().toLowerCase();
    const found = db.users.find(
      (u) =>
        String(u.idNumber || '').toLowerCase() === ident ||
        String(u.email).toLowerCase() === ident,
    );
    if (!found) {
      return fail(401, 'No account found with that ID or email.', 'identifier');
    }
    if (String(body.password ?? '') !== found.password) {
      return fail(401, 'Incorrect password. Try again.', 'password');
    }
    return json(200, {
      accessToken: access(found),
      refreshToken: refresh(found),
      user: apiUser(found),
    });
  }

  if (method === 'POST' && path === '/auth/register') {
    const name = String(body.fullName ?? '').trim();
    const mail = String(body.email ?? '').trim().toLowerCase();
    const number = String(body.idNumber ?? '').trim() || null;
    const role = body.role || 'student';

    if (name.length < 2) {
      return fail(400, 'Please enter a valid full name.', 'fullName');
    }
    if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      return fail(400, 'Please enter a valid email address.', 'email');
    }
    if (typeof body.password !== 'string' || body.password.length < 8) {
      return fail(400, 'Password must contain at least 8 characters.', 'password');
    }
    if (!['student', 'faculty'].includes(role)) {
      return fail(400, 'Accounts may only be registered as student or faculty.', 'role');
    }
    if (db.users.some((u) => String(u.email).toLowerCase() === mail)) {
      return fail(409, 'That email is already registered.', 'email');
    }
    if (number && db.users.some((u) => u.idNumber === number)) {
      return fail(409, 'That ID number is already registered.', 'idNumber');
    }

    const created = {
      id: nextId('user'),
      name,
      idNumber: number,
      email: mail,
      password: body.password,
      role,
      avatar: null,
      isEmailVerified: true, // dev mode (no SMTP) auto-verifies
      createdAt: new Date().toISOString(),
    };
    db.users.push(created);

    return json(201, {
      message: 'Registration successful.',
      user: apiUser(created),
      requiresVerification: false,
      accessToken: access(created),
      refreshToken: refresh(created),
    });
  }

  if (method === 'POST' && path === '/auth/refresh') {
    const token = String(body.refreshToken ?? '');
    const found = db.users.find((u) => refresh(u) === token);
    if (!found) {
      return fail(401, 'Invalid or expired refresh token.', 'refreshToken');
    }
    return json(200, {
      accessToken: access(found),
      refreshToken: refresh(found),
      user: apiUser(found),
    });
  }

  if (method === 'POST' && path === '/auth/logout') {
    return noContent(); // stateless JWTs — client just discards tokens
  }

  /* ---------------- everything else needs a session ---------------- */
  if (!user) return fail(401, 'Unauthorized. Please log in.');

  /* ---------------- auth (signed-in) ---------------- */
  if (method === 'POST' && path === '/auth/change-password') {
    if (String(body.current ?? '') !== user.password) {
      return fail(403, 'Current password is incorrect.', 'current');
    }
    if (typeof body.next !== 'string' || body.next.length < 8) {
      return fail(400, 'Password must contain at least 8 characters.', 'password');
    }
    user.password = body.next;
    return json(200, { message: 'Password changed successfully.' });
  }

  /* ---------------- profile ---------------- */
  if (method === 'PATCH' && path === '/users/profile') {
    const hasField =
      body.fullName !== undefined ||
      body.idNumber !== undefined ||
      body.email !== undefined ||
      body.avatar !== undefined;
    if (!hasField) return fail(400, 'No profile information provided.');

    // Validate every field first, then apply — one atomic update, like the
    // server's single UPDATE ... RETURNING (a conflict changes nothing).
    let name;
    let number;
    let mail;
    if (body.fullName !== undefined) {
      name = String(body.fullName).trim();
      if (name.length < 2) {
        return fail(400, 'Full name must contain at least 2 characters.', 'fullName');
      }
    }
    if (body.idNumber !== undefined) {
      number = String(body.idNumber).trim();
      if (number === '') {
        return fail(400, 'Student number cannot be empty.', 'idNumber');
      }
      if (db.users.some((u) => u.id !== user.id && u.idNumber === number)) {
        return fail(409, 'Student number is already registered.', 'idNumber');
      }
    }
    if (body.email !== undefined) {
      mail = String(body.email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
        return fail(400, 'Please enter a valid email address.', 'email');
      }
      if (db.users.some((u) => u.id !== user.id && String(u.email).toLowerCase() === mail)) {
        return fail(409, 'Email is already registered.', 'email');
      }
    }

    if (name !== undefined) user.name = name;
    if (number !== undefined) user.idNumber = number;
    if (mail !== undefined) user.email = mail;
    if (body.avatar !== undefined) user.avatar = body.avatar || null;

    return json(200, {
      message: 'Profile updated successfully.',
      user: { ...apiUser(user), full_name: user.name, student_number: user.idNumber },
    });
  }

  /* ---------------- classes ---------------- */
  if (method === 'GET' && path === '/classes') {
    return json(200, visibleSections(user).map(mapClass).sort((a, b) =>
      a.courseName.localeCompare(b.courseName),
    ));
  }

  if (method === 'POST' && path === '/classes/join') {
    if (!['student'].includes(user.role)) {
      return fail(403, 'Only students can join classes.', 'role');
    }
    const code = String(body.code ?? '').trim().toUpperCase();
    if (!code) return fail(400, 'Enter the class code (e.g. K7QF2M).', 'code');
    const section = db.sections.find((s) => s.joinCode === code);
    if (!section) return fail(404, 'No class found with that code.', 'code');
    if (section.memberIds.includes(user.id)) {
      return fail(409, 'You are already in that class.', 'code');
    }
    section.memberIds.push(user.id);
    return json(200, mapClass(section));
  }

  if (method === 'POST' && path === '/classes') {
    if (!['faculty', 'admin', 'super_admin'].includes(user.role)) {
      return fail(403, 'Only faculty can create classes.');
    }
    const courseName = String(body.courseName ?? '').trim();
    if (!courseName) return fail(400, 'Class name is required.', 'courseName');
    const days = body.days;
    if (
      !Array.isArray(days) ||
      days.length === 0 ||
      days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)
    ) {
      return fail(400, 'Pick at least one schedule day.', 'days');
    }
    const section = {
      id: nextId('class'),
      courseName,
      professorId: user.id,
      room: String(body.room ?? '').trim(),
      days: [...days].sort((a, b) => a - b),
      joinCode: makeJoinCode(),
      term: String(body.term ?? '').trim(),
      memberIds: [],
      createdAt: new Date().toISOString(),
    };
    db.sections.push(section);
    return json(201, mapClass(section));
  }

  const classMatch = /^\/classes\/([^/]+)$/.exec(path);
  if (classMatch) {
    const section = db.sections.find((s) => s.id === classMatch[1]);
    if (!section) return fail(404, 'Class not found.');

    if (method === 'GET') {
      if (!memberOf(section, user) && !teaches(section, user)) {
        return fail(403, 'You are not a member of this class.');
      }
      return json(200, mapClass(section));
    }

    if (method === 'PATCH') {
      if (!teaches(section, user)) {
        return fail(403, 'Only the class faculty can edit this class.');
      }
      if (body.courseName !== undefined) {
        const name = String(body.courseName).trim();
        if (!name) return fail(400, 'Class name is required.', 'courseName');
        section.courseName = name;
      }
      if (body.days !== undefined) {
        const days = body.days;
        if (
          !Array.isArray(days) ||
          days.length === 0 ||
          days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)
        ) {
          return fail(400, 'Pick at least one schedule day.', 'days');
        }
        section.days = [...days].sort((a, b) => a - b);
      }
      if (body.room !== undefined) section.room = String(body.room).trim();
      if (body.term !== undefined) section.term = String(body.term).trim();
      return json(200, mapClass(section));
    }
  }

  /* ---------------- tasks ---------------- */
  if (method === 'GET' && path === '/tasks') {
    const visible = new Set(visibleSections(user).map((s) => s.id));
    const rows = db.tasks.filter(
      (t) => (t.classId && visible.has(t.classId)) || (!t.classId && t.createdBy === user.id),
    );
    // server sort: due date ascending, undated last
    rows.sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0;
    });
    return json(200, rows.map(mapTask));
  }

  if (method === 'POST' && path === '/tasks') {
    const title = String(body.title ?? '').trim();
    if (!title) return fail(400, 'Enter the task description.', 'title');

    const dueDate = body.dueDate ?? null;
    if (dueDate !== null && Number.isNaN(Date.parse(dueDate))) {
      return fail(400, 'Invalid due date.', 'dueDate');
    }

    if (body.classId) {
      const section = db.sections.find((s) => s.id === String(body.classId));
      if (!section) return fail(404, 'Class not found.');
      if (!teaches(section, user)) {
        return fail(403, 'Only the class faculty can post tasks to a class.');
      }
      const task = {
        id: nextId('task'), classId: section.id, createdBy: user.id,
        title, dueDate, createdAt: new Date().toISOString(), completions: [],
      };
      db.tasks.push(task);
      return json(201, mapTask(task));
    }

    const task = {
      id: nextId('task'), classId: null, createdBy: user.id,
      title, dueDate, createdAt: new Date().toISOString(), completions: [],
    };
    db.tasks.push(task);
    return json(201, mapTask(task));
  }

  const taskMatch = /^\/tasks\/([^/]+)(\/toggle)?$/.exec(path);
  if (taskMatch) {
    const task = db.tasks.find((t) => t.id === taskMatch[1]);
    if (!task) return fail(404, 'Task not found.');

    if (taskMatch[2]) {
      // POST /tasks/:id/toggle
      if (method !== 'POST') return fail(404, 'Task not found.');
      if (task.classId) {
        const section = db.sections.find((s) => s.id === task.classId);
        if (!memberOf(section, user) && !teaches(section, user) && !isAdmin(user.role)) {
          return fail(404, 'Task not found.');
        }
      } else if (task.createdBy !== user.id && !isAdmin(user.role)) {
        return fail(404, 'Task not found.');
      }
      const i = task.completions.indexOf(user.id);
      if (i >= 0) task.completions.splice(i, 1);
      else task.completions.push(user.id);
      return json(200, {
        completed: task.completions.includes(user.id),
        completions: [...task.completions],
      });
    }

    if (method === 'DELETE') {
      if (task.classId) {
        const section = db.sections.find((s) => s.id === task.classId);
        if (!teaches(section, user) && task.createdBy !== user.id && !isAdmin(user.role)) {
          return fail(403, 'You can only delete your own posts.');
        }
      } else if (task.createdBy !== user.id && !isAdmin(user.role)) {
        return fail(403, 'You can only delete your own posts.');
      }
      db.tasks = db.tasks.filter((t) => t.id !== task.id);
      return noContent();
    }
  }

  /* ---------------- announcements ---------------- */
  if (method === 'GET' && path === '/announcements') {
    const visible = new Set(visibleSections(user).map((s) => s.id));
    const rows = db.announcements
      .filter((a) => visible.has(a.classId))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return json(200, rows.map(mapAnnouncement));
  }

  if (method === 'POST' && path === '/announcements') {
    const text = String(body.text ?? '').trim();
    if (!text) return fail(400, 'Write an announcement first.', 'text');
    const section = db.sections.find((s) => s.id === String(body.classId ?? ''));
    if (!section) return fail(404, 'Class not found.');
    if (!teaches(section, user)) {
      return fail(403, 'Only the class faculty can post announcements.');
    }
    const ann = {
      id: nextId('ann'), classId: section.id, createdBy: user.id,
      text, createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(ann);
    return json(201, mapAnnouncement(ann));
  }

  const annMatch = /^\/announcements\/([^/]+)$/.exec(path);
  if (annMatch && method === 'DELETE') {
    const ann = db.announcements.find((a) => a.id === annMatch[1]);
    if (!ann) return fail(404, 'Announcement not found.');
    const section = db.sections.find((s) => s.id === ann.classId);
    const allowed =
      ann.createdBy === user.id || isAdmin(user.role) || teaches(section, user);
    if (!allowed) return fail(403, 'You can only delete your own posts.');
    db.announcements = db.announcements.filter((a) => a.id !== ann.id);
    return noContent();
  }

  /* ---------------- notes ---------------- */
  if (method === 'GET' && path === '/notes') {
    const rows = db.notes
      .filter((n) => n.ownerId === user.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return json(200, rows.map(mapNote));
  }

  if (method === 'POST' && path === '/notes') {
    const text = String(body.text ?? '').trim();
    if (!text) return fail(400, 'Write something first.', 'text');
    const now = new Date().toISOString();
    const note = { id: nextId('note'), ownerId: user.id, text, createdAt: now, updatedAt: now };
    db.notes.unshift(note);
    return json(201, mapNote(note));
  }

  const noteMatch = /^\/notes\/([^/]+)$/.exec(path);
  if (noteMatch) {
    const note = db.notes.find((n) => n.id === noteMatch[1] && n.ownerId === user.id);
    if (!note) return fail(404, 'Note not found.');

    if (method === 'PATCH') {
      const text = String(body.text ?? '').trim();
      if (!text) return fail(400, 'Write something first.', 'text');
      note.text = text;
      note.updatedAt = new Date().toISOString();
      return json(200, mapNote(note));
    }
    if (method === 'DELETE') {
      db.notes = db.notes.filter((n) => n.id !== note.id);
      return noContent();
    }
  }

  /* ---------------- demo reset ---------------- */
  if (method === 'POST' && path === '/seed/reset') {
    db = buildFixture();

    const classes = db.sections.map(mapClass);
    return json(200, {
      message: 'Demo data reset.',
      seed: {
        users: db.users.map(apiUser),
        classes,
        tasks: db.tasks.map(mapTask),
        announcements: db.announcements.map(mapAnnouncement),
        notes: db.notes.map(mapNote),
        enrollments: classes.flatMap((c) =>
          c.memberIds.map((studentId) => ({ studentId, classId: c.id })),
        ),
      },
    });
  }

  return fail(404, `Cannot ${method} ${path}.`);
}

/* ------------------------------------------------------------------ */
/* fetch entry point                                                    */
/* ------------------------------------------------------------------ */

/**
 * fetch-compatible handler. Inject with `setFetch(fakeFetch)`.
 * Always resolves — HTTP errors are real responses (like a live server);
 * only a genuine network fault would reject.
 */
export async function fakeFetch(url, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const pathname =
    String(url)
      .replace(/^https?:\/\/[^/]+/, '')
      .replace(/^\/api(?=\/|$)/, '') || '/';
  const [path] = pathname.split('?');

  let body = {};
  if (options.body) {
    try {
      body = JSON.parse(options.body);
    } catch {
      body = {};
    }
  }

  const user = readAuth({ headers: options.headers });
  return route(method, path, { user }, body);
}
