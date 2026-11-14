
const express = require("express");

const {
  createOrganization,
  assignUser,
  getOrganizations
} = require("../controllers/organizationController");

const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect, authorize("admin"));

router.post("/", createOrganization);
router.get("/", getOrganizations);

router.patch(
  "/:organizationId/users/:userId",
  assignUser
);

module.exports = router;
