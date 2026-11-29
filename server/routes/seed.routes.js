import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import { resetDemoData } from "../controllers/seed.controller.js";

const router = Router();

// Authenticated + feature-flagged (see .env.example → DEMO_RESET_ENABLED)
router.post("/reset", authenticate, resetDemoData);

export default router;
