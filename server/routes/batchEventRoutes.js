const express = require("express");
const {
  createBatchEvent,
  getBatchEvents
} = require("../controllers/batchEventController");
const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

// Get batch history (Public / traceability)
router.get("/:batchId", getBatchEvents);

// Add event (Authorized operational actors)
router.post(
  "/",
  protect,
  authorize("collection_center", "warehouse", "inspector", "exporter", "admin"),
  createBatchEvent
);

module.exports = router;
