/**
 * Feed service — the "what can this user see" queries shared by
 * GET /api/tasks, GET /api/schedule and GET /api/announcements.
 */
import pool from "../config/db.js";
import { visibleSectionIds } from "./class.service.js";

/**
 * Tasks visible to the user: their own personal tasks + every class task in
 * classes they belong to (students: enrolled, faculty: teaching, admin: all).
 *
 * Returns { rows, completions } where completions maps task id → [userIds].
 */
export async function queryVisibleTasks(userId, role) {
    const sectionIds = await visibleSectionIds(userId, role);

    const [personal, sectionTasks] = await Promise.all([
        pool.query(
            `SELECT id, user_id AS creator_id, NULL::uuid AS section_id,
                    title, due_at, created_at
             FROM tasks
             WHERE user_id = $1`,
            [userId]
        ),
        sectionIds.length
            ? pool.query(
                `SELECT id, created_by AS creator_id, section_id,
                        title, due_at, created_at
                 FROM section_tasks
                 WHERE section_id = ANY($1)`,
                [sectionIds]
            )
            : Promise.resolve({ rows: [] }),
    ]);

    const rows = [...personal.rows, ...sectionTasks.rows].sort((a, b) => {
        if (!a.due_at && !b.due_at) return 0;
        if (!a.due_at) return 1;
        if (!b.due_at) return -1;
        return a.due_at < b.due_at ? -1 : a.due_at > b.due_at ? 1 : 0;
    });

    const personalIds = rows.filter((r) => !r.section_id).map((r) => r.id);
    const classTaskIds = rows.filter((r) => r.section_id).map((r) => r.id);

    const [personalDone, classDone] = await Promise.all([
        personalIds.length
            ? pool.query(
                `SELECT task_id, student_id FROM personal_task_completions
                 WHERE task_id = ANY($1) AND is_completed = TRUE`,
                [personalIds]
            )
            : Promise.resolve({ rows: [] }),
        classTaskIds.length
            ? pool.query(
                `SELECT task_id, student_id FROM section_task_completions
                 WHERE task_id = ANY($1) AND is_completed = TRUE`,
                [classTaskIds]
            )
            : Promise.resolve({ rows: [] }),
    ]);

    const completions = new Map();
    for (const row of [...personalDone.rows, ...classDone.rows]) {
        if (!completions.has(row.task_id)) completions.set(row.task_id, []);
        completions.get(row.task_id).push(row.student_id);
    }

    return { rows, completions };
}

/** Announcements in classes the user can see (newest first). */
export async function queryVisibleAnnouncements(userId, role) {
    const sectionIds = await visibleSectionIds(userId, role);

    if (!sectionIds.length) return [];

    const result = await pool.query(
        `SELECT a.id, a.section_id, a.created_by, a.text, a.created_at,
                u.full_name AS author_name
         FROM announcements a
         JOIN users u ON u.id = a.created_by
         WHERE a.section_id = ANY($1)
         ORDER BY a.created_at DESC`,
        [sectionIds]
    );

    return result.rows;
}

/** Map an announcement row to the app shape. */
export const mapAnnouncement = (row) => ({
    id: row.id,
    classId: row.section_id,
    text: row.text,
    createdBy: row.created_by,
    createdAt: row.created_at,
    author: row.author_name
        ? { id: row.created_by, name: row.author_name }
        : null,
});
