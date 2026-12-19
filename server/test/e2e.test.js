const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

process.env.JWT_SECRET = process.env.JWT_SECRET || "e2e-secret-key-agritrace";
process.env.CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x0000000000000000000000000000000000000001";
process.env.AMOY_RPC_URL = process.env.AMOY_RPC_URL || "https://rpc-amoy.polygon.technology";
process.env.BLOCKCHAIN_PRIVATE_KEY = process.env.BLOCKCHAIN_PRIVATE_KEY || "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const assert = require("assert");
const http = require("http");
const { Socket } = require("net");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const app = require("../server");
const User = require("../models/User");
const Organization = require("../models/Organization");
const Batch = require("../models/Batch");
const Inventory = require("../models/Inventory");
const Transfer = require("../models/Transfer");
const BatchEvent = require("../models/BatchEvent");
const Inspection = require("../models/Inspection");
const blockchainConfig = require("../config/blockchain");

// In-process HTTP dispatcher for sandboxed testing without TCP network sockets
function makeRequest(method, url, headers = {}, body = null) {
  return new Promise((resolve) => {
    const sock = new Socket();
    const req = new http.IncomingMessage(sock);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries({
        "content-type": "application/json",
        ...headers
      }).map(([k, v]) => [k.toLowerCase(), v])
    );
    req.socket = sock;
    req.connection = sock;

    // Pre-populate body for express.json middleware
    req._body = true;
    req.body = body ? (typeof body === "string" ? JSON.parse(body) : body) : {};

    const res = new http.ServerResponse(req);
    res.assignSocket(sock);

    let out = "";
    res.write = (chunk) => {
      if (chunk) out += chunk.toString();
      return true;
    };
    res.end = (chunk) => {
      if (chunk) out += chunk.toString();
      let parsed = out;
      try {
        parsed = JSON.parse(out);
      } catch (e) {}
      resolve({ status: res.statusCode, headers: res.getHeaders(), body: parsed });
    };

    app(req, res);
    req.push(null);
  });
}

// Generate valid JWT token for a given user
function createTestToken(user) {
  return jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: "1h" });
}

