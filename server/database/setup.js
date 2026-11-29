/**
 * Applies database/schema.sql to the database in DATABASE_URL.
 *
 * Usage:
 *   node database/setup.js
 *
 * Idempotent: every statement is CREATE TABLE IF NOT EXISTS / CREATE INDEX
 * IF NOT EXISTS, so re-running it on an existing database is safe.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import pool from "../config/db.js";

const HERE = dirname(fileURLToPath(import.meta.url));

export async function applySchema() {
    const sql = await readFile(join(HERE, "schema.sql"), "utf8");
    await pool.query(sql);
}

const isMain = process.argv[1] &&
    fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
    if (!process.env.DATABASE_URL) {
        console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
        process.exit(1);
    }

    try {
        await applySchema();
        console.log("Schema applied ✅");
        process.exit(0);
    } catch (error) {
        console.error("Schema failed:", error.message);
        process.exit(1);
    }
}
