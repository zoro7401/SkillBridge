import express from "express";
import { getTrendingSkills } from "../controllers/skillsController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/trending", authMiddleware, getTrendingSkills);

export default router;
