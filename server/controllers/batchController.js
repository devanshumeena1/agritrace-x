const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");
const Inventory = require("../models/Inventory");
const Organization = require("../models/Organization");

// Create a new agricultural batch
const createBatch = async (req, res) => {
  try {
    const { batchId, crop, quantity, unit, origin } = req.body;

    // Check required fields
    if (!batchId || !crop || quantity === undefined || !origin) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields (batchId, crop, quantity, origin)"
      });
    }

    const numQty = Number(quantity);
    if (!Number.isFinite(numQty) || numQty <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be a positive number"
      });
    }

    // Determine holder organization if authenticated
    let holderName = origin;
    let holderOrgId = null;

    if (req.organization) {
      holderName = req.organization.name;
      holderOrgId = req.organization._id;
    } else if (req.user && req.user.organizationId) {
      const org = await Organization.findById(req.user.organizationId);
      if (org) {
        holderName = org.name;
        holderOrgId = org._id;
      }
    }

    // Create batch in MongoDB
    const batch = await Batch.create({
      batchId: batchId.trim(),
      crop: crop.trim(),
      quantity: numQty,
      unit: unit || "kg",
      origin: origin.trim(),
      status: "Registered"
    });

    // Automatically initialize inventory for the collection center organization
    try {
      await Inventory.create({
        batchId: batch.batchId,
        holder: holderName,
        organizationId: holderOrgId,
        location: origin.trim(),
        quantity: numQty,
        unit: batch.unit
      });
    } catch (invErr) {
      // If inventory already existed, ignore duplicate key error
      if (invErr.code !== 11000) {
        console.error("Auto inventory creation notice:", invErr.message);
      }
    }

    // Record initial Collection event in batch history
    const performer = req.user
      ? `${req.user.name} (${holderName})`
      : holderName;

    try {
      await BatchEvent.create({
        batchId: batch.batchId,
        eventType: "Collected",
        location: origin.trim(),
        description: `Batch registered: ${numQty} ${batch.unit} of ${crop.trim()} collected at ${origin.trim()}`,
        performedBy: performer
      });
    } catch (eventErr) {
      console.error("Auto event creation notice:", eventErr.message);
    }

    res.status(201).json({
      success: true,
      message: "Batch registered successfully",
      data: batch
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Batch ID already exists"
      });
    }

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get all agricultural batches
const getBatches = async (req, res) => {
  try {
    const batches = await Batch.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: batches.length,
      data: batches
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get single batch by ID
const getBatchById = async (req, res) => {
  try {
    const { batchId } = req.params;
    const batch = await Batch.findOne({ batchId: batchId.trim() });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    res.status(200).json({
      success: true,
      data: batch
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  createBatch,
  getBatches,
  getBatchById
};
