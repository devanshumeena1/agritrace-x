const mongoose = require("mongoose");

const inspectionSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    inspectorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    inspectorName: {
      type: String,
      required: true,
      trim: true
    },

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true
    },

    organizationName: {
      type: String,
      required: true,
      trim: true
    },

    inspectionType: {
      type: String,
      required: true,
      trim: true
    },

    result: {
      type: String,
      enum: ["Passed", "Conditional", "Failed"],
      required: true
    },

    grade: {
      type: String,
      required: true,
      trim: true
    },

    metrics: {
      moisture: { type: Number, default: 0 },
      defects: { type: Number, default: 0 },
      purity: { type: Number, default: 100 }
    },

    remarks: {
      type: String,
      required: true,
      trim: true
    },

    evidenceUrl: {
      type: String,
      trim: true,
      default: ""
    },

    status: {
      type: String,
      enum: ["Certified", "Rejected", "Pending_Review"],
      default: "Certified"
    }
  },
  { timestamps: true }
);

const Inspection = mongoose.model("Inspection", inspectionSchema);

module.exports = Inspection;
