import express from "express";
import { authMiddleware, roleMiddleware } from "../middleware/authMiddleware.js";
import {
  getCourses,
  getCourseById,
  enrollInCourse,
  getMyEnrollments,
  scrapeCourses,
  refreshAllCourses,
} from "../controllers/coursesController.js";

const router = express.Router();

router.get("/", authMiddleware, getCourses);
router.get("/enrollments", authMiddleware, roleMiddleware(["student"]), getMyEnrollments);
router.post("/enroll", authMiddleware, roleMiddleware(["student"]), enrollInCourse);
router.post("/scrape", authMiddleware, roleMiddleware(["admin"]), scrapeCourses);
router.post("/refresh", authMiddleware, roleMiddleware(["admin"]), refreshAllCourses);
router.get("/:id", authMiddleware, getCourseById);

export default router;
