/**
 * GET /api/schedule — convenience aggregate for the calendar screen:
 * everything the signed-in user needs in one call.
 *
 *   { classes: [...], tasks: [...] }
 */
import pool from "../config/db.js";
import { wrap } from "./auth.controller.js";
import { mapClasses, visibleSectionIds } from "../services/class.service.js";
import { queryVisibleTasks } from "../services/feed.service.js";

export const getSchedule = wrap(async (req, res) => {
    const [sectionIds, taskFeed] = await Promise.all([
        visibleSectionIds(req.user.id, req.user.role),
        queryVisibleTasks(req.user.id, req.user.role),
    ]);

    const sectionRows = sectionIds.length
        ? (
            await pool.query(
                "SELECT * FROM sections WHERE id = ANY($1) ORDER BY name ASC",
                [sectionIds]
            )
        ).rows
        : [];

    const [classes] = await Promise.all([mapClasses(sectionRows)]);

    const tasks = taskFeed.rows.map((row) => ({
        id: row.id,
        classId: row.section_id || null,
        title: row.title,
        dueDate: row.due_at || null,
        createdBy: row.creator_id,
        createdAt: row.created_at,
        completions: taskFeed.completions.get(row.id) || [],
    }));

    return res.json({ classes, tasks });
});
