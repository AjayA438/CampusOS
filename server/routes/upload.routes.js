import express from "express";
import upload from "../middleware/upload.middleware.js";
import supabase from "../config/supabase.js";
import pool from "../config/db.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post(
    "/avatar",
    authenticate,
    upload.single("avatar"),
    async (req, res) => {
        try {
            if (!supabase) {
                return res.status(503).json({
                    message: "File storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)."
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    message: "No image selected."
                });
            }

            const extension = req.file.mimetype.split("/")[1];
            const filePath = `${req.user.id}/avatar-${Date.now()}.${extension}`;

            const { error } = await supabase.storage
                .from("avatars")
                .upload(filePath, req.file.buffer, {
                    contentType: req.file.mimetype
                });

            if (error) throw error;

            const { data } = supabase.storage
                .from("avatars")
                .getPublicUrl(filePath);

            const result = await pool.query(
                `UPDATE users
                 SET avatar_url = $1, updated_at = NOW()
                 WHERE id = $2
                 RETURNING avatar_url`,
                [data.publicUrl, req.user.id]
            );

            res.json({
                message: "Avatar uploaded successfully.",
                avatar_url: result.rows[0].avatar_url
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                message: "Avatar upload failed."
            });
        }
    }
);

export default router;