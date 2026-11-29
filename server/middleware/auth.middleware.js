
/**
 * ============================================================================
 *  CAMPUSOS — FILE 11 OF 12: THE GUARDS AT EACH DOOR
 * ============================================================================
 *
 *  PLAIN ENGLISH: These are Express MIDDLEWARE — small functions that run
 *  BEFORE a route handler. They decide: "may this request proceed?"
 *
 *  Express gives every middleware three things:
 *      req   (the request, incl. req.user once we set it)
 *      res   (how to reply)
 *      next() (call the NEXT worker — the route itself)
 *
 *  THE TWO FLAVORS USED BY THIS APP:
 *
 *    authenticate          → HARD GUARD. No valid JWT = 401, stop.
 *                            Used on /me, /change-password, and every
 *                            data route (classes, tasks, notes, …).
 *
 *    optionalAuthenticate  → SOFT GUARD. Runs passport anyway, but never
 *                            rejects: attaches req.user if a valid token
 *                            arrived, otherwise req.user = null.
 *                            Used by /graphql so public queries still
 *                            work while logged-in users get their data.
 *
 *  401 vs 403 — memorize these:
 *    401 UNAUTHORIZED → "who ARE you?" (missing/expired/invalid token)
 *    403 FORBIDDEN    → "I know who you are, but you're not allowed"
 *                       (wrong role — e.g. student hitting an admin route)
 *
 *  THE PIPELINE looks like this:
 *      request → networkGuard → cors → … → authenticate → ROUTE
 *                                              │
 *                                    sets req.user = {id,email,role}
 *                                              │
 *                                    route reads req.user.id to fetch
 *                                    ONLY THAT USER's rows from the DB
 */
import passport from "../config/passport.js";

// HARD GUARD — no valid token → 401. Valid → req.user set, next().
export const authenticate = (req, res, next) => {
    passport.authenticate("jwt", { session: false }, (error, user) => {
        if (error) return next(error);          // unexpected error → error handler

        if (!user) {
            // Token missing / expired / bad signature → challenge the client.
            // api.js (file 5) sees this 401 and triggers the refresh flow.
            return res.status(401).json({
                message: "Unauthorized. Please log in."
            });
        }

        req.user = user;   // ← passport's callback (file 10) produced this
        next();            // → proceed to the route handler
    })(req, res, next);
};

// Express admin middleware
export const requireAdminMiddleware = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            message: "Unauthorized. Please log in."
        });
    }

    if (!["admin", "super_admin"].includes(req.user.role)) {
        return res.status(403).json({
            message: "Forbidden. Admin access required."
        });
    }

    next();
};

// Express super admin middleware
export const requireSuperAdminMiddleware = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            message: "Unauthorized. Please log in."
        });
    }

    if (req.user.role !== "super_admin") {
        return res.status(403).json({
            message: "Forbidden. Super admin access required."
        });
    }

    next();
};

// SOFT GUARD — attach req.user when a token exists, never reject.
// (GraphQL's public queries must work logged-out.)
export const optionalAuthenticate = (req, res, next) => {
    passport.authenticate("jwt", { session: false }, (error, user) => {
        if (error) return next(error);

        // Attach the user if a valid token exists.
        // Do not reject requests without a token.
        req.user = user || null;

        next();
    })(req, res, next);
};

/* ── GraphQL-side guards ─────────────────────────────────────────────
 * Same rules as above, but GraphQL doesn't use middleware — resolvers
 * call these helpers directly and they THROW on failure (Apollo turns
 * thrown errors into the `errors` array of the response).
 * ------------------------------------------------------------------ */

// GraphQL authorization helpers
export const requireAuth = (user) => {
    if (!user) {
        throw new Error("Unauthorized. Please log in.");
    }

    return user;
};

export const requireAdmin = (user) => {
    const authenticatedUser = requireAuth(user);

    if (!["admin", "super_admin"].includes(authenticatedUser.role)) {
        throw new Error("Forbidden. Admin access required.");
    }

    return authenticatedUser;
};

export const requireSuperAdmin = (user) => {
    const authenticatedUser = requireAuth(user);

    if (authenticatedUser.role !== "super_admin") {
        throw new Error("Forbidden. Super admin access required.");
    }

    return authenticatedUser;
};
