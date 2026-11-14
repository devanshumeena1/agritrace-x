
const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");

// Add a new event to an existing batch
const createBatchEvent = async (req, res) => {
  try {
    const {
      batchId,
      eventType,
      location,
      description,
      performedBy
    } = req.body;

    const resolvedPerformedBy = performedBy || (req.user ? req.user.name : null);

    // Check required fields
    if (
      !batchId ||
      !eventType ||
      !location ||
      !description ||
      !resolvedPerformedBy
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields"
      });
    }

    // Check whether the batch exists
    const batch = await Batch.findOne({ batchId });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    // Create event
    const event = await BatchEvent.create({
      batchId,
      eventType,
      location,
      description,
      performedBy: resolvedPerformedBy
    });

    res.status(201).json({
      success: true,
      message: "Batch event recorded successfully",
      data: event
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// Get complete history of a batch
const getBatchEvents = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    const events = await BatchEvent.find({ batchId })
      .sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      count: events.length,
      data: events
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  createBatchEvent,
  getBatchEvents
};
