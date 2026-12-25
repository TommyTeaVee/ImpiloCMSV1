const express = require("express");
const a = require("../controllers/applicationController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");

// CMS → Models → Applications (editors and admins)
const router = express.Router();
router.use(authenticate, requireRole("ADMIN", "EDITOR"));
router.get("/", a.listApplications);
router.get("/:id", a.getApplication);
router.patch("/:id", a.updateApplication);
router.post("/:id/accept", a.acceptApplication);

module.exports = router;
