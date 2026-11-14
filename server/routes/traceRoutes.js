
const express = require("express");
const { getBatchTrace } =
  require("../controllers/traceController");

const router = express.Router();

router.get("/:batchId", getBatchTrace);

module.exports = router;
