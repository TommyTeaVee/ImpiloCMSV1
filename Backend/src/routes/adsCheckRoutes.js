const express = require("express");
const { getLastCheck, runAdsCheck } = require("../controllers/adsCheckController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

// Ads readiness (a rehearsal of the AdSense site review), staff only
router.get("/", authenticate, requireRole("ADMIN", "EDITOR"), getLastCheck);
router.post("/run", authenticate, requireRole("ADMIN", "EDITOR"), runAdsCheck);

module.exports = router;
