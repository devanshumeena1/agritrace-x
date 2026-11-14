const assert = require("assert");
const mongoose = require("mongoose");
const Batch = require("../models/Batch");
const Inventory = require("../models/Inventory");
const BatchEvent = require("../models/BatchEvent");
const { splitBatch } = require("../controllers/batchController");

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
  console.log("=== RUNNING PHASE 5 TESTS ===");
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

  // 1. Validation
  await it("splitBatch: should reject invalid carton count with 400", async () => {
    const req = {
      params: { batchId: "APPLE001" },
      body: { cartonCount: -5, cartonQuantity: 10 },
      user: { role: "exporter", name: "Exporter Alice" }
    };
    const res = mockResponse();
    await splitBatch(req, res);
    assert.strictEqual(res.statusCode, 400);
    assert(res.body.message.includes("positive integer"));
  });

  await it("splitBatch: should reject invalid carton quantity with 400", async () => {
    const req = {
      params: { batchId: "APPLE001" },
      body: { cartonCount: 10, cartonQuantity: 0 },
      user: { role: "exporter", name: "Exporter Alice" }
    };
    const res = mockResponse();
    await splitBatch(req, res);
    assert.strictEqual(res.statusCode, 400);
    assert(res.body.message.includes("positive number"));
  });

  // 2. Parent batch existence & child carton rejection
  await it("splitBatch: should return 404 for non-existent parent batch", async () => {
    const origBatchFindOne = Batch.findOne;
    Batch.findOne = async () => null;

    try {
      const req = {
        params: { batchId: "UNKNOWN_999" },
        body: { cartonCount: 10, cartonQuantity: 10 },
        user: { role: "exporter" }
      };
      const res = mockResponse();
      await splitBatch(req, res);
      assert.strictEqual(res.statusCode, 404);
      assert.strictEqual(res.body.message, "Parent batch not found");
    } finally {
      Batch.findOne = origBatchFindOne;
    }
  });

  await it("splitBatch: should reject splitting an already child carton with 400", async () => {
    const origBatchFindOne = Batch.findOne;
    Batch.findOne = async () => ({
      batchId: "APPLE001-C01",
      isCarton: true,
      parentBatchId: "APPLE001"
    });

    try {
      const req = {
        params: { batchId: "APPLE001-C01" },
        body: { cartonCount: 2, cartonQuantity: 5 },
        user: { role: "exporter" }
      };
      const res = mockResponse();
      await splitBatch(req, res);
      assert.strictEqual(res.statusCode, 400);
      assert(res.body.message.includes("Cannot split a child carton"));
    } finally {
      Batch.findOne = origBatchFindOne;
    }
  });

  // 3. Inventory sufficiency check
  await it("splitBatch: should reject if available stock is insufficient", async () => {
    const origBatchFindOne = Batch.findOne;
    const origInvFindOne = Inventory.findOne;

    Batch.findOne = async () => ({
      batchId: "APPLE001",
      crop: "Apples",
      quantity: 500,
      unit: "kg",
      origin: "Orchard A",
      isCarton: false
    });

    // Only 40kg available, but requesting 10 cartons * 10kg = 100kg
    Inventory.findOne = async () => ({
      batchId: "APPLE001",
      holder: "Export Corp",
      quantity: 40
    });

    try {
      const req = {
        params: { batchId: "APPLE001" },
        body: { cartonCount: 10, cartonQuantity: 10 },
        user: { role: "exporter", name: "Exporter Alice" },
        organization: { _id: new mongoose.Types.ObjectId(), name: "Export Corp" }
      };
      const res = mockResponse();
      await splitBatch(req, res);
      assert.strictEqual(res.statusCode, 400);
      assert(res.body.message.includes("Insufficient inventory"));
    } finally {
      Batch.findOne = origBatchFindOne;
      Inventory.findOne = origInvFindOne;
    }
  });

  // 4. Successful split with quantity conservation & genealogy
  await it("splitBatch: should conserve quantity and create child cartons with genealogy links", async () => {
    const origBatchFindOne = Batch.findOne;
    const origInvFindOne = Inventory.findOne;
    const origBatchInsertMany = Batch.insertMany;
    const origInvInsertMany = Inventory.insertMany;
    const origEventInsertMany = BatchEvent.insertMany;
    const origEventCreate = BatchEvent.create;

    let insertedBatches = [];
    let insertedInventories = [];
    let insertedEvents = [];
    let parentEvent = null;

    const mockParentBatch = {
      batchId: "APPLE001",
      crop: "Fuji Apples",
      quantity: 500,
      unit: "kg",
      origin: "Salinas Valley",
      isCarton: false
    };

    const mockParentInv = {
      batchId: "APPLE001",
      holder: "Pacific Export Terminal",
      location: "Oakland Port",
      quantity: 500,
      unit: "kg",
      async save() { return this; }
    };

    Batch.findOne = async () => mockParentBatch;
    Inventory.findOne = async () => mockParentInv;
    Batch.insertMany = async (docs) => { insertedBatches = docs; return docs; };
    Inventory.insertMany = async (docs) => { insertedInventories = docs; return docs; };
    BatchEvent.insertMany = async (docs) => { insertedEvents = docs; return docs; };
    BatchEvent.create = async (doc) => { parentEvent = doc; return doc; };

    try {
      const req = {
        params: { batchId: "APPLE001" },
        body: { cartonCount: 50, cartonQuantity: 10 }, // 50 * 10 = 500kg
        user: { role: "exporter", name: "Bob Packer" },
        organization: { _id: new mongoose.Types.ObjectId(), name: "Pacific Export Terminal", location: "Oakland Port" }
      };
      const res = mockResponse();
      await splitBatch(req, res);

      assert.strictEqual(res.statusCode, 201);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.data.totalCartons, 50);
      assert.strictEqual(res.body.data.totalQuantityPacked, 500);
      assert.strictEqual(res.body.data.remainingParentStock, 0);

      // Verify child cartons
      assert.strictEqual(insertedBatches.length, 50);
      assert.strictEqual(insertedBatches[0].batchId, "APPLE001-C01");
      assert.strictEqual(insertedBatches[0].parentBatchId, "APPLE001");
      assert.strictEqual(insertedBatches[0].isCarton, true);
      assert.strictEqual(insertedBatches[0].cartonIndex, 1);
      assert.strictEqual(insertedBatches[49].batchId, "APPLE001-C50");
      assert.strictEqual(insertedBatches[49].cartonIndex, 50);

      // Verify inventories
      assert.strictEqual(insertedInventories.length, 50);
      assert.strictEqual(insertedInventories[0].quantity, 10);
      assert.strictEqual(insertedInventories[0].holder, "Pacific Export Terminal");

      // Verify parent event
      assert(parentEvent.description.includes("packaged into 50 serialized cartons"));
    } finally {
      Batch.findOne = origBatchFindOne;
      Inventory.findOne = origInvFindOne;
      Batch.insertMany = origBatchInsertMany;
      Inventory.insertMany = origInvInsertMany;
      BatchEvent.insertMany = origEventInsertMany;
      BatchEvent.create = origEventCreate;
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error("Test runner error:", err);
  process.exit(1);
});
