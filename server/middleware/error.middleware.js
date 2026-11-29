/**
 * Uniform JSON error handling.
 *
 * • ApiError / AuthError → their own status + { message, field }
 * • JSON body parse errors → 400
 * • Multer upload errors   → 400
 * • everything else        → 500 (message logged, details never leaked)
 */

export class ApiError extends Error {
    constructor(message, status = 400, field = null) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.field = field;
    }
}

/** 404 fallback for unknown routes (JSON, not Express' HTML). */
export const notFoundHandler = (req, res) => {
    res.status(404).json({ message: `Not found: ${req.method} ${req.path}` });
};

/** eslint-disable no-unused-vars */
export const errorHandler = (err, req, res, next) => {
    // JSON body parse errors FIRST — body-parser sets err.status = 400 on
    // them, so the duck-typed branch below would otherwise match and leak
    // the parser's internals to the client.
    if (err?.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Invalid JSON body." });
    }

    if (err?.name === "MulterError") {
        return res.status(400).json({ message: err.message });
    }

    // AuthError + ApiError (duck-typed so no import cycle is required)
    if (err && typeof err.status === "number" && typeof err.message === "string") {
        return res.status(err.status).json({
            message: err.message,
            ...(err.field ? { field: err.field } : {}),
        });
    }

    console.error(`[${new Date().toISOString()}] ${req.method} ${req.path} →`, err);

    return res.status(500).json({ message: "Internal server error." });
};