async function runE2ETests() {
  console.log("==================================================");
  console.log("  AGRITRACE X — END-TO-END & SECURITY TEST SUITE  ");
  console.log("==================================================");

  let passed = 0;
  let failed = 0;

  const it = async (desc, fn) => {
    try {
      await fn();
      console.log(`  ✓ ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ ${desc}`);
      console.error(`    ${err.message}`);
      failed++;
    }
  };

  // ----------------------------------------------------
  // SECTION 1: REQUIRED SECURITY TESTS
  // ----------------------------------------------------
  console.log("\n--- SECTION 1: REQUIRED SECURITY TESTS ---");

  // 1. Unauthenticated request -> 401
  await it("Security: Unauthenticated request to protected endpoint returns 401", async () => {
    const res = await makeRequest("POST", "/api/batches", {}, { batchId: "TEST" });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.message, "Authentication required");
  });

  // 2. Invalid JWT -> 401
  await it("Security: Invalid or expired JWT token returns 401", async () => {
    const res = await makeRequest("GET", "/api/transfers", {
      Authorization: "Bearer invalid.token.payload"
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.message, "Invalid or expired token");
  });

  // 3. Unauthorized role -> 403
  await it("Security: Unauthorized role attempting restricted action returns 403", async () => {
    const fakeFarmer = {
      _id: new mongoose.Types.ObjectId(),
      name: "Old McDonald",
      role: "farmer",
      isActive: true,
      organizationId: new mongoose.Types.ObjectId()
    };
    const origFindById = User.findById;
    User.findById = () => ({
      select: () => fakeFarmer,
      populate: () => fakeFarmer,
      then: (resolve) => resolve(fakeFarmer)
    });

    const token = createTestToken(fakeFarmer);
    try {
      // Farmers cannot dispatch warehouse shipments
      const res = await makeRequest("POST", "/api/transfers", {
        Authorization: `Bearer ${token}`
      }, { batchId: "B001", quantity: 10 });
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.message, "Access denied");
    } finally {
      User.findById = origFindById;
    }
  });

  // 4. Suspended organization -> 403 denied
  await it("Security: User belonging to suspended organization is denied with 403", async () => {
    const suspendedOrgId = new mongoose.Types.ObjectId();
    const warehouseUser = {
      _id: new mongoose.Types.ObjectId(),
      name: "Suspended Operator",
      role: "warehouse",
      isActive: true,
      organizationId: suspendedOrgId
    };
    const origUserFindById = User.findById;
    const origOrgFindById = Organization.findById;

    User.findById = () => ({
      select: () => warehouseUser,
      populate: () => warehouseUser,
      then: (resolve) => resolve(warehouseUser)
    });
    Organization.findById = async () => ({
      _id: suspendedOrgId,
      name: "Banned Cold Storage",
      status: "suspended"
    });

    const token = createTestToken(warehouseUser);
    try {
      const res = await makeRequest("POST", "/api/transfers", {
        Authorization: `Bearer ${token}`
      }, { batchId: "B001", quantity: 10 });
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.message, "Organization is suspended");
    } finally {
      User.findById = origUserFindById;
      Organization.findById = origOrgFindById;
    }
  });

  // 5. Wrong organization receiving shipment -> 403
  await it("Security: Wrong organization attempting to receive another org's shipment returns 403", async () => {
    const authorizedOrgId = new mongoose.Types.ObjectId();
    const intruderOrgId = new mongoose.Types.ObjectId();

    const intruderUser = {
      _id: new mongoose.Types.ObjectId(),
      name: "Intruder Op",
      role: "warehouse",
      isActive: true,
      organizationId: intruderOrgId
    };

    const mockTransfer = {
      _id: new mongoose.Types.ObjectId(),
      batchId: "B001",
      toOrganizationId: authorizedOrgId,
      toParty: "Central Warehouse A",
      status: "Pending"
    };

    const origUserFindById = User.findById;
    const origOrgFindById = Organization.findById;
    const origTransferFindById = Transfer.findById;

    User.findById = () => ({
      select: () => intruderUser,
      populate: () => intruderUser,
      then: (resolve) => resolve(intruderUser)
    });
    Organization.findById = async () => ({
      _id: intruderOrgId,
      name: "Warehouse B (Wrong Dest)",
      status: "approved"
    });
    Transfer.findById = async () => mockTransfer;

    const token = createTestToken(intruderUser);
    try {
      const res = await makeRequest("PATCH", `/api/transfers/${mockTransfer._id}/receive`, {
        Authorization: `Bearer ${token}`
      });
      assert.strictEqual(res.status, 403);
      assert(res.body.message.includes("Access denied"));
    } finally {
      User.findById = origUserFindById;
      Organization.findById = origOrgFindById;
      Transfer.findById = origTransferFindById;
    }
  });

  // 6. Duplicate shipment receipt -> 409
  await it("Security: Duplicate receipt of already accepted transfer returns 409 Conflict", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const user = {
      _id: new mongoose.Types.ObjectId(),
      name: "Receiver Op",
      role: "warehouse",
      isActive: true,
      organizationId: orgId
    };
    const mockAcceptedTransfer = {
      _id: new mongoose.Types.ObjectId(),
      batchId: "B001",
      toOrganizationId: orgId,
      toParty: "Warehouse A",
      status: "Accepted" // Already received!
    };

    const origUserFindById = User.findById;
    const origOrgFindById = Organization.findById;
    const origTransferFindById = Transfer.findById;

    User.findById = () => ({
      select: () => user,
      populate: () => user,
      then: (resolve) => resolve(user)
    });
    Organization.findById = async () => ({
      _id: orgId,
      name: "Warehouse A",
      status: "approved"
    });
    Transfer.findById = async () => mockAcceptedTransfer;

    const token = createTestToken(user);
    try {
      const res = await makeRequest("PATCH", `/api/transfers/${mockAcceptedTransfer._id}/receive`, {
        Authorization: `Bearer ${token}`
      });
      assert.strictEqual(res.status, 409);
      assert(res.body.message.includes("already Accepted"));
    } finally {
      User.findById = origUserFindById;
      Organization.findById = origOrgFindById;
      Transfer.findById = origTransferFindById;
    }
  });

  // 7. Insufficient inventory -> 400 rejected
  await it("Security: Dispatching with quantity exceeding available inventory returns 400", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const destOrgId = new mongoose.Types.ObjectId();
    const user = {
      _id: new mongoose.Types.ObjectId(),
      name: "Dispatcher Alice",
      role: "collection_center",
      isActive: true,
      organizationId: orgId
    };

    const origUserFindById = User.findById;
    const origOrgFindById = Organization.findById;
    const origBatchFindOne = Batch.findOne;
    const origInvFindOne = Inventory.findOne;

    User.findById = () => ({
      select: () => user,
      populate: () => user,
      then: (resolve) => resolve(user)
    });
    Organization.findById = async (id) => {
      if (id.toString() === orgId.toString()) return { _id: orgId, name: "Collection Center A", status: "approved", location: "Loc A" };
      return { _id: destOrgId, name: "Warehouse B", status: "approved", location: "Loc B" };
    };
    Batch.findOne = async () => ({ batchId: "B001", crop: "Apples", unit: "kg" });
    // Only 30 kg available in inventory
    Inventory.findOne = async () => ({ batchId: "B001", quantity: 30, holder: "Collection Center A" });

    const token = createTestToken(user);
    try {
      const res = await makeRequest("POST", "/api/transfers", {
        Authorization: `Bearer ${token}`
      }, {
        batchId: "B001",
        toOrganizationId: destOrgId.toString(),
        quantity: 200 // Exceeds 30
      });
      assert.strictEqual(res.status, 400);
      assert(res.body.message.includes("Insufficient inventory"));
    } finally {
      User.findById = origUserFindById;
      Organization.findById = origOrgFindById;
      Batch.findOne = origBatchFindOne;
      Inventory.findOne = origInvFindOne;
    }
  });

  // 8. Invalid batch -> 404
  await it("Security: Requesting non-existent batch returns 404", async () => {
    const origBatchFindOne = Batch.findOne;
    Batch.findOne = () => ({
      select: () => null,
      then: (resolve) => resolve(null)
    });

    try {
      const res = await makeRequest("GET", "/api/trace/MISSING_NON_EXISTENT");
      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.message, "Batch not found");
    } finally {
      Batch.findOne = origBatchFindOne;
    }
  });

  // 9. Duplicate batch creation -> 409
  await it("Security: Creating batch with already existing batchId returns 409 Conflict", async () => {
    const user = {
      _id: new mongoose.Types.ObjectId(),
      name: "Admin User",
      role: "admin",
      isActive: true
    };
    const origUserFindById = User.findById;
    const origBatchCreate = Batch.create;

    User.findById = () => ({
      select: () => user,
      populate: () => user,
      then: (resolve) => resolve(user)
    });
    Batch.create = async () => {
      const duplicateErr = new Error("Duplicate key error");
      duplicateErr.code = 11000;
      throw duplicateErr;
    };

    const token = createTestToken(user);
    try {
      const res = await makeRequest("POST", "/api/batches", {
        Authorization: `Bearer ${token}`
      }, {
        batchId: "EXISTING_BATCH",
        crop: "Wheat",
        quantity: 100,
        origin: "Field"
      });
      assert.strictEqual(res.status, 409);
      assert.strictEqual(res.body.message, "Batch ID already exists");
    } finally {
      User.findById = origUserFindById;
      Batch.create = origBatchCreate;
    }
  });

  // 10. Missing request fields -> 400
  await it("Security: Missing required fields in batch registration returns 400", async () => {
    const user = { _id: new mongoose.Types.ObjectId(), role: "admin", isActive: true };
    const origUserFindById = User.findById;
    User.findById = () => ({
      select: () => user,
      populate: () => user,
      then: (resolve) => resolve(user)
    });

    const token = createTestToken(user);
    try {
      const res = await makeRequest("POST", "/api/batches", {
        Authorization: `Bearer ${token}`
      }, {
        batchId: "B001" // Missing crop, quantity, origin
      });
      assert.strictEqual(res.status, 400);
      assert(res.body.message.includes("Please provide all required fields"));
    } finally {
      User.findById = origUserFindById;
    }
  });

  // 11. Concurrent receipt attempts -> only one succeeds
  await it("Security: Concurrent receipt requests against same pending transfer result in only one success", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const user = {
      _id: new mongoose.Types.ObjectId(),
      name: "Warehouse Receiver",
      role: "warehouse",
      isActive: true,
      organizationId: orgId
    };

    let transferProcessed = false;
    const transferId = new mongoose.Types.ObjectId();

    const origUserFindById = User.findById;
    const origOrgFindById = Organization.findById;
    const origTransferFindById = Transfer.findById;
    const origTransferFindOneAndUpdate = Transfer.findOneAndUpdate;
    const origInvFindOne = Inventory.findOne;
    const origInvCreate = Inventory.create;
    const origBatchFindOneAndUpdate = Batch.findOneAndUpdate;
    const origEventCreate = BatchEvent.create;

    User.findById = () => ({
      select: () => user,
      populate: () => user,
      then: (resolve) => resolve(user)
    });
    Organization.findById = async () => ({ _id: orgId, name: "Warehouse Concurrent", status: "approved" });
    Transfer.findById = async () => ({
      _id: transferId,
      batchId: "B001",
      toOrganizationId: orgId,
      toParty: "Warehouse Concurrent",
      quantity: 50,
      unit: "kg",
      status: transferProcessed ? "Accepted" : "Pending"
    });

    Transfer.findOneAndUpdate = async (q, update) => {
      if (transferProcessed) return null; // Already processed!
      transferProcessed = true;
      return { _id: transferId, status: "Accepted" };
    };

    Inventory.findOne = () => ({ session: () => null, then: (resolve) => resolve(null) });
    Inventory.create = async (doc) => doc;
    Batch.findOneAndUpdate = async () => ({});
    BatchEvent.create = async () => ({});

    const token = createTestToken(user);
    try {
      // Send two concurrent requests
      const [res1, res2] = await Promise.all([
        makeRequest("PATCH", `/api/transfers/${transferId}/receive`, { Authorization: `Bearer ${token}` }),
        makeRequest("PATCH", `/api/transfers/${transferId}/receive`, { Authorization: `Bearer ${token}` })
      ]);

      const statuses = [res1.status, res2.status].sort();
      assert.strictEqual(statuses[0], 200, "One request must succeed with 200");
      assert.strictEqual(statuses[1], 409, "Second concurrent request must fail with 409");
    } finally {
      User.findById = origUserFindById;
      Organization.findById = origOrgFindById;
      Transfer.findById = origTransferFindById;
      Transfer.findOneAndUpdate = origTransferFindOneAndUpdate;
      Inventory.findOne = origInvFindOne;
      Inventory.create = origInvCreate;
      Batch.findOneAndUpdate = origBatchFindOneAndUpdate;
      BatchEvent.create = origEventCreate;
    }
  });

  // ----------------------------------------------------
  // SECTION 2: COMPLETE SUPPLY-CHAIN WORKFLOW
  // ----------------------------------------------------
  console.log("\n--- SECTION 2: COMPLETE SUPPLY-CHAIN LIFECYCLE WORKFLOW ---");

  // In-memory data store simulating database collections
  const db = {
    organizations: [],
    users: [],
    batches: [],
    inventory: [],
    transfers: [],
    events: [],
    inspections: []
  };

  // Mock models to operate on isolated in-memory test store
  const mockMongoose = () => {
    Organization.create = async (doc) => {
      const newOrg = { _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() };
      db.organizations.push(newOrg);
      return newOrg;
    };
    Organization.findById = async (id) => db.organizations.find(o => o._id.toString() === id.toString()) || null;
    Organization.findOne = async (q) => db.organizations.find(o => {
      if (q._id) return o._id.toString() === q._id.toString();
      if (q.name) return o.name.toLowerCase() === (q.name.$regex ? "test" : q.name.toLowerCase());
      return true;
    }) || null;

    User.create = async (doc) => {
      const newUser = { _id: new mongoose.Types.ObjectId(), ...doc, isActive: true, createdAt: new Date() };
      db.users.push(newUser);
      return newUser;
    };
    User.findById = (id) => {
      const found = db.users.find(u => u._id.toString() === id.toString());
      return {
        select: () => found,
        populate: () => {
          if (!found) return null;
          const org = db.organizations.find(o => o._id.toString() === (found.organizationId?._id || found.organizationId)?.toString());
          return { ...found, organizationId: org || null };
        },
        then: (resolve) => resolve(found)
      };
    };

    Batch.create = async (doc) => {
      const newBatch = { _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() };
      db.batches.push(newBatch);
      return newBatch;
    };
    Batch.findOne = (q) => {
      const found = db.batches.find(b => b.batchId === q.batchId);
      return {
        select: () => found,
        then: (resolve) => resolve(found)
      };
    };
    Batch.findOneAndUpdate = async (q, update) => {
      const b = db.batches.find(item => item.batchId === q.batchId);
      if (b && update.$set) Object.assign(b, update.$set);
      return b;
    };
    Batch.insertMany = async (docs) => {
      docs.forEach(d => db.batches.push({ _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date() }));
      return docs;
    };

    Inventory.create = async (docs) => {
      const arr = Array.isArray(docs) ? docs : [docs];
      const res = arr.map(d => {
        const inv = {
          _id: new mongoose.Types.ObjectId(),
          ...d,
          updatedAt: new Date(),
          async save() { return this; }
        };
        db.inventory.push(inv);
        return inv;
      });
      return Array.isArray(docs) ? res : res[0];
    };
    Inventory.findOne = (q) => {
      const found = db.inventory.find(i => {
        if (q.batchId && i.batchId !== q.batchId) return false;
        if (q.$or && Array.isArray(q.$or)) {
          return q.$or.some(cond => {
            if (cond.organizationId && i.organizationId && i.organizationId.toString() === cond.organizationId.toString()) return true;
            if (cond.holder) {
              if (typeof cond.holder === "string" && i.holder.toLowerCase() === cond.holder.toLowerCase()) return true;
              if (cond.holder.$regex && cond.holder.$regex.test(i.holder)) return true;
            }
            return false;
          });
        }
        if (q.organizationId && i.organizationId) {
          return i.organizationId.toString() === q.organizationId.toString();
        }
        if (q.holder) {
          if (typeof q.holder === "string") return i.holder.toLowerCase() === q.holder.toLowerCase();
          if (q.holder.$regex) return q.holder.$regex.test(i.holder);
        }
        return true;
      });
      if (found && !found.save) {
        found.save = async function() { return this; };
      }
      return {
        session: () => found,
        then: (resolve) => resolve(found || null)
      };
    };
    Inventory.findOneAndUpdate = async (q, update) => {
      const qId = q._id?.toString ? q._id.toString() : String(q._id || "");
      const inv = db.inventory.find(i => (
        (qId && i._id.toString() === qId) ||
        (q.batchId && i.batchId === q.batchId)
      ));
      if (inv) {
        if (update.$inc?.quantity) inv.quantity += update.$inc.quantity;
        if (update.$set) Object.assign(inv, update.$set);
        inv.updatedAt = new Date();
      }
      return inv;
    };
    Inventory.insertMany = async (docs) => {
      docs.forEach(d => db.inventory.push({
        _id: new mongoose.Types.ObjectId(),
        ...d,
        updatedAt: new Date(),
        async save() { return this; }
      }));
      return docs;
    };

    Transfer.create = async (docs) => {
      const arr = Array.isArray(docs) ? docs : [docs];
      const res = arr.map(d => {
        const tr = { _id: d._id || new mongoose.Types.ObjectId(), ...d, createdAt: new Date() };
        db.transfers.push(tr);
        return tr;
      });
      return res;
    };
    Transfer.findById = async (id) => db.transfers.find(t => t._id.toString() === id.toString()) || null;
    Transfer.findOneAndUpdate = async (q, update) => {
      const qId = q._id?.toString ? q._id.toString() : String(q._id || "");
      const tr = db.transfers.find(t => t._id.toString() === qId && t.status === q.status);
      if (tr && update.$set) {
        Object.assign(tr, update.$set);
      }
      return tr;
    };
    Transfer.find = () => ({
      populate: () => ({
        populate: () => ({
          sort: () => db.transfers
        })
      }),
      select: () => ({
        sort: () => db.transfers.filter(t => t.status === "Accepted")
      })
    });

    BatchEvent.create = async (docs) => {
      const arr = Array.isArray(docs) ? docs : [docs];
      arr.forEach(d => db.events.push({ _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date() }));
      return arr;
    };
    BatchEvent.find = () => ({
      select: () => ({
        sort: () => db.events
      })
    });
    BatchEvent.insertMany = async (docs) => {
      docs.forEach(d => db.events.push({ _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date() }));
      return docs;
    };

    Inspection.create = async (doc) => {
      const insp = { _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() };
      db.inspections.push(insp);
      return insp;
    };
    Inspection.find = () => ({
      select: () => ({
        sort: () => db.inspections
      }),
      populate: () => ({
        populate: () => ({
          sort: () => db.inspections
        })
      })
    });

    // Blockchain mock returns verified true
    blockchainConfig.contract.verifyRecord = async () => true;
    blockchainConfig.contract.getAddress = async () => "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  };

  mockMongoose();

  let adminToken, ccToken, whToken, inspToken, expToken;
  let ccOrg, whOrg, labOrg, expOrg;
  const testBatchId = "HARVEST-E2E-001";

  // Step 1: Admin creates supply chain organizations
  await it("Workflow Step 1: Admin creates organizations (Collection Center, Warehouse, Lab, Exporter)", async () => {
    const admin = await User.create({ name: "Global Admin", email: "admin@agritrace.io", role: "admin" });
    adminToken = createTestToken(admin);

    ccOrg = await Organization.create({ name: "Salinas Valley Co-op", type: "collection_center", email: "cc@salinas.org", location: "Salinas, CA", status: "approved", createdBy: admin._id });
    whOrg = await Organization.create({ name: "Central Cold Warehouse", type: "warehouse", email: "ops@centralstorage.org", location: "Fresno, CA", status: "approved", createdBy: admin._id });
    labOrg = await Organization.create({ name: "Pacific Quality Labs", type: "laboratory", email: "lab@pacificquality.org", location: "Monterey, CA", status: "approved", createdBy: admin._id });
    expOrg = await Organization.create({ name: "Bay Area Global Exporters", type: "exporter", email: "export@bayarea.org", location: "Oakland Port, CA", status: "approved", createdBy: admin._id });

    assert.strictEqual(db.organizations.length, 4);
  });

  // Step 2: Admin creates employees and assigns them to approved organizations
  await it("Workflow Step 2: Admin assigns employees to approved organizations", async () => {
    const ccUser = await User.create({ name: "Alice Farmer-Lead", email: "alice@salinas.org", role: "collection_center", organizationId: ccOrg._id });
    const whUser = await User.create({ name: "Bob Warehouse-Mgr", email: "bob@centralstorage.org", role: "warehouse", organizationId: whOrg._id });
    const inspUser = await User.create({ name: "Dr. Clara Auditor", email: "clara@pacificquality.org", role: "inspector", organizationId: labOrg._id });
    const expUser = await User.create({ name: "David Export-Head", email: "david@bayarea.org", role: "exporter", organizationId: expOrg._id });

    ccToken = createTestToken(ccUser);
    whToken = createTestToken(whUser);
    inspToken = createTestToken(inspUser);
    expToken = createTestToken(expUser);

    assert.strictEqual(db.users.length, 5); // 1 admin + 4 operational
  });

  // Step 3: Collection Center registers harvest batch
  await it("Workflow Step 3: Collection Center creates batch & initializes inventory", async () => {
    const res = await makeRequest("POST", "/api/batches", {
      Authorization: `Bearer ${ccToken}`
    }, {
      batchId: testBatchId,
      crop: "Organic Fuji Apples",
      quantity: 1000,
      unit: "kg",
      origin: "Salinas Valley Sector 4"
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.batchId, testBatchId);

    // Verify inventory initialized
    const inv = db.inventory.find(i => i.batchId === testBatchId);
    assert.ok(inv, "Inventory must be initialized");
    assert.strictEqual(inv.quantity, 1000);
    assert.strictEqual(inv.holder, ccOrg.name);
  });

  // Step 4: Collection Center dispatches shipment to Central Warehouse
  let transfer1Id = null;
  await it("Workflow Step 4: Collection Center dispatches 500 kg to Central Warehouse", async () => {
    const res = await makeRequest("POST", "/api/transfers", {
      Authorization: `Bearer ${ccToken}`
    }, {
      batchId: testBatchId,
      toOrganizationId: whOrg._id.toString(),
      quantity: 500,
      notes: "Refrigerated freight truck TR-101"
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    transfer1Id = res.body.data._id.toString();

    // Check sender inventory decremented
    const ccInv = db.inventory.find(i => i.batchId === testBatchId && i.holder === ccOrg.name);
    assert.strictEqual(ccInv.quantity, 500, "Sender inventory must be decremented by 500 kg");
  });

  // Step 5: Central Warehouse confirms receipt of shipment
  await it("Workflow Step 5: Central Warehouse confirms receipt & receives 500 kg into inventory", async () => {
    const res = await makeRequest("PATCH", `/api/transfers/${transfer1Id}/receive`, {
      Authorization: `Bearer ${whToken}`
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, "Accepted");

    // Check warehouse received inventory
    const whInv = db.inventory.find(i => i.batchId === testBatchId && i.holder === whOrg.name);
    assert.ok(whInv, "Warehouse inventory must be created/updated");
    assert.strictEqual(whInv.quantity, 500);
  });

  // Step 6: Inspector conducts independent quality inspection
  await it("Workflow Step 6: Inspector certifies quality (Grade A Export)", async () => {
    const res = await makeRequest("POST", "/api/inspections", {
      Authorization: `Bearer ${inspToken}`
    }, {
      batchId: testBatchId,
      inspectionType: "GlobalG.A.P. Standard",
      result: "Passed",
      grade: "Grade A Export Quality",
      metrics: { moisture: 12.2, defects: 0.1, purity: 99.8 },
      remarks: "Zero pesticide residues detected. Fully compliant with export specs.",
      evidenceUrl: "https://ipfs.io/ipfs/bafytest.../report.pdf"
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.grade, "Grade A Export Quality");
    assert.strictEqual(res.body.data.result, "Passed");

    const event = db.events.find(e => e.eventType === "Quality Inspected");
    assert.ok(event, "Quality Inspected event must be recorded on timeline");
  });

  // Step 7: Warehouse dispatches 500 kg to Global Exporter & Exporter receives
  let transfer2Id = null;
  await it("Workflow Step 7: Warehouse dispatches to Exporter and Exporter receives", async () => {
    const dispatchRes = await makeRequest("POST", "/api/transfers", {
      Authorization: `Bearer ${whToken}`
    }, {
      batchId: testBatchId,
      toOrganizationId: expOrg._id.toString(),
      quantity: 500,
      notes: "Transfer to port terminal"
    });
    assert.strictEqual(dispatchRes.status, 201);
    transfer2Id = dispatchRes.body.data._id.toString();

    const receiveRes = await makeRequest("PATCH", `/api/transfers/${transfer2Id}/receive`, {
      Authorization: `Bearer ${expToken}`
    });
    assert.strictEqual(receiveRes.status, 200);

    const expInv = db.inventory.find(i => i.batchId === testBatchId && i.holder === expOrg.name);
    assert.strictEqual(expInv.quantity, 500, "Exporter must hold 500 kg in inventory");
  });

  // Step 8: Exporter packs parent batch into 50 child cartons
  await it("Workflow Step 8: Exporter splits batch into 50 cartons (10 kg each) conserving quantity", async () => {
    const res = await makeRequest("POST", `/api/batches/${testBatchId}/split`, {
      Authorization: `Bearer ${expToken}`
    }, {
      cartonCount: 50,
      cartonQuantity: 10,
      unit: "kg"
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.totalCartons, 50);
    assert.strictEqual(res.body.data.totalQuantityPacked, 500);
    assert.strictEqual(res.body.data.remainingParentStock, 0);

    // Verify child cartons created
    const carton1 = db.batches.find(b => b.batchId === `${testBatchId}-C01`);
    assert.ok(carton1, "Child carton 1 must exist");
    assert.strictEqual(carton1.parentBatchId, testBatchId);
    assert.strictEqual(carton1.isCarton, true);
    assert.strictEqual(carton1.cartonIndex, 1);
    assert.strictEqual(carton1.quantity, 10);

    const carton50 = db.batches.find(b => b.batchId === `${testBatchId}-C50`);
    assert.ok(carton50, "Child carton 50 must exist");
    assert.strictEqual(carton50.cartonIndex, 50);
  });

  // Step 9: Consumer scans child carton QR code on Public Trace Page
  await it("Workflow Step 9: Consumer queries child carton passport without authentication", async () => {
    const res = await makeRequest("GET", `/api/trace/${testBatchId}-C01`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    const data = res.body.data;
    assert.strictEqual(data.batch.batchId, `${testBatchId}-C01`);
    assert.strictEqual(data.batch.parentBatchId, testBatchId);
    assert.strictEqual(data.parentBatch.batchId, testBatchId);

    // Checks timeline, transfers, certifications, and blockchain verification
    assert(data.journey.length >= 4, "Journey must include Collection, Transfer, Inspection, and Processing");
    assert(data.transfers.length >= 2, "Transfers must include accepted transfers");
    assert(data.inspections.length >= 1, "Must include independent quality certification");
    assert.strictEqual(data.inspections[0].grade, "Grade A Export Quality");
    assert.strictEqual(data.blockchainVerified, true, "Must be verified on blockchain");
  });

  console.log("==================================================");
  console.log(`E2E TEST RUN COMPLETED: ${passed} PASSED, ${failed} FAILED.`);
  console.log("==================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runE2ETests().catch((err) => {
  console.error("E2E Test Runner fatal error:", err);
  process.exit(1);
});
