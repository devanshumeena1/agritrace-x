const express = require("express");
const {
  createOrganization,
  assignUser,
  getOrganizations,
  updateOrganizationStatus,
  getMyOrganization
} = require("../controllers/organizationController");
const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

// Current user's assigned organization
router.get("/me", getMyOrganization);

// List organizations
router.get("/", getOrganizations);

// Admin-only operations
router.post("/", authorize("admin"), createOrganization);
router.patch("/:organizationId/status", authorize("admin"), updateOrganizationStatus);
router.patch("/:organizationId/users/:userId", authorize("admin"), assignUser);

module.exports = router;
