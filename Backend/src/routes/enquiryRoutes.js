const express = require("express");
const { createEnquiry, listEnquiries, updateEnquiry, deleteEnquiry } = require("../controllers/enquiryController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");
const { enquiryLimiter } = require("../middleware/rateLimits");

const router = express.Router();

router.post("/", enquiryLimiter, createEnquiry); // public contact form
router.get("/", authenticate, requireRole("ADMIN", "EDITOR"), listEnquiries);
router.patch("/:id", authenticate, requireRole("ADMIN", "EDITOR"), updateEnquiry);
router.delete("/:id", authenticate, requireRole("ADMIN", "EDITOR"), deleteEnquiry);

module.exports = router;
