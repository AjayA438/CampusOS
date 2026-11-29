/**
 * Demo seed — mirrors the CampusOs frontend's demo dataset exactly:
 *   8 users (Juan + Ms. Adriano + classmates), 3 classes with join codes
 *   K7QF2M / R3TP9B / W8DL4K, class tasks with relative due dates,
 *   completions, announcements, and Juan's starter note.
 *
 * Usage:
 *   node database/seed.js            # insert demo data (skips if present)
 *   node database/seed.js --reset    # wipe every table, then insert fresh
 *
 * Idempotent by default: bails out when demo users already exist.
 */
import "dotenv/config";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";

import pool from "../config/db.js";

const TERM = "2026 - 1st Semester";

/** Fixed UUIDs so the demo dataset is stable across reseeds. */
const IDS = {
    users: {
        juan: "a1000000-0000-4000-8000-000000000001",
        adriano: "a1000000-0000-4000-8000-000000000002",
        deleon: "a1000000-0000-4000-8000-000000000003",
        ana: "a1000000-0000-4000-8000-000000000004",
        ben: "a1000000-0000-4000-8000-000000000005",
        carla: "a1000000-0000-4000-8000-000000000006",
        dan: "a1000000-0000-4000-8000-000000000007",
        ella: "a1000000-0000-4000-8000-000000000008",
    },
    classes: {
        fundamentals: "b2000000-0000-4000-8000-000000000001",
        computing: "b2000000-0000-4000-8000-000000000002",
        web: "b2000000-0000-4000-8000-000000000003",
    },
};

function addDays(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
}

const USERS = [
    [IDS.users.juan, "Juan Dela Cruz", "juan@campusos.app", "11-22-333", "student"],
    [IDS.users.adriano, "Ms. Maria Corazon Adriano", "adriano@campusos.app", "FAC-001", "faculty"],
    [IDS.users.deleon, "Mr. Palmer De Leon", "deleon@campusos.app", "FAC-002", "faculty"],
    [IDS.users.ana, "Ana Reyes", "ana@campusos.app", "11-22-334", "student"],
    [IDS.users.ben, "Ben Cruz", "ben@campusos.app", "11-22-335", "student"],
    [IDS.users.carla, "Carla Lim", "carla@campusos.app", "11-22-336", "student"],
    [IDS.users.dan, "Dan Santos", "dan@campusos.app", "11-22-337", "student"],
    [IDS.users.ella, "Ella Torres", "ella@campusos.app", "11-22-338", "student"],
];

const PASSWORDS = { student: "student123", faculty: "faculty123" };

const CLASSES = [
    [IDS.classes.fundamentals, "Fundamentals of Programming", IDS.users.adriano, "Room 302", [1, 2, 3, 4], "K7QF2M"],
    [IDS.classes.computing, "Introduction to Computing", IDS.users.deleon, "Room 105", [2, 3], "R3TP9B"],
    [IDS.classes.web, "Web Developing", IDS.users.adriano, "Tech Lab 4", [4, 5], "W8DL4K"],
];

/** classId → student ids enrolled (Juan in all three; classmates spread). */
const ENROLLMENTS = {
    [IDS.classes.fundamentals]: [
        IDS.users.juan, IDS.users.ana, IDS.users.ben, IDS.users.carla, IDS.users.dan, IDS.users.ella,
    ],
    [IDS.classes.computing]: [IDS.users.juan, IDS.users.ana, IDS.users.carla, IDS.users.ella],
    [IDS.classes.web]: [IDS.users.juan, IDS.users.ana, IDS.users.dan],
};

