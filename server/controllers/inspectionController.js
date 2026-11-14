const mongoose = require("mongoose");
const Batch = require("../models/Batch");
const BatchEvent = require("../models/BatchEvent");
const Inspection = require("../models/Inspection");
const Organization = require("../models/Organization");

// Create structured quality inspection record
const createInspection = async (req, res) => {
  try {
    const {
      batchId,
      inspectionType,
      result,
      grade,
      metrics,
      remarks,
      evidenceUrl
    } = req.body;

    if (!batchId || !inspectionType || !result || !grade || !remarks) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields (batchId, inspectionType, result, grade, remarks)"
      });
    }

    if (!["Passed", "Conditional", "Failed"].includes(result)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inspection result. Must be Passed, Conditional, or Failed."
      });
    }

    const batch = await Batch.findOne({ batchId: batchId.trim() });
    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found"
      });
    }

    // Determine inspector and organization
    const inspectorId = req.user._id;
    const inspectorName = req.user.name;

    let org = req.organization;
    if (!org && req.user.organizationId) {
      org = await Organization.findById(req.user.organizationId);
    }

    const organizationId = org ? org._id : req.user._id;
    const organizationName = org ? org.name : "Independent Quality Bureau";
    const inspectionLocation = org ? org.location : batch.origin;

    const inspection = await Inspection.create({
      batchId: batch.batchId,
      inspectorId,
      inspectorName,
      organizationId,
      organizationName,
      inspectionType: inspectionType.trim(),
      result,
      grade: grade.trim(),
      metrics: {
        moisture: metrics?.moisture != null ? Number(metrics.moisture) : 0,
        defects: metrics?.defects != null ? Number(metrics.defects) : 0,
        purity: metrics?.purity != null ? Number(metrics.purity) : 100
      },
      remarks: remarks.trim(),
      evidenceUrl: evidenceUrl ? evidenceUrl.trim() : "",
      status: result === "Failed" ? "Rejected" : "Certified"
    });

    // Record "Quality Inspected" event on the batch journey timeline
    const performer = `${inspectorName} (${organizationName})`;
    await BatchEvent.create({
      batchId: batch.batchId,
      eventType: "Quality Inspected",
      location: inspectionLocation,
      description: `Quality Audit: ${inspectionType} — Verdict: ${result} (Grade: ${grade}). ${remarks}`,
      performedBy: performer
    });

    return res.status(201).json({
      success: true,
      message: "Quality inspection recorded and verified on batch timeline",
      data: inspection
    });
  } catch (error) {
    console.error("Create inspection error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to record inspection"
    });
  }
};

// Get inspections (optionally filtered by batchId)
const getInspections = async (req, res) => {
  try {
    const { batchId } = req.query;
    const query = {};

    if (batchId) {
      query.batchId = batchId.trim();
    }

    const inspections = await Inspection.find(query)
      .populate("organizationId", "name type location status")
      .populate("inspectorId", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: inspections.length,
      data: inspections
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve inspections"
    });
  }
};

// Get single inspection by ID
const getInspectionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inspection ID"
      });
    }

    const inspection = await Inspection.findById(id)
      .populate("organizationId", "name type location status")
      .populate("inspectorId", "name email role");

    if (!inspection) {
      return res.status(404).json({
        success: false,
        message: "Inspection not found"
      });
    }

    return res.status(200).json({
      success: true,
      data: inspection
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve inspection"
    });
  }
};

module.exports = {
  createInspection,
  getInspections,
  getInspectionById
};
