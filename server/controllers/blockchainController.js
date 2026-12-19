const { ethers } = require("ethers");
const Batch = require("../models/Batch");
const { provider, contract, contractABI } = require("../config/blockchain");

// Hash only stable registration fields - CRITICAL: Must not be altered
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

// Register a batch hash on Polygon Amoy
const anchorBatch = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId: batchId.trim() });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    if (!process.env.BLOCKCHAIN_PRIVATE_KEY) {
      return res.status(500).json({
        success: false,
        message: "Blockchain signing wallet not configured on server"
      });
    }

    if (!provider || !process.env.AMOY_RPC_URL || !process.env.CONTRACT_ADDRESS) {
      return res.status(503).json({
        success: false,
        message: "Blockchain RPC or contract address is not configured on server"
      });
    }

    const encodedBatchId = ethers.id(batch.batchId);
    const recordHash = getBatchHash(batch);

    // Check if already anchored on chain before spending gas
    try {
      const isAlreadyAnchored = await contract.verifyRecord(encodedBatchId, recordHash);
      if (isAlreadyAnchored) {
        return res.status(409).json({
          success: false,
          message: "Batch is already anchored on Polygon Amoy blockchain",
          data: {
            batchId: batch.batchId,
            recordHash,
            transactionHash: batch.txHash || "On-chain record verified",
            alreadyAnchored: true
          }
        });
      }
    } catch (checkErr) {
      // If RPC check fails, proceed with submission attempt or handle accordingly
      console.warn("Pre-anchor check warning:", checkErr.message);
    }

    const wallet = new ethers.Wallet(
      process.env.BLOCKCHAIN_PRIVATE_KEY,
      provider
    );

    const contractAddress = await contract.getAddress();
    const signerContract = new ethers.Contract(
      contractAddress,
      contractABI,
      wallet
    );

    const transaction = await signerContract.storeRecordHash(
      encodedBatchId,
      recordHash
    );

    const receipt = await transaction.wait();

    // Cache transaction hash on Batch record
    batch.txHash = transaction.hash;
    await batch.save();

    return res.status(201).json({
      success: true,
      message: "Batch hash anchored successfully on Polygon Amoy",
      data: {
        batchId: batch.batchId,
        recordHash,
        transactionHash: transaction.hash,
        blockNumber: receipt.blockNumber,
        contractAddress
      }
    });

  } catch (error) {
    console.error("Anchor batch error:", error);

    const errorMsg = error.shortMessage || error.message || "";
    if (errorMsg.includes("Batch already registered")) {
      return res.status(409).json({
        success: false,
        message: "Batch already registered on smart contract"
      });
    }

    if (errorMsg.includes("Only owner can submit")) {
      return res.status(403).json({
        success: false,
        message: "Server signing wallet is not authorized as the contract owner"
      });
    }

    // RPC or network connection error
    if (errorMsg.includes("could not detect network") || errorMsg.includes("timeout") || error.code === "NETWORK_ERROR") {
      return res.status(503).json({
        success: false,
        message: "Polygon Amoy RPC network is temporarily unavailable. Please retry shortly."
      });
    }

    return res.status(500).json({
      success: false,
      message: errorMsg || "Failed to anchor batch on blockchain"
    });
  }
};

// Verify the current MongoDB registration record against Polygon smart contract
const verifyBatch = async (req, res) => {
  try {
    const { batchId } = req.params;

    const batch = await Batch.findOne({ batchId: batchId.trim() });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    // For cartons, verify parent batch registration if carton itself is unanchored
    const targetBatch = batch.parentBatchId
      ? (await Batch.findOne({ batchId: batch.parentBatchId })) || batch
      : batch;

    const recordHash = getBatchHash(targetBatch);
    const encodedId = ethers.id(targetBatch.batchId);

    try {
      const verified = await contract.verifyRecord(encodedId, recordHash);

      return res.json({
        success: true,
        batchId: batch.batchId,
        targetBatchId: targetBatch.batchId,
        blockchainVerified: verified,
        status: verified ? "VERIFIED" : "UNANCHORED",
        recordHash,
        txHash: batch.txHash || targetBatch.txHash || null,
        network: "Polygon Amoy (Chain ID 80002)"
      });
    } catch (rpcErr) {
      console.warn("Verify RPC warning:", rpcErr.message);
      return res.status(503).json({
        success: false,
        batchId: batch.batchId,
        blockchainVerified: false,
        status: "RPC_UNAVAILABLE",
        message: "Polygon Amoy RPC node is temporarily unreachable. Verification could not be verified.",
        error: rpcErr.message
      });
    }

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.shortMessage || error.message || "Failed to verify batch"
    });
  }
};

module.exports = {
  anchorBatch,
  verifyBatch,
  getBatchHash
};
