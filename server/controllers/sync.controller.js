import {
    processSyncOperations,
    fetchSyncStatus,
    saveDevice
} from "../services/sync.service.js";

import { validateSyncPayload } from "../modules/sync.validator.js";

export async function syncOperations(req, res, next) {
    try {
        const error = validateSyncPayload(req.body);

        if (error) {
            return res.status(400).json({ message: error });
        }

        const result = await processSyncOperations(
            req.user.id,
            req.user.role,
            req.body.deviceId,
            req.body.operations
        );

        return res.status(200).json(result);

    } catch (error) {
        next(error);
    }
}

export async function getSyncStatus(req, res, next) {
    try {
        const result = await fetchSyncStatus(req.user.id);

        return res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

export async function registerDevice(req, res, next) {
    try {
        const { deviceId, deviceName, platform } = req.body;

        if (!deviceId || typeof deviceId !== "string") {
            return res.status(400).json({
                message: "A valid deviceId is required."
            });
        }

        const result = await saveDevice(
            req.user.id,
            deviceId,
            deviceName,
            platform
        );

        return res.status(200).json({
            message: "Device registered successfully.",
            device: result
        });
    } catch (error) {
        next(error);
    }
}