
const Batch = require("../models/Batch");
const Inventory = require("../models/Inventory");

// Initialize inventory for a batch
const initializeInventory = async (req, res) => {
  try {
    const { batchId, holder, location, quantity, unit } = req.body;

    if (!batchId || !holder || !location || quantity == null) {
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

    if (
      typeof quantity !== "number" ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > batch.quantity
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

    const existing = await Inventory.findOne({ batchId });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Inventory already initialized for this batch"
      });
    }

    const inventory = await Inventory.create({
      batchId,
      holder,
      location,
      quantity,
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


// Get inventory for a batch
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
  getBatchInventory
};
