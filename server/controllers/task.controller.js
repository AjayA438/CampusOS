
import pool from "../config/db.js";
import { wrap } from "./auth.controller.js";
import {
    isAdmin,
    isUuid,
    teachesSection,
    memberOfSection,
} from "../services/class.service.js";
import { queryVisibleTasks } from "../services/feed.service.js";

const fail = (res, message, status = 400, field = null) =>
    res.status(status).json({ message, ...(field ? { field } : {}) });

/** App task shape used by the CampusOs frontend. */
const mapTask = (row, completions = []) => ({
    id: row.id,
    classId: row.section_id || null,
    title: row.title,
    dueDate: row.due_at || null,
    createdBy: row.creator_id ?? row.user_id ?? row.created_by ?? null,
    createdAt: row.created_at,
    completions,
});

/* ------------------------------------------------------------------ */
/* App endpoints (CampusOs)                                            */
/* ------------------------------------------------------------------ */

/** GET /api/tasks — personal tasks + class tasks the user can see. */
export const listTasks = wrap(async (req, res) => {
    const { rows, completions } = await queryVisibleTasks(
        req.user.id,
        req.user.role
    );

    return res.json(
        rows.map((row) => mapTask(row, completions.get(row.id) || []))
    );
});

/**
 * POST /api/tasks
 *   App contract   { classId, title, dueDate }   — classId null = personal
 *   Legacy contract { title, description, due_at, priority, subject_id }
 */
export const createTask = wrap(async (req, res) => {
    const body = req.body || {};
    const title = String(body.title || "").trim();

    if (!title) {
        return fail(res, "Enter the task description.", 400, "title");
    }

    const isAppShape = Object.prototype.hasOwnProperty.call(body, "classId");

    if (isAppShape) {
        const dueDate = body.dueDate ?? null;

        if (dueDate !== null && Number.isNaN(Date.parse(dueDate))) {
            return fail(res, "Invalid due date.", 400, "dueDate");
        }

        if (body.classId) {
            if (!isUuid(String(body.classId))) {
                return fail(res, "Class not found.", 404);
            }

            const section = await pool.query(
                "SELECT id FROM sections WHERE id = $1",
                [body.classId]
            );
            if (!section.rows.length) return fail(res, "Class not found.", 404);

            if (!(await teachesSection(body.classId, req.user.id, req.user.role))) {
                return fail(
                    res,
                    "Only the class faculty can post tasks to a class.",
                    403
                );
            }

            const result = await pool.query(
                `INSERT INTO section_tasks (section_id, created_by, title, due_at)
                 VALUES ($1, $2, $3, $4)
                 RETURNING *`,
                [body.classId, req.user.id, title, dueDate]
            );

            return res.status(201).json(mapTask(result.rows[0], []));
        }

        const result = await pool.query(
            `INSERT INTO tasks (user_id, title, due_at)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [req.user.id, title, dueDate]
        );

        return res.status(201).json(mapTask(result.rows[0], []));
    }

    /* ---- legacy personal-task contract ---- */
    const { description, due_at, priority, subject_id } = body;
    const taskPriority = priority || "medium";

    if (!["low", "medium", "high"].includes(taskPriority)) {
        return fail(res, "Invalid task priority.", 400, "priority");
    }

    if (subject_id) {
        const subject = await pool.query(
            "SELECT id FROM subjects WHERE id = $1",
            [subject_id]
        );
        if (!subject.rows.length) return fail(res, "Subject not found.", 404);
    }

    const result = await pool.query(
        `INSERT INTO tasks (user_id, title, description, due_at, priority, subject_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
            req.user.id,
            title,
            description?.trim() || null,
            due_at || null,
            taskPriority,
            subject_id || null,
        ]
    );

    return res.status(201).json(mapTask(result.rows[0], []));
});

/** DELETE /api/tasks/:id — owner (personal) or class faculty (class task). */
export const deleteTask = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Task not found.", 404);

    const personal = await pool.query(
        "SELECT id, user_id FROM tasks WHERE id = $1",
        [id]
    );

    if (personal.rows.length) {
        if (personal.rows[0].user_id !== req.user.id && !isAdmin(req.user.role)) {
            return fail(res, "You can only delete your own posts.", 403);
        }
        await pool.query("DELETE FROM tasks WHERE id = $1", [id]);
        return res.status(204).end();
    }

    const sectionTask = await pool.query(
        "SELECT id, section_id, created_by FROM section_tasks WHERE id = $1",
        [id]
    );

    if (!sectionTask.rows.length) return fail(res, "Task not found.", 404);

    const task = sectionTask.rows[0];
    const allowed =
        task.created_by === req.user.id ||
        isAdmin(req.user.role) ||
        (await teachesSection(task.section_id, req.user.id, req.user.role));

    if (!allowed) return fail(res, "You can only delete your own posts.", 403);

    await pool.query("DELETE FROM section_tasks WHERE id = $1", [id]);
    return res.status(204).end();
});

