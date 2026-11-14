const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");
const Inventory = require("../models/Inventory");
const Organization = require("../models/Organization");

// Create a new agricultural batch
const createBatch = async (req, res) => {
  try {
    const { batchId, crop, quantity, unit, origin } = req.body;

    // Check required fields
    if (!batchId || !crop || quantity === undefined || !origin) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields (batchId, crop, quantity, origin)"
      });
    }

    const numQty = Number(quantity);
    if (!Number.isFinite(numQty) || numQty <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be a positive number"
      });
    }

    // Determine holder organization if authenticated
    let holderName = origin;
    let holderOrgId = null;

    if (req.organization) {
      holderName = req.organization.name;
      holderOrgId = req.organization._id;
    } else if (req.user && req.user.organizationId) {
      const org = await Organization.findById(req.user.organizationId);
      if (org) {
        holderName = org.name;
        holderOrgId = org._id;
      }
    }

    // Create batch in MongoDB
    const batch = await Batch.create({
      batchId: batchId.trim(),
      crop: crop.trim(),
      quantity: numQty,
      unit: unit || "kg",
      origin: origin.trim(),
      status: "Registered"
    });

    // Automatically initialize inventory for the collection center organization
    try {
      await Inventory.create({
        batchId: batch.batchId,
        holder: holderName,
        organizationId: holderOrgId,
        location: origin.trim(),
        quantity: numQty,
        unit: batch.unit
      });
    } catch (invErr) {
      // If inventory already existed, ignore duplicate key error
      if (invErr.code !== 11000) {
        console.error("Auto inventory creation notice:", invErr.message);
      }
    }

    // Record initial Collection event in batch history
    const performer = req.user
      ? `${req.user.name} (${holderName})`
      : holderName;

    try {
      await BatchEvent.create({
        batchId: batch.batchId,
        eventType: "Collected",
        location: origin.trim(),
        description: `Batch registered: ${numQty} ${batch.unit} of ${crop.trim()} collected at ${origin.trim()}`,
        performedBy: performer
      });
    } catch (eventErr) {
      console.error("Auto event creation notice:", eventErr.message);
    }

    res.status(201).json({
      success: true,
      message: "Batch registered successfully",
      data: batch
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Batch ID already exists"
      });
    }

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Split a parent batch into child cartons (genealogy & packaging)
const splitBatch = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { cartonCount, cartonQuantity, unit } = req.body;

    const count = Number(cartonCount);
    const qtyPerCarton = Number(cartonQuantity);

    if (!Number.isInteger(count) || count <= 0) {
      return res.status(400).json({
        success: false,
        message: "Carton count must be a positive integer"
      });
    }

    if (!Number.isFinite(qtyPerCarton) || qtyPerCarton <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity per carton must be a positive number"
      });
    }

    const totalRequiredQuantity = count * qtyPerCarton;

    const parentBatch = await Batch.findOne({ batchId: batchId.trim() });
    if (!parentBatch) {
      return res.status(404).json({
        success: false,
        message: "Parent batch not found"
      });
    }

    if (parentBatch.isCarton) {
      return res.status(400).json({
        success: false,
        message: "Cannot split a child carton. Only parent batches can be packed into cartons."
      });
    }

    // Determine acting organization
    const org = req.organization;
    const orgName = org ? org.name : (req.user ? req.user.name : "Packer");
    const orgId = org ? org._id : null;

    // Check sender inventory of parent batch
    const parentInvQuery = {
      batchId: parentBatch.batchId,
      $or: [
        ...(orgId ? [{ organizationId: orgId }] : []),
        { holder: { $regex: new RegExp(`^${orgName.trim()}$`, "i") } }
      ]
    };

    const parentInventory = await Inventory.findOne(parentInvQuery);
    if (!parentInventory || parentInventory.quantity < totalRequiredQuantity) {
      const avail = parentInventory ? parentInventory.quantity : 0;
      return res.status(400).json({
        success: false,
        message: `Insufficient inventory to pack cartons. Available: ${avail} ${parentBatch.unit}, required: ${totalRequiredQuantity} ${parentBatch.unit}`
      });
    }

    // Decrement parent inventory
    parentInventory.quantity -= totalRequiredQuantity;
    await parentInventory.save();

    // Create child carton batches
    const childBatches = [];
    const childInventories = [];
    const childEvents = [];

    const padLength = Math.max(2, String(count).length);

    for (let i = 1; i <= count; i++) {
      const cartonId = `${parentBatch.batchId}-C${String(i).padStart(padLength, "0")}`;

      childBatches.push({
        batchId: cartonId,
        crop: parentBatch.crop,
        quantity: qtyPerCarton,
        unit: unit || parentBatch.unit,
        origin: parentBatch.origin,
        status: "Processed",
        parentBatchId: parentBatch.batchId,
        isCarton: true,
        cartonIndex: i,
        cartonCount: count
      });

      childInventories.push({
        batchId: cartonId,
        holder: orgName,
        organizationId: orgId,
        location: parentInventory.location || org?.location || parentBatch.origin,
        quantity: qtyPerCarton,
        unit: unit || parentBatch.unit
      });

      childEvents.push({
        batchId: cartonId,
        eventType: "Processed",
        location: parentInventory.location || org?.location || parentBatch.origin,
        description: `Packed as carton #${i} of ${count} from parent consignment ${parentBatch.batchId}. Net weight: ${qtyPerCarton} ${unit || parentBatch.unit}.`,
        performedBy: `${req.user ? req.user.name : "Packer"} (${orgName})`
      });
    }

    // Insert child batches, inventories, and events
    await Batch.insertMany(childBatches);
    await Inventory.insertMany(childInventories);
    await BatchEvent.insertMany(childEvents);

    // Record processing event on parent batch
    await BatchEvent.create({
      batchId: parentBatch.batchId,
      eventType: "Processed",
      location: parentInventory.location || org?.location || parentBatch.origin,
      description: `Consignment packaged into ${count} serialized cartons of ${qtyPerCarton} ${parentBatch.unit} each (Total ${totalRequiredQuantity} ${parentBatch.unit}). Remaining bulk stock: ${parentInventory.quantity} ${parentBatch.unit}.`,
      performedBy: `${req.user ? req.user.name : "Packer"} (${orgName})`
    });

    return res.status(201).json({
      success: true,
      message: `Parent batch ${parentBatch.batchId} successfully packed into ${count} cartons.`,
      data: {
        parentBatchId: parentBatch.batchId,
        totalCartons: count,
        quantityPerCarton: qtyPerCarton,
        totalQuantityPacked: totalRequiredQuantity,
        remainingParentStock: parentInventory.quantity,
        cartons: childBatches.map(b => b.batchId)
      }
    });

  } catch (error) {
    console.error("Split batch error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to split batch"
    });
  }
};

// Get all agricultural batches
const getBatches = async (req, res) => {
  try {
    const batches = await Batch.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: batches.length,
      data: batches
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get single batch by ID
const getBatchById = async (req, res) => {
  try {
    const { batchId } = req.params;
    const batch = await Batch.findOne({ batchId: batchId.trim() });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    res.status(200).json({
      success: true,
      data: batch
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  createBatch,
  splitBatch,
  getBatches,
  getBatchById
};
