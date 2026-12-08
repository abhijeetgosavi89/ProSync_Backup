import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { authMiddleware } from "../middleware/authMiddleware";
import * as forumController from "../controller/forum.controller";

// ═══════════════════════════════════════════════════════════════
// 📋 Forum Routes — Feedback & Suggestions
// ═══════════════════════════════════════════════════════════════

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// ─── Multer config for forum attachments ───
const forumUploadDir = path.join(process.cwd(), "uploads/forum");
if (!fs.existsSync(forumUploadDir)) {
  fs.mkdirSync(forumUploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, forumUploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `forum-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (_req: any, file: any, cb: any) => {
  const allowedMimes = [
    // Images
    "image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml",
    // Videos
    "video/mp4", "video/webm", "video/quicktime",
    // Documents
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${file.mimetype} is not allowed`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 }, // 10MB per file, max 5 files
});

// ─── Routes ───

// Posts CRUD
router.get("/posts", forumController.listPosts);
router.get("/posts/:id", forumController.getPost);
router.post("/posts", upload.array("attachments", 5), forumController.createPost);
router.put("/posts/:id", forumController.editPost);
router.delete("/posts/:id", forumController.deletePost);

// Replies
router.post("/posts/:id/reply", upload.array("attachments", 5), forumController.replyToPost);

// Reactions
router.post("/posts/:id/react", forumController.toggleReaction);

// Admin actions
router.patch("/posts/:id/pin", forumController.togglePin);
router.patch("/posts/:id/resolve", forumController.toggleResolve);
router.patch("/posts/:id/hide", forumController.toggleHide);

// Stats
router.get("/stats", forumController.getStats);

// Feedback & Ideas hub
router.post("/posts/:id/vote", forumController.vote);
router.post("/posts/:id/follow", forumController.follow);
router.patch("/posts/:id/status", forumController.setStatus);
router.patch("/posts/:id/owner", forumController.setOwner);
router.put("/posts/:id/response", forumController.setResponse);
router.post("/posts/:id/release-feedback", forumController.releaseFeedback);
router.post("/posts/:id/track-project", forumController.trackProject);
router.post("/posts/:id/versions", forumController.newVersion);
router.get("/posts/:id/project", forumController.postProject);
router.post("/posts/:id/merge", forumController.merge);
router.get("/similar", forumController.similar);
router.get("/counts", forumController.counts);
router.get("/topics", forumController.listTopics);
router.put("/topics", forumController.saveTopics);
router.get("/roadmap", forumController.roadmap);
router.get("/insights", forumController.insights);
router.get("/releases", forumController.releases);

// Notification Preferences
router.get("/notif-prefs", forumController.getNotifPrefs);
router.put("/notif-prefs", forumController.updateNotifPrefs);

export default router;
