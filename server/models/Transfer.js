
const mongoose = require("mongoose");

const transferSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    fromParty: {
      type: String,
      required: true,
      trim: true
    },

    fromOrganizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true
    },

    toParty: {
      type: String,
      required: true,
      trim: true
    },

    toOrganizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true
    },

    fromLocation: {
      type: String,
      required: true,
      trim: true
    },

    toLocation: {
      type: String,
      required: true,
      trim: true
    },

    quantity: {
      type: Number,
      required: true,
      min: 0
    },

    unit: {
      type: String,
      enum: ["kg", "quintal", "ton"],
      default: "kg"
    },

    status: {
      type: String,
      enum: ["Pending", "Accepted", "Rejected"],
      default: "Pending"
    },

    dispatchedAt: {
      type: Date,
      default: Date.now
    },

    receivedAt: {
      type: Date,
      default: null
    },

    receivedBy: {
      type: String,
      default: null
    },

    notes: {
      type: String,
      trim: true
    }
  },
  { timestamps: true }
);

const Transfer = mongoose.model("Transfer", transferSchema);

module.exports = Transfer;
