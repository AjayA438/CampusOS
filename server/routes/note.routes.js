import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import {
    listNotes,
    createNote,
    updateNote,
    deleteNote,
} from "../controllers/note.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listNotes);
router.post("/", createNote);
router.patch("/:id", updateNote);
router.delete("/:id", deleteNote);

export default router;
