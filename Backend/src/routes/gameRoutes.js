const express = require("express");
const { submitScore, getGameLeaderboard } = require("../controllers/gameScoreController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");
const { gameScoreLimiter } = require("../middleware/rateLimits");
const { getAdminOverview, deleteScore, deletePlayerScores } = require("../controllers/gameAdminController");

const router = express.Router();

// Staff: every game's leaderboard and recent runs, and removing bad scores (CMS → Leaderboard).
router.get("/admin/overview", authenticate, requireRole("ADMIN", "EDITOR", "MODERATOR"), getAdminOverview);
router.delete("/admin/scores/:id", authenticate, requireRole("ADMIN", "EDITOR"), deleteScore);
router.delete("/admin/players/:userId", authenticate, requireRole("ADMIN", "EDITOR"), deletePlayerScores);

// Leaderboard of one game: public (the caller's own row is marked when a token is sent).
router.get("/:game/leaderboard", getGameLeaderboard);

// A finished run, sent by the magazine page on the reader's behalf.
router.post(
  "/:game/scores",
  authenticate,
  requireRole("READER", "ADMIN", "EDITOR", "WRITER", "MODERATOR"),
  gameScoreLimiter,
  submitScore
);

module.exports = router;
