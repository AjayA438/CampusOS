/**
 * Class (section) domain service — visibility rules + payload mapping.
 *
 * The CampusOs class shape:
 *   { id, courseName, room, term, days[], joinCode, professorId,
 *     professor:{id,name,idNumber,avatar,role}, memberIds[], members[], createdAt }
 */
import pool from "../config/db.js";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export const isAdmin = (role) => ["admin", "super_admin"].includes(role);

export const isUuid = (value) =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        .test(value);

export const mapUserBrief = (u) => ({
    id: u.id,
    name: u.full_name,
    idNumber: u.student_number || null,
    avatar: u.avatar_url || null,
    role: u.role,
});

/** Section ids the user may see: active membership, teaching, or admin-all. */
export async function visibleSectionIds(userId, role) {
    if (isAdmin(role)) {
        const result = await pool.query("SELECT id FROM sections ORDER BY name");
        return result.rows.map((r) => r.id);
    }

    const result = await pool.query(
        `SELECT id FROM sections
         WHERE EXISTS (
                 SELECT 1 FROM section_members sm
                 WHERE sm.section_id = sections.id
                   AND sm.user_id = $1
                   AND sm.status = 'active'
             )
            OR EXISTS (
                 SELECT 1 FROM teacher_sections ts
                 WHERE ts.section_id = sections.id
                   AND ts.teacher_id = $1
             )
         ORDER BY name`,
        [userId]
    );

    return result.rows.map((r) => r.id);
}

/** Does the user teach this section (admins always may)? */
export async function teachesSection(sectionId, userId, role) {
    if (isAdmin(role)) return true;

    const result = await pool.query(
        "SELECT 1 FROM teacher_sections WHERE section_id = $1 AND teacher_id = $2",
        [sectionId, userId]
    );

    return result.rows.length > 0;
}

/** Is the user an active member of this section? */
export async function memberOfSection(sectionId, userId) {
    const result = await pool.query(
        `SELECT 1 FROM section_members
         WHERE section_id = $1 AND user_id = $2 AND status = 'active'`,
        [sectionId, userId]
    );

    return result.rows.length > 0;
}

/** Render section rows as full class payloads (professor + roster attached). */
export async function mapClasses(sectionRows) {
    if (!sectionRows.length) return [];

    const ids = sectionRows.map((r) => r.id);

    const [professors, members] = await Promise.all([
        pool.query(
            `SELECT DISTINCT ON (ts.section_id) ts.section_id, u.*
             FROM teacher_sections ts
             JOIN users u ON u.id = ts.teacher_id
             WHERE ts.section_id = ANY($1)
             ORDER BY ts.section_id, ts.assigned_at ASC`,
            [ids]
        ),
        pool.query(
            `SELECT sm.section_id, u.*
             FROM section_members sm
             JOIN users u ON u.id = sm.user_id
             WHERE sm.section_id = ANY($1) AND sm.status = 'active'
             ORDER BY sm.joined_at ASC, u.full_name ASC`,
            [ids]
        ),
    ]);

    const profBySection = new Map(professors.rows.map((r) => [r.section_id, r]));
    const membersBySection = new Map();

    for (const row of members.rows) {
        if (!membersBySection.has(row.section_id)) {
            membersBySection.set(row.section_id, []);
        }
        membersBySection.get(row.section_id).push(row);
    }

    return sectionRows.map((row) =>
        mapClassRow(
            row,
            profBySection.get(row.id) || null,
            membersBySection.get(row.id) || []
        )
    );
}

export function mapClassRow(row, professor, members) {
    return {
        id: row.id,
        courseName: row.name,
        room: row.room || "",
        term: row.academic_year || "",
        days: Array.isArray(row.days) ? row.days : [],
        joinCode: row.join_code || null,
        professorId: professor ? professor.id : null,
        professor: professor ? mapUserBrief(professor) : null,
        memberIds: members.map((m) => m.id),
        members: members.map(mapUserBrief),
        createdAt: row.created_at,
    };
}

/** 6-character join code using the same alphabet as the frontend. */
export function makeJoinCode() {
    let out = "";
    for (let i = 0; i < 6; i += 1) {
        out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
}

export async function uniqueJoinCode() {
    for (let attempt = 0; attempt < 25; attempt += 1) {
        const code = makeJoinCode();
        const clash = await pool.query(
            "SELECT 1 FROM sections WHERE join_code = $1",
            [code]
        );
        if (!clash.rows.length) return code;
    }
    throw new Error("Could not allocate a unique join code.");
}
