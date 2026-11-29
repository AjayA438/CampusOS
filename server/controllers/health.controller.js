/**
 * GET /api/health — liveness + database reachability.
 *
 *   200 { status: "ok",      db: "up",   version, uptime }
 *   503 { status: "degraded", db: "down", version, uptime }
 */
import pool from "../config/db.js";

const startedAt = Date.now();

export async function health(req, res) {
    let db = "up";

    try {
        await pool.query("SELECT 1");
    } catch {
        db = "down";
    }

    const version =
        process.env.npm_package_version ||
        process.env.API_VERSION ||
        "1.0.0";

    res.status(db === "up" ? 200 : 503).json({
        status: db === "up" ? "ok" : "degraded",
        db,
        version,
        uptime: Math.round((Date.now() - startedAt) / 1000),
    });
}
