const assert = require("assert");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// Set environment for tests
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-agritrace-x";

const { protect, authorize, requireApprovedOrg } = require("../middleware/authMiddleware");
const User = require("../models/User");
const Organization = require("../models/Organization");
const Batch = require("../models/Batch");
const Transfer = require("../models/Transfer");
const Inventory = require("../models/Inventory");
const BatchEvent = require("../models/BatchEvent");
const { createTransfer, receiveTransfer } = require("../controllers/transferController");

// Helper mock response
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
  console.log("=== RUNNING PHASE 2 TESTS ===");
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

  // 1. protect middleware
  await it("protect: should reject request without Authorization header with 401", async () => {
    const req = { headers: {} };
    const res = mockResponse();
    let nextCalled = false;
    await protect(req, res, () => { nextCalled = true; });
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, "Authentication required");
    assert.strictEqual(nextCalled, false);
  });

  await it("protect: should reject request with invalid JWT with 401", async () => {
    const req = { headers: { authorization: "Bearer invalid.token.here" } };
    const res = mockResponse();
    let nextCalled = false;
    await protect(req, res, () => { nextCalled = true; });
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, "Invalid or expired token");
    assert.strictEqual(nextCalled, false);
  });

  // 2. authorize middleware
  await it("authorize: should reject unauthorized roles with 403", async () => {
    const req = { user: { role: "farmer" } };
    const res = mockResponse();
    let nextCalled = false;
    authorize("collection_center", "warehouse")(req, res, () => { nextCalled = true; });
    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.message, "Access denied");
    assert.strictEqual(nextCalled, false);
  });

  await it("authorize: should allow authorized role", async () => {
    const req = { user: { role: "warehouse" } };
    const res = mockResponse();
    let nextCalled = false;
    authorize("collection_center", "warehouse")(req, res, () => { nextCalled = true; });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(nextCalled, true);
  });

  // 3. requireApprovedOrg middleware
  await it("requireApprovedOrg: should reject user with no organization assigned with 403", async () => {
    const req = { user: { role: "warehouse", organizationId: null } };
    const res = mockResponse();
    let nextCalled = false;
    await requireApprovedOrg(req, res, () => { nextCalled = true; });
    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.message, "User is not assigned to any organization");
    assert.strictEqual(nextCalled, false);
  });

  await it("requireApprovedOrg: should reject suspended organization with 403", async () => {
    const fakeOrgId = new mongoose.Types.ObjectId();
    const originalFindById = Organization.findById;
    Organization.findById = async () => ({ _id: fakeOrgId, name: "Suspended Warehouse", status: "suspended" });

    try {
      const req = { user: { role: "warehouse", organizationId: fakeOrgId } };
      const res = mockResponse();
      let nextCalled = false;
      await requireApprovedOrg(req, res, () => { nextCalled = true; });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.message, "Organization is suspended");
      assert.strictEqual(nextCalled, false);
    } finally {
      Organization.findById = originalFindById;
    }
  });

  await it("requireApprovedOrg: should reject pending organization with 403", async () => {
    const fakeOrgId = new mongoose.Types.ObjectId();
    const originalFindById = Organization.findById;
    Organization.findById = async () => ({ _id: fakeOrgId, name: "Pending Center", status: "pending" });

    try {
      const req = { user: { role: "collection_center", organizationId: fakeOrgId } };
      const res = mockResponse();
      let nextCalled = false;
      await requireApprovedOrg(req, res, () => { nextCalled = true; });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.message, "Organization is pending, approval required");
      assert.strictEqual(nextCalled, false);
    } finally {
      Organization.findById = originalFindById;
    }
  });

  await it("requireApprovedOrg: should attach approved organization and call next()", async () => {
    const fakeOrgId = new mongoose.Types.ObjectId();
    const fakeOrg = { _id: fakeOrgId, name: "Valley Co-op", status: "approved", location: "Sector 4" };
    const originalFindById = Organization.findById;
    Organization.findById = async () => fakeOrg;

    try {
      const req = { user: { role: "collection_center", organizationId: fakeOrgId } };
      const res = mockResponse();
      let nextCalled = false;
      await requireApprovedOrg(req, res, () => { nextCalled = true; });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(nextCalled, true);
      assert.strictEqual(req.organization.name, "Valley Co-op");
    } finally {
      Organization.findById = originalFindById;
    }
  });

  // 4. transferController.createTransfer validation
  await it("createTransfer: should reject missing fields with 400", async () => {
    const req = { body: {}, user: { role: "collection_center" }, organization: { _id: new mongoose.Types.ObjectId(), name: "Org A" } };
    const res = mockResponse();
    await createTransfer(req, res);
    assert.strictEqual(res.statusCode, 400);
  });

  await it("createTransfer: should reject non-positive quantity with 400", async () => {
    const req = {
      body: { batchId: "B001", toParty: "Org B", quantity: -10 },
      user: { role: "collection_center" },
      organization: { _id: new mongoose.Types.ObjectId(), name: "Org A", location: "Loc A" }
    };
    const res = mockResponse();
    await createTransfer(req, res);
    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.message, "Quantity must be a positive number");
  });

  await it("createTransfer: should reject identical sender and receiver with 400", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const req = {
      body: { batchId: "B001", toOrganizationId: orgId, quantity: 50 },
      user: { role: "collection_center" },
      organization: { _id: orgId, name: "Org A", location: "Loc A" }
    };
    const origOrgFindById = Organization.findById;
    Organization.findById = async () => ({ _id: orgId, name: "Org A", status: "approved" });

    try {
      const res = mockResponse();
      await createTransfer(req, res);
      assert.strictEqual(res.statusCode, 400);
      assert.strictEqual(res.body.message, "Sender and receiver must be different organizations");
    } finally {
      Organization.findById = origOrgFindById;
    }
  });

  await it("createTransfer: should reject when inventory is insufficient", async () => {
    const senderId = new mongoose.Types.ObjectId();
    const destId = new mongoose.Types.ObjectId();
    const req = {
      body: { batchId: "B001", toOrganizationId: destId, quantity: 100 },
      user: { role: "collection_center", name: "Alice" },
      organization: { _id: senderId, name: "Center A", location: "North" }
    };

    const origOrgFindById = Organization.findById;
    const origBatchFindOne = Batch.findOne;
    const origInvFindOne = Inventory.findOne;

    Organization.findById = async () => ({ _id: destId, name: "Warehouse B", status: "approved", location: "South" });
    Batch.findOne = async () => ({ batchId: "B001", crop: "Apples", quantity: 500, unit: "kg" });
    Inventory.findOne = async () => ({ batchId: "B001", holder: "Center A", quantity: 20 }); // only 20 available, requesting 100

    try {
      const res = mockResponse();
      await createTransfer(req, res);
      assert.strictEqual(res.statusCode, 400);
      assert(res.body.message.includes("Insufficient inventory"));
    } finally {
      Organization.findById = origOrgFindById;
      Batch.findOne = origBatchFindOne;
      Inventory.findOne = origInvFindOne;
    }
  });

  // 5. transferController.receiveTransfer validation
  await it("receiveTransfer: should reject already accepted transfer with 409", async () => {
    const transferId = new mongoose.Types.ObjectId();
    const origTransferFindById = Transfer.findById;
    Transfer.findById = async () => ({
      _id: transferId,
      status: "Accepted",
      batchId: "B001"
    });

    try {
      const req = {
        params: { id: transferId.toString() },
        user: { role: "warehouse", name: "Bob" },
        organization: { _id: new mongoose.Types.ObjectId(), name: "Warehouse B" }
      };
      const res = mockResponse();
      await receiveTransfer(req, res);
      assert.strictEqual(res.statusCode, 409);
      assert.strictEqual(res.body.message, "Transfer is already Accepted");
    } finally {
      Transfer.findById = origTransferFindById;
    }
  });

  await it("receiveTransfer: should reject recipient organization mismatch with 403", async () => {
    const transferId = new mongoose.Types.ObjectId();
    const designatedDestId = new mongoose.Types.ObjectId();
    const intruderOrgId = new mongoose.Types.ObjectId();

    const origTransferFindById = Transfer.findById;
    Transfer.findById = async () => ({
      _id: transferId,
      status: "Pending",
      batchId: "B001",
      toOrganizationId: designatedDestId,
      toParty: "Central Warehouse"
    });

    try {
      const req = {
        params: { id: transferId.toString() },
        user: { role: "warehouse", name: "Eve" },
        organization: { _id: intruderOrgId, name: "Intruder Warehouse" }
      };
      const res = mockResponse();
      await receiveTransfer(req, res);
      assert.strictEqual(res.statusCode, 403);
      assert(res.body.message.includes("Access denied"));
    } finally {
      Transfer.findById = origTransferFindById;
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error("Test runner error:", err);
  process.exit(1);
});
