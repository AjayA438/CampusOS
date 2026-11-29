/**
 * Shared auth service — the single source of truth for registration, login,
 * OTP verification, password reset, profile and password changes.
 *
 * Consumed by BOTH:
 *   • REST   controllers/auth.controller.js  → /api/auth/*
 *   • GraphQL resolvers.js                   → Mutation.register/login/...
 *
 * Error contract: every failure throws an AuthError carrying `.field`
 * (identifier | password | email | idNumber | current | next | otp ...) so
 * REST can answer { message, field } and the UI can show inline errors.
 */
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomInt } from "crypto";

import pool from "../config/db.js";
import transporter from "../config/mailer.js";

/** Auth error with an optional form-field hint and HTTP status. */
export class AuthError extends Error {
    constructor(message, field = null, status = 400) {
        super(message);
        this.name = "AuthError";
        this.field = field;
        this.status = status;
    }
}

/**
 * Email OTP is skipped (accounts are auto-verified) while SMTP is not
 * configured — the documented dev mode. Set EMAIL_USER + EMAIL_PASS to
 * require real verification, or force with AUTO_VERIFY_EMAIL=1|0.
 */
export function autoVerifyEnabled() {
    if (process.env.AUTO_VERIFY_EMAIL === "1") return true;
    if (process.env.AUTO_VERIFY_EMAIL === "0") return false;
    return !(process.env.EMAIL_USER && process.env.EMAIL_PASS);
}

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

function assertPassword(password) {
    if (typeof password !== "string" || password.length < 8) {
        throw new AuthError(
            "Password must contain at least 8 characters.",
            "password"
        );
    }
}

/** Public API shape used by REST (matches the CampusOs frontend user). */
export function toApiUser(row) {
    if (!row) return null;
    return {
        id: row.id,
        idNumber: row.student_number || null,
        name: row.full_name,
        email: row.email,
        role: row.role,
        avatar: row.avatar_url || null,
        isEmailVerified: !!row.is_email_verified,
    };
}

/** GraphQL `User` shape (kept field-for-field compatible). */
export function toGraphUser(row) {
    if (!row) return null;
    return {
        id: row.id,
        full_name: row.full_name,
        email: row.email,
        student_number: row.student_number,
        role: row.role,
        is_email_verified: !!row.is_email_verified,
    };
}

export async function findUserById(id) {
    const result = await pool.query("SELECT * FROM users WHERE id = $1", [id]);
    return result.rows[0] || null;
}

