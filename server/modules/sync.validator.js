
const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const allowedOperations = ["INSERT", "UPDATE", "DELETE"];
const allowedTables = ["tasks", "section_task_completions"];

const allowedBodyFields = ["deviceId", "operations"];

const allowedOperationFields = [
    "id",
    "operation",
    "table",
    "recordId",
    "payload"
];

export function validateSyncPayload(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return "Invalid request body.";
    }

    const hasUnexpectedBodyFields = Object.keys(body).some(
        field => !allowedBodyFields.includes(field)
    );

    if (hasUnexpectedBodyFields) {
        return "Request contains unsupported fields.";
    }

    if (
        typeof body.deviceId !== "string" ||
        !body.deviceId.trim()
    ) {
        return "A valid deviceId is required.";
    }

    if (body.deviceId.trim().length > 255) {
        return "Device ID is too long.";
    }

    if (
        !Array.isArray(body.operations) ||
        body.operations.length === 0
    ) {
        return "At least one operation is required.";
    }

    if (body.operations.length > 50) {
        return "Maximum of 50 operations per request.";
    }

    const operationIds = new Set();

    for (const item of body.operations) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
            return "Invalid operation format.";
        }

        const hasUnexpectedFields = Object.keys(item).some(
            field => !allowedOperationFields.includes(field)
        );

        if (hasUnexpectedFields) {
            return "Operation contains unsupported fields.";
        }

        if (
            typeof item.id !== "string" ||
            !UUID_REGEX.test(item.id) ||
            typeof item.recordId !== "string" ||
            !UUID_REGEX.test(item.recordId)
        ) {
            return "Every operation needs valid UUIDs.";
        }

        if (operationIds.has(item.id)) {
            return "Duplicate operation IDs in the same batch are not allowed.";
        }

        operationIds.add(item.id);

        if (!allowedOperations.includes(item.operation)) {
            return "Invalid operation type.";
        }

        if (!allowedTables.includes(item.table)) {
            return `Table '${item.table}' is not allowed.`;
        }

        if (
            !item.payload ||
            typeof item.payload !== "object" ||
            Array.isArray(item.payload)
        ) {
            return "Invalid operation payload.";
        }

        if (
            item.table === "section_task_completions" &&
            !["INSERT", "UPDATE"].includes(item.operation)
        ) {
            return "Invalid section task completion operation.";
        }

        if (
            item.operation === "DELETE" &&
            Object.keys(item.payload).length > 0
        ) {
            return "DELETE operations must have an empty payload.";
        }
    }

    return null;
}
