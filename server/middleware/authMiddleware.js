
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");

const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    const token = header.slice(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);

    if (!user || !user.isActive) {
      return res.status(401).json({
        message: "Invalid or inactive user"
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: "Access denied"
      });
    }

    next();
  };
};

// Ensures operational users belong to an active, approved organization
const requireApprovedOrg = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    // Platform admin can operate across organizations or with their assigned org
    if (req.user.role === "admin") {
      if (req.user.organizationId) {
        req.organization = await Organization.findById(req.user.organizationId);
      }
      return next();
    }

    if (!req.user.organizationId) {
      return res.status(403).json({
        message: "User is not assigned to any organization"
      });
    }

    const org = await Organization.findById(req.user.organizationId);

    if (!org) {
      return res.status(403).json({
        message: "Assigned organization not found"
      });
    }

    if (org.status === "suspended") {
      return res.status(403).json({
        message: "Organization is suspended"
      });
    }

    if (org.status !== "approved") {
      return res.status(403).json({
        message: `Organization is ${org.status}, approval required`
      });
    }

    req.organization = org;
    next();
  } catch (error) {
    return res.status(500).json({
      message: "Error verifying organization status"
    });
  }
};

module.exports = { protect, authorize, requireApprovedOrg };
