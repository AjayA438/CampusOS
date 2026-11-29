/**
 * ============================================================================
 *  CAMPUSOS — FILE 12 OF 12: ROUTE → CONTROLLER (the mail-sorting room)
 * ============================================================================
 *
 *  PLAIN ENGLISH: A ROUTE is a signpost: "POST /api/auth/login goes HERE."
 *  It contains almost no logic — just wiring (which URL → which function).
 *
 *  THE FULL STACK PATTERN used across this whole server:
 *
 *    ROUTE (this file)      "which URL?"
 *         ↓
 *    CONTROLLER             "parse the request, send the response"
 *         ↓                   (HTTP details live here)
 *    SERVICE                "the actual business rules"
 *         ↓                   (loginUser, hash password, check role…)
 *    DATABASE               "the source of truth"
 *
 *    Why split? Each layer can change independently: you can add a GraphQL
 *    endpoint that reuses the SAME service (this project does!), or swap
 *    the database without touching controllers.
 *
 *  THIS FILE'S MAP:
 *    POST /register           → register()        (create account)
 *    POST /login              → login()           ← CampusOs sends {identifier,password}
 *    POST /refresh            → refresh()         ← file 5's 401-recovery flow
 *    POST /logout             → logout()          (stateless, always 204)
 *    GET  /me                 → authenticate → me()  (who am I?)
 *    POST /change-password    → authenticate → …     (hard guard first)
 *    POST /request-password-reset, /verify-reset-otp, /reset-password
 *    POST /verify-email
 *
 *  The `authenticate` guard is imported from middleware (file 11) and
 *  attached PER ROUTE — routes that already trust the client (login) skip
 *  it; routes that need identity (me) require it.
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { authenticate } from "../middleware/auth.middleware.js";
import {
    register,
    login,
    refresh,
    me,
    logout,
    changePasswordRoute,
    requestReset,
    verifyResetOtp,
    doResetPassword,
    verifyEmailRoute,
} from "../controllers/auth.controller.js";

const router = Router();

/**
 * Brute-force protection on credential endpoints. GET /me is exempt
 * (it runs on every app boot). Tune with AUTH_RATE_LIMIT (per 15 min).
 */
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.AUTH_RATE_LIMIT || 100),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) => req.method === "GET",
});

router.use(authLimiter);

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", authenticate, me);
router.post("/change-password", authenticate, changePasswordRoute);
router.post("/request-password-reset", requestReset);
router.post("/verify-reset-otp", verifyResetOtp);
router.post("/reset-password", doResetPassword);
router.post("/verify-email", verifyEmailRoute);

export default router;
