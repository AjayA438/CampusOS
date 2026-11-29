import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import {
    listClasses,
    getClass,
    getClassMembers,
    createClass,
    joinClass,
    updateClass,
} from "../controllers/class.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listClasses);
router.post("/", createClass);
router.post("/join", joinClass);
router.get("/:id", getClass);
router.get("/:id/members", getClassMembers);
router.patch("/:id", updateClass);

export default router;
