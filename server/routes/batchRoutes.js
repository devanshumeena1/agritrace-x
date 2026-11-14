
const express = require("express");

const {
  createBatch,
  getBatches
} = require("../controllers/batchController");

const router = express.Router();

// POST /api/batches - Create a batch
router.post("/", createBatch);

// GET /api/batches - Get all batches
router.get("/", getBatches);

module.exports = router;
