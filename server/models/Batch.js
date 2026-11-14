
const mongoose = require("mongoose");

const batchSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    crop: {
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

    origin: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: [
        "Registered",
        "In Transit",
        "At Warehouse",
        "Processed",
        "Delivered"
      ],
      default: "Registered"
    }
  },
  {
    timestamps: true
  }
);

const Batch = mongoose.model("Batch", batchSchema);

module.exports = Batch;
