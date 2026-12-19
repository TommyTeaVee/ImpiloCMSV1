const express = require("express");
const { subscribe, unsubscribe, listSubscribers, exportSubscribers, deleteSubscriber } = require("../controllers/subscriberController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");
const { subscribeLimiter } = require("../middleware/rateLimits");

const router = express.Router();

// public
router.post("/", subscribeLimiter, subscribe);
router.get("/unsubscribe", unsubscribe);

// staff
router.get("/", authenticate, requireRole("ADMIN", "EDITOR"), listSubscribers);
router.get("/export", authenticate, requireRole("ADMIN", "EDITOR"), exportSubscribers);
router.delete("/:id", authenticate, requireRole("ADMIN", "EDITOR"), deleteSubscriber);

module.exports = router;
