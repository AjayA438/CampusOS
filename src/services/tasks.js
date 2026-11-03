/** Tasks + completions service. */
import { read, write } from './storage';
import { uid } from '../utils/ids';
import { classesFor, getClass } from './classes';

function fail(message, field) {
  const err = new Error(message);
  if (field) err.field = field;
  return err;
}

export function allTasks() {
  return read('tasks', []);
}

export function getTask(taskId) {
  return allTasks().find((t) => t.id === taskId) || null;
}

/**
 * Tasks a user should see on Dashboard/Schedule:
 *  - students: tasks of enrolled classes + their own personal tasks
 *  - faculty:  tasks of classes they teach + their own personal tasks
 */
export function tasksFor(user) {
  if (!user) return [];
  const classIds = classesFor(user).map((c) => c.id);
  return allTasks().filter(
    (t) =>
      (t.classId && classIds.includes(t.classId)) ||
      (!t.classId && t.createdBy === user.id),
  );
}

/** Create a class task (faculty) or a personal task (classId = null). */
export async function createTask({ classId, title, dueDate, createdBy }) {
  const task = {
    id: uid('task'),
    classId: classId || null,
    createdBy,
    title: String(title || '').trim(),
    dueDate: dueDate || null,
    createdAt: new Date().toISOString(),
  };
  if (!task.title) throw fail('Enter the task description.', 'title');
  await write('tasks', [...allTasks(), task]);
  return task;
}

/** Faculty: delete a task they posted (or anyone: their own personal task). */
export async function deleteTask(taskId, requester) {
  const task = getTask(taskId);
  if (!task) return;
  const isOwner = task.createdBy === requester.id;
  const cls = task.classId ? getClass(task.classId) : null;
  const isClassOwner = cls && cls.professorId === requester.id;
  if (!isOwner && !isClassOwner) throw fail('You can only delete your own posts.');
  await write('tasks', allTasks().filter((t) => t.id !== taskId));
  // drop orphaned completions
  await write(
    'completions',
    read('completions', []).filter((c) => c.taskId !== taskId),
  );
}

export function allCompletions() {
  return read('completions', []);
}

export function completionIdsFor(taskId) {
  return allCompletions()
    .filter((c) => c.taskId === taskId)
    .map((c) => c.studentId);
}

export function hasCompleted(taskId, studentId) {
  return allCompletions().some((c) => c.taskId === taskId && c.studentId === studentId);
}

/** Toggle the current student's completion of a task. Returns new state. */
export async function toggleCompletion(taskId, studentId) {
  const completions = allCompletions();
  const exists = completions.some(
    (c) => c.taskId === taskId && c.studentId === studentId,
  );
  if (exists) {
    await write(
      'completions',
      completions.filter((c) => !(c.taskId === taskId && c.studentId === studentId)),
    );
    return false;
  }
  await write('completions', [
    ...completions,
    { taskId, studentId, completedAt: new Date().toISOString() },
  ]);
  return true;
}

/** Profile stats: Done / Due / Course — all computed from real data. */
export function statsFor(user) {
  if (!user) return { done: 0, due: 0, course: 0 };
  const visible = tasksFor(user);
  const done = allCompletions().filter(
    (c) => c.studentId === user.id && visible.some((t) => t.id === c.taskId),
  ).length;
  const due = visible.filter((t) => !hasCompleted(t.id, user.id)).length;
  const course = classesFor(user).length;
  return { done, due, course };
}

/** Due-today + late count for the top-bar notification dot. */
export function alertCount(user, todayISO) {
  const visible = tasksFor(user).filter((t) => !hasCompleted(t.id, user.id) && t.dueDate);
  return visible.filter((t) => t.dueDate <= todayISO).length;
}