const TASKS = [
    [IDS.classes.fundamentals, IDS.users.adriano, "Compile all programs for the whole semester", 1],
    [IDS.classes.fundamentals, IDS.users.adriano, "Finish the pointers exercise set", 0],
    [IDS.classes.fundamentals, IDS.users.adriano, "Submit lab report 1", -2],
    [IDS.classes.computing, IDS.users.deleon, "Final Exam on thursday", -4],
    [IDS.classes.computing, IDS.users.deleon, "Read chapter 3: data representation", 3],
    [IDS.classes.web, IDS.users.adriano, "Build the portfolio landing page", 5],
    [IDS.classes.web, IDS.users.adriano, "Style the navbar with flexbox", 8],
];

const PERSONAL_TASKS = [
    [IDS.users.juan, "Renew library card", -2],
    [IDS.users.juan, "Buy a lab notebook", null],
];

const ANNOUNCEMENTS = [
    [IDS.classes.fundamentals, IDS.users.adriano, "Welcome to the class! Bring your laptop every meeting.", -6],
    [IDS.classes.fundamentals, IDS.users.adriano, "Midterm coverage: chapters 1–5. Review your lab reports.", -1],
    [IDS.classes.computing, IDS.users.deleon, "Drill binary conversions before the exam on thursday.", -2],
];

const NOTE_TEXT =
    "This is all notes from the lessons — pointers, arrays, and a reminder to ask Sir about the lab schedule.";

/**
 * Insert the demo dataset. Each block is guarded so a partially-seeded
 * database (or a re-run) never produces duplicates.
 */
