const mongoose = require("mongoose");
const Batch = require("../models/Batch");
const Transfer = require("../models/Transfer");
const BatchEvent = require("../models/BatchEvent");
const Inventory = require("../models/Inventory");
const Organization = require("../models/Organization");

// Transaction runner that uses sessions when supported (replica set)
// and falls back gracefully on standalone instances without replica sets.
const runTransaction = async (workFn) => {
  let session = null;
  try {
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      session = await mongoose.startSession();
    } else {
      return await workFn(null);
    }
  } catch (err) {
    // If sessions are not supported at all by the connection
    return await workFn(null);
  }

  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await workFn(session);
      });
      return result;
    } catch (txError) {
      // Check if the error is due to MongoDB running as standalone (no replica set)
      const isStandaloneError =
        txError.message &&
        (txError.message.includes("replica set") ||
          txError.message.includes("Transaction numbers are only allowed") ||
          txError.code === 20);

      if (isStandaloneError) {
        // Fall back to executing without session
        return await workFn(null);
      }
      throw txError;
    }
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// 1. Dispatch a batch / shipment
const createTransfer = async (req, res) => {
  try {
    const {
      batchId,
      toOrganizationId,
      toParty,
      toLocation,
      fromLocation,
      quantity,
      unit,
      notes
    } = req.body;

    // Validate required fields
    if (!batchId || (!toOrganizationId && !toParty) || quantity === undefined || quantity === null) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields (batchId, recipient organization/party, quantity)"
      });
    }

    const numericQuantity = Number(quantity);
    if (!Number.isFinite(numericQuantity) || numericQuantity <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be a positive number"
      });
    }

    // Determine sender organization from authenticated user
    let senderOrg = req.organization;
    if (!senderOrg && req.user && req.user.role === "admin" && req.body.fromOrganizationId) {
      senderOrg = await Organization.findById(req.body.fromOrganizationId);
    }

    if (!senderOrg && req.user && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "User must belong to an approved organization to dispatch shipments"
      });
    }

    const senderPartyName = senderOrg ? senderOrg.name : (req.body.fromParty || "Platform Administrator");
    const senderOrgId = senderOrg ? senderOrg._id : null;
    const resolvedFromLocation = fromLocation || (senderOrg ? senderOrg.location : "Headquarters");

    // Resolve destination organization
    let destOrg = null;
    if (toOrganizationId) {
      destOrg = await Organization.findById(toOrganizationId);
      if (!destOrg) {
        return res.status(404).json({
          success: false,
          message: "Destination organization not found"
        });
      }
      if (destOrg.status !== "approved") {
        return res.status(400).json({
          success: false,
          message: `Destination organization is ${destOrg.status}. Shipments can only be sent to approved organizations.`
        });
      }
    } else if (toParty) {
      destOrg = await Organization.findOne({
        name: { $regex: new RegExp(`^${toParty.trim()}$`, "i") }
      });
    }

    const resolvedToParty = destOrg ? destOrg.name : toParty.trim();
    const destOrgId = destOrg ? destOrg._id : null;
    const resolvedToLocation = toLocation || (destOrg ? destOrg.location : "Destination");

    // Prevent sender and receiver from being identical
    if (
      (senderOrgId && destOrgId && senderOrgId.toString() === destOrgId.toString()) ||
      senderPartyName.toLowerCase() === resolvedToParty.toLowerCase()
    ) {
      return res.status(400).json({
        success: false,
        message: "Sender and receiver must be different organizations"
      });
    }

    // Check whether batch exists
    const batch = await Batch.findOne({ batchId });
    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    const transferUnit = unit || batch.unit;
    if (transferUnit !== batch.unit) {
      return res.status(400).json({
        success: false,
        message: `Transfer unit (${transferUnit}) must match batch unit (${batch.unit})`
      });
    }

    // Check sender inventory
    const inventoryQuery = {
      batchId,
      $or: [
        ...(senderOrgId ? [{ organizationId: senderOrgId }] : []),
        { holder: { $regex: new RegExp(`^${senderPartyName.trim()}$`, "i") } }
      ]
    };

    const senderInventory = await Inventory.findOne(inventoryQuery);

    if (!senderInventory || senderInventory.quantity < numericQuantity) {
      const available = senderInventory ? senderInventory.quantity : 0;
      return res.status(400).json({
        success: false,
        message: `Insufficient inventory. Available: ${available} ${batch.unit}, requested: ${numericQuantity} ${batch.unit}`
      });
    }

    // Execute atomic/transactional updates:
    // 1. Decrement sender inventory
    // 2. Create transfer in "Pending" status
    // 3. Update batch status to "In Transit"
    // 4. Create "Transferred" BatchEvent
    const result = await runTransaction(async (session) => {
      const opts = session ? { session } : {};

      // 1. Decrement sender inventory
      const updatedInventory = await Inventory.findOneAndUpdate(
        {
          _id: senderInventory._id,
          quantity: { $gte: numericQuantity }
        },
        {
          $inc: { quantity: -numericQuantity }
        },
        { new: true, ...opts }
      );

      if (!updatedInventory) {
        throw new Error("INSUFFICIENT_INVENTORY");
      }

      // 2. Create Transfer record
      const [transfer] = await Transfer.create(
        [
          {
            batchId,
            fromParty: senderPartyName,
            fromOrganizationId: senderOrgId,
            toParty: resolvedToParty,
            toOrganizationId: destOrgId,
            fromLocation: resolvedFromLocation,
            toLocation: resolvedToLocation,
            quantity: numericQuantity,
            unit: transferUnit,
            status: "Pending",
            notes: notes ? notes.trim() : undefined,
            dispatchedAt: new Date()
          }
        ],
        opts
      );

      // 3. Update batch status
      await Batch.findOneAndUpdate(
        { batchId },
        { $set: { status: "In Transit" } },
        opts
      );

      // 4. Record dispatch event
      const performer = req.user
        ? `${req.user.name} (${senderPartyName})`
        : senderPartyName;

      await BatchEvent.create(
        [
          {
            batchId,
            eventType: "Transferred",
            location: resolvedFromLocation,
            description: `${numericQuantity} ${transferUnit} dispatched from ${senderPartyName} to ${resolvedToParty}. Transfer ID: ${transfer._id}`,
            performedBy: performer
          }
        ],
        opts
      );

      return transfer;
    });

    return res.status(201).json({
      success: true,
      message: "Transfer dispatched. Waiting for receiver confirmation.",
      data: result
    });
  } catch (error) {
    if (error.message === "INSUFFICIENT_INVENTORY") {
      return res.status(400).json({
        success: false,
        message: "Inventory was modified concurrently. Insufficient stock remaining."
      });
    }

    console.error("Create transfer error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to dispatch transfer"
    });
  }
};

