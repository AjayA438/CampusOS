
import pool from "../config/db.js";

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const TASK_FIELDS = [
    "subject_id",
    "title",
    "description",
    "due_at",
    "priority",
    "is_completed"
];

const COMPLETION_INSERT_FIELDS = [
    "task_id",
    "is_completed"
];

const COMPLETION_UPDATE_FIELDS = [
    "is_completed"
];

class SyncConflictError extends Error {
    constructor(message) {
        super(message);
        this.name = "SyncConflictError";
    }
}

function validateUUID(value, fieldName) {
    if (typeof value !== "string" || !UUID_REGEX.test(value)) {
        throw new Error(`Invalid ${fieldName}.`);
    }
}

function validateTaskPayload(payload, action) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Invalid task payload.");
    }

    const fields = Object.keys(payload);

    if (fields.some((field) => !TASK_FIELDS.includes(field))) {
        throw new Error("Task payload contains unsupported fields.");
    }

    if (action === "INSERT") {
        if (typeof payload.title !== "string" || !payload.title.trim()) {
            throw new Error("Task title is required.");
        }
    }

    if (payload.subject_id !== undefined && payload.subject_id !== null) {
        validateUUID(payload.subject_id, "subject_id");
    }

    if (payload.title !== undefined && typeof payload.title !== "string") {
        throw new Error("Task title must be a string.");
    }

    if (
        payload.description !== undefined &&
        payload.description !== null &&
        typeof payload.description !== "string"
    ) {
        throw new Error("Task description must be a string.");
    }

    if (payload.priority !== undefined &&
        !["low", "medium", "high"].includes(payload.priority)) {
        throw new Error("Invalid task priority.");
    }

    if (
        payload.is_completed !== undefined &&
        typeof payload.is_completed !== "boolean"
    ) {
        throw new Error("is_completed must be a boolean.");
    }

    if (payload.due_at !== undefined && payload.due_at !== null) {
        if (Number.isNaN(Date.parse(payload.due_at))) {
            throw new Error("Invalid due_at date.");
        }
    }

    if (action === "UPDATE" && fields.length === 0) {
        throw new Error("No task fields provided for update.");
    }
}

function validateCompletionPayload(payload, action) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Invalid section task completion payload.");
    }

    const allowedFields =
        action === "INSERT"
            ? COMPLETION_INSERT_FIELDS
            : COMPLETION_UPDATE_FIELDS;

    if (Object.keys(payload).some((field) => !allowedFields.includes(field))) {
        throw new Error("Section task completion contains unsupported fields.");
    }

    if (action === "INSERT") {
        validateUUID(payload.task_id, "task_id");
    }

    if (payload.is_completed !== undefined &&
        typeof payload.is_completed !== "boolean") {
        throw new Error("is_completed must be a boolean.");
    }

    if (action === "UPDATE" && payload.is_completed === undefined) {
        throw new Error("is_completed is required for this update.");
    }
}

// --------------------------------------------------
// DEVICE REGISTRATION
// --------------------------------------------------

export async function saveDevice(
    userId,
    deviceId,
    deviceName = null,
    platform = null
) {
    const query = `
        INSERT INTO user_devices (
            user_id,
            device_id,
            device_name,
            platform,
            last_seen_at
        )
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (user_id, device_id)
        DO UPDATE SET
            device_name = COALESCE(EXCLUDED.device_name, user_devices.device_name),
            platform = COALESCE(EXCLUDED.platform, user_devices.platform),
            last_seen_at = NOW()
        RETURNING *;
    `;

    const { rows } = await pool.query(query, [
        userId,
        deviceId,
        deviceName,
        platform
    ]);

    return rows[0];
}

// --------------------------------------------------
// SYNC STATUS
// --------------------------------------------------

export async function fetchSyncStatus(userId) {
    const operationsQuery = `
        SELECT
            status,
            COUNT(*)::INTEGER AS total
        FROM sync_operations
        WHERE user_id = $1
        GROUP BY status;
    `;

    const devicesQuery = `
        SELECT
            device_id,
            device_name,
            platform,
            last_synced_at,
            last_seen_at
        FROM user_devices
        WHERE user_id = $1
        ORDER BY last_seen_at DESC NULLS LAST;
    `;

    const [operationsResult, devicesResult] = await Promise.all([
        pool.query(operationsQuery, [userId]),
        pool.query(devicesQuery, [userId])
    ]);

    const counts = {
        pending: 0,
        processing: 0,
        synced: 0,
        failed: 0,
        conflict: 0
    };

    for (const row of operationsResult.rows) {
        counts[row.status] = Number(row.total);
    }

    return {
        operations: counts,
        devices: devicesResult.rows
    };
}

// --------------------------------------------------
// PERSONAL TASK OPERATIONS
// --------------------------------------------------

