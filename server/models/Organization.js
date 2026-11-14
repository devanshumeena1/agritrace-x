
const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    type: {
      type: String,
      enum: [
        "farmer",
        "collection_center",
        "warehouse",
        "exporter",
        "processor",
        "laboratory"
      ],
      required: true
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },

    location: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: ["pending", "approved", "suspended"],
      default: "pending"
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model(
  "Organization",
  organizationSchema
);
