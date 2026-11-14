const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");

const createToken = (user) => {
  return jwt.sign(
    { id: user._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: "8h" }
  );
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Email and password are required"
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    }).select("+password").populate("organizationId", "name type location status");

    if (
      !user ||
      !user.isActive ||
      !(await bcrypt.compare(password, user.password))
    ) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    // Check if assigned organization is suspended
    if (user.role !== "admin" && user.organizationId) {
      if (user.organizationId.status === "suspended") {
        return res.status(403).json({
          message: "Your organization is suspended. Access denied."
        });
      }
    }

    return res.json({
      success: true,
      token: createToken(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId?._id || user.organizationId,
        organization: user.organizationId || null
      }
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({
      message: "Login failed"
    });
  }
};

const createUser = async (req, res) => {
  try {
    const { name, email, password, role, organizationId } = req.body;

    const allowedRoles = [
      "farmer",
      "collection_center",
      "warehouse",
      "inspector",
      "exporter"
    ];

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 12 ||
      !allowedRoles.includes(role)
    ) {
      return res.status(400).json({
        message: "Invalid user details, role or password (minimum 12 characters)"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const exists = await User.exists({
      email: normalizedEmail
    });

    if (exists) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role,
      organizationId: organizationId || null
    });

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    console.error("Create user error:", error.message);
    return res.status(500).json({
      message: "Unable to create user"
    });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate("organizationId", "name type location status");
    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId?._id || user.organizationId,
        organization: user.organizationId || null
      }
    });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching user details"
    });
  }
};

// Admin lists all users
const getUsers = async (req, res) => {
  try {
    const users = await User.find()
      .populate("organizationId", "name type status")
      .select("-password")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: users.length,
      users
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch users"
    });
  }
};

module.exports = { login, createUser, getMe, getUsers };
