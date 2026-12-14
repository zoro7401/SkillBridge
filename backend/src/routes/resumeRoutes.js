import express from "express";
import multer from "multer";
import { uploadResume, analyzeResume, listResumes } from "../controllers/resumeController.js";
import { authMiddleware, roleMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const handleResumeUpload = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "File size exceeds 5 MB limit." });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
};

router.get("/list", authMiddleware, roleMiddleware(["student"]), listResumes);
router.post("/upload", authMiddleware, roleMiddleware(["student"]), handleResumeUpload, uploadResume);
router.post("/analyze", authMiddleware, roleMiddleware(["student"]), analyzeResume);

export default router;
