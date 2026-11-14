
const express = require("express");

const {
  createTransfer,
  receiveTransfer
} = require("../controllers/transferController");
const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();
router.post(
  "/",
  protect,
  authorize("collection_center", "warehouse", "exporter", "admin"),
  createTransfer
);
router.patch(
  "/:id/receive",
  protect,
  authorize("warehouse", "exporter", "collection_center", "admin"),
  receiveTransfer
);
// Dispatch a batch
router.post("/", createTransfer);

// Confirm receipt
router.patch("/:id/receive", receiveTransfer);

module.exports = router;