/** Issue a 7-day access token (+ 30-day refresh token). */
export function issueTokens(user) {
    const accessToken = jwt.sign(
        { email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { subject: user.id, expiresIn: "7d" }
    );

    const refreshToken = jwt.sign(
        { type: "refresh" },
        process.env.JWT_SECRET,
        { subject: user.id, expiresIn: "30d" }
    );

    return { accessToken, refreshToken };
}

/** Accept a refresh token and mint a fresh pair. */
export function refreshTokens(refreshToken) {
    let payload;

    try {
        payload = jwt.verify(refreshToken, process.env.JWT_SECRET);
    } catch {
        throw new AuthError("Invalid or expired refresh token.", "refreshToken", 401);
    }

    if (payload.type !== "refresh") {
        throw new AuthError("Invalid refresh token.", "refreshToken", 401);
    }

    return findUserById(payload.sub).then((user) => {
        if (!user) {
            throw new AuthError("Account no longer exists.", "refreshToken", 401);
        }
        return { ...issueTokens(user), user };
    });
}

/* ------------------------------------------------------------------ */
/* Registration                                                        */
/* ------------------------------------------------------------------ */

/**
 * Create an account. Returns { user, requiresVerification, message }.
 * In dev (SMTP unconfigured) the account is verified immediately and the
 * caller can log in straight away.
 */
export async function registerUser({
    fullName,
    email,
    password,
    studentNumber = null,
    role = "student",
}) {
    const name = String(fullName || "").trim();
    const mail = normalizeEmail(email);
    const number = String(studentNumber || "").trim() || null;

    if (name.length < 2) {
        throw new AuthError("Please enter a valid full name.", "fullName");
    }

    if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
        throw new AuthError("Please enter a valid email address.", "email");
    }

    assertPassword(password);

    if (!["student", "faculty"].includes(role)) {
        throw new AuthError(
            "Accounts may only be registered as student or faculty.",
            "role"
        );
    }

    const existingEmail = await pool.query(
        "SELECT 1 FROM users WHERE email = $1",
        [mail]
    );
    if (existingEmail.rows.length) {
        throw new AuthError("That email is already registered.", "email", 409);
    }

    if (number) {
        const existingNumber = await pool.query(
            "SELECT 1 FROM users WHERE student_number = $1",
            [number]
        );
        if (existingNumber.rows.length) {
            throw new AuthError(
                "That ID number is already registered.",
                "idNumber",
                409
            );
        }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verified = autoVerifyEnabled();

    const result = await pool.query(
        `INSERT INTO users
            (full_name, email, password_hash, student_number, role, is_email_verified)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [name, mail, passwordHash, number, role, verified]
    );

    const user = result.rows[0];

    if (verified) {
        return {
            user,
            requiresVerification: false,
            message: "Registration successful.",
        };
    }

    // SMTP configured: send a registration OTP and require verification.
    const otp = randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);

    await pool.query(
        `INSERT INTO email_otps (user_id, otp_hash, purpose, expires_at)
         VALUES ($1, $2, 'registration', NOW() + INTERVAL '5 minutes')`,
        [user.id, otpHash]
    );

    try {
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: mail,
            subject: "Campus OS Email Verification",
            text: `Your Campus OS verification code is ${otp}. It expires in 5 minutes.`,
        });
    } catch (error) {
        console.error("EMAIL ERROR:", error.message);
        // Roll the account back so the user can retry registering.
        await pool.query("DELETE FROM users WHERE id = $1", [user.id]).catch(() => {});
        throw new AuthError(
            "Unable to send verification email. Please try again later.",
            "email",
            502
        );
    }

    return {
        user,
        requiresVerification: true,
        message: "Registration successful. Please verify your email.",
    };
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

/**
 * Login with email OR student number (case-insensitive).
 * Returns { accessToken, refreshToken, user }.
 */
export async function loginUser({ identifier, password }) {
    const id = String(identifier || "").trim().toLowerCase();

    if (!id) {
        throw new AuthError("Enter your ID number or email.", "identifier", 401);
    }

    const result = await pool.query(
        `SELECT * FROM users
         WHERE LOWER(email) = $1
            OR LOWER(COALESCE(student_number, '')) = $1
         LIMIT 1`,
        [id]
    );

    if (!result.rows.length) {
        throw new AuthError(
            "No account found with that ID or email.",
            "identifier",
            401
        );
    }

    const user = result.rows[0];

    if (!user.password_hash) {
        throw new AuthError("Incorrect password. Try again.", "password", 401);
    }

    const valid = await bcrypt.compare(String(password || ""), user.password_hash);
    if (!valid) {
        throw new AuthError("Incorrect password. Try again.", "password", 401);
    }

    if (!user.is_email_verified) {
        throw new AuthError(
            "Please verify your email first.",
            "identifier",
            403
        );
    }

    return { ...issueTokens(user), user };
}

/* ------------------------------------------------------------------ */
/* Email verification OTP                                              */
/* ------------------------------------------------------------------ */

export async function verifyEmail({ email, otp }) {
    const mail = normalizeEmail(email);

    const userResult = await pool.query(
        "SELECT id FROM users WHERE email = $1 AND is_email_verified = FALSE",
        [mail]
    );

    if (!userResult.rows.length) {
        throw new AuthError("Account not found or already verified.", "email");
    }

    const userId = userResult.rows[0].id;

    const otpResult = await pool.query(
        `SELECT * FROM email_otps
         WHERE user_id = $1
           AND purpose = 'registration'
           AND verified_at IS NULL
           AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [userId]
    );

    let matched = null;

    for (const record of otpResult.rows) {
        if (record.attempts >= 5) continue;
        if (await bcrypt.compare(String(otp || ""), record.otp_hash)) {
            matched = record;
            break;
        }
    }

    if (!matched) {
        // Count the miss against the newest pending code only — the old
        // implementation bumped every pending row at once.
        const newest = otpResult.rows[0];
        if (newest) {
            await pool.query(
                "UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1",
                [newest.id]
            );
        }
        throw new AuthError("Invalid or expired verification code.", "otp");
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(
            "UPDATE users SET is_email_verified = TRUE, updated_at = NOW() WHERE id = $1",
            [userId]
        );
        await client.query(
            "UPDATE email_otps SET verified_at = NOW() WHERE id = $1",
            [matched.id]
        );
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }

    return "Email successfully verified.";
}

/* ------------------------------------------------------------------ */
/* Password reset                                                      */
/* ------------------------------------------------------------------ */

/** Always resolves for unknown emails (no account enumeration). */
export async function requestPasswordReset({ email }) {
    const mail = normalizeEmail(email);

    const result = await pool.query(
        "SELECT id, email, full_name FROM users WHERE LOWER(email) = $1",
        [mail]
    );

    if (!result.rows.length) return { sent: true };

    const user = result.rows[0];
    const otp = randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);

    await pool.query(
        `UPDATE email_otps
         SET verified_at = NOW()
         WHERE user_id = $1 AND purpose = 'password_reset' AND verified_at IS NULL`,
        [user.id]
    );

    await pool.query(
        `INSERT INTO email_otps (user_id, otp_hash, purpose, expires_at, attempts)
         VALUES ($1, $2, 'password_reset', NOW() + INTERVAL '5 minutes', 0)`,
        [user.id, otpHash]
    );

    if (autoVerifyEnabled()) {
        // Dev mode: no SMTP — hand the code back so flows stay testable.
        return { sent: true, devOtp: otp };
    }

    try {
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: "Campus OS Password Reset",
            html: `
                <h2>Password Reset</h2>
                <p>Hello ${user.full_name},</p>
                <p>Your password reset code is:</p>
                <h1>${otp}</h1>
                <p>This code expires in 5 minutes.</p>
                <p>If you did not request this, you can ignore this email.</p>
            `,
        });
    } catch (error) {
        console.error("EMAIL ERROR:", error.message);
        throw new AuthError(
            "Unable to send the reset email. Please try again later.",
            "email",
            502
        );
    }

    return { sent: true };
}

