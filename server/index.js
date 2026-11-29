
/**
 * ============================================================================
 *  CAMPUSOS — FILE 8 OF 12: THE SERVER'S ASSEMBLY LINE
 * ============================================================================
 *
 *  PLAIN ENGLISH: This is the Express web server. The most important idea
 *  here is the MIDDLEWARE PIPELINE — every request is an object that walks
 *  through a line of workers, each doing one job, before reaching its
 *  destination (a route → controller → database).
 *
 *  ONE REQUEST'S JOURNEY (e.g. POST /api/auth/login):
 *
 *   ┌─ networkGuard ──── "Is your IP allowed?"        ── no → 403 STOP
 *   ├─ cors ──────────── "Is your browser origin OK?" ── no → browser blocks
 *   ├─ helmet ────────── adds security headers
 *   ├─ express.json ──── turns the request body into a JS object
 *   ├─ passport.init ── prepares JWT verification
 *   ├─ rate limiter ──── "Too many requests lately?"   ── yes → 429 STOP
 *   ├─ authLimiter ───── stricter limit for /auth/*
 *   ├─ (authenticate) ── "Show me a valid token"       ── no → 401 STOP
 *   ├─ ROUTE ─────────── routes/auth.routes.js picks the controller
 *   └─ controller ────── business logic → service → DB → JSON response
 *
 *  `app.use(fn)` = "put this worker on the line". Order is SEMANTIC:
 *  the IP guard runs BEFORE CORS (cheapest check first — don't waste work
 *  parsing origins for IPs you're going to reject anyway).
 *
 *  ANATOMY OF A RESPONSE: every handler ends with res.status(200).json(...).
 *  Express sees the response, the pipeline STOPS, and the client (our
 *  React Native app) parses the JSON.
 *
 *  This file also mounts TWO APIs:
 *    • REST   → /api/*   (what CampusOs uses; routes → controllers)
 *    • GraphQL→ /graphql (Apollo Server; queries in GraphQL/)
 *  Both share the same middleware line and the same database.
 *
 *  ⚠ THIS IMPORT MUST STAY FIRST: dotenv reads .env into process.env, and
 *  every other module below (passport, db config, …) reads process.env at
 *  import time. Move it down and those modules would see empty config.
 */
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import { fileURLToPath } from "node:url";

import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@as-integrations/express4";
import { rateLimit } from "express-rate-limit";

import passport from "./config/passport.js";
import { optionalAuthenticate } from "./middleware/auth.middleware.js";
import { networkGuard } from "./middleware/network.middleware.js";
import { notFoundHandler, errorHandler } from "./middleware/error.middleware.js";

import typeDefs from "./GraphQL/typeDefs.js";
import resolvers from "./GraphQL/resolvers.js";

import { health } from "./controllers/health.controller.js";
import authRoutes from "./routes/auth.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import taskRoutes from "./routes/task.routes.js";
import userRoutes from "./routes/user.routes.js";
import sectionRoutes from "./routes/section.routes.js";
import subjectRoutes from "./routes/subject.routes.js";
import syncRoutes from "./routes/sync.routes.js";
import classRoutes from "./routes/class.routes.js";
import noteRoutes from "./routes/note.routes.js";
import announcementRoutes from "./routes/announcement.routes.js";
import scheduleRoutes from "./routes/schedule.routes.js";
import seedRoutes from "./routes/seed.routes.js";

const app = express();

/* ------------------------------------------------------------------ */
/* CORS — browser origin allowlist                                     */
/*                                                                     */
/* `origin: true` used to reflect ANY origin with credentials, which   */
/* let every website on the internet call this API as the logged-in    */
/* user. Now only origins listed in CORS_ORIGINS are allowed;          */
/* requests without an Origin header (native apps, curl) pass through —*/
/* CORS is a browser mechanism, so non-browser clients are handled by  */
/* the IP allowlist below. Set ALLOW_ALL_ORIGINS=1 to restore the      */
/* old wide-open behaviour for local debugging.                        */
/* ------------------------------------------------------------------ */
const DEFAULT_ORIGINS = [
    "http://localhost:8081",   // expo web dev
    "http://127.0.0.1:8081",
    "http://localhost:8090",   // exported web build (E2E)
    "http://127.0.0.1:8090",
    "exp://localhost:8081",    // Expo Go
    "exp://127.0.0.1:8081",
];

const allowAllOrigins = process.env.ALLOW_ALL_ORIGINS === "1";

const corsAllowlist = (process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",")
    : DEFAULT_ORIGINS
)
    .map((entry) => entry.trim())
    .filter(Boolean);