/** POST /api/tasks/:id/toggle — toggle MY completion. Returns new state. */
export const toggleTask = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Task not found.", 404);

    const personal = await pool.query(
        "SELECT id, user_id FROM tasks WHERE id = $1",
        [id]
    );

    if (personal.rows.length) {
        if (personal.rows[0].user_id !== req.user.id) {
            return fail(res, "Task not found.", 404);
        }

        const toggled = await pool.query(
            `INSERT INTO personal_task_completions
                (task_id, student_id, is_completed, completed_at)
             VALUES ($1, $2, TRUE, NOW())
             ON CONFLICT (task_id, student_id) DO UPDATE SET
                is_completed = NOT personal_task_completions.is_completed,
                completed_at = CASE
                    WHEN personal_task_completions.is_completed THEN NULL
                    ELSE NOW()
                END,
                updated_at = NOW()
             RETURNING is_completed`,
            [id, req.user.id]
        );

        const done = await pool.query(
            `SELECT student_id FROM personal_task_completions
             WHERE task_id = $1 AND is_completed = TRUE`,
            [id]
        );

        return res.json({
            completed: toggled.rows[0].is_completed,
            completions: done.rows.map((r) => r.student_id),
        });
    }

    const sectionTask = await pool.query(
        "SELECT id, section_id FROM section_tasks WHERE id = $1",
        [id]
    );

    if (!sectionTask.rows.length) return fail(res, "Task not found.", 404);

    const sectionId = sectionTask.rows[0].section_id;
    const visible =
        (await memberOfSection(sectionId, req.user.id)) ||
        (await teachesSection(sectionId, req.user.id, req.user.role)) ||
        isAdmin(req.user.role);

    if (!visible) return fail(res, "Task not found.", 404);

    const toggled = await pool.query(
        `INSERT INTO section_task_completions
            (task_id, student_id, is_completed, completed_at)
         VALUES ($1, $2, TRUE, NOW())
         ON CONFLICT (task_id, student_id) DO UPDATE SET
            is_completed = NOT section_task_completions.is_completed,
            completed_at = CASE
                WHEN section_task_completions.is_completed THEN NULL
                ELSE NOW()
            END,
            updated_at = NOW()
         RETURNING is_completed`,
        [id, req.user.id]
    );

    const done = await pool.query(
        `SELECT student_id FROM section_task_completions
         WHERE task_id = $1 AND is_completed = TRUE`,
        [id]
    );

    return res.json({
        completed: toggled.rows[0].is_completed,
        completions: done.rows.map((r) => r.student_id),
    });
});

/* ------------------------------------------------------------------ */
/* Legacy endpoints (kept for existing clients)                        */
/* ------------------------------------------------------------------ */

export const completeTask = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            `UPDATE tasks
             SET is_completed = NOT is_completed,
                 updated_at = NOW()
             WHERE id = $1 AND user_id = $2
             RETURNING *`,
            [id, req.user.id]
        );

        if (!result.rows.length) {
            return res.status(404).json({ message: "Task not found." });
        }

        return res.status(200).json({
            message: "Task status updated.",
            task: result.rows[0],
        });
    } catch (error) {
        console.error("COMPLETE TASK ERROR:", error);
        return res.status(500).json({ message: "Unable to update task." });
    }
};

export const createSectionTask = async (req, res) => {
    try {
        const { section_id, subject_id, title, description, due_at, priority } =
            req.body;

        if (!title?.trim()) {
            return res.status(400).json({ message: "Task title is required." });
        }

        const taskPriority = priority || "medium";
        if (!["low", "medium", "high"].includes(taskPriority)) {
            return res.status(400).json({ message: "Invalid task priority." });
        }

        const section = await pool.query(
            "SELECT id FROM sections WHERE id = $1",
            [section_id]
        );
        if (!section.rows.length) {
            return res.status(404).json({ message: "Section not found." });
        }

        const assignment = await pool.query(
            `SELECT section_id FROM teacher_sections
             WHERE section_id = $1 AND teacher_id = $2`,
            [section_id, req.user.id]
        );
        if (req.user.role === "admin" && !assignment.rows.length) {
            return res
                .status(403)
                .json({ message: "You are not assigned to this section." });
        }

        if (subject_id) {
            const subject = await pool.query(
                "SELECT id FROM subjects WHERE id = $1",
                [subject_id]
            );
            if (!subject.rows.length) {
                return res.status(404).json({ message: "Subject not found." });
            }
        }

        const result = await pool.query(
            `INSERT INTO section_tasks
                (section_id, subject_id, created_by, title, description, due_at, priority)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [
                section_id,
                subject_id || null,
                req.user.id,
                title.trim(),
                description?.trim() || null,
                due_at || null,
                taskPriority,
            ]
        );

        return res.status(201).json({
            message: "Section task created successfully.",
            task: result.rows[0],
        });
    } catch (error) {
        console.error("CREATE SECTION TASK ERROR:", error);
        return res.status(500).json({ message: "Unable to create section task." });
    }
};