export async function verifyPasswordResetOtp({ email, otp }) {
    const result = await pool.query(
        `SELECT eo.id, eo.otp_hash, eo.attempts
         FROM email_otps eo
         JOIN users u ON u.id = eo.user_id
         WHERE LOWER(u.email) = $1
           AND eo.purpose = 'password_reset'
           AND eo.verified_at IS NULL
           AND eo.expires_at > NOW()
         ORDER BY eo.created_at DESC
         LIMIT 1`,
        [normalizeEmail(email)]
    );

    if (!result.rows.length) {
        throw new AuthError("Invalid or expired OTP.", "otp");
    }

    const record = result.rows[0];

    if (record.attempts >= 5) {
        throw new AuthError("Too many attempts. Request a new OTP.", "otp");
    }

    const valid = await bcrypt.compare(String(otp || ""), record.otp_hash);
    if (!valid) {
        await pool.query(
            "UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1",
            [record.id]
        );
        throw new AuthError("Invalid or expired OTP.", "otp");
    }

    await pool.query(
        "UPDATE email_otps SET verified_at = NOW() WHERE id = $1",
        [record.id]
    );

    return true;
}

export async function resetPassword({ email, otp, newPassword }) {
    assertPassword(newPassword);

    const result = await pool.query(
        `SELECT eo.id, eo.user_id, eo.otp_hash
         FROM email_otps eo
         JOIN users u ON u.id = eo.user_id
         WHERE LOWER(u.email) = $1
           AND eo.purpose = 'password_reset'
           AND eo.verified_at IS NOT NULL
           AND eo.expires_at > NOW()
         ORDER BY eo.created_at DESC
         LIMIT 1`,
        [normalizeEmail(email)]
    );

    if (!result.rows.length) {
        throw new AuthError(
            "Please verify your OTP first or request a new one.",
            "otp"
        );
    }

    const record = result.rows[0];

    if (!(await bcrypt.compare(String(otp || ""), record.otp_hash))) {
        throw new AuthError("Invalid OTP.", "otp");
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(
            "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
            [passwordHash, record.user_id]
        );
        await client.query(
            "DELETE FROM email_otps WHERE user_id = $1 AND purpose = 'password_reset'",
            [record.user_id]
        );
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }

    return true;
}

/* ------------------------------------------------------------------ */
/* Profile + password (authenticated)                                  */
/* ------------------------------------------------------------------ */

export async function updateProfile(userId, patch = {}) {
    const user = await findUserById(userId);
    if (!user) throw new AuthError("Account not found.", null, 404);

    const fields = {};
    const errors = [];

    if (patch.fullName !== undefined) {
        const name = String(patch.fullName).trim();
        if (name.length < 2) errors.push(["Please enter a valid full name.", "fullName"]);
        else fields.full_name = name;
    }

    if (patch.idNumber !== undefined) {
        const number = String(patch.idNumber).trim();
        if (number) {
            const clash = await pool.query(
                "SELECT 1 FROM users WHERE student_number = $1 AND id <> $2",
                [number, userId]
            );
            if (clash.rows.length) {
                errors.push(["That ID number is already in use.", "idNumber"]);
            } else {
                fields.student_number = number;
            }
        } else {
            fields.student_number = null;
        }
    }

    if (patch.email !== undefined) {
        const mail = normalizeEmail(patch.email);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
            errors.push(["Please enter a valid email address.", "email"]);
        } else {
            const clash = await pool.query(
                "SELECT 1 FROM users WHERE email = $1 AND id <> $2",
                [mail, userId]
            );
            if (clash.rows.length) {
                errors.push(["That email is already in use.", "email"]);
            } else {
                fields.email = mail;
            }
        }
    }

    if (patch.avatar !== undefined) {
        fields.avatar_url = patch.avatar || null;
    }

    if (errors.length) {
        const [message, field] = errors[0];
        throw new AuthError(message, field, 409);
    }

    if (!Object.keys(fields).length) return user;

    const sets = Object.keys(fields)
        .map((key, i) => `${key} = $${i + 2}`)
        .join(", ");

    const result = await pool.query(
        `UPDATE users SET ${sets}, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [userId, ...Object.values(fields)]
    );

    return result.rows[0];
}

export async function changePassword(userId, { current, next }) {
    const user = await findUserById(userId);
    if (!user) throw new AuthError("Account not found.", null, 404);

    if (!user.password_hash ||
        !(await bcrypt.compare(String(current || ""), user.password_hash))) {
        throw new AuthError("Current password is incorrect.", "current", 403);
    }

    assertPassword(next);

    const hash = await bcrypt.hash(String(next), 12);
    await pool.query(
        "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
        [hash, userId]
    );

    return true;
}
