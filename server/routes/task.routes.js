import express from "express";
import { authenticate, requireAdminMiddleware } from "../middleware/auth.middleware.js";
import {
    listTasks,
    createTask,
    deleteTask,
    toggleTask,
    completeTask,
    createSectionTask,
} from "../controllers/task.controller.js";

const router = express.Router();

router.get("/", authenticate, listTasks);
router.post("/", authenticate, createTask);
router.delete("/:id", authenticate, deleteTask);
router.post("/:id/toggle", authenticate, toggleTask);

// Legacy endpoints (kept for existing clients)
router.patch("/:id/complete", authenticate, completeTask);
router.post("/sections", authenticate, requireAdminMiddleware, createSectionTask);

export default router;
