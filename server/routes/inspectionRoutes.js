const express = require("express");
const {
  createInspection,
  getInspections,
  getInspectionById
} = require("../controllers/inspectionController");
const {
  protect,
  authorize,
  requireApprovedOrg
} = require("../middleware/authMiddleware");

const router = express.Router();

// List inspections (filterable by ?batchId=...)
router.get("/", getInspections);

// Get single inspection
router.get("/:id", getInspectionById);

// Submit new certified inspection
router.post(
  "/",
  protect,
  authorize("inspector", "admin"),
  requireApprovedOrg,
  createInspection
);

module.exports = router;
