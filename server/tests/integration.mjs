/**
 * Campus OS API — integration test suite.
 *
 * Boots the real Express app in-process against the real PostgreSQL
 * database (schema + demo seed applied first) and exercises every
 * public surface the CampusOs frontend depends on:
 *
 *   health · CORS allowlist · IP allowlist · auth (register / login /
 *   refresh / logout / password change / password reset) · profile ·
 *   classes (create / join / permissions) · tasks (visibility / toggle /
 *   delete) · announcements · notes · schedule · sync · GraphQL ·
 *   error handling · rate-limit headers · demo seed reset
 *
 * Run:  npm test        (requires DATABASE_URL pointing at a reachable
 *                        PostgreSQL — see .env.example)
 *
 * The suite mutates the database freely; the final section calls
 * POST /api/seed/reset to restore the pristine demo dataset, so the
 * server is left demo-ready even after a full run.
 */

/* ---------------------------------------------------------------------------
 * Environment — set BEFORE the app modules are imported (rate-limit values
 * are read at import time). Dynamic imports below guarantee the order.
 * ------------------------------------------------------------------------- */
process.env.AUTH_RATE_LIMIT ||= "1000";
process.env.API_RATE_LIMIT ||= "10000";
process.env.GRAPHQL_RATE_LIMIT ||= "1000";
process.env.DEMO_RESET_ENABLED = "1";
delete process.env.IP_ALLOWLIST;
delete process.env.CORS_ORIGINS;
delete process.env.ALLOW_ALL_ORIGINS;

import os from "node:os";
import { randomUUID } from "node:crypto";

const { applySchema } = await import("../database/setup.js");
const { seedDatabase } = await import("../database/seed.js");
const { app } = await import("../index.js");

/* ---------------------------------------------------------------------------
 * Tiny test harness
 * ------------------------------------------------------------------------- */
const results = [];

function assert(cond, message) {
    if (!cond) throw new Error(message || "assertion failed");
}

function eq(actual, expected, message) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) throw new Error(`${message} → expected ${e}, got ${a}`);
}

async function t(name, fn) {
    try {
        await fn();
        results.push({ name, ok: true });
        console.log(`    ✓ ${name}`);
    } catch (err) {
        results.push({ name, ok: false, err });
        console.log(`    ✗ ${name}`);
        console.log(`        ${err.message}`);
    }
}

const section = (title) => console.log(`\n■ ${title}`);
const skip = (why) => console.log(`      ⚠ skipped — ${why}`);

/* ---------------------------------------------------------------------------
 * HTTP helper
 * ------------------------------------------------------------------------- */
let BASE = "";
let PORT = 0;

async function api(method, path, opts = {}) {
    const { body, token, origin, headers = {}, base, raw } = opts;
    const h = { ...headers };

    if (origin) h.Origin = origin;
    if (token) h.Authorization = `Bearer ${token}`;

    let payload;
    if (raw !== undefined) {
        payload = raw;
        h["Content-Type"] = h["Content-Type"] || "application/json";
    } else if (body !== undefined) {
        payload = JSON.stringify(body);
        h["Content-Type"] = h["Content-Type"] || "application/json";
    }

    const res = await fetch((base || BASE) + path, {
        method,
        headers: h,
        body: payload,
        signal: AbortSignal.timeout(8000),
    });

    const text = await res.text();
    let json = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        /* non-JSON body */
    }

    return { status: res.status, headers: res.headers, text, json };
}

async function login(identifier, password) {
    const r = await api("POST", "/api/auth/login", {
        body: { identifier, password },
    });
    if (r.status !== 200) {
        throw new Error(`login "${identifier}" failed: ${r.status} ${r.text}`);
    }
    return r.json;
}

function lanIPv4() {
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) {
        for (const iface of ifs[name] || []) {
            const v4 = iface.family === "IPv4" || iface.family === 4;
            if (v4 && !iface.internal) return iface.address;
        }
    }
    return null;
}

/* ---------------------------------------------------------------------------
 * Unique identifiers for the throwaway account this suite registers
 * ------------------------------------------------------------------------- */
const STAMP = Date.now().toString(36).toUpperCase();
const NEW_EMAIL = `itest.${STAMP}@campusos.app`;
const NEW_ID = `IT-${STAMP}`;

/* ===========================================================================
 * Suite
 * ========================================================================= */
let server;

