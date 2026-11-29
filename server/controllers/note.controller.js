/**
 * Personal notes — /api/notes (scoped to the signed-in user).
 *
 * GET    /api/notes       → my notes (newest first)
 * POST   /api/notes       { text } → created note
 * PATCH  /api/notes/:id   { text } → updated note
 * DELETE /api/notes/:id   → 204
 */
import pool from "../config/db.js";
import { wrap } from "./auth.controller.js";
import { isUuid } from "../services/class.service.js";

const fail = (res, message, status = 400, field = null) =>
    res.status(status).json({ message, ...(field ? { field } : {}) });

const mapNote = (row) => ({
    id: row.id,
    ownerId: row.user_id,
    text: row.text,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
});

export const listNotes = wrap(async (req, res) => {
    const result = await pool.query(
        `SELECT * FROM notes
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [req.user.id]
    );

    return res.json(result.rows.map(mapNote));
});

export const createNote = wrap(async (req, res) => {
    const text = String(req.body?.text || "").trim();

    if (!text) return fail(res, "Write something first.", 400, "text");

    const result = await pool.query(
        `INSERT INTO notes (user_id, text)
         VALUES ($1, $2)
         RETURNING *`,
        [req.user.id, text]
    );

    return res.status(201).json(mapNote(result.rows[0]));
});

export const updateNote = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Note not found.", 404);

    const text = String(req.body?.text || "").trim();
    if (!text) return fail(res, "Write something first.", 400, "text");

    const result = await pool.query(
        `UPDATE notes
         SET text = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING *`,
        [text, id, req.user.id]
    );

    if (!result.rows.length) return fail(res, "Note not found.", 404);

    return res.json(mapNote(result.rows[0]));
});

export const deleteNote = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Note not found.", 404);

    const result = await pool.query(
        "DELETE FROM notes WHERE id = $1 AND user_id = $2",
        [id, req.user.id]
    );

    if (!result.rowCount) return fail(res, "Note not found.", 404);

    return res.status(204).end();
});
