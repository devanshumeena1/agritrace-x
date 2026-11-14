const express = require("express");
const {
  createBatch,
  splitBatch,
  getBatches,
  getBatchById
} = require("../controllers/batchController");
const {
  protect,
  authorize,
  requireApprovedOrg
} = require("../middleware/authMiddleware");

const router = express.Router();

// Public / general batch list and single batch retrieval
router.get("/", getBatches);
router.get("/:batchId", getBatchById);

// Create a batch (Collection centers and Admin)
router.post(
  "/",
  protect,
  authorize("collection_center", "admin"),
  requireApprovedOrg,
  createBatch
);

// Split parent batch into child cartons (Exporter, Collection Center, Warehouse, Admin)
router.post(
  "/:batchId/split",
  protect,
  authorize("exporter", "collection_center", "warehouse", "admin"),
  requireApprovedOrg,
  splitBatch
);

module.exports = router;
