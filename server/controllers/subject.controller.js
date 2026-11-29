
import pool from "../config/db.js";

export const createSubject = async (req, res) => {
    try {
        const { name, code, description } = req.body;

        if (!name?.trim() || !code?.trim()) {
            return res.status(400).json({
                message: "Subject name and code are required."
            });
        }

        const result = await pool.query(
            `INSERT INTO subjects (name, code, description)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [
                name.trim(),
                code.trim().toUpperCase(),
                description?.trim() || null
            ]
        );

        return res.status(201).json({
            message: "Subject created successfully.",
            subject: result.rows[0]
        });

    } catch (error) {
        console.error("CREATE SUBJECT ERROR:", error);

        return res.status(500).json({
            message: "Unable to create subject."
        });
    }
};
