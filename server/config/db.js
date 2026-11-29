import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

/**
 * SSL is required by hosted databases (Supabase) but rejected by a plain
 * local PostgreSQL. Auto-detect: local hosts → no SSL, everything else →
 * SSL without cert verification (Supabase uses certs signed by a CA that
 * node does not ship). Override explicitly with DATABASE_SSL=0|1.
 */
function resolveSsl() {
    if (process.env.DATABASE_SSL === "1") return { rejectUnauthorized: false };
    if (process.env.DATABASE_SSL === "0") return false;

    try {
        const host = new URL(process.env.DATABASE_URL).hostname;
        const local = host === "localhost" ||
            host === "127.0.0.1" ||
            host === "::1" ||
            host === "[::1]";
        return local ? false : { rejectUnauthorized: false };
    } catch {
        return false;
    }
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: resolveSsl(),
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
});

pool.on("error", (error) => {
    console.error("Unexpected database error:", error);
});

export default pool;
