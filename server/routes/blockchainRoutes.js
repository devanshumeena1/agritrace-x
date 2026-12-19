const express = require("express");
const {
  anchorBatch,
  verifyBatch
} = require("../controllers/blockchainController");
const {
  protect,
  authorize,
  requireApprovedOrg
} = require("../middleware/authMiddleware");

const router = express.Router();

// Privileged on-chain anchor operation (Collection center and Admin only)
router.post(
  "/anchor/:batchId",
  protect,
  authorize("collection_center", "admin"),
  requireApprovedOrg,
  anchorBatch
);

// Public on-chain verification query (no login required)
router.get("/verify/:batchId", verifyBatch);

module.exports = router;
