const express = require("express");
const p = require("../controllers/prizeController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");
const { reactLimiter } = require("../middleware/rateLimits");

const router = express.Router();
const anyone = ["READER", "ADMIN", "EDITOR", "WRITER", "MODERATOR"];
const staff = [authenticate, requireRole("ADMIN", "EDITOR")]; // they see winners' numbers

// public
router.get("/current", p.getCurrent);

// readers
router.post("/reading/beat", authenticate, requireRole(...anyone), p.readingBeat);
router.get("/me", authenticate, p.getMine);
router.post("/claim/:id", authenticate, reactLimiter, p.claimPrize);

// CMS → Prizes
router.get("/admin/competitions", ...staff, p.adminListCompetitions);
router.post("/admin/competitions", ...staff, p.adminCreateCompetition);
router.patch("/admin/competitions/:id", ...staff, p.adminUpdateCompetition);
router.get("/admin/competitions/:id/standings", ...staff, p.adminStandings);
router.post("/admin/competitions/:id/winners", ...staff, p.adminConfirmWinners);
router.get("/admin/competitions/:id/export.csv", ...staff, p.adminExport);
router.get("/admin/winners", ...staff, p.adminWinners);
router.patch("/admin/winners/:id", ...staff, p.adminUpdateWinner);

module.exports = router;
