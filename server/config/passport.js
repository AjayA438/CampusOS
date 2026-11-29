
/**
 * ============================================================================
 *  CAMPUSOS — FILE 10 OF 12: THE WRISTBAND FACTORY (JWT)
 * ============================================================================
 *
 *  PLAIN ENGLISH: After login, the server issues an ACCESS TOKEN — a JWT
 *  (JSON Web Token). Think of it as an OFFICE WRISTBAND:
 *
 *    • The front desk (login) gives you one after checking your ID
 *    • You wear it on every request (the `Authorization: Bearer ...` header)
 *    • Guards check it WITHOUT calling the database — the band itself
 *      contains your name/role/expiry
 *    • It can't be faked: only the server knows JWT_SECRET, the ink used
 *      to sign it
 *
 *  ANATOMY — three parts joined by dots:
 *
 *    eyJhbGciOiJIUzI1NiJ9 . eyJzdWIiOiJhMTAwLi4uIiwicm9sZSI6InN0dWRlbnQifQ . T9...
 *    ────── ① header ────   ─────────── ② payload ───────────────────────   ── ③ signature
 *    {"alg":"HS256",         {"sub":"user-id",  "role":"student",
 *     "typ":"JWT"}            "email":"...",     ← READABLE by anyone,
 *                           "iat":..., "exp":...}   but not EDITABLE
 *
 *    The signature = HMAC-SHA256(header + payload, JWT_SECRET).
 *    Change ONE letter in the payload → signature no longer matches →
 *    server rejects it. This is called "tamper-evidence".
 *
 *  THE STRATEGY below is passport.js's way of saying:
 *    "On every authenticated request: pull the token from the
 *     Authorization header, verify the signature with JWT_SECRET,
 *     decode the payload, and hand {id, email,role} to the route."
 *    If anything fails → user = false → the route answers 401.
 *
 *  JWT_SECRET is the master key. If it leaks, anyone can mint wristbands
 *  → hence the hard crash below if it's missing (fail fast, not silent).
 */
import passport from "passport";
import { Strategy as JwtStrategy, ExtractJwt } from "passport-jwt";
import dotenv from "dotenv";

dotenv.config();

// Fail FAST: a server with no signing key is worse than no server at all
// (it would reject everyone with a confusing 500). Crash at boot instead.
if (!process.env.JWT_SECRET) {
    throw new Error(
        "JWT_SECRET is missing. Copy .env.example to .env and set a long random value " +
        "(node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\")."
    );
}

const options = {
    // WHERE to find the token: the standard `Authorization: Bearer <jwt>` header
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    // WHICH key verifies it: the same secret it was signed with
    secretOrKey: process.env.JWT_SECRET
};

passport.use(
    new JwtStrategy(options, (payload, done) => {
        // `payload` = the decoded ② — already signature-verified by now.
        // Map it to the shape the rest of the app expects (req.user).
        // NOTE: no DB lookup here — that's the speed advantage of JWTs.
        // Trade-off: a token stays valid until `exp`, even if the user
        // was deleted (mitigated by short expiry + the refresh flow).
        try {
            return done(null, {
                id: payload.sub,     // "sub" (subject) = the user's id
                email: payload.email,
                role: payload.role
            });
        } catch (error) {
            return done(error, false);
        }
    })
);

export default passport;
