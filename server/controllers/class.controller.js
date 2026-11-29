/**
 * Class (section) controller — /api/classes/*
 *
 * GET    /api/classes            → my classes (student: enrolled, faculty: taught)
 * GET    /api/classes/:id        → one class (members only)
 * GET    /api/classes/:id/members→ roster
 * POST   /api/classes            → faculty creates a class (returns join code)
 * POST   /api/classes/join       → student joins by code
 * PATCH  /api/classes/:id        → faculty edits their class
 */
import pool from "../config/db.js";
import { wrap } from "./auth.controller.js";
import {
    isAdmin,
    isUuid,
    mapClasses,
    memberOfSection,
    teachesSection,
    uniqueJoinCode,
    visibleSectionIds,
} from "../services/class.service.js";

const fail = (res, message, status = 400, field = null) =>
    res.status(status).json({ message, ...(field ? { field } : {}) });

export const listClasses = wrap(async (req, res) => {
    const ids = await visibleSectionIds(req.user.id, req.user.role);

    const result = ids.length
        ? await pool.query(
            `SELECT * FROM sections WHERE id = ANY($1) ORDER BY name ASC`,
            [ids]
        )
        : { rows: [] };

    return res.json(await mapClasses(result.rows));
});

export const getClass = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Class not found.", 404);

    const result = await pool.query("SELECT * FROM sections WHERE id = $1", [id]);
    if (!result.rows.length) return fail(res, "Class not found.", 404);

    const visible =
        (await memberOfSection(id, req.user.id)) ||
        (await teachesSection(id, req.user.id, req.user.role));

    if (!visible) {
        return fail(res, "You are not a member of this class.", 403);
    }

    const [mapped] = await mapClasses(result.rows);
    return res.json(mapped);
});

export const getClassMembers = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Class not found.", 404);

    const result = await pool.query("SELECT * FROM sections WHERE id = $1", [id]);
    if (!result.rows.length) return fail(res, "Class not found.", 404);

    const visible =
        (await memberOfSection(id, req.user.id)) ||
        (await teachesSection(id, req.user.id, req.user.role));

    if (!visible) {
        return fail(res, "You are not a member of this class.", 403);
    }

    const [mapped] = await mapClasses(result.rows);
    return res.json(mapped.members);
});

export const createClass = wrap(async (req, res) => {
    if (!["faculty", "admin", "super_admin"].includes(req.user.role)) {
        return fail(res, "Only faculty can create classes.", 403);
    }

    const { courseName, room, term, days } = req.body || {};
    const name = String(courseName || "").trim();

    if (!name) {
        return fail(res, "Class name is required.", 400, "courseName");
    }

    if (
        !Array.isArray(days) ||
        days.length === 0 ||
        days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)
    ) {
        return fail(res, "Pick at least one schedule day.", 400, "days");
    }

    const joinCode = await uniqueJoinCode();

    const result = await pool.query(
        `INSERT INTO sections (name, academic_year, room, days, join_code)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
            name,
            String(term || "").trim() || null,
            String(room || "").trim() || null,
            [...days].sort((a, b) => a - b),
            joinCode,
        ]
    );

    const section = result.rows[0];

    await pool.query(
        "INSERT INTO teacher_sections (teacher_id, section_id) VALUES ($1, $2)",
        [req.user.id, section.id]
    );

    const [mapped] = await mapClasses([section]);
    return res.status(201).json(mapped);
});

export const joinClass = wrap(async (req, res) => {
    if (req.user.role !== "student") {
        return fail(res, "Only students can join classes.", 403, "role");
    }

    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!code) {
        return fail(res, "Enter the class code (e.g. K7QF2M).", 400, "code");
    }

    const found = await pool.query(
        "SELECT * FROM sections WHERE join_code = $1",
        [code]
    );

    if (!found.rows.length) {
        return fail(res, "No class found with that code.", 404, "code");
    }

    const section = found.rows[0];

    const existing = await pool.query(
        `SELECT status FROM section_members
         WHERE section_id = $1 AND user_id = $2`,
        [section.id, req.user.id]
    );

    if (existing.rows.length && existing.rows[0].status === "active") {
        return fail(res, "You are already in that class.", 409, "code");
    }

    if (existing.rows.length) {
        // Previously dropped → rejoin.
        await pool.query(
            `UPDATE section_members
             SET status = 'active', joined_at = NOW(),
                 dropped_at = NULL, dropped_by = NULL, drop_reason = NULL
             WHERE section_id = $1 AND user_id = $2`,
            [section.id, req.user.id]
        );
    } else {
        await pool.query(
            `INSERT INTO section_members (user_id, section_id, status)
             VALUES ($1, $2, 'active')`,
            [req.user.id, section.id]
        );
    }

    const [mapped] = await mapClasses([section]);
    return res.json(mapped);
});

export const updateClass = wrap(async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) return fail(res, "Class not found.", 404);

    const result = await pool.query("SELECT * FROM sections WHERE id = $1", [id]);
    if (!result.rows.length) return fail(res, "Class not found.", 404);

    if (!(await teachesSection(id, req.user.id, req.user.role))) {
        return fail(res, "Only the class faculty can edit this class.", 403);
    }

    const { courseName, room, term, days } = req.body || {};
    const sets = [];
    const values = [];
    const push = (column, value) => {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
    };

    if (courseName !== undefined) {
        const name = String(courseName).trim();
        if (!name) return fail(res, "Class name is required.", 400, "courseName");
        push("name", name);
    }
    if (room !== undefined) push("room", String(room).trim() || null);
    if (term !== undefined) push("academic_year", String(term).trim() || null);
    if (days !== undefined) {
        if (
            !Array.isArray(days) ||
            days.length === 0 ||
            days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)
        ) {
            return fail(res, "Pick at least one schedule day.", 400, "days");
        }
        push("days", [...days].sort((a, b) => a - b));
    }

    if (!sets.length) {
        return fail(res, "No profile information provided.", 400);
    }

    values.push(id);
    const updated = await pool.query(
        `UPDATE sections SET ${sets.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length}
         RETURNING *`,
        values
    );

    const [mapped] = await mapClasses(updated.rows);
    return res.json(mapped);
});
