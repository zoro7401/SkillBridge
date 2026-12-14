import express from "express";
import {
  startInterview,
  getActiveInterview,
  getInterviewHistory,
  submitInterviewAnswer,
  finishInterview,
  scoreInterview,
  getInterviewSession,
} from "../controllers/interviewController.js";
import { authMiddleware, roleMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware, roleMiddleware(["student"]));

router.post("/start", startInterview);
router.get("/active", getActiveInterview);
router.get("/history", getInterviewHistory);
router.post("/:sessionId/answer", submitInterviewAnswer);
router.post("/:sessionId/finish", finishInterview);
router.post("/:sessionId/score", scoreInterview);
router.get("/:sessionId", getInterviewSession);

export default router;
