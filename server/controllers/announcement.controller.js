/**
 * Class announcements — /api/announcements
 *
 * GET    /api/announcements        → announcements in my classes (newest first)
 * POST   /api/announcements        { classId, text }  → faculty of that class
 * DELETE /api/announcements/:id    → author or class faculty
 */
import pool from "../config/db.js";
import { wrap } from "./auth.controller.js";
import {
    isAdmin,
    isUuid,
    teachesSection,
} from "../services/class.service.js";
import {
    mapAnnouncement,
    queryVisibleAnnouncements,
} from "../services/feed.service.js";

const fail = (res, message, status = 400, field = null) =>
    res.status(status).json({ message, ...(field ? { field } : {}) });

export const listAnnouncements = wrap(async (req, res) => {
    const rows = await queryVisibleAnnouncements(req.user.id, req.user.role);
    return res.json(rows.map(mapAnnouncement));
});

export const postAnnouncement = wrap(async (req, res) => {
    const { classId, text } = req.body || {};
    const body = String(text || "").trim();

    if (!body) {
        return fail(res, "Write an announcement first.", 400, "text");
    }

    if (!isUuid(String(classId || ""))) {
        return fail(res, "Class not found.", 404);
    }

    const section = await pool.query(
        "SELECT id FROM sections WHERE id = $1",
        [classId]
    );
    if (!section.rows.length) return fail(res, "Class not found.", 404);

    if (!(await teachesSection(classId, req.user.id, req.user.role))) {
        return fail(res, "Only the class faculty can post announcements.", 403);
    }

    const result = await pool.query(
        `INSERT INTO announcements (section_id, created_by, text)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [classId, req.user.id, body]
    );

    const author = await pool.query(
        "SELECT full_name FROM users WHERE id = $1",
        [req.user.id]
    );

    return res.status(201).json({
        ...mapAnnouncement(result.rows[0]),
        author: { id: req.user.id, name: author.rows[0]?.full_name || null },
    });
});

export const deleteAnnouncement = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Announcement not found.", 404);

    const result = await pool.query(
        "SELECT id, section_id, created_by FROM announcements WHERE id = $1",
        [id]
    );

    if (!result.rows.length) return fail(res, "Announcement not found.", 404);

    const item = result.rows[0];
    const allowed =
        item.created_by === req.user.id ||
        isAdmin(req.user.role) ||
        (await teachesSection(item.section_id, req.user.id, req.user.role));

    if (!allowed) {
        return fail(res, "You can only delete your own posts.", 403);
    }

    await pool.query("DELETE FROM announcements WHERE id = $1", [id]);
    return res.status(204).end();
});
