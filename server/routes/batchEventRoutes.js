
const express = require("express");

const {
  createBatchEvent,
  getBatchEvents
} = require("../controllers/batchEventController");

const router = express.Router();

// Add event
router.post("/", createBatchEvent);

// Get batch history
router.get("/:batchId", getBatchEvents);

module.exports = router;
