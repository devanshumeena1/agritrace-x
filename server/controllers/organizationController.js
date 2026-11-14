const mongoose = require("mongoose");
const Organization = require("../models/Organization");
const User = require("../models/User");

// Admin creates an approved organization
const createOrganization = async (req, res) => {
  try {
    const { name, type, email, location, status } = req.body || {};

    if (
      !name ||
      !email ||
      !location ||
      ![
        "farmer",
        "collection_center",
        "warehouse",
        "exporter",
        "processor",
        "laboratory"
      ].includes(type)
    ) {
      return res.status(400).json({
        message: "Valid organization details are required"
      });
    }

    const organization = await Organization.create({
      name,
      type,
      email,
      location,
      status: status || "approved",
      createdBy: req.user._id
    });

    return res.status(201).json({
      success: true,
      organization
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({
      message: "Failed to create organization"
    });
  }
};

// Admin assigns an existing user to an organization
const assignUser = async (req, res) => {
  try {
    const { organizationId, userId } = req.params;

    if (
      !mongoose.isValidObjectId(organizationId) ||
      !mongoose.isValidObjectId(userId)
    ) {
      return res.status(400).json({
        message: "Invalid organization or user ID"
      });
    }

    const organization = await Organization.findOne({
      _id: organizationId,
      status: "approved"
    });

    if (!organization) {
      return res.status(404).json({
        message: "Approved organization not found"
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({
        message: "Platform admins cannot be assigned here"
      });
    }

    const roleTypes = {
      farmer: ["farmer"],
      collection_center: ["collection_center"],
      warehouse: ["warehouse"],
      exporter: ["exporter"],
      inspector: ["laboratory"]
    };

    if (!roleTypes[user.role]?.includes(organization.type)) {
      return res.status(400).json({
        message: "User role does not match organization type"
      });
    }

    user.organizationId = organization._id;
    await user.save();

    return res.json({
      success: true,
      message: "User assigned successfully",
      user: {
        id: user._id,
        role: user.role,
        organizationId: user.organizationId
      }
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({
      message: "Failed to assign user"
    });
  }
};

// Admin lists organizations (or operational users list approved ones)
const getOrganizations = async (req, res) => {
  try {
    const filter = {};
    if (req.user && req.user.role !== "admin") {
      filter.status = "approved";
    }

    const organizations = await Organization.find(filter)
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      organizations
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch organizations"
    });
  }
};

// Update organization status (approve / suspend) - Admin only
const updateOrganizationStatus = async (req, res) => {
  try {
    const { organizationId } = req.params;
    const { status } = req.body;

    if (!["pending", "approved", "suspended"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Must be pending, approved, or suspended."
      });
    }

    const organization = await Organization.findByIdAndUpdate(
      organizationId,
      { status },
      { new: true }
    );

    if (!organization) {
      return res.status(404).json({
        message: "Organization not found"
      });
    }

    return res.json({
      success: true,
      message: `Organization status updated to ${status}`,
      organization
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to update organization status"
    });
  }
};

// Operational user gets their own assigned organization
const getMyOrganization = async (req, res) => {
  try {
    if (!req.user.organizationId) {
      return res.status(404).json({
        message: "No organization assigned to this user"
      });
    }

    const organization = await Organization.findById(req.user.organizationId);
    if (!organization) {
      return res.status(404).json({
        message: "Organization not found"
      });
    }

    return res.json({
      success: true,
      organization
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch organization"
    });
  }
};

module.exports = {
  createOrganization,
  assignUser,
  getOrganizations,
  updateOrganizationStatus,
  getMyOrganization
};
