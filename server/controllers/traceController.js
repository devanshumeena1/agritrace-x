const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");
const Transfer = require("../models/Transfer");
const Inspection = require("../models/Inspection");
const { contract, contractABI, provider } = require("../config/blockchain");
const { ethers } = require("ethers");

// Hash function matching blockchainController
function getBatchHash(batch) {
  const record = [
    batch.batchId,
    batch.crop,
    batch.quantity.toString(),
    batch.unit,
    batch.origin
  ];

  return ethers.keccak256(
    ethers.toUtf8Bytes(JSON.stringify(record))
  );
}

const getBatchTrace = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId: batchId.trim() })
      .select("batchId crop quantity unit origin status createdAt parentBatchId isCarton cartonIndex cartonCount");

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    // If this is a child carton, also identify parent batch details
    let parentBatch = null;
    let effectiveBatchIdForTimeline = batch.batchId;

    if (batch.parentBatchId) {
      parentBatch = await Batch.findOne({ batchId: batch.parentBatchId })
        .select("batchId crop quantity unit origin status createdAt");
    }

    // Journey events for this batch OR inherited from parent batch
    const eventBatchIds = batch.parentBatchId
      ? [batch.batchId, batch.parentBatchId]
      : [batch.batchId];

    const events = await BatchEvent.find({ batchId: { $in: eventBatchIds } })
      .select("batchId eventType location description performedBy createdAt")
      .sort({ createdAt: 1, _id: 1 });

    const transfers = await Transfer.find({
      batchId: { $in: eventBatchIds },
      status: "Accepted"
    })
      .select(
        "batchId fromParty toParty fromLocation toLocation quantity unit dispatchedAt receivedAt"
      )
      .sort({ dispatchedAt: 1 });

    // Independent quality inspections
    const inspections = await Inspection.find({
      batchId: { $in: eventBatchIds }
    })
      .select("batchId inspectionType result grade metrics remarks evidenceUrl organizationName createdAt status")
      .sort({ createdAt: -1 });

    // Live blockchain verification check
    let blockchainVerified = false;
    let onChainError = null;

    try {
      const targetForHash = parentBatch || batch;
      const recordHash = getBatchHash(targetForHash);
      const encodedId = ethers.id(targetForHash.batchId);

      // Verify against smart contract
      blockchainVerified = await contract.verifyRecord(encodedId, recordHash);
    } catch (bcErr) {
      // RPC or network temporary unavailability
      onChainError = bcErr.message;
      blockchainVerified = false;
    }

    res.status(200).json({
      success: true,
      data: {
        batch,
        parentBatch,
        journey: events,
        transfers,
        inspections,
        blockchainVerified,
        onChainStatus: blockchainVerified ? "VERIFIED" : (onChainError ? "RPC_UNAVAILABLE" : "UNANCHORED")
      }
    });

  } catch (error) {
    console.error("Trace error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to retrieve batch trace"
    });
  }
};

module.exports = { getBatchTrace };
