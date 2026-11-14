
const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    holder: {
      type: String,
      required: true,
      trim: true
    },

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true
    },

    location: {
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
    }
  },
  { timestamps: true }
);

// One inventory record per batch per holder
inventorySchema.index(
  { batchId: 1, holder: 1 },
  { unique: true }
);

const Inventory = mongoose.model("Inventory", inventorySchema);

module.exports = Inventory;
