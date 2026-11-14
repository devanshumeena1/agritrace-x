
const express = require("express");
const {
  login,
  createUser,
  getMe
} = require("../controllers/authController");

const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", login);

// Only an authenticated admin can provision users.
router.post("/users", protect, authorize("admin"), createUser);

router.get("/me", protect, getMe);

module.exports = router;