function corsOrigin(origin, callback) {
    // No Origin header → native app / curl / server-to-server: not a browser.
    if (!origin) return callback(null, true);
    if (allowAllOrigins) return callback(null, true);

    const allowed = corsAllowlist.some((entry) =>
        entry.endsWith("*")
            ? origin.startsWith(entry.slice(0, -1))
            : entry === origin
    );

    // `false` → no CORS headers are sent → the browser blocks the call.
    callback(null, allowed);
}

/* ==================================================================== */
/* THE ASSEMBLY LINE — workers in install order (order = semantics!)    */
/* ==================================================================== */

// 1) CHEAPEST CHECK FIRST: IP allowlist (file 9). Rejects disallowed
//    source IPs before we spend any CPU on CORS/JSON parsing.
//    (IP_ALLOWLIST unset → passes everything; CORS still applies.)
app.use(networkGuard);

// 2) CORS (file 8a): decides which BROWSER ORIGINS may call us.
//    Only the allowlisted origins get the CORS response headers; without
//    them the browser itself refuses to hand the response to the page.
//    Non-browser clients (curl, the Expo app) have no Origin header →
//    they fall through here and are stopped by the IP guard above.
app.use(cors({ origin: corsOrigin, credentials: true }));

// 3) HELMET: sets ~15 security headers (X-Content-Type-Options, etc.)
//    — cheap hardening against common web attacks.
app.use(helmet({
    contentSecurityPolicy: false // disabled: our web build loads inline scripts
}));

// 4) BODY PARSER: converts the raw request bytes into req.body (a JS
//    object). Without it req.body would be undefined.
app.use(express.json());

// 5) PASSPORT: initializes the JWT strategy on every request.
//    (Verification itself happens later, per-route, in authenticate.)
app.use(passport.initialize());

app.get("/", (req, res) => {
    res.json({
        message: "Campus OS API is running.",
        status: "OK"
    });
});

/* Rate limiting (windowMs: 15 minutes)
 *   /api/*          API_RATE_LIMIT      (default 1000)
 *   /api/auth/*     AUTH_RATE_LIMIT     (default 100, GETs exempt)
 *   /graphql        GRAPHQL_RATE_LIMIT  (default 100)
 */
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.API_RATE_LIMIT || 1000),
    standardHeaders: "draft-8",
    legacyHeaders: false
});

const graphqlLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.GRAPHQL_RATE_LIMIT || 100),
    standardHeaders: "draft-8",
    legacyHeaders: false
});

/* ------------------------------------------------------------------ */
/* REST API — mount points. Each line = "everything under this path    */
/* is handled by that router" (see file 12 for the auth one).          */
/* ------------------------------------------------------------------ */

// Everything under /api goes through the global rate limiter FIRST
// (default 1000 requests / 15 min per IP — protects against runaway
// clients and basic abuse).
app.use("/api", apiLimiter);

app.get("/api/health", health); // liveness probe: no auth, no DB

app.use("/api/auth", authRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/schedule", scheduleRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/users", userRoutes);
app.use("/api/sections", sectionRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/sync", syncRoutes);
app.use("/api/seed", seedRoutes);

/* ------------------------------------------------------------------ */
/* GraphQL                                                             */
/* ------------------------------------------------------------------ */

const apollo = new ApolloServer({
    typeDefs,
    resolvers
});

await apollo.start();

app.use(
    "/graphql",
    graphqlLimiter,
    optionalAuthenticate,
    expressMiddleware(apollo, {
        context: async ({ req }) => ({
            user: req.user
        })
    })
);

/* JSON 404 + uniform JSON error handler (must come last). */
app.use(notFoundHandler);
app.use(errorHandler);

/* ------------------------------------------------------------------ */

const PORT = process.env.PORT || 4000;

const isMain = process.argv[1] &&
    fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
    app.listen(PORT, () => {
        console.log(`Campus OS API running on port ${PORT}`);
        console.log(`GraphQL endpoint: http://localhost:${PORT}/graphql`);
        console.log(`REST base:        http://localhost:${PORT}/api`);
        console.log(`Health check:     http://localhost:${PORT}/api/health`);
        console.log(
            `CORS origins:     ${allowAllOrigins
                ? "* (ALLOW_ALL_ORIGINS=1)"
                : corsAllowlist.join(", ")}`
        );
        if (process.env.IP_ALLOWLIST) {
            console.log(`IP allowlist:     ${process.env.IP_ALLOWLIST}`);
        }
    });
}

export { app, apollo };
