const assert = require("assert");
const mongoose = require("mongoose");
const Inspection = require("../models/Inspection");
const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");
const Organization = require("../models/Organization");
const { createInspection, getInspections } = require("../controllers/inspectionController");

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
  console.log("=== RUNNING PHASE 4 TESTS ===");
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

  // 1. Validation of required fields
  await it("createInspection: should reject missing fields with 400", async () => {
    const req = { body: {}, user: { role: "inspector", name: "Dr. Smith" } };
    const res = mockResponse();
    await createInspection(req, res);
    assert.strictEqual(res.statusCode, 400);
    assert(res.body.message.includes("Please provide all required fields"));
  });

  // 2. Validation of result enum
  await it("createInspection: should reject invalid result enum with 400", async () => {
    const req = {
      body: {
        batchId: "APPLE001",
        inspectionType: "Phytosanitary",
        result: "UnknownVerdict",
        grade: "Grade A",
        remarks: "Looks fine"
      },
      user: { role: "inspector", name: "Dr. Smith" }
    };
    const res = mockResponse();
    await createInspection(req, res);
    assert.strictEqual(res.statusCode, 400);
    assert(res.body.message.includes("Invalid inspection result"));
  });

  // 3. Batch existence check
  await it("createInspection: should return 404 for non-existent batch", async () => {
    const origBatchFindOne = Batch.findOne;
    Batch.findOne = async () => null;

    try {
      const req = {
        body: {
          batchId: "NON_EXISTENT_999",
          inspectionType: "Phytosanitary",
          result: "Passed",
          grade: "Grade A",
          remarks: "All clear"
        },
        user: { role: "inspector", name: "Dr. Smith" },
        organization: { _id: new mongoose.Types.ObjectId(), name: "LabCorp", location: "Loc" }
      };
      const res = mockResponse();
      await createInspection(req, res);
      assert.strictEqual(res.statusCode, 404);
      assert.strictEqual(res.body.message, "Batch not found");
    } finally {
      Batch.findOne = origBatchFindOne;
    }
  });

  // 4. Successful inspection creation & event logging
  await it("createInspection: should record inspection and create timeline event", async () => {
    const origBatchFindOne = Batch.findOne;
    const origInspectionCreate = Inspection.create;
    const origEventCreate = BatchEvent.create;

    let inspectionCreated = null;
    let eventCreated = null;

    Batch.findOne = async () => ({ batchId: "APPLE001", crop: "Apples", origin: "Farm A" });
    Inspection.create = async (doc) => {
      inspectionCreated = { _id: new mongoose.Types.ObjectId(), ...doc };
      return inspectionCreated;
    };
    BatchEvent.create = async (doc) => {
      eventCreated = { _id: new mongoose.Types.ObjectId(), ...doc };
      return eventCreated;
    };

    try {
      const req = {
        body: {
          batchId: "APPLE001",
          inspectionType: "GlobalG.A.P. Standard",
          result: "Passed",
          grade: "Grade A Export",
          remarks: "Sample passed chemical and pesticide test",
          metrics: { moisture: 12.0, defects: 0.2 }
        },
        user: { _id: new mongoose.Types.ObjectId(), role: "inspector", name: "Dr. Jane Auditor" },
        organization: { _id: new mongoose.Types.ObjectId(), name: "AgriAudit Labs", location: "Geneva" }
      };

      const res = mockResponse();
      await createInspection(req, res);

      assert.strictEqual(res.statusCode, 201);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(inspectionCreated.grade, "Grade A Export");
      assert.strictEqual(inspectionCreated.status, "Certified");
      assert.strictEqual(eventCreated.eventType, "Quality Inspected");
      assert(eventCreated.description.includes("GlobalG.A.P. Standard"));
      assert(eventCreated.performedBy.includes("AgriAudit Labs"));
    } finally {
      Batch.findOne = origBatchFindOne;
      Inspection.create = origInspectionCreate;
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