// 2. Receiver confirms receipt of shipment
const receiveTransfer = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transfer ID"
      });
    }

    const transfer = await Transfer.findById(id);

    if (!transfer) {
      return res.status(404).json({
        success: false,
        message: "Transfer not found"
      });
    }

    // Double receipt check
    if (transfer.status !== "Pending") {
      return res.status(409).json({
        success: false,
        message: `Transfer is already ${transfer.status}`
      });
    }

    // Verify recipient authorization
    const receiverOrg = req.organization;
    const isAdmin = req.user && req.user.role === "admin";

    if (!isAdmin) {
      if (!receiverOrg) {
        return res.status(403).json({
          success: false,
          message: "User must belong to an approved organization to receive shipments"
        });
      }

      // Check organization ID match or name match
      const orgIdMatch =
        transfer.toOrganizationId &&
        transfer.toOrganizationId.toString() === receiverOrg._id.toString();

      const orgNameMatch =
        transfer.toParty &&
        transfer.toParty.trim().toLowerCase() === receiverOrg.name.trim().toLowerCase();

      if (!orgIdMatch && !orgNameMatch) {
        return res.status(403).json({
          success: false,
          message: `Access denied. This shipment is designated for ${transfer.toParty}.`
        });
      }
    }

    const receiverName = receiverOrg ? receiverOrg.name : transfer.toParty;
    const receiverOrgId = receiverOrg ? receiverOrg._id : transfer.toOrganizationId;
    const performer = req.user
      ? `${req.user.name} (${receiverName})`
      : (req.body.receivedBy || receiverName);

    // Execute atomic/transactional receipt:
    // 1. Transition transfer status to "Accepted"
    // 2. Increment or create recipient inventory
    // 3. Update batch status
    // 4. Record "Received" BatchEvent
    const updatedTransfer = await runTransaction(async (session) => {
      const opts = session ? { session } : {};

      // 1. Atomic status transition: only succeeds if still Pending
      const accepted = await Transfer.findOneAndUpdate(
        { _id: transfer._id, status: "Pending" },
        {
          $set: {
            status: "Accepted",
            receivedAt: new Date(),
            receivedBy: performer
          }
        },
        { new: true, ...opts }
      );

      if (!accepted) {
        throw new Error("ALREADY_PROCESSED");
      }

      // 2. Update or create recipient inventory
      const existingReceiverInv = await Inventory.findOne({
        batchId: transfer.batchId,
        $or: [
          ...(receiverOrgId ? [{ organizationId: receiverOrgId }] : []),
          { holder: { $regex: new RegExp(`^${receiverName.trim()}$`, "i") } }
        ]
      }).session(session || null);

      if (existingReceiverInv) {
        await Inventory.findOneAndUpdate(
          { _id: existingReceiverInv._id },
          {
            $inc: { quantity: transfer.quantity },
            $set: {
              location: transfer.toLocation,
              ...(receiverOrgId ? { organizationId: receiverOrgId } : {})
            }
          },
          opts
        );
      } else {
        await Inventory.create(
          [
            {
              batchId: transfer.batchId,
              holder: receiverName,
              organizationId: receiverOrgId || null,
              location: transfer.toLocation,
              quantity: transfer.quantity,
              unit: transfer.unit
            }
          ],
          opts
        );
      }

      // 3. Update batch status
      const nextBatchStatus =
        receiverOrg?.type === "warehouse" ? "At Warehouse" :
        receiverOrg?.type === "exporter" ? "At Warehouse" :
        "At Warehouse";

      await Batch.findOneAndUpdate(
        { batchId: transfer.batchId },
        { $set: { status: nextBatchStatus } },
        opts
      );

      // 4. Record receipt event
      await BatchEvent.create(
        [
          {
            batchId: transfer.batchId,
            eventType: "Received",
            location: transfer.toLocation,
            description: `${transfer.quantity} ${transfer.unit} received by ${receiverName}. Transfer ID: ${transfer._id}`,
            performedBy: performer
          }
        ],
        opts
      );

      return accepted;
    });

    return res.status(200).json({
      success: true,
      message: "Transfer received successfully",
      data: updatedTransfer
    });
  } catch (error) {
    if (error.message === "ALREADY_PROCESSED") {
      return res.status(409).json({
        success: false,
        message: "Transfer has already been processed"
      });
    }

    console.error("Receive transfer error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to receive transfer"
    });
  }
};

