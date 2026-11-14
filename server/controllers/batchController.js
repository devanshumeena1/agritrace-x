
const Batch = require("../models/Batch");

// Create a new agricultural batch
const createBatch = async (req, res) => {
  try {
    const { batchId, crop, quantity, unit, origin } = req.body;

    // Check required fields
    if (!batchId || !crop || quantity === undefined || !origin) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields"
      });
    }

    // Create batch in MongoDB
    const batch = await Batch.create({
      batchId,
      crop,
      quantity,
      unit,
      origin
    });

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

module.exports = {
  createBatch,
  getBatches
};
