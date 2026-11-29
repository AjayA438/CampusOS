/**
 * Tasks + completions service.
 *
 * Server-backed: the feed from GET /api/tasks already contains only the
 * tasks the signed-in user may see (personal + class tasks of their
 * classes), each with `completions: [userIds]`. The completion helpers
 * derive their view from that embedded list, so every read stays
 * synchronous over the cache.
 */
import { read, write } from './storage';
import { apiRequest } from './api';

export function allTasks() {
  return read('tasks', []);
}

export function getTask(taskId) {
  return allTasks().find((t) => t.id === taskId) || null;
}

/** Tasks visible to the signed-in user (server-scoped cache mirror). */
export function tasksFor(user) {
  if (!user) return [];
  return allTasks();
}

async function putTask(task) {
  const tasks = allTasks();
  const exists = tasks.some((t) => t.id === task.id);
  await write(
    'tasks',
    exists ? tasks.map((t) => (t.id === task.id ? task : t)) : [...tasks, task],
  );
  return task;
}

/** Create a class task (faculty) or a personal task (classId = null). */
export async function createTask({ classId, title, dueDate, createdBy }) {
  const task = await apiRequest('/tasks', {
    method: 'POST',
    body: {
      classId: classId || null,
      title: String(title || '').trim(),
      dueDate: dueDate || null,
    },
  });
  return putTask(task);
}

/** Delete a task: owner (personal) or class faculty (class task). */
export async function deleteTask(taskId, requester) {
  await apiRequest(`/tasks/${taskId}`, { method: 'DELETE' });
  await write('tasks', allTasks().filter((t) => t.id !== taskId));
}

/** Flat completion rows derived from the embedded per-task lists. */
export function allCompletions() {
  return allTasks().flatMap((t) =>
    (t.completions || []).map((studentId) => ({ taskId: t.id, studentId })),
  );
}

export function completionIdsFor(taskId) {
  const task = getTask(taskId);
  return task ? [...(task.completions || [])] : [];
}

export function hasCompleted(taskId, studentId) {
  return completionIdsFor(taskId).includes(studentId);
}

/** Toggle the current student's completion of a task. Returns new state. */
export async function toggleCompletion(taskId, studentId) {
  const data = await apiRequest(`/tasks/${taskId}/toggle`, { method: 'POST' });
  const tasks = allTasks();
  await write(
    'tasks',
    tasks.map((t) =>
      t.id === taskId ? { ...t, completions: data.completions || [] } : t,
    ),
  );
  return !!data.completed;
}

/** Profile stats: Done / Due / Course — all computed from real data. */
export function statsFor(user) {
  if (!user) return { done: 0, due: 0, course: 0 };
  const visible = tasksFor(user);
  const done = allCompletions().filter(
    (c) => c.studentId === user.id && visible.some((t) => t.id === c.taskId),
  ).length;
  const due = visible.filter((t) => !hasCompleted(t.id, user.id)).length;
  const course = classesForCount();
  return { done, due, course };
}

function classesForCount() {
  // local mirror of classesFor(user).length without importing classes.js
  // (avoids a circular read; both read the same cache).
  return read('classes', []).length;
}

/** Due-today + late count for the top-bar notification dot. */
export function alertCount(user, todayISO) {
  const visible = tasksFor(user).filter((t) => !hasCompleted(t.id, user.id) && t.dueDate);
  return visible.filter((t) => t.dueDate <= todayISO).length;
}
