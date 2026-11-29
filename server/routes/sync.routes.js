import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";

import {
    syncOperations,
    getSyncStatus,
    registerDevice
} from "../controllers/sync.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", syncOperations);
router.get("/status", getSyncStatus);
router.post("/devices", registerDevice);

export default router;