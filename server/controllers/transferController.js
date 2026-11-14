
const Batch = require("../models/Batch");
const Transfer = require("../models/Transfer");
const BatchEvent = require("../models/BatchEvent");

// 1. Dispatch a batch
const createTransfer = async (req, res) => {
  try {
    const {
      batchId,
      fromParty,
      toParty,
      fromLocation,
      toLocation,
      quantity,
      unit,
      notes
    } = req.body;

    // Validate required fields
    if (
      !batchId ||
      !fromParty ||
      !toParty ||
      !fromLocation ||
      !toLocation ||
      quantity === undefined ||
      quantity === null
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields"
      });
    }

    if (
      typeof quantity !== "number" ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be a positive number"
      });
    }

    if (fromParty === toParty) {
      return res.status(400).json({
        success: false,
        message: "Sender and receiver must be different"
      });
    }

    // Check whether batch exists
    const batch = await Batch.findOne({ batchId });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    // Check quantity and unit
    const transferUnit = unit || batch.unit;

    if (transferUnit !== batch.unit) {
      return res.status(400).json({
        success: false,
        message: "Transfer unit must match batch unit"
      });
    }

    if (quantity > batch.quantity) {
      return res.status(400).json({
        success: false,
        message: "Transfer quantity exceeds batch quantity"
      });
    }

    // Create transfer
    const transfer = await Transfer.create({
      batchId,
      fromParty,
      toParty,
      fromLocation,
      toLocation,
      quantity,
      unit: transferUnit,
      notes
    });

    // Add dispatch event to batch history
    await BatchEvent.create({
      batchId,
      eventType: "Transferred",
      location: fromLocation,
      description: `${quantity} ${transferUnit} dispatched from ${fromParty} to ${toParty}. Transfer ID: ${transfer._id}`,
      performedBy: fromParty
    });

    res.status(201).json({
      success: true,
      message: "Transfer dispatched. Waiting for receiver confirmation.",
      data: transfer
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// 2. Receiver confirms receipt
const receiveTransfer = async (req, res) => {
  try {
    const { receivedBy } = req.body;

    if (!receivedBy) {
      return res.status(400).json({
        success: false,
        message: "Please provide receiver details"
      });
    }

    const transfer = await Transfer.findById(req.params.id);

    if (!transfer) {
      return res.status(404).json({
        success: false,
        message: "Transfer not found"
      });
    }

    if (transfer.status !== "Pending") {
      return res.status(400).json({
        success: false,
        message: `Transfer is already ${transfer.status}`
      });
    }

    // Confirm receipt
    transfer.status = "Accepted";
    transfer.receivedAt = new Date();
    transfer.receivedBy = receivedBy;

    await transfer.save();

    // Add receipt event to batch history
    await BatchEvent.create({
      batchId: transfer.batchId,
      eventType: "Received",
      location: transfer.toLocation,
      description: `${transfer.quantity} ${transfer.unit} received by ${transfer.toParty}. Transfer ID: ${transfer._id}`,
      performedBy: receivedBy
    });

    res.status(200).json({
      success: true,
      message: "Transfer received successfully",
      data: transfer
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  createTransfer,
  receiveTransfer
};
