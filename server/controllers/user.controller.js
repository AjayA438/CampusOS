
import pool from "../config/db.js";
import { toApiUser } from "../services/auth.service.js";

/**
 * PATCH /api/users/profile
 *
 * Accepts both the legacy snake_case fields (full_name, student_number)
 * and the app's camelCase ones (fullName, idNumber, email, avatar);
 * returns { message, user } where `user` carries the API shape plus the
 * legacy fields for older clients.
 */
export const updateProfile = async (req, res) => {
    try {
        const body = req.body || {};

        const fullName = body.fullName ?? body.full_name;
        const idNumber = body.idNumber ?? body.student_number;
        const email = body.email;
        const avatar = body.avatar;

        const hasField =
            fullName !== undefined ||
            idNumber !== undefined ||
            email !== undefined ||
            avatar !== undefined;

        if (!hasField) {
            return res.status(400).json({
                message: "No profile information provided."
            });
        }

        const sets = [];
        const values = [];
        const push = (column, value) => {
            values.push(value);
            sets.push(`${column} = $${values.length}`);
        };

        if (fullName !== undefined) {
            const name = String(fullName).trim();
            if (name.length < 2) {
                return res.status(400).json({
                    message: "Full name must contain at least 2 characters.",
                    field: "fullName"
                });
            }
            push("full_name", name);
        }

        if (idNumber !== undefined) {
            const number = String(idNumber).trim();
            if (number === "") {
                return res.status(400).json({
                    message: "Student number cannot be empty.",
                    field: "idNumber"
                });
            }
            push("student_number", number);
        }

        if (email !== undefined) {
            const mail = String(email).trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
                return res.status(400).json({
                    message: "Please enter a valid email address.",
                    field: "email"
                });
            }
            push("email", mail);
        }

        if (avatar !== undefined) {
            push("avatar_url", avatar || null);
        }

        values.push(req.user.id);

        const result = await pool.query(
            `UPDATE users
             SET ${sets.join(", ")}, updated_at = NOW()
             WHERE id = $${values.length}
             RETURNING *`,
            values
        );

        if (!result.rows.length) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        const row = result.rows[0];

        return res.status(200).json({
            message: "Profile updated successfully.",
            user: {
                ...toApiUser(row),
                // legacy field names kept for older clients
                full_name: row.full_name,
                student_number: row.student_number,
                is_email_verified: row.is_email_verified
            }
        });

    } catch (error) {
        if (error.code === "23505") {
            const conflict = /email/i.test(error.constraint || "")
                ? "Email is already registered."
                : "Student number is already registered.";

            return res.status(409).json({
                message: conflict,
                field: /email/i.test(error.constraint || "") ? "email" : "idNumber"
            });
        }

        console.error("UPDATE PROFILE ERROR:", error);

        return res.status(500).json({
            message: "Unable to update profile."
        });
    }
};
