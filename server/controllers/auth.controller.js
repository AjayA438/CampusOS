/**
 * ============================================================================
 *  CONTROLLER — "the reception desk" (handles HTTP, delegates the thinking)
 * ============================================================================
 *
 *  PLAIN ENGLISH: Controllers do the HTTP chores so services stay pure:
 *    • read req.body (the JSON the client sent)
 *    • call ONE service function (the real logic)
 *    • shape the reply: res.status(200).json({...})
 *
 *  LOGIN, STEP BY STEP (the most important handler here):
 *
 *    Client                          Server
 *    ──────                          ──────
 *    POST /api/auth/login
 *    {identifier:"11-22-333",        ──►  1. login() picks the body
 *     password:"student123"}              2. service finds the user by
 *                                             ID-or-email
 *                                         3. bcrypt compares the hash
 *                                            (the DB never stores the
 *                                             real password, only a hash)
 *                                         4. sign access+refresh JWTs
 *    200 {accessToken,               ◄──  5. JSON back to the client
 *         refreshToken,                   api.js stores both tokens
 *         user}                            (file 5) → done, you're in
 *
 *  THE `wrap` HELPER: async handlers that THROW (e.g. "wrong password")
 *  would otherwise leave the request hanging forever, because a rejected
 *  promise isn't caught by Express. wrap() catches it and forwards to
 *  next(error) → the global error handler (error.middleware.js) turns it
 *  into a clean { message, field } JSON.
 */
import {
    registerUser,
    loginUser,
    refreshTokens,
    issueTokens,
    verifyEmail,
    requestPasswordReset,
    verifyPasswordResetOtp,
    resetPassword,
    changePassword,
    findUserById,
    toApiUser,
} from "../services/auth.service.js";

/** Wrap an async handler and forward thrown errors to the JSON error handler. */
export const wrap = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);

// POST /api/auth/register
// Creates the account. Two outcomes:
//   • SMTP configured → tokens withheld; user must verify email first
//     (requiresVerification: true)
//   • dev mode → auto-verified, tokens issued immediately
export const register = wrap(async (req, res) => {
    const { fullName, idNumber, email, password, role } = req.body || {};

    const result = await registerUser({
        fullName,
        email,
        password,
        studentNumber: idNumber,
        role: role || "student",
    });

    const payload = {
        message: result.message,
        user: toApiUser(result.user),      // strip password hash etc.
        requiresVerification: result.requiresVerification,
    };

    if (!result.requiresVerification) {
        const tokens = issueTokens(result.user);
        payload.accessToken = tokens.accessToken;
        payload.refreshToken = tokens.refreshToken;
    }

    return res.status(201).json(payload);  // 201 = "Created"
});

// POST /api/auth/login ← what LoginScreen calls
// `identifier` may be an ID number OR an email (the frontend's input is
// flexible); the service figures out which column to search.
// Success → 200 with the two tokens + the public user shape that
// services/auth.js (file 4) expects.
export const login = wrap(async (req, res) => {
    const { identifier, email, password } = req.body || {};

    const result = await loginUser({
        identifier: identifier ?? email,
        password,
    });

    return res.status(200).json({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        user: toApiUser(result.user),
    });
});

// POST /api/auth/refresh ← called automatically by api.js on a 401
// Exchanges a valid refresh token for a BRAND NEW access+refresh pair
// (rotation: old refresh token is retired, so a leaked one has a short
// useful life).
export const refresh = wrap(async (req, res) => {
    const { refreshToken } = req.body || {};
    const result = await refreshTokens(refreshToken);

    return res.status(200).json({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        user: toApiUser(result.user),
    });
});

// GET /api/auth/me  (authenticate guard runs FIRST — file 11)
// "Who am I?" — re-reads the account from the DB (not from the token),
// so a deleted/disabled account is caught even with a still-valid JWT.
export const me = wrap(async (req, res) => {
    const user = await findUserById(req.user.id);

    if (!user) {
        return res.status(404).json({ message: "Account no longer exists." });
    }

    return res.status(200).json(toApiUser(user));
});

// POST /api/auth/logout — JWTs are STATELESS: the server keeps no session
// table to delete, so it just answers 204 "OK" and the CLIENT throws its
// tokens away (services/auth.js endSession()).
export const logout = (req, res) => {
    // JWTs are stateless — the client discards its tokens. 204 either way.
    res.status(204).end();
};

export const changePasswordRoute = wrap(async (req, res) => {
    const { current, next: nextPassword, newPassword } = req.body || {};

    await changePassword(req.user.id, {
        current,
        next: nextPassword ?? newPassword,
    });

    return res.status(200).json({ message: "Password changed successfully." });
});

export const requestReset = wrap(async (req, res) => {
    const { email } = req.body || {};
    const result = await requestPasswordReset({ email });

    const body = { message: "If that email exists, a code was sent." };
    if (result.devOtp) body.devOtp = result.devOtp; // dev mode only

    return res.status(200).json(body);
});

export const verifyResetOtp = wrap(async (req, res) => {
    const { email, otp } = req.body || {};
    await verifyPasswordResetOtp({ email, otp });
    return res.status(200).json({ message: "Code verified." });
});

export const doResetPassword = wrap(async (req, res) => {
    const { email, otp, newPassword } = req.body || {};
    await resetPassword({ email, otp, newPassword });
    return res.status(200).json({ message: "Password reset successfully." });
});

export const verifyEmailRoute = wrap(async (req, res) => {
    const { email, otp } = req.body || {};
    const message = await verifyEmail({ email, otp });
    return res.status(200).json({ message });
});
