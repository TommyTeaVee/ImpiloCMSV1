const express = require("express");
const m = require("../controllers/modelsController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();
const staff = [authenticate, requireRole("ADMIN", "EDITOR", "WRITER")];

// CMS → Models (before "/:slug" so "admin" is never read as a slug)
router.get("/admin", ...staff, m.listModelsAdmin);
router.get("/admin/:articleId/profile", ...staff, m.getProfileAdmin);
router.get("/admin/:articleId/preview", ...staff, m.previewModelAdmin);
router.post("/admin/:articleId/instagram", authenticate, requireRole("ADMIN", "EDITOR"), m.syncInstagramAdmin);
router.post("/admin/:articleId/story-photo", authenticate, requireRole("ADMIN", "EDITOR"), m.setStoryPhotoAdmin);
router.put("/admin/:articleId/profile", authenticate, requireRole("ADMIN", "EDITOR"), m.saveProfileAdmin);

// public
router.get("/", m.listModels);
router.get("/:slug", m.getModel);

module.exports = router;