// 3. Get transfers (filterable by direction, status, batchId)
const getTransfers = async (req, res) => {
  try {
    const { direction, status, batchId } = req.query;
    const query = {};

    if (batchId) {
      query.batchId = batchId.trim();
    }

    if (status) {
      query.status = status.trim();
    }

    // Role-based visibility
    if (req.user && req.user.role !== "admin") {
      const orgId = req.user.organizationId;
      const orgName = req.organization?.name;

      if (direction === "incoming") {
        query.$or = [
          ...(orgId ? [{ toOrganizationId: orgId }] : []),
          ...(orgName ? [{ toParty: { $regex: new RegExp(`^${orgName.trim()}$`, "i") } }] : [])
        ];
      } else if (direction === "outgoing") {
        query.$or = [
          ...(orgId ? [{ fromOrganizationId: orgId }] : []),
          ...(orgName ? [{ fromParty: { $regex: new RegExp(`^${orgName.trim()}$`, "i") } }] : [])
        ];
      } else {
        query.$or = [
          ...(orgId ? [{ toOrganizationId: orgId }, { fromOrganizationId: orgId }] : []),
          ...(orgName
            ? [
                { toParty: { $regex: new RegExp(`^${orgName.trim()}$`, "i") } },
                { fromParty: { $regex: new RegExp(`^${orgName.trim()}$`, "i") } }
              ]
            : [])
        ];
      }
    }

    const transfers = await Transfer.find(query)
      .populate("fromOrganizationId", "name type location status")
      .populate("toOrganizationId", "name type location status")
      .sort({ dispatchedAt: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: transfers.length,
      data: transfers
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch transfers"
    });
  }
};

// 4. Get a single transfer by ID
const getTransferById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transfer ID"
      });
    }

    const transfer = await Transfer.findById(id)
      .populate("fromOrganizationId", "name type location status")
      .populate("toOrganizationId", "name type location status");

    if (!transfer) {
      return res.status(404).json({
        success: false,
        message: "Transfer not found"
      });
    }

    return res.status(200).json({
      success: true,
      data: transfer
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch transfer"
    });
  }
};

module.exports = {
  createTransfer,
  receiveTransfer,
  getTransfers,
  getTransferById
};
