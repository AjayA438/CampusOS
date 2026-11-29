
import express from "express";

import {
    authenticate,
    requireAdminMiddleware
} from "../middleware/auth.middleware.js";

import {
    createSection,
    addStudentToSection
} from "../controllers/section.controller.js";

const router = express.Router();

router.post(
    "/",
    authenticate,
    requireAdminMiddleware,
    createSection
);

router.post(
    "/:sectionId/members",
    authenticate,
    requireAdminMiddleware,
    addStudentToSection
);

export default router;
