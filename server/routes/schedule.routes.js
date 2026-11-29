import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { getSchedule } from "../controllers/schedule.controller.js";

const router = Router();

router.get("/", authenticate, getSchedule);

export default router;
