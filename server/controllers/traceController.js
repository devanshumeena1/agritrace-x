
const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");
const Transfer = require("../models/Transfer");

const getBatchTrace = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId })
      .select("batchId crop quantity unit origin status createdAt");

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    const events = await BatchEvent.find({ batchId })
      .select("eventType location description createdAt")
      .sort({ createdAt: 1, _id: 1 });

    const transfers = await Transfer.find({
      batchId,
      status: "Accepted"
    })
      .select(
        "fromParty toParty fromLocation toLocation quantity unit dispatchedAt receivedAt"
      )
      .sort({ dispatchedAt: 1 });

    res.status(200).json({
      success: true,
      data: {
        batch,
        journey: events,
        transfers,
        blockchainVerified: false
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve batch trace"
    });
  }
};

module.exports = { getBatchTrace };
