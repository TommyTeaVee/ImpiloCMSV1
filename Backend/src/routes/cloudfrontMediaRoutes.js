const express = require("express");

const {
  listMediaFolder,
  mediaThumb
} = require("../controllers/cloudFrontMediaController");

const {
  authenticate,
  requireRole
} = require("../middleware/authMiddleware");

const router = express.Router();

// ==================================================
// LIST MEDIA FOLDER
// ==================================================

router.get(
  "/folder",
  authenticate,
  requireRole(
    "ADMIN",
    "EDITOR",
    "WRITER"
  ),
  listMediaFolder
);

// ==================================================
// SMALL PREVIEW OF ONE IMAGE
// Public on purpose: <img> tags can't send a login, and the
// originals are public on R2 anyway. Previews are made once.
// ==================================================

router.get("/thumb", mediaThumb);

module.exports = router;