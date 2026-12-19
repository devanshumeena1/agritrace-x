const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

process.env.CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x0000000000000000000000000000000000000001";
process.env.AMOY_RPC_URL = process.env.AMOY_RPC_URL || "https://rpc-amoy.polygon.technology";
process.env.BLOCKCHAIN_PRIVATE_KEY = process.env.BLOCKCHAIN_PRIVATE_KEY || "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const assert = require("assert");
const { ethers } = require("ethers");
const mongoose = require("mongoose");
const Batch = require("../models/Batch");
const { anchorBatch, verifyBatch, getBatchHash } = require("../controllers/blockchainController");
const blockchainConfig = require("../config/blockchain");

function mockResponse() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
  return res;
}

async function runTests() {
  console.log("=== RUNNING PHASE 6 TESTS ===");
  let passed = 0;
  let failed = 0;

  function it(desc, fn) {
    return (async () => {
      try {
        await fn();
        console.log(`  ✓ ${desc}`);
        passed++;
      } catch (err) {
        console.error(`  ✗ ${desc}`);
        console.error(`    ${err.message}`);
        failed++;
      }
    })();
  }

  // 1. Exact hashing algorithm preservation
  await it("getBatchHash: should maintain exact keccak256 serialization and algorithm", async () => {
    const testBatch = {
      batchId: "APPLE001",
      crop: "Fuji Apples",
      quantity: 500,
      unit: "kg",
      origin: "Salinas Valley"
    };

    const expectedRecord = [
      "APPLE001",
      "Fuji Apples",
      "500",
      "kg",
      "Salinas Valley"
    ];
    const expectedHash = ethers.keccak256(
      ethers.toUtf8Bytes(JSON.stringify(expectedRecord))
    );

    const actualHash = getBatchHash(testBatch);
    assert.strictEqual(actualHash, expectedHash);
    assert.strictEqual(typeof actualHash, "string");
    assert(actualHash.startsWith("0x"));
  });

  // 2. anchorBatch non-existent batch
  await it("anchorBatch: should return 404 for non-existent batch", async () => {
    const origFindOne = Batch.findOne;
    Batch.findOne = async () => null;

    try {
      const req = {
        params: { batchId: "MISSING_BATCH" },
        user: { role: "collection_center" },
        organization: { name: "Org" }
      };
      const res = mockResponse();
      await anchorBatch(req, res);
      assert.strictEqual(res.statusCode, 404);
      assert.strictEqual(res.body.message, "Batch not found");
    } finally {
      Batch.findOne = origFindOne;
    }
  });

  // 3. anchorBatch prevents duplicate on-chain submission
  await it("anchorBatch: should reject duplicate anchor with 409 if already verified on-chain", async () => {
    const origFindOne = Batch.findOne;
    const origVerifyRecord = blockchainConfig.contract.verifyRecord;

    Batch.findOne = async () => ({
      batchId: "APPLE001",
      crop: "Apples",
      quantity: 100,
      unit: "kg",
      origin: "Valley",
      txHash: "0x123abc"
    });
    blockchainConfig.contract.verifyRecord = async () => true;

    try {
      const req = {
        params: { batchId: "APPLE001" },
        user: { role: "collection_center" },
        organization: { name: "Org" }
      };
      const res = mockResponse();
      await anchorBatch(req, res);
      assert.strictEqual(res.statusCode, 409);
      assert(res.body.message.includes("already anchored"));
    } finally {
      Batch.findOne = origFindOne;
      blockchainConfig.contract.verifyRecord = origVerifyRecord;
    }
  });

  // 4. verifyBatch returns accurate verification status
  await it("verifyBatch: should return verified=true when contract confirms record", async () => {
    const origFindOne = Batch.findOne;
    const origVerifyRecord = blockchainConfig.contract.verifyRecord;

    Batch.findOne = async () => ({
      batchId: "APPLE001",
      crop: "Apples",
      quantity: 100,
      unit: "kg",
      origin: "Valley"
    });
    blockchainConfig.contract.verifyRecord = async () => true;

    try {
      const req = { params: { batchId: "APPLE001" } };
      const res = mockResponse();
      await verifyBatch(req, res);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.blockchainVerified, true);
      assert.strictEqual(res.body.status, "VERIFIED");
    } finally {
      Batch.findOne = origFindOne;
      blockchainConfig.contract.verifyRecord = origVerifyRecord;
    }
  });

  await it("verifyBatch: should return verified=false when unanchored", async () => {
    const origFindOne = Batch.findOne;
    const origVerifyRecord = blockchainConfig.contract.verifyRecord;

    Batch.findOne = async () => ({
      batchId: "UNANCHORED_BATCH",
      crop: "Oranges",
      quantity: 50,
      unit: "kg",
      origin: "Florida"
    });
    blockchainConfig.contract.verifyRecord = async () => false;

    try {
      const req = { params: { batchId: "UNANCHORED_BATCH" } };
      const res = mockResponse();
      await verifyBatch(req, res);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.blockchainVerified, false);
      assert.strictEqual(res.body.status, "UNANCHORED");
    } finally {
      Batch.findOne = origFindOne;
      blockchainConfig.contract.verifyRecord = origVerifyRecord;
    }
  });

  await it("verifyBatch: should return 503 and not falsely verify on RPC failure", async () => {
    const origFindOne = Batch.findOne;
    const origVerifyRecord = blockchainConfig.contract.verifyRecord;

    Batch.findOne = async () => ({
      batchId: "RPC_FAIL_BATCH",
      crop: "Wheat",
      quantity: 200,
      unit: "kg",
      origin: "Kansas"
    });
    blockchainConfig.contract.verifyRecord = async () => {
      throw new Error("RPC network connection timeout");
    };

    try {
      const req = { params: { batchId: "RPC_FAIL_BATCH" } };
      const res = mockResponse();
      await verifyBatch(req, res);
      assert.strictEqual(res.statusCode, 503);
      assert.strictEqual(res.body.blockchainVerified, false);
      assert.strictEqual(res.body.status, "RPC_UNAVAILABLE");
    } finally {
      Batch.findOne = origFindOne;
      blockchainConfig.contract.verifyRecord = origVerifyRecord;
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error("Test runner error:", err);
  process.exit(1);
});
