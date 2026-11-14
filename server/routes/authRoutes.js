const express = require("express");
const {
  login,
  createUser,
  getMe,
  getUsers
} = require("../controllers/authController");

const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", login);

// Admin-only user management
router.post("/users", protect, authorize("admin"), createUser);
router.get("/users", protect, authorize("admin"), getUsers);

// Current authenticated user
router.get("/me", protect, getMe);

module.exports = router;
