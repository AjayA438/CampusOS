import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase storage is optional — the server must boot without it.
 * When SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are missing the client is
 * null and upload routes answer 503 "storage not configured".
 */
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = url && key ? createClient(url, key) : null;

export default supabase;
