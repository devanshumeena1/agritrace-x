
const { ethers } = require("ethers");
const Batch = require("../models/Batch");
const { provider, contract, contractABI } =
  require("../config/blockchain");

// Hash only stable registration fields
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

// Register a batch hash on Polygon
const anchorBatch = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    if (!process.env.BLOCKCHAIN_PRIVATE_KEY) {
      return res.status(500).json({
        success: false,
        message: "Blockchain signing wallet not configured"
      });
    }

    const wallet = new ethers.Wallet(
      process.env.BLOCKCHAIN_PRIVATE_KEY,
      provider
    );

    const signerContract = new ethers.Contract(
      await contract.getAddress(),
      contractABI,
      wallet
    );

    const encodedBatchId = ethers.id(batchId);
    const recordHash = getBatchHash(batch);

    const transaction = await signerContract.storeRecordHash(
      encodedBatchId,
      recordHash
    );

    const receipt = await transaction.wait();

    res.status(201).json({
      success: true,
      message: "Batch hash anchored on Polygon Amoy",
      data: {
        batchId,
        recordHash,
        transactionHash: transaction.hash,
        blockNumber: receipt.blockNumber
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.shortMessage || error.message
    });
  }
};

// Verify the current MongoDB registration record
const verifyBatch = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    const recordHash = getBatchHash(batch);

    const verified = await contract.verifyRecord(
      ethers.id(batchId),
      recordHash
    );

    res.json({
      success: true,
      batchId,
      blockchainVerified: verified,
      recordHash
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.shortMessage || error.message
    });
  }
};

module.exports = {
  anchorBatch,
  verifyBatch
};
