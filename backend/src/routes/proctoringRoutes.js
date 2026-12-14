import express from "express";
import { authMiddleware, roleMiddleware } from "../middleware/authMiddleware.js";
import {
  startProctoringSession,
  getActiveProctoringSession,
  logProctoringViolation,
  logProctoringEvent,
  finishProctoringSession,
  getProctoringSummary,
} from "../controllers/proctoringController.js";

const router = express.Router();

router.get("/active", authMiddleware, roleMiddleware(["student"]), getActiveProctoringSession);
router.get("/summary/:testId", authMiddleware, roleMiddleware(["student", "admin", "industry"]), getProctoringSummary);
router.post("/start", authMiddleware, roleMiddleware(["student"]), startProctoringSession);
router.post("/violation", authMiddleware, roleMiddleware(["student"]), logProctoringViolation);
router.post("/events", authMiddleware, roleMiddleware(["student"]), logProctoringEvent);
router.post("/finish", authMiddleware, roleMiddleware(["student"]), finishProctoringSession);

export default router;