async function applyTaskOperation(client, userId, operation) {
    const { operation: action, recordId, payload } = operation;

    if (action === "INSERT") {
        validateTaskPayload(payload, action);

        const columns = ["id", "user_id", ...Object.keys(payload)];
        const values = [recordId, userId, ...Object.values(payload)];

        const placeholders = values.map((_, index) => `$${index + 1}`);

        await client.query(
            `
                INSERT INTO tasks (${columns.join(", ")})
                VALUES (${placeholders.join(", ")});
            `,
            values
        );

        return;
    }

    const existing = await client.query(
        `
            SELECT id
            FROM tasks
            WHERE id = $1 AND user_id = $2
            FOR UPDATE;
        `,
        [recordId, userId]
    );

    if (existing.rowCount === 0) {
        throw new Error("Task not found or you do not own this task.");
    }

    if (action === "UPDATE") {
        const { baseUpdatedAt, ...taskPayload } = payload;

        if (
            typeof baseUpdatedAt !== "string" ||
            Number.isNaN(Date.parse(baseUpdatedAt))
        ) {
            throw new Error("A valid baseUpdatedAt timestamp is required.");
        }

        validateTaskPayload(taskPayload, action);

        const fields = Object.keys(taskPayload);

        const assignments = fields.map(
            (field, index) => `${field} = $${index + 4}`
        );

        const values = [
            recordId,
            userId,
            baseUpdatedAt,
            ...fields.map(field => taskPayload[field])
        ];

        const updated = await client.query(
            `
            UPDATE tasks
            SET
                ${assignments.join(", ")},
                updated_at = NOW()
            WHERE id = $1
              AND user_id = $2
              AND updated_at = $3::timestamptz
            RETURNING id;
        `,
            values
        );

        if (updated.rowCount === 0) {
            throw new SyncConflictError(
                "Task was modified by another device. Please refresh before updating."
            );
        }

        return;
    }

    if (action === "DELETE") {
        await client.query(
            `
                DELETE FROM tasks
                WHERE id = $1 AND user_id = $2;
            `,
            [recordId, userId]
        );
    }
}

// --------------------------------------------------
// SECTION TASK COMPLETION OPERATIONS
// --------------------------------------------------

async function applySectionTaskCompletion(
    client,
    userId,
    userRole,
    operation
) {
    const { operation: action, recordId, payload } = operation;

    if (userRole !== "student") {
        throw new Error("Only students can update section task completions.");
    }

    validateCompletionPayload(payload, action);

    if (action === "INSERT") {
        const task = await client.query(
            `
                SELECT st.id
                FROM section_tasks st
                INNER JOIN section_members sm
                    ON sm.section_id = st.section_id
                WHERE st.id = $1
                  AND sm.user_id = $2
                  AND sm.status = 'active'
                FOR UPDATE OF sm;
            `,
            [payload.task_id, userId]
        );

        if (task.rowCount === 0) {
            throw new Error(
                "Section task not found or you are not an active section member."
            );
        }

        await client.query(
            `
                INSERT INTO section_task_completions (
                    id,
                    task_id,
                    student_id,
                    is_completed,
                    completed_at
                )
                VALUES ($1, $2, $3, $4, $5);
            `,
            [
                recordId,
                payload.task_id,
                userId,
                payload.is_completed ?? false,
                payload.is_completed ? new Date() : null
            ]
        );

        return;
    }

    if (action === "UPDATE") {
        const existing = await client.query(
            `
                SELECT c.id
                FROM section_task_completions c
                INNER JOIN section_tasks st
                    ON st.id = c.task_id
                INNER JOIN section_members sm
                    ON sm.section_id = st.section_id
                WHERE c.id = $1
                  AND c.student_id = $2
                  AND sm.user_id = $2
                  AND sm.status = 'active'
                FOR UPDATE OF c;
            `,
            [recordId, userId]
        );

        if (existing.rowCount === 0) {
            throw new Error(
                "Completion record not found or you are not an active section member."
            );
        }

        await client.query(
            `
                UPDATE section_task_completions
                SET
                    is_completed = $3,
                    completed_at = CASE
                        WHEN $3 = TRUE THEN NOW()
                        ELSE NULL
                    END,
                    updated_at = NOW()
                WHERE id = $1
                  AND student_id = $2;
            `,
            [recordId, userId, payload.is_completed]
        );
    }
}

// --------------------------------------------------
// PROCESS ONE SYNC OPERATION
// --------------------------------------------------