export async function seedDatabase({ reset = false } = {}) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        if (reset) {
            await client.query(`
                TRUNCATE TABLE
                    users, email_otps, sections, section_members,
                    teacher_sections, subjects, teacher_subjects, class_schedules,
                    tasks, section_tasks, section_task_completions,
                    personal_task_completions, notes, announcements,
                    sync_operations, user_devices, sync_queue, sync_metadata
                RESTART IDENTITY CASCADE;
            `);
        }

        const existing = await client.query(
            "SELECT 1 FROM users WHERE email = 'juan@campusos.app' LIMIT 1"
        );

        if (existing.rows.length && !reset) {
            await client.query("COMMIT");
            return { seeded: false, reason: "demo users already present" };
        }

        // --- users -------------------------------------------------------
        const studentHash = await bcrypt.hash(PASSWORDS.student, 12);
        const facultyHash = await bcrypt.hash(PASSWORDS.faculty, 12);

        for (const [id, name, email, number, role] of USERS) {
            await client.query(
                `INSERT INTO users
                    (id, full_name, email, password_hash, student_number,
                     role, is_email_verified)
                 VALUES ($1, $2, $3, $4, $5, $6, TRUE)
                 ON CONFLICT (email) DO NOTHING`,
                [id, name, email, role === "faculty" ? facultyHash : studentHash, number, role]
            );
        }

        // --- classes -----------------------------------------------------
        for (const [id, name, teacherId, room, days, code] of CLASSES) {
            await client.query(
                `INSERT INTO sections
                    (id, name, academic_year, room, days, join_code)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 ON CONFLICT (id) DO NOTHING`,
                [id, name, TERM, room, days, code]
            );
            await client.query(
                `INSERT INTO teacher_sections (teacher_id, section_id)
                 VALUES ($1, $2)
                 ON CONFLICT (teacher_id, section_id) DO NOTHING`,
                [teacherId, id]
            );
        }

        // --- enrollments -------------------------------------------------
        for (const [sectionId, studentIds] of Object.entries(ENROLLMENTS)) {
            for (const studentId of studentIds) {
                await client.query(
                    `INSERT INTO section_members (user_id, section_id, status)
                     VALUES ($1, $2, 'active')
                     ON CONFLICT (user_id, section_id) DO NOTHING`,
                    [studentId, sectionId]
                );
            }
        }

        // --- class tasks -------------------------------------------------
        const taskIds = [];
        for (const [sectionId, createdBy, title, offset] of TASKS) {
            const result = await client.query(
                `INSERT INTO section_tasks (section_id, created_by, title, due_at)
                 SELECT $1, $2, $3, $4
                 WHERE NOT EXISTS (
                     SELECT 1 FROM section_tasks WHERE section_id = $1 AND title = $3
                 )
                 RETURNING id`,
                [sectionId, createdBy, title, offset === null ? null : addDays(offset)]
            );
            if (result.rows.length) taskIds.push([title, result.rows[0].id]);
        }

        const personalTaskIds = [];
        for (const [userId, title, offset] of PERSONAL_TASKS) {
            const result = await client.query(
                `INSERT INTO tasks (user_id, title, due_at)
                 SELECT $1, $2, $3
                 WHERE NOT EXISTS (
                     SELECT 1 FROM tasks WHERE user_id = $1 AND title = $2
                 )
                 RETURNING id`,
                [userId, title, offset === null ? null : addDays(offset)]
            );
            if (result.rows.length) personalTaskIds.push([title, result.rows[0].id]);
        }

        // --- completions -------------------------------------------------
        const taskByTitle = Object.fromEntries(taskIds);
        const personalByTitle = Object.fromEntries(personalTaskIds);

        const sectionCompletions = [
            [taskByTitle["Submit lab report 1"], IDS.users.juan],
            [taskByTitle["Submit lab report 1"], IDS.users.ana],
            [taskByTitle["Submit lab report 1"], IDS.users.ben],
            [taskByTitle["Finish the pointers exercise set"], IDS.users.ana],
        ];
        for (const [taskId, studentId] of sectionCompletions) {
            if (!taskId) continue;
            await client.query(
                `INSERT INTO section_task_completions
                    (task_id, student_id, is_completed, completed_at)
                 VALUES ($1, $2, TRUE, NOW())
                 ON CONFLICT (task_id, student_id) DO NOTHING`,
                [taskId, studentId]
            );
        }

        const personalCompletions = [[personalByTitle["Renew library card"], IDS.users.juan]];
        for (const [taskId, studentId] of personalCompletions) {
            if (!taskId) continue;
            await client.query(
                `INSERT INTO personal_task_completions
                    (task_id, student_id, is_completed, completed_at)
                 VALUES ($1, $2, TRUE, NOW())
                 ON CONFLICT (task_id, student_id) DO NOTHING`,
                [taskId, studentId]
            );
        }

        // --- announcements ------------------------------------------------
        for (const [sectionId, createdBy, text, offset] of ANNOUNCEMENTS) {
            await client.query(
                `INSERT INTO announcements (section_id, created_by, text, created_at)
                 SELECT $1, $2, $3, NOW() + ($4 || ' days')::interval
                 WHERE NOT EXISTS (
                     SELECT 1 FROM announcements WHERE section_id = $1 AND text = $3
                 )`,
                [sectionId, createdBy, text, String(offset)]
            );
        }

        // --- Juan's starter note ------------------------------------------
        await client.query(
            `INSERT INTO notes (user_id, text)
             SELECT $1, $2
             WHERE NOT EXISTS (
                 SELECT 1 FROM notes WHERE user_id = $1 AND text = $2
             )`,
            [IDS.users.juan, NOTE_TEXT]
        );

        await client.query("COMMIT");

        return {
            seeded: true,
            users: USERS.length,
            classes: CLASSES.length,
            tasks: TASKS.length + PERSONAL_TASKS.length,
            announcements: ANNOUNCEMENTS.length,
            notes: 1,
        };
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}

const isMain = process.argv[1] &&
    fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
    if (!process.env.DATABASE_URL) {
        console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
        process.exit(1);
    }

    try {
        const result = await seedDatabase({ reset: process.argv.includes("--reset") });
        if (result.seeded) {
            console.log("Demo data seeded ✅", result);
        } else {
            console.log(`Skipped: ${result.reason}`);
        }
        process.exit(0);
    } catch (error) {
        console.error("Seed failed:", error.message);
        process.exit(1);
    }
}
