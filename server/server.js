require("dotenv").config();
const connectDB = require("./config/db");
const express = require("express");
const cors = require("cors");
const batchRoutes = require("./routes/batchRoutes");
const batchEventRoutes = require("./routes/batchEventRoutes");
const transferRoutes = require("./routes/transferRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const traceRoutes = require("./routes/traceRoutes");
const blockchainRoutes = require("./routes/blockchainRoutes");
const authRoutes = require("./routes/authRoutes");
const organizationRoutes = require("./routes/organizationRoutes");
const inspectionRoutes = require("./routes/inspectionRoutes");
require("dotenv").config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/batches", batchRoutes);
app.use("/api/batch-events", batchEventRoutes);
app.use("/api/transfers", transferRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/trace", traceRoutes);
app.use("/api/blockchain", blockchainRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/inspections", inspectionRoutes);
// Test route
app.get("/", (req, res) => {
    res.send("AgriTrace X Backend is running!");
});

// Health-check API
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "AgriTrace X API is working!"
    });
});

// Start server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
