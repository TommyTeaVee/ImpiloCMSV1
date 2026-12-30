const express = require("express");
const { listPartners, createPartner, updatePartner, deletePartner } = require("../controllers/partnerController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

// Partners: staff only
router.get("/", authenticate, requireRole("ADMIN", "EDITOR"), listPartners);
router.post("/", authenticate, requireRole("ADMIN", "EDITOR"), createPartner);
router.patch("/:id", authenticate, requireRole("ADMIN", "EDITOR"), updatePartner);
router.delete("/:id", authenticate, requireRole("ADMIN", "EDITOR"), deletePartner);

module.exports = router;
