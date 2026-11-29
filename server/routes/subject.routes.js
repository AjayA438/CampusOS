
import express from "express";

import {
    authenticate,
    requireAdmin
} from "../middleware/auth.middleware.js";

import {
    createSubject
} from "../controllers/subject.controller.js";

const router = express.Router();

router.post("/", authenticate, requireAdmin, createSubject);

export default router;
