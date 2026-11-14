
const express = require("express");

const localOnly = (req, res, next) => {
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip)) {
    return res.status(403).json({
      success: false,
      message: "Local requests only"
    });
  }
  next();
};
const {
  anchorBatch,
  verifyBatch
} = require("../controllers/blockchainController");

const router = express.Router();
router.post("/anchor/:batchId", localOnly, anchorBatch);
router.post("/anchor/:batchId", anchorBatch);
router.get("/verify/:batchId", verifyBatch);

module.exports = router;