try {
    console.log("Campus OS API — integration suite");
    console.log("Applying schema + demo seed …");
    await applySchema();
    await seedDatabase({ reset: true });

    server = app.listen(0);
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });
    PORT = server.address().port;
    BASE = `http://127.0.0.1:${PORT}`;
    console.log(`App listening on ${BASE} (ephemeral port)\n`);

    // Demo accounts — fatal if the seed did not take.
    const student = await login("11-22-333", "student123"); // Juan Dela Cruz
    const fac = await login("FAC-001", "faculty123"); // Ms. Adriano
    const fac2 = await login("FAC-002", "faculty123"); // Mr. De Leon
    const juan = student.user.id;

    /* ---------------------------------------------------------------------- */
    section("Health");

    await t("GET /api/health → ok, db up", async () => {
        const r = await api("GET", "/api/health");
        eq(r.status, 200, "status");
        eq(r.json.status, "ok", "status field");
        eq(r.json.db, "up", "db field");
    });

    await t("GET / → API banner", async () => {
        const r = await api("GET", "/");
        eq(r.status, 200, "status");
        assert(r.json && r.json.status === "OK", "banner JSON");
    });

    /* ---------------------------------------------------------------------- */
    section("CORS allowlist");

    await t("allowed origin receives Access-Control-Allow-Origin", async () => {
        const r = await api("GET", "/api/health", {
            origin: "http://localhost:8090",
        });
        eq(r.status, 200, "status");
        eq(
            r.headers.get("access-control-allow-origin"),
            "http://localhost:8090",
            "ACAO"
        );
    });

    await t("disallowed origin receives no CORS headers", async () => {
        const r = await api("GET", "/api/health", { origin: "http://evil.com" });
        assert(
            !r.headers.get("access-control-allow-origin"),
            "ACAO must be absent for foreign origins"
        );
    });

    await t("requests without Origin pass (native clients)", async () => {
        const r = await api("GET", "/api/health");
        eq(r.status, 200, "status");
    });

    await t("preflight for allowed origin → 204 + reflected headers", async () => {
        const r = await api("OPTIONS", "/api/tasks", {
            origin: "http://localhost:8081",
            headers: {
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization, content-type",
            },
        });
        eq(r.status, 204, "preflight status");
        eq(
            r.headers.get("access-control-allow-origin"),
            "http://localhost:8081",
            "ACAO"
        );
        const allow = (r.headers.get("access-control-allow-headers") || "").toLowerCase();
        assert(allow.includes("authorization"), "allow-headers reflects authorization");
    });

    await t("preflight for disallowed origin → no ACAO", async () => {
        const r = await api("OPTIONS", "/api/tasks", {
            origin: "http://evil.com",
            headers: { "Access-Control-Request-Method": "GET" },
        });
        assert(
            !r.headers.get("access-control-allow-origin"),
            "ACAO must be absent for foreign origins"
        );
    });

    /* ---------------------------------------------------------------------- */
    section("IP allowlist (network guard)");

    const lan = lanIPv4();
    const lanBase = lan ? `http://${lan}:${PORT}` : null;

    await t("baseline: LAN client allowed while allowlist unset", async () => {
        if (!lan) return skip("no LAN IPv4 address on this machine");
        const r = await api("GET", "/api/health", { base: lanBase });
        eq(r.status, 200, "status via LAN IP");
    });

    await t("foreign IP blocked; loopback still allowed", async () => {
        if (!lan) return skip("no LAN IPv4 address on this machine");
        try {
            process.env.IP_ALLOWLIST = "203.0.113.9"; // TEST-NET-3, matches nothing
            const blocked = await api("GET", "/api/health", { base: lanBase });
            eq(blocked.status, 403, "LAN client status");
            assert(
                (blocked.json?.message || "").includes("not allowed"),
                "403 message"
            );
            const local = await api("GET", "/api/health");
            eq(local.status, 200, "loopback status");
        } finally {
            delete process.env.IP_ALLOWLIST;
        }
    });

    await t("exact IP in allowlist → allowed", async () => {
        if (!lan) return skip("no LAN IPv4 address on this machine");
        try {
            process.env.IP_ALLOWLIST = lan;
            const r = await api("GET", "/api/health", { base: lanBase });
            eq(r.status, 200, "status via LAN IP");
        } finally {
            delete process.env.IP_ALLOWLIST;
        }
    });

    await t("CIDR range in allowlist → allowed", async () => {
        if (!lan) return skip("no LAN IPv4 address on this machine");
        try {
            const cidr = `${lan.split(".").slice(0, 3).join(".")}.0/24`;
            process.env.IP_ALLOWLIST = cidr;
            const r = await api("GET", "/api/health", { base: lanBase });
            eq(r.status, 200, `status via LAN IP (${cidr})`);
        } finally {
            delete process.env.IP_ALLOWLIST;
        }
    });

    await t("allowlist removed → open again", async () => {
        if (!lan) return skip("no LAN IPv4 address on this machine");
        delete process.env.IP_ALLOWLIST;
        const r = await api("GET", "/api/health", { base: lanBase });
        eq(r.status, 200, "status via LAN IP");
    });

    /* ---------------------------------------------------------------------- */
    section("Auth — register / login / tokens / passwords");

    let fresh; // registered throwaway account

    await t("register (dev auto-verify) → 201 + tokens", async () => {
        const r = await api("POST", "/api/auth/register", {
            body: {
                fullName: "Integration Tester",
                email: NEW_EMAIL,
                password: "TestPass123!",
                idNumber: NEW_ID,
            },
        });
        eq(r.status, 201, "status");
        assert(r.json.accessToken, "accessToken issued");
        assert(r.json.refreshToken, "refreshToken issued");
        eq(r.json.requiresVerification, false, "requiresVerification (dev)");
        eq(r.json.user.email, NEW_EMAIL.toLowerCase(), "user.email (normalized)");
        eq(r.json.user.idNumber, NEW_ID, "user.idNumber");
        eq(r.json.user.role, "student", "user.role");
        eq(r.json.user.isEmailVerified, true, "auto-verified in dev");
        fresh = r.json;
    });

    await t("duplicate email → 409", async () => {
        const r = await api("POST", "/api/auth/register", {
            body: {
                fullName: "Duplicate Mail",
                email: NEW_EMAIL,
                password: "TestPass123!",
                idNumber: `X${NEW_ID}`,
            },
        });
        eq(r.status, 409, "status");
        eq(r.json.field, "email", "field");
    });

    await t("duplicate ID number → 409", async () => {
        const r = await api("POST", "/api/auth/register", {
            body: {
                fullName: "Duplicate Number",
                email: `dup.${NEW_EMAIL}`,
                password: "TestPass123!",
                idNumber: NEW_ID,
            },
        });
        eq(r.status, 409, "status");
        eq(r.json.field, "idNumber", "field");
    });

    await t("login accepts ID number and email", async () => {
        const byId = await login(NEW_ID, "TestPass123!");
        assert(byId.accessToken, "by ID number");
        const byMail = await login(NEW_EMAIL, "TestPass123!");
        assert(byMail.accessToken, "by email");
        eq(byId.user.id, fresh.user.id, "same account");
    });

    await t("wrong password / unknown account → 401", async () => {
        const bad = await api("POST", "/api/auth/login", {
            body: { identifier: NEW_ID, password: "nope-nope-nope" },
        });
        eq(bad.status, 401, "wrong password");
        const ghost = await api("POST", "/api/auth/login", {
            body: { identifier: "ghost-user-xyz", password: "whatever123" },
        });
        eq(ghost.status, 401, "unknown account");
    });

    await t("missing identifier → 401", async () => {
        const r = await api("POST", "/api/auth/login", {
            body: { password: "whatever123" },
        });
        eq(r.status, 401, "status");
    });

    await t("GET /me with token → profile; without → 401", async () => {
        const me = await api("GET", "/api/auth/me", {
            token: fresh.accessToken,
        });
        eq(me.status, 200, "with token");
        eq(me.json.id, fresh.user.id, "id");
        eq(me.json.email, NEW_EMAIL.toLowerCase(), "email (normalized)");
        assert("isEmailVerified" in me.json, "app-shaped user");

        const anon = await api("GET", "/api/auth/me");
        eq(anon.status, 401, "without token");
    });

    await t("refresh: valid → new token; garbage → 401", async () => {
        const ok = await api("POST", "/api/auth/refresh", {
            body: { refreshToken: fresh.refreshToken },
        });
        eq(ok.status, 200, "valid refresh");
        assert(ok.json.accessToken, "new accessToken");

        const bad = await api("POST", "/api/auth/refresh", {
            body: { refreshToken: "not-a-jwt" },
        });
        eq(bad.status, 401, "garbage refresh");
    });

    await t("logout → 204", async () => {
        const r = await api("POST", "/api/auth/logout");
        eq(r.status, 204, "status");
    });

    await t("verify-email for unknown account → 400", async () => {
        const r = await api("POST", "/api/auth/verify-email", {
            body: { email: `ghost.${NEW_EMAIL}`, otp: "123456" },
        });
        eq(r.status, 400, "status");
    });

    await t("change-password: wrong current → 403, then success", async () => {
        const wrong = await api("POST", "/api/auth/change-password", {
            token: fresh.accessToken,
            body: { current: "wrong-current-pw", next: "ChangedPass1!" },
        });
        eq(wrong.status, 403, "wrong current password");

        const ok = await api("POST", "/api/auth/change-password", {
            token: fresh.accessToken,
            body: { current: "TestPass123!", next: "ChangedPass1!" },
        });
        eq(ok.status, 200, "success");

        const oldPw = await api("POST", "/api/auth/login", {
            body: { identifier: NEW_ID, password: "TestPass123!" },
        });
        eq(oldPw.status, 401, "old password rejected");

        const newPw = await login(NEW_ID, "ChangedPass1!");
        assert(newPw.accessToken, "new password accepted");
    });

    await t("password reset flow (dev OTP)", async () => {
        const req = await api("POST", "/api/auth/request-password-reset", {
            body: { email: NEW_EMAIL },
        });
        eq(req.status, 200, "request");
        assert(req.json.devOtp, "dev OTP returned (no SMTP configured)");

        const wrongOtp = await api("POST", "/api/auth/verify-reset-otp", {
            body: { email: NEW_EMAIL, otp: "000000" },
        });
        eq(wrongOtp.status, 400, "wrong OTP rejected");

        const goodOtp = await api("POST", "/api/auth/verify-reset-otp", {
            body: { email: NEW_EMAIL, otp: req.json.devOtp },
        });
        eq(goodOtp.status, 200, "correct OTP accepted");

        const reset = await api("POST", "/api/auth/reset-password", {
            body: {
                email: NEW_EMAIL,
                otp: req.json.devOtp,
                newPassword: "ResetPass123!",
            },
        });
        eq(reset.status, 200, "reset");

        const stale = await api("POST", "/api/auth/login", {
            body: { identifier: NEW_ID, password: "ChangedPass1!" },
        });
        eq(stale.status, 401, "previous password rejected");

        const ok = await login(NEW_ID, "ResetPass123!");
        assert(ok.accessToken, "reset password accepted");
    });

    /* ---------------------------------------------------------------------- */
    section("Profile");

    await t("PATCH profile updates the name", async () => {
        const r = await api("PATCH", "/api/users/profile", {
            token: fresh.accessToken,
            body: { fullName: "Test User Renamed" },
        });
        eq(r.status, 200, "status");
        eq(r.json.user.name, "Test User Renamed", "updated name");
    });

    await t("taken student number → 409", async () => {
        const r = await api("PATCH", "/api/users/profile", {
            token: fresh.accessToken,
            body: { idNumber: "11-22-333" },
        });
        eq(r.status, 409, "status");
    });

    await t("taken email → 409", async () => {
        const r = await api("PATCH", "/api/users/profile", {
            token: fresh.accessToken,
            body: { email: "juan@campusos.app" },
        });
        eq(r.status, 409, "status");
    });

    await t("empty / too-short profile updates → 400", async () => {
        const none = await api("PATCH", "/api/users/profile", {
            token: fresh.accessToken,
            body: {},
        });
        eq(none.status, 400, "no fields");

        const short = await api("PATCH", "/api/users/profile", {
            token: fresh.accessToken,
            body: { fullName: "x" },
        });
        eq(short.status, 400, "too short");
    });

    /* ---------------------------------------------------------------------- */
    section("Classes — create / join / permissions");

    let NEW_CLASS;
    let OTHER_CLASS;

    await t("student sees the 3 seeded classes (full shape)", async () => {
        const r = await api("GET", "/api/classes", { token: student.accessToken });
        eq(r.status, 200, "status");
        eq(r.json.length, 3, "seeded class count");
        for (const c of r.json) {
            assert(c.courseName, "courseName");
            assert(
                /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(c.joinCode),
                `joinCode format (${c.joinCode})`
            );
            assert(c.professor && c.professor.name, "professor attached");
            assert(c.memberIds.includes(juan), "Juan is a member");
            assert(Array.isArray(c.days) && c.days.length >= 1, "days");
            assert(c.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7), "day range");
            assert(typeof c.room === "string", "room");
            assert(c.term, "term");
        }
    });

    await t("student cannot create a class → 403", async () => {
        const r = await api("POST", "/api/classes", {
            token: student.accessToken,
            body: { courseName: "Sneaky Class", days: [1] },
        });
        eq(r.status, 403, "status");
    });

    await t("faculty create validation → 400", async () => {
        const noName = await api("POST", "/api/classes", {
            token: fac.accessToken,
            body: { days: [1] },
        });
        eq(noName.status, 400, "missing name");

        const noDays = await api("POST", "/api/classes", {
            token: fac.accessToken,
            body: { courseName: "No Days" },
        });
        eq(noDays.status, 400, "missing days");
    });

    await t("faculty creates a class → 201 with join code", async () => {
        const r = await api("POST", "/api/classes", {
            token: fac.accessToken,
            body: {
                courseName: "Integration Test Class",
                room: "IT-101",
                term: "2026 - 1st Semester",
                days: [1, 3, 5],
            },
        });
        eq(r.status, 201, "status");
        assert(
            /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(r.json.joinCode),
            "joinCode format"
        );
        eq(r.json.days, [1, 3, 5], "days");
        eq(r.json.room, "IT-101", "room");
        eq(r.json.memberIds.length, 0, "creator is not auto-enrolled");
        eq(r.json.professorId, fac.user.id, "professor is the creator");
        eq(r.json.courseName, "Integration Test Class", "courseName");
        NEW_CLASS = r.json;
    });

    await t("outsider cannot see the class (403 + list isolation)", async () => {
        const one = await api("GET", `/api/classes/${NEW_CLASS.id}`, {
            token: fresh.accessToken,
        });
        eq(one.status, 403, "direct fetch");

        const list = await api("GET", "/api/classes", {
            token: fresh.accessToken,
        });
        eq(list.status, 200, "list");
        eq(list.json.length, 0, "outsider has no classes yet");
        assert(
            !list.json.some((c) => c.id === NEW_CLASS.id),
            "new class not listed"
        );
    });

    await t("join by code → 200; second join → 409", async () => {
        const r = await api("POST", "/api/classes/join", {
            token: fresh.accessToken,
            body: { code: NEW_CLASS.joinCode },
        });
        eq(r.status, 200, "join");
        assert(r.json.memberIds.includes(fresh.user.id), "joined memberIds");

        const again = await api("POST", "/api/classes/join", {
            token: fresh.accessToken,
            body: { code: NEW_CLASS.joinCode },
        });
        eq(again.status, 409, "already a member");
    });

    await t("join with bad / empty code → 404 / 400", async () => {
        const bad = await api("POST", "/api/classes/join", {
            token: student.accessToken,
            body: { code: "ZZZZZZ" },
        });
        eq(bad.status, 404, "unknown code");

        const empty = await api("POST", "/api/classes/join", {
            token: student.accessToken,
            body: { code: "" },
        });
        eq(empty.status, 400, "empty code");
    });

    await t("faculty cannot join as a student → 403", async () => {
        const r = await api("POST", "/api/classes/join", {
            token: fac2.accessToken,
            body: { code: NEW_CLASS.joinCode },
        });
        eq(r.status, 403, "status");
    });

    await t("student joins, then sees class + roster", async () => {
        const joined = await api("POST", "/api/classes/join", {
            token: student.accessToken,
            body: { code: NEW_CLASS.joinCode },
        });
        eq(joined.status, 200, "join");

        const one = await api("GET", `/api/classes/${NEW_CLASS.id}`, {
            token: student.accessToken,
        });
        eq(one.status, 200, "member fetch");
        eq(one.json.courseName, "Integration Test Class", "courseName");

        const members = await api("GET", `/api/classes/${NEW_CLASS.id}/members`, {
            token: student.accessToken,
        });
        eq(members.status, 200, "roster");
        eq(members.json.length, 2, "Juan + tester");
    });

    await t("invalid class id → 404", async () => {
        const notUuid = await api("GET", "/api/classes/not-a-uuid", {
            token: student.accessToken,
        });
        eq(notUuid.status, 404, "non-UUID");

        const missing = await api(
            "GET",
            "/api/classes/00000000-0000-4000-8000-000000000099",
            { token: student.accessToken }
        );
        eq(missing.status, 404, "unknown UUID");
    });

    await t("faculty edits class; others forbidden", async () => {
        const ok = await api("PATCH", `/api/classes/${NEW_CLASS.id}`, {
            token: fac.accessToken,
            body: { courseName: "Renamed IT Class", room: "IT-202", days: [2, 4] },
        });
        eq(ok.status, 200, "author faculty");
        eq(ok.json.courseName, "Renamed IT Class", "courseName");
        eq(ok.json.room, "IT-202", "room");
        eq(ok.json.days, [2, 4], "days");

        const otherFac = await api("PATCH", `/api/classes/${NEW_CLASS.id}`, {
            token: fac2.accessToken,
            body: { courseName: "Hijacked" },
        });
        eq(otherFac.status, 403, "other faculty");

        const stu = await api("PATCH", `/api/classes/${NEW_CLASS.id}`, {
            token: student.accessToken,
            body: { courseName: "Hijacked" },
        });
        eq(stu.status, 403, "student");

        const noDays = await api("PATCH", `/api/classes/${NEW_CLASS.id}`, {
            token: fac.accessToken,
            body: { days: [] },
        });
        eq(noDays.status, 400, "empty days");
    });

    /* ---------------------------------------------------------------------- */
    section("Tasks — visibility / toggle / delete");

    await t("student sees the 9 seeded tasks (app shape)", async () => {
        const r = await api("GET", "/api/tasks", { token: student.accessToken });
        eq(r.status, 200, "status");
        eq(r.json.length, 9, "seeded task count");
        for (const task of r.json) {
            assert(task.id && task.title, "id + title");
            assert("classId" in task, "classId key");
            assert("dueDate" in task, "dueDate key");
            assert(Array.isArray(task.completions), "completions array");
        }
    });

    await t("outsider sees none of them (feed isolation)", async () => {
        const r = await api("GET", "/api/tasks", { token: fresh.accessToken });
        eq(r.status, 200, "status");
        eq(r.json.length, 0, "no tasks visible yet");
    });

    await t("personal task create → 201", async () => {
        const r = await api("POST", "/api/tasks", {
            token: fresh.accessToken,
            body: { classId: null, title: "Personal integration task", dueDate: "2026-12-01" },
        });
        eq(r.status, 201, "status");
        eq(r.json.classId, null, "personal (no class)");
        eq(r.json.completions, [], "no completions");
        eq(r.json.createdBy, fresh.user.id, "createdBy");
    });

    await t("task validation → 400", async () => {
        const noTitle = await api("POST", "/api/tasks", {
            token: fresh.accessToken,
            body: { classId: null, title: "" },
        });
        eq(noTitle.status, 400, "missing title");

        const badDate = await api("POST", "/api/tasks", {
            token: fresh.accessToken,
            body: { classId: null, title: "Bad date", dueDate: "not-a-date" },
        });
        eq(badDate.status, 400, "bad dueDate");
    });

    await t("member student cannot post a class task → 403", async () => {
        const r = await api("POST", "/api/tasks", {
            token: student.accessToken,
            body: { classId: NEW_CLASS.id, title: "Student trying to assign" },
        });
        eq(r.status, 403, "status");
    });

    let CLASS_TASK;

    await t("faculty posts a class task → 201", async () => {
        const r = await api("POST", "/api/tasks", {
            token: fac.accessToken,
            body: { classId: NEW_CLASS.id, title: "Chapter 4 worksheet", dueDate: "2026-11-30" },
        });
        eq(r.status, 201, "status");
        eq(r.json.classId, NEW_CLASS.id, "classId");
        CLASS_TASK = r.json;
    });

    await t("member sees personal + class tasks (2)", async () => {
        const r = await api("GET", "/api/tasks", { token: fresh.accessToken });
        eq(r.json.length, 2, "visible count");
        assert(
            r.json.some((x) => x.id === CLASS_TASK.id),
            "class task visible to member"
        );
    });

    let OTHER_TASK;

    await t("other faculty's class task stays invisible", async () => {
        const cls = await api("POST", "/api/classes", {
            token: fac2.accessToken,
            body: { courseName: "Other Class", days: [5] },
        });
        eq(cls.status, 201, "other class created");
        OTHER_CLASS = cls.json;

        const task = await api("POST", "/api/tasks", {
            token: fac2.accessToken,
            body: { classId: OTHER_CLASS.id, title: "Secret other-class task" },
        });
        eq(task.status, 201, "other task created");
        OTHER_TASK = task.json;

        const tester = await api("GET", "/api/tasks", { token: fresh.accessToken });
        assert(
            !tester.json.some((x) => x.id === OTHER_TASK.id),
            "tester cannot see it"
        );

        const stu = await api("GET", "/api/tasks", { token: student.accessToken });
        eq(stu.json.length, 10, "Juan: 9 seeded + 1 new class task");
        assert(
            !stu.json.some((x) => x.classId === OTHER_CLASS.id),
            "Juan cannot see it"
        );
    });

    await t("completion toggle round-trip (personal)", async () => {
        const mine = (
            await api("GET", "/api/tasks", { token: fresh.accessToken })
        ).json.find((x) => x.classId === null);

        const on = await api("POST", `/api/tasks/${mine.id}/toggle`, {
            token: fresh.accessToken,
        });
        eq(on.status, 200, "toggle on");
        eq(on.json.completed, true, "completed");
        eq(on.json.completions, [fresh.user.id], "completions");

        const off = await api("POST", `/api/tasks/${mine.id}/toggle`, {
            token: fresh.accessToken,
        });
        eq(off.json.completed, false, "toggle off");
        eq(off.json.completions, [], "completions cleared");
    });

    await t("class task completions are per-student", async () => {
        const byTester = await api("POST", `/api/tasks/${CLASS_TASK.id}/toggle`, {
            token: fresh.accessToken,
        });
        eq(byTester.json.completed, true, "tester completed");

        const byJuan = await api("POST", `/api/tasks/${CLASS_TASK.id}/toggle`, {
            token: student.accessToken,
        });
        eq(byJuan.json.completed, true, "Juan completed");
        eq(byJuan.json.completions.length, 2, "both completions");
        assert(byJuan.json.completions.includes(fresh.user.id), "tester recorded");
        assert(byJuan.json.completions.includes(juan), "Juan recorded");
    });

    await t("non-member toggle → 404", async () => {
        const r = await api("POST", `/api/tasks/${CLASS_TASK.id}/toggle`, {
            token: fac2.accessToken,
        });
        eq(r.status, 404, "status");
    });

    await t("class task delete: only author faculty", async () => {
        const stu = await api("DELETE", `/api/tasks/${CLASS_TASK.id}`, {
            token: student.accessToken,
        });
        eq(stu.status, 403, "member student");

        const otherFac = await api("DELETE", `/api/tasks/${CLASS_TASK.id}`, {
            token: fac2.accessToken,
        });
        eq(otherFac.status, 403, "other faculty");

        const tester = await api("DELETE", `/api/tasks/${CLASS_TASK.id}`, {
            token: fresh.accessToken,
        });
        eq(tester.status, 403, "member non-author");

        const author = await api("DELETE", `/api/tasks/${CLASS_TASK.id}`, {
            token: fac.accessToken,
        });
        eq(author.status, 204, "author faculty");
    });

    await t("personal task delete: owner only", async () => {
        const list = await api("GET", "/api/tasks", { token: student.accessToken });
        const juanPersonal = list.json.find(
            (x) => x.classId === null && x.createdBy === juan
        );
        assert(juanPersonal, "Juan has a seeded personal task");

        const foreign = await api("DELETE", `/api/tasks/${juanPersonal.id}`, {
            token: fresh.accessToken,
        });
        eq(foreign.status, 403, "another user's personal task");

        const mine = (
            await api("GET", "/api/tasks", { token: fresh.accessToken })
        ).json.find((x) => x.classId === null);

        const own = await api("DELETE", `/api/tasks/${mine.id}`, {
            token: fresh.accessToken,
        });
        eq(own.status, 204, "owner deletes");

        const twice = await api("DELETE", `/api/tasks/${mine.id}`, {
            token: fresh.accessToken,
        });
        eq(twice.status, 404, "already gone");

        const notUuid = await api("DELETE", "/api/tasks/not-a-uuid", {
            token: fresh.accessToken,
        });
        eq(notUuid.status, 404, "non-UUID id");
    });

    await t("post-cleanup counts: Juan 9, tester 0", async () => {
        const stu = await api("GET", "/api/tasks", { token: student.accessToken });
        eq(stu.json.length, 9, "Juan");
        const tester = await api("GET", "/api/tasks", { token: fresh.accessToken });
        eq(tester.json.length, 0, "tester (own task deleted above)");
    });

    /* ---------------------------------------------------------------------- */
    section("Announcements — permissions / isolation");

    await t("student sees the 3 seeded announcements", async () => {
        const r = await api("GET", "/api/announcements", {
            token: student.accessToken,
        });
        eq(r.status, 200, "status");
        eq(r.json.length, 3, "count");
        for (const a of r.json) {
            assert(a.text, "text");
            assert(a.classId, "classId");
            assert(a.author && a.author.name, "author name");
        }
    });

    let ANNOUNCEMENT;

    await t("faculty posts an announcement → 201 with author", async () => {
        const r = await api("POST", "/api/announcements", {
            token: fac.accessToken,
            body: { classId: NEW_CLASS.id, text: "Bring your laptops tomorrow." },
        });
        eq(r.status, 201, "status");
        eq(r.json.classId, NEW_CLASS.id, "classId");
        eq(r.json.author.id, fac.user.id, "author id");
        assert(r.json.author.name, "author name");
        ANNOUNCEMENT = r.json;
    });

    await t("student post → 403; validation → 400 / 404", async () => {
        const stu = await api("POST", "/api/announcements", {
            token: student.accessToken,
            body: { classId: NEW_CLASS.id, text: "Me too!" },
        });
        eq(stu.status, 403, "member student");

        const empty = await api("POST", "/api/announcements", {
            token: fac.accessToken,
            body: { classId: NEW_CLASS.id, text: "   " },
        });
        eq(empty.status, 400, "empty text");

        const badClass = await api("POST", "/api/announcements", {
            token: fac.accessToken,
            body: { classId: "not-a-uuid", text: "Hello" },
        });
        eq(badClass.status, 404, "bad class id");
    });

    await t("feeds: Juan 4, tester 1", async () => {
        const stu = await api("GET", "/api/announcements", {
            token: student.accessToken,
        });
        eq(stu.json.length, 4, "Juan (3 seeded + new class)");

        const tester = await api("GET", "/api/announcements", {
            token: fresh.accessToken,
        });
        eq(tester.json.length, 1, "tester (new class only)");
        assert(
            tester.json.every((a) => a.classId === NEW_CLASS.id),
            "only their class"
        );
    });

    await t("other class's announcement stays invisible", async () => {
        const post = await api("POST", "/api/announcements", {
            token: fac2.accessToken,
            body: { classId: OTHER_CLASS.id, text: "Other class only." },
        });
        eq(post.status, 201, "posted");

        const tester = await api("GET", "/api/announcements", {
            token: fresh.accessToken,
        });
        eq(tester.json.length, 1, "tester count unchanged");

        const stu = await api("GET", "/api/announcements", {
            token: student.accessToken,
        });
        eq(stu.json.length, 4, "Juan count unchanged");
        assert(
            !stu.json.some((a) => a.classId === OTHER_CLASS.id),
            "Juan cannot see it"
        );
    });

    await t("delete: only author faculty", async () => {
        const stu = await api("DELETE", `/api/announcements/${ANNOUNCEMENT.id}`, {
            token: student.accessToken,
        });
        eq(stu.status, 403, "member student");

        const tester = await api("DELETE", `/api/announcements/${ANNOUNCEMENT.id}`, {
            token: fresh.accessToken,
        });
        eq(tester.status, 403, "member non-author");

        const author = await api("DELETE", `/api/announcements/${ANNOUNCEMENT.id}`, {
            token: fac.accessToken,
        });
        eq(author.status, 204, "author faculty");

        const stu2 = await api("GET", "/api/announcements", {
            token: student.accessToken,
        });
        eq(stu2.json.length, 3, "back to 3 for Juan");
    });

    /* ---------------------------------------------------------------------- */
    section("Notes — owner-scoped");

    await t("Juan sees his seeded starter note", async () => {
        const r = await api("GET", "/api/notes", { token: student.accessToken });
        eq(r.status, 200, "status");
        eq(r.json.length, 1, "count");
        eq(r.json[0].ownerId, juan, "owner is Juan");
        assert(r.json[0].text, "text");
    });

    let MY_NOTE;

    await t("tester creates a note → 201, own list only", async () => {
        const empty = await api("GET", "/api/notes", { token: fresh.accessToken });
        eq(empty.json.length, 0, "starts empty");

        const r = await api("POST", "/api/notes", {
            token: fresh.accessToken,
            body: { text: "Integration note." },
        });
        eq(r.status, 201, "status");
        eq(r.json.ownerId, fresh.user.id, "ownerId");
        MY_NOTE = r.json;

        const juanList = await api("GET", "/api/notes", {
            token: student.accessToken,
        });
        eq(juanList.json.length, 1, "Juan unaffected");
    });

    await t("empty note → 400", async () => {
        const r = await api("POST", "/api/notes", {
            token: fresh.accessToken,
            body: { text: "  " },
        });
        eq(r.status, 400, "status");
    });

    await t("other users cannot edit or delete it → 404", async () => {
        const patch = await api("PATCH", `/api/notes/${MY_NOTE.id}`, {
            token: student.accessToken,
            body: { text: "Hijacked note." },
        });
        eq(patch.status, 404, "PATCH");

        const del = await api("DELETE", `/api/notes/${MY_NOTE.id}`, {
            token: student.accessToken,
        });
        eq(del.status, 404, "DELETE");
    });

    await t("owner updates then deletes", async () => {
        const patch = await api("PATCH", `/api/notes/${MY_NOTE.id}`, {
            token: fresh.accessToken,
            body: { text: "Updated integration note." },
        });
        eq(patch.status, 200, "update");
        eq(patch.json.text, "Updated integration note.", "new text");

        const del = await api("DELETE", `/api/notes/${MY_NOTE.id}`, {
            token: fresh.accessToken,
        });
        eq(del.status, 204, "delete");

        const twice = await api("DELETE", `/api/notes/${MY_NOTE.id}`, {
            token: fresh.accessToken,
        });
        eq(twice.status, 404, "already gone");
    });

    /* ---------------------------------------------------------------------- */
    section("Schedule aggregate");

    await t("GET /api/schedule mirrors /classes + /tasks", async () => {
        const sched = await api("GET", "/api/schedule", {
            token: student.accessToken,
        });
        eq(sched.status, 200, "status");

        const classes = await api("GET", "/api/classes", {
            token: student.accessToken,
        });
        const tasks = await api("GET", "/api/tasks", {
            token: student.accessToken,
        });

        eq(sched.json.classes.length, classes.json.length, "classes match");
        eq(sched.json.tasks.length, tasks.json.length, "tasks match");
        assert(
            sched.json.tasks.every((x) => Array.isArray(x.completions)),
            "completions arrays"
        );
        assert(
            sched.json.classes.every((c) => "joinCode" in c && "professor" in c),
            "class payloads complete"
        );
    });

    /* ---------------------------------------------------------------------- */
    section("Sync — offline operations");

    await t("POST /api/sync applies an offline task insert", async () => {
        const r = await api("POST", "/api/sync", {
            token: student.accessToken,
            body: {
                deviceId: "integration-device",
                operations: [
                    {
                        id: randomUUID(),
                        operation: "INSERT",
                        table: "tasks",
                        recordId: randomUUID(),
                        payload: { title: "Offline synced task", priority: "low" },
                    },
                ],
            },
        });
        eq(r.status, 200, "status");
        eq(r.json.success, true, "success");
        eq(r.json.total, 1, "total");
        eq(r.json.results[0].status, "synced", "operation status");
    });

    await t("synced task appears in the task feed (Juan 10)", async () => {
        const r = await api("GET", "/api/tasks", { token: student.accessToken });
        eq(r.json.length, 10, "count");
        assert(
            r.json.some((x) => x.title === "Offline synced task"),
            "synced task listed"
        );
    });

    await t("sync status + device registration", async () => {
        const status = await api("GET", "/api/sync/status", {
            token: student.accessToken,
        });
        eq(status.status, 200, "status endpoint");
        assert(status.json.operations, "operation counts");
        assert(
            status.json.devices.some((d) => d.device_id === "integration-device"),
            "device recorded"
        );

        const device = await api("POST", "/api/sync/devices", {
            token: student.accessToken,
            body: { deviceId: "second-device", deviceName: "CI Box", platform: "linux" },
        });
        eq(device.status, 200, "register device");
        assert(device.json.device, "device returned");
    });

    await t("sync validation errors → 400", async () => {
        const noDevice = await api("POST", "/api/sync", {
            token: student.accessToken,
            body: { operations: [] },
        });
        eq(noDevice.status, 400, "missing deviceId");

        const noOps = await api("POST", "/api/sync", {
            token: student.accessToken,
            body: { deviceId: "d1", operations: [] },
        });
        eq(noOps.status, 400, "empty operations");

        const badTable = await api("POST", "/api/sync", {
            token: student.accessToken,
            body: {
                deviceId: "d1",
                operations: [
                    {
                        id: randomUUID(),
                        operation: "INSERT",
                        table: "users",
                        recordId: randomUUID(),
                        payload: {},
                    },
                ],
            },
        });
        eq(badTable.status, 400, "disallowed table");

        const extraField = await api("POST", "/api/sync", {
            token: student.accessToken,
            body: { deviceId: "d1", operations: [], sneaky: true },
        });
        eq(extraField.status, 400, "unexpected body field");
    });

    /* ---------------------------------------------------------------------- */
    section("GraphQL");

    await t("login mutation issues a token", async () => {
        const r = await api("POST", "/graphql", {
            body: {
                query:
                    'mutation { login(email:"11-22-333", password:"student123") { token user { full_name role } } }',
            },
        });
        eq(r.status, 200, "status");
        assert(r.json.data.login.token, "token");
        eq(r.json.data.login.user.full_name, "Juan Dela Cruz", "full_name");
        eq(r.json.data.login.user.role, "student", "role");
    });

    await t("me query with token returns the profile", async () => {
        const r = await api("POST", "/graphql", {
            token: student.accessToken,
            body: {
                query: "{ me { student_number full_name role } }",
            },
        });
        eq(r.status, 200, "status");
        eq(r.json.data.me.student_number, "11-22-333", "student_number");
        eq(r.json.data.me.full_name, "Juan Dela Cruz", "full_name");
    });

    await t("me query without token → error", async () => {
        const r = await api("POST", "/graphql", {
            body: { query: "{ me { full_name } }" },
        });
        assert(
            (r.json.errors && r.json.errors.length > 0) || !r.json.data?.me,
            "unauthorized error returned"
        );
    });

    /* ---------------------------------------------------------------------- */
    section("Errors & protocol");

    await t("unknown /api route → JSON 404", async () => {
        const r = await api("GET", "/api/does-not-exist");
        eq(r.status, 404, "status");
        eq(r.json.message, "Not found: GET /api/does-not-exist", "JSON message");
    });

    await t("unknown root route → JSON 404", async () => {
        const r = await api("GET", "/nope");
        eq(r.status, 404, "status");
        assert(typeof r.json.message === "string", "JSON body");
    });

    await t("malformed JSON body → 400", async () => {
        const r = await api("POST", "/api/auth/login", {
            raw: "{this is not json",
        });
        eq(r.status, 400, "status");
        eq(r.json.message, "Invalid JSON body.", "message");
    });

    await t("protected route without token → 401", async () => {
        const r = await api("GET", "/api/classes");
        eq(r.status, 401, "status");
    });

    await t("rate-limit headers present on API responses", async () => {
        const r = await api("GET", "/api/health");
        let found = false;
        r.headers.forEach((_, name) => {
            if (name.toLowerCase().startsWith("ratelimit")) found = true;
        });
        assert(found, "expected RateLimit-* response headers");
    });

    /* ---------------------------------------------------------------------- */
    section("Demo seed reset (final cleanup)");

    await t("POST /api/seed/reset restores the demo dataset", async () => {
        const r = await api("POST", "/api/seed/reset", {
            token: student.accessToken,
        });
        eq(r.status, 200, "status");
        eq(r.json.seed.users.length, 8, "users");
        eq(r.json.seed.classes.length, 3, "classes");
        eq(r.json.seed.tasks.length, 9, "tasks");
        eq(r.json.seed.announcements.length, 3, "announcements");
        eq(r.json.seed.notes.length, 1, "notes");
        assert(r.json.seed.enrollments.length >= 3, "enrollments");
    });

    await t("demo accounts work again; throwaway account gone", async () => {
        const stu = await login("11-22-333", "student123");
        eq(stu.user.name, "Juan Dela Cruz", "student login");

        const facLogin = await login("FAC-001", "faculty123");
        assert(facLogin.accessToken, "faculty login");

        const wiped = await api("POST", "/api/auth/login", {
            body: { identifier: NEW_EMAIL, password: "ResetPass123!" },
        });
        eq(wiped.status, 401, "registered test account was wiped");
    });

    await t("feed counts pristine again (3 / 9 / 3 / 1)", async () => {
        const stu = await login("11-22-333", "student123");
        const token = stu.accessToken;

        const classes = await api("GET", "/api/classes", { token });
        eq(classes.json.length, 3, "classes");

        const tasks = await api("GET", "/api/tasks", { token });
        eq(tasks.json.length, 9, "tasks");

        const anns = await api("GET", "/api/announcements", { token });
        eq(anns.json.length, 3, "announcements");

        const notes = await api("GET", "/api/notes", { token });
        eq(notes.json.length, 1, "notes");
    });
} catch (err) {
    console.error("\nFATAL — suite could not run:", err);
    process.exit(1);
}

/* ===========================================================================
 * Summary
 * ========================================================================= */
const failed = results.filter((r) => !r.ok);
const passed = results.length - failed.length;

console.log(`\n${"─".repeat(64)}`);
console.log(`  ${passed} passed / ${failed.length} failed   (${results.length} tests)`);
if (failed.length) {
    console.log("\n  Failures:");
    for (const f of failed) console.log(`   ✗ ${f.name}`);
}
console.log("─".repeat(64));

try {
    server?.close();
} catch {
    /* ignore */
}

process.exit(failed.length ? 1 : 0);
