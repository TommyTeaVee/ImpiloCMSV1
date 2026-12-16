const express = require("express");
const { submitScore, getGameLeaderboard } = require("../controllers/gameScoreController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");
const { gameScoreLimiter } = require("../middleware/rateLimits");

const router = express.Router();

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
