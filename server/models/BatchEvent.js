
const mongoose = require("mongoose");

const batchEventSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    eventType: {
      type: String,
      required: true,
      enum: [
        "Collected",
        "Quality Inspected",
        "Transferred",
        "Received",
        "Stored",
        "Processed",
        "Dispatched",
        "Delivered"
      ]
    },

    location: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      required: true,
      trim: true
    },

    performedBy: {
      type: String,
      required: true,
      trim: true
    }
  },
  { timestamps: true }
);

const BatchEvent = mongoose.model("BatchEvent", batchEventSchema);

module.exports = BatchEvent;
