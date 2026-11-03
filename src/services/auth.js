/**
 * Auth service — login / register / session / profile / password.
 * All persistence goes through storage.js (API-swappable).
 *
 * ⚠️ passwordHash uses demo-only hashing (see utils/hash.js). A real
 * backend is required for production.
 */
import { read, write } from './storage';
import { uid } from '../utils/ids';
import { hashPassword, verifyPassword } from '../utils/hash';

/** Session kept in memory when "Remember me" is off (lost on app restart). */
let memorySession = null;

function fail(message, field) {
  const err = new Error(message);
  if (field) err.field = field;
  return err;
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    idNumber: user.idNumber,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar || null,
  };
}

export function findUserById(id) {
  return read('users', []).find((u) => u.id === id) || null;
}

export function findUserByField(field, value, excludeId) {
  const v = String(value || '').trim().toLowerCase();
  return (
    read('users', []).find(
      (u) => u.id !== excludeId && String(u[field] || '').trim().toLowerCase() === v,
    ) || null
  );
}

/** Restore the current session at boot (memory first, then persisted). */
export async function getSession() {
  const session = memorySession || read('session', null);
  if (!session || !session.userId) return null;
  const user = findUserById(session.userId);
  if (!user) {
    memorySession = null;
    await write('session', null);
    return null;
  }
  return { user: publicUser(user), remember: !!session.remember };
}

/** Synchronous session peek (for refreshing the in-memory user after edits). */
export function getSessionSync() {
  const session = memorySession || read('session', null);
  if (!session || !session.userId) return null;
  const user = findUserById(session.userId);
  return user ? { user: publicUser(user), remember: !!session.remember } : null;
}

/** Login with ID number OR email. */
export async function login({ identifier, password, remember }) {
  const id = String(identifier || '').trim().toLowerCase();
  const users = read('users', []);
  const user = users.find(
    (u) => u.email.toLowerCase() === id || u.idNumber.toLowerCase() === id,
  );
  if (!user) throw fail('No account found with that ID or email.', 'identifier');
  if (!verifyPassword(String(password || ''), user.passwordHash)) {
    throw fail('Incorrect password. Try again.', 'password');
  }
  const session = { userId: user.id, remember: !!remember };
  memorySession = session;
  await write('session', remember ? session : null);
  return publicUser(user);
}

/** Register a new account. Throws with `.field` for inline errors. */
export async function register({
  fullName, idNumber, email, password, role, remember = true,
}) {
  const users = read('users', []);
  const idNum = String(idNumber || '').trim();
  const mail = String(email || '').trim().toLowerCase();

  if (users.some((u) => u.idNumber.toLowerCase() === idNum.toLowerCase())) {
    throw fail('That ID number is already registered.', 'idNumber');
  }
  if (users.some((u) => u.email.toLowerCase() === mail)) {
    throw fail('That email is already registered.', 'email');
  }

  const user = {
    id: uid('user'),
    idNumber: idNum,
    name: String(fullName || '').trim(),
    email: mail,
    passwordHash: hashPassword(password),
    role: role === 'faculty' ? 'faculty' : 'student',
    avatar: null,
    createdAt: new Date().toISOString(),
  };

  await write('users', [...users, user]);

  const session = { userId: user.id, remember: !!remember };
  memorySession = session;
  await write('session', remember ? session : null);
  return publicUser(user);
}

export async function logout() {
  memorySession = null;
  await write('session', null);
}

/** Update profile fields (duplicate ID/email checks exclude self). */
export async function updateProfile(userId, { fullName, idNumber, email, avatar }) {
  const users = read('users', []);
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) throw fail('Account not found.');

  const idNum = String(idNumber || '').trim();
  const mail = String(email || '').trim().toLowerCase();

  if (users.some((u, i) => i !== idx && u.idNumber.toLowerCase() === idNum.toLowerCase())) {
    throw fail('That ID number is already in use.', 'idNumber');
  }
  if (users.some((u, i) => i !== idx && u.email.toLowerCase() === mail)) {
    throw fail('That email is already in use.', 'email');
  }

  const next = [...users];
  next[idx] = {
    ...next[idx],
    name: String(fullName || '').trim(),
    idNumber: idNum,
    email: mail,
    ...(avatar !== undefined ? { avatar } : {}),
  };
  await write('users', next);
  return publicUser(next[idx]);
}

/** Change password after verifying the current one. */
export async function changePassword(userId, { current, next }) {
  const users = read('users', []);
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) throw fail('Account not found.');
  if (!verifyPassword(String(current || ''), users[idx].passwordHash)) {
    throw fail('Current password is incorrect.', 'current');
  }
  const copy = [...users];
  copy[idx] = { ...copy[idx], passwordHash: hashPassword(next) };
  await write('users', copy);
}
