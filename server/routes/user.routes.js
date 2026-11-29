
import express from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { updateProfile } from "../controllers/user.controller.js";

const router = express.Router();

router.patch("/profile", authenticate, updateProfile);

export default router;
