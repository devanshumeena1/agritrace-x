const Batch = require("../models/Batch");
const Inventory = require("../models/Inventory");
const Organization = require("../models/Organization");

// Initialize inventory for a batch
const initializeInventory = async (req, res) => {
  try {
    const { batchId, holder, location, quantity, unit, organizationId } = req.body;

    // Determine holder organization
    let resolvedHolder = holder;
    let resolvedOrgId = organizationId || (req.user ? req.user.organizationId : null);

    if (req.user && req.user.organizationId) {
      const org = await Organization.findById(req.user.organizationId);
      if (org) {
        resolvedHolder = resolvedHolder || org.name;
        resolvedOrgId = org._id;
      }
    }

    if (!batchId || !resolvedHolder || (!location && !req.user?.organizationId) || quantity == null) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields"
      });
    }

    const batch = await Batch.findOne({ batchId });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    const numQty = Number(quantity);
    if (
      !Number.isFinite(numQty) ||
      numQty <= 0 ||
      numQty > batch.quantity
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory quantity"
      });
    }

    if (unit && unit !== batch.unit) {
      return res.status(400).json({
        success: false,
        message: "Inventory unit must match batch unit"
      });
    }

    const existing = await Inventory.findOne({ batchId, holder: resolvedHolder });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Inventory already initialized for this batch and holder"
      });
    }

    const inventory = await Inventory.create({
      batchId,
      holder: resolvedHolder,
      organizationId: resolvedOrgId || null,
      location: location || batch.origin,
      quantity: numQty,
      unit: unit || batch.unit
    });

    res.status(201).json({
      success: true,
      message: "Inventory initialized successfully",
      data: inventory
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get all inventory (filterable by user organization or all for admin)
const getInventory = async (req, res) => {
  try {
    const query = {};

    if (req.user && req.user.role !== "admin") {
      const orgId = req.user.organizationId;
      if (orgId) {
        const org = await Organization.findById(orgId);
        query.$or = [
          { organizationId: orgId },
          ...(org ? [{ holder: { $regex: new RegExp(`^${org.name.trim()}$`, "i") } }] : [])
        ];
      }
    }

    const inventory = await Inventory.find(query).sort({ updatedAt: -1 });

    res.status(200).json({
      success: true,
      count: inventory.length,
      data: inventory
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get inventory for a specific batch
const getBatchInventory = async (req, res) => {
  try {
    const inventory = await Inventory.find({
      batchId: req.params.batchId
    });

    res.status(200).json({
      success: true,
      count: inventory.length,
      data: inventory
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  initializeInventory,
  getInventory,
  getBatchInventory
};
