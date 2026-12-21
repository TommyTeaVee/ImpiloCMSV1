const express = require("express");
const c = require("../controllers/commentController.js");
const { authenticate, requireRole } = require("../middleware/authMiddleware");
const { commentLimiter, reactLimiter } = require("../middleware/rateLimits");

const router = express.Router();

// Signed-in viewer if there is a valid token, anonymous otherwise (never a 401).
function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();
  const quiet = { status: () => ({ json: () => { req.user = undefined; next(); } }) };
  return authenticate(req, quiet, next);
}
const staff = [authenticate, requireRole(...c.STAFF)];

// ---------- public
router.get("/digest", c.getDigest);
router.get("/counts", c.getCounts);
router.get("/article/:articleId", optionalAuth, c.getArticleComments);

// ---------- readers (every visitor has a reader profile and tag)
router.get("/me", authenticate, c.getCommenter);
router.post("/article/:articleId", authenticate, commentLimiter, c.createComment);
router.post("/:id/like", authenticate, reactLimiter, c.toggleLike);
router.post("/:id/report", authenticate, reactLimiter, c.reportComment);

// ---------- CMS → Comments
router.get("/admin", ...staff, c.adminList);
router.get("/admin/summary", ...staff, c.adminSummary);
router.patch("/admin/:id", ...staff, c.adminUpdate);
router.post("/admin/:id/dismiss-reports", ...staff, c.adminDismissReports);
router.delete("/admin/:id", ...staff, c.adminDelete);

module.exports = router;
