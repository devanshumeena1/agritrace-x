const express = require("express");
const {
  createTransfer,
  receiveTransfer,
  getTransfers,
  getTransferById
} = require("../controllers/transferController");
const {
  protect,
  authorize,
  requireApprovedOrg
} = require("../middleware/authMiddleware");

const router = express.Router();

// All transfer routes require authentication
router.use(protect);

// List transfers (accessible to operational roles and admins)
router.get(
  "/",
  authorize("collection_center", "warehouse", "exporter", "admin"),
  getTransfers
);

// Get a single transfer
router.get(
  "/:id",
  authorize("collection_center", "warehouse", "exporter", "admin"),
  getTransferById
);

// Dispatch a shipment
router.post(
  "/",
  authorize("collection_center", "warehouse", "exporter", "admin"),
  requireApprovedOrg,
  createTransfer
);

// Confirm receipt of a shipment
router.patch(
  "/:id/receive",
  authorize("warehouse", "exporter", "collection_center", "admin"),
  requireApprovedOrg,
  receiveTransfer
);

module.exports = router;
