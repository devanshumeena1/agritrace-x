const express = require("express");
const {
  initializeInventory,
  getInventory,
  getBatchInventory
} = require("../controllers/inventoryController");
const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

// List current organization inventory (or all for admin)
router.get("/", protect, getInventory);

// Initialize inventory for a batch
router.post(
  "/initialize",
  protect,
  authorize("collection_center", "warehouse", "admin"),
  initializeInventory
);

// Get inventory for a specific batch (can remain open or protected)
router.get("/:batchId", getBatchInventory);

module.exports = router;
