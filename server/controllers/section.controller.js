
import pool from "../config/db.js";

export const createSection = async (req, res) => {
    try {
        const {
            name,
            program,
            year_level,
            academic_year
        } = req.body;

        if (!name?.trim()) {
            return res.status(400).json({
                message: "Section name is required."
            });
        }

        if (
            year_level !== undefined &&
            year_level !== null &&
            (!Number.isInteger(year_level) || year_level < 1)
        ) {
            return res.status(400).json({
                message: "Invalid year level."
            });
        }

        const result = await pool.query(
            `INSERT INTO sections
                (name, program, year_level, academic_year)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                name.trim(),
                program?.trim() || null,
                year_level ?? null,
                academic_year?.trim() || null
            ]
        );

        return res.status(201).json({
            message: "Section created successfully.",
            section: result.rows[0]
        });

    } catch (error) {
        console.error("CREATE SECTION ERROR:", error);

        return res.status(500).json({
            message: "Unable to create section."
        });
    }
};


export const addStudentToSection = async (req, res) => {
    try {
        const { sectionId } = req.params;
        const { userId } = req.body;

        if (!userId) {
            return res.status(400).json({
                message: "Student user ID is required."
            });
        }

        const student = await pool.query(
            `SELECT id, role FROM users WHERE id = $1`,
            [userId]
        );

        if (!student.rows.length || student.rows[0].role !== "student") {
            return res.status(404).json({
                message: "Student account not found."
            });
        }

        const section = await pool.query(
            `SELECT id FROM sections WHERE id = $1`,
            [sectionId]
        );

        if (!section.rows.length) {
            return res.status(404).json({
                message: "Section not found."
            });
        }

        const result = await pool.query(
            `INSERT INTO section_members (user_id, section_id)
             VALUES ($1, $2)
             RETURNING id, user_id, section_id, joined_at`,
            [userId, sectionId]
        );

        return res.status(201).json({
            message: "Student assigned to section successfully.",
            member: result.rows[0]
        });

    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                message: "Student is already assigned to this section."
            });
        }

        console.error("ASSIGN STUDENT ERROR:", error);

        return res.status(500).json({
            message: "Unable to assign student."
        });
    }
};
