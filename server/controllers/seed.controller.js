/**
 * POST /api/seed/reset — wipe the database and reload the demo dataset.
 *
 * Backs the CampusOs Settings → "Reset demo data" action. Guarded twice:
 *   • requires a valid login token
 *   • enabled unless NODE_ENV=production (override: DEMO_RESET_ENABLED=0/1)
 *
 * Returns the fresh public dataset so the client can rebuild its cache
 * before the session is cleared locally.
 */
import pool from "../config/db.js";
import { wrap } from "./auth.controller.js";
import { seedDatabase } from "../database/seed.js";
import { mapClasses } from "../services/class.service.js";
import { toApiUser } from "../services/auth.service.js";

export const resetEnabled = () => {
    if (process.env.DEMO_RESET_ENABLED === "1") return true;
    if (process.env.DEMO_RESET_ENABLED === "0") return false;
    return process.env.NODE_ENV !== "production";
};

export const resetDemoData = wrap(async (req, res) => {
    if (!resetEnabled()) {
        return res.status(403).json({
            message: "Demo reset is disabled on this server."
        });
    }

    await seedDatabase({ reset: true });

    const [users, sections, personalTasks, classTasks, announcements, notes,
        personalDone, classDone] = await Promise.all([
        pool.query("SELECT * FROM users ORDER BY created_at"),
        pool.query("SELECT * FROM sections ORDER BY name"),
        pool.query(
            `SELECT id, user_id AS creator_id, NULL::uuid AS section_id,
                    title, due_at, created_at
             FROM tasks ORDER BY created_at`
        ),
        pool.query(
            `SELECT id, created_by AS creator_id, section_id,
                    title, due_at, created_at
             FROM section_tasks ORDER BY created_at`
        ),
        pool.query(
            `SELECT a.id, a.section_id, a.created_by, a.text, a.created_at,
                    u.full_name AS author_name
             FROM announcements a
             JOIN users u ON u.id = a.created_by
             ORDER BY a.created_at DESC`
        ),
        pool.query("SELECT * FROM notes ORDER BY created_at"),
        pool.query(
            `SELECT task_id, student_id FROM personal_task_completions
             WHERE is_completed = TRUE`
        ),
        pool.query(
            `SELECT task_id, student_id FROM section_task_completions
             WHERE is_completed = TRUE`
        ),
    ]);

    const completions = new Map();
    for (const row of [...personalDone.rows, ...classDone.rows]) {
        if (!completions.has(row.task_id)) completions.set(row.task_id, []);
        completions.get(row.task_id).push(row.student_id);
    }

    const tasks = [...personalTasks.rows, ...classTasks.rows].map((row) => ({
        id: row.id,
        classId: row.section_id || null,
        title: row.title,
        dueDate: row.due_at || null,
        createdBy: row.creator_id,
        createdAt: row.created_at,
        completions: completions.get(row.id) || [],
    }));

    const classes = await mapClasses(sections.rows);

    const classPayload = classes.map((c) => ({
        ...c,
        createdAt: c.createdAt,
    }));

    return res.json({
        message: "Demo data reset.",
        seed: {
            users: users.rows.map(toApiUser),
            classes: classPayload,
            tasks,
            announcements: announcements.rows.map((row) => ({
                id: row.id,
                classId: row.section_id,
                text: row.text,
                createdBy: row.created_by,
                createdAt: row.created_at,
                author: { id: row.created_by, name: row.author_name },
            })),
            notes: notes.rows.map((row) => ({
                id: row.id,
                ownerId: row.user_id,
                text: row.text,
                createdAt: row.created_at,
                updatedAt: row.updated_at,
            })),
            enrollments: classPayload.flatMap((c) =>
                c.memberIds.map((studentId) => ({
                    studentId,
                    classId: c.id,
                }))
            ),
        },
    });
});