async function processOneOperation(
    userId,
    userRole,
    deviceId,
    operation
) {
    const {
        id,
        operation: action,
        table,
        recordId,
        payload
    } = operation;

    let client;
    let operationMatched = false;

    try {
        validateUUID(id, "operation ID");
        validateUUID(recordId, "record ID");

        // Register the operation before opening the transaction.
        // The unique operation ID prevents duplicate queue entries.
        await pool.query(
            `
                INSERT INTO sync_operations (
                    id,
                    user_id,
                    device_id,
                    operation,
                    table_name,
                    record_id,
                    payload,
                    status
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'pending')
                ON CONFLICT (id) DO NOTHING;
            `,
            [
                id,
                userId,
                deviceId,
                action,
                table,
                recordId,
                JSON.stringify(payload)
            ]
        );

        client = await pool.connect();

        await client.query("BEGIN");

        // Look up by operation ID first.
        // Do not filter by user_id here, because that hides ID ownership
        // mismatches and produces misleading retrieval errors.
        const result = await client.query(
            `
                SELECT
                    *,
                    (payload = $2::jsonb) AS payload_matches
                FROM sync_operations
                WHERE id = $1
                FOR UPDATE;
            `,
            [id, JSON.stringify(payload)]
        );

        if (result.rowCount === 0) {
            throw new Error("Sync operation could not be found.");
        }

        const savedOperation = result.rows[0];

        // Verify ownership after retrieving the operation.
        if (savedOperation.user_id !== userId) {
            throw new Error(
                "This operation ID is already registered to another user."
            );
        }

        // Verify that the ID was not reused for a different operation.
        const metadataMatches =
            savedOperation.device_id === deviceId &&
            savedOperation.operation === action &&
            savedOperation.table_name === table &&
            savedOperation.record_id === recordId &&
            savedOperation.payload_matches === true;

        if (!metadataMatches) {
            await client.query("COMMIT");

            return {
                id,
                status: "conflict",
                message: "Operation ID was reused with different data."
            };
        }

        operationMatched = true;

        // Already processed successfully.
        if (savedOperation.status === "synced") {
            await client.query("COMMIT");

            return {
                id,
                status: "duplicate",
                message: "Operation was already synchronized."
            };
        }

        if (savedOperation.status === "conflict") {
            await client.query("COMMIT");

            return {
                id,
                status: "conflict",
                message: savedOperation.error_message
            };
        }

        // A previous failed or abandoned processing attempt can be retried.
        await client.query(
            `
                UPDATE sync_operations
                SET
                    status = 'processing',
                    retry_count = COALESCE(retry_count, 0) + 1,
                    error_message = NULL
                WHERE id = $1 AND user_id = $2;
            `,
            [id, userId]
        );

        // Apply the actual database operation.
        if (table === "tasks") {
            await applyTaskOperation(client, userId, operation);
        } else if (table === "section_task_completions") {
            await applySectionTaskCompletion(
                client,
                userId,
                userRole,
                operation
            );
        } else {
            throw new Error("Unsupported sync table.");
        }

        // Mark the operation as synchronized.
        await client.query(
            `
                UPDATE sync_operations
                SET
                    status = 'synced',
                    error_message = NULL,
                    processed_at = NOW()
                WHERE id = $1 AND user_id = $2;
            `,
            [id, userId]
        );

        await client.query("COMMIT");

        return {
            id,
            status: "synced",
            message: "Operation synchronized successfully."
        };

    } catch (error) {
        if (client) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Sync rollback error:", rollbackError);
            }
        }

        if (operationMatched && error instanceof SyncConflictError) {
            await pool.query(
                `
                UPDATE sync_operations
                SET
                    status = 'conflict',
                    error_message = $3,
                    processed_at = NOW()
                WHERE id = $1
                  AND user_id = $2;
            `,
                [id, userId, error.message]
            );

            return {
                id,
                status: "conflict",
                message: error.message
            };
        }

        console.error("Sync operation failed:", {
            operationId: id,
            userId,
            deviceId,
            error: error.message
        });

        return {
            id,
            status: "failed",
            message: error.message
        };

    } finally {
        if (client) {
            client.release();
        }
    }
}

// --------------------------------------------------
// PROCESS SYNC BATCH
// --------------------------------------------------

export async function processSyncOperations(
    userId,
    userRole,
    deviceId,
    operations
) {
    await saveDevice(userId, deviceId);

    const results = [];

    for (const operation of operations) {
        const result = await processOneOperation(
            userId,
            userRole,
            deviceId,
            operation
        );

        results.push(result);
    }

    const allSuccessful = results.every(
        (result) =>
            result.status === "synced" ||
            result.status === "duplicate"
    );

    await pool.query(
        `
            UPDATE user_devices
            SET
                last_seen_at = NOW(),
                last_synced_at = CASE
                    WHEN $3 = TRUE THEN NOW()
                    ELSE last_synced_at
                END
            WHERE user_id = $1
              AND device_id = $2;
        `,
        [userId, deviceId, allSuccessful]
    );

    return {
        success: allSuccessful,
        total: results.length,
        successful: results.filter(
            result => ["synced", "duplicate"].includes(result.status)
        ).length,
        failed: results.filter(
            result => result.status === "failed"
        ).length,
        conflicts: results.filter(
            result => result.status === "conflict"
        ).length,
        results
    };
}
