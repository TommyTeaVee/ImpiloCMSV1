const express = require("express");
const { listModels, listModelsAdmin } = require("../controllers/modelsController");
const { authenticate, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

// No login required: the public list of published models (co.impilomag.co.za models page)
router.get("/", listModels);

// CMS → Models: drafts and published
router.get("/admin", authenticate, requireRole("ADMIN", "EDITOR", "WRITER"), listModelsAdmin);

module.exports = router;
