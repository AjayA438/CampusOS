import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import {
    listAnnouncements,
    postAnnouncement,
    deleteAnnouncement,
} from "../controllers/announcement.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listAnnouncements);
router.post("/", postAnnouncement);
router.delete("/:id", deleteAnnouncement);

export default router;
