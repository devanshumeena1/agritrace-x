
const express = require("express");

const {
  initializeInventory,
  getBatchInventory
} = require("../controllers/inventoryController");

const router = express.Router();

router.post("/initialize", initializeInventory);
router.get("/:batchId", getBatchInventory);

module.exports = router;
