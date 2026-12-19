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

const app = express();

// Trust reverse proxy (required on Render for accurate req.ip rate limiting)
app.set("trust proxy", 1);

// CORS configuration with environment override
const clientOrigin = process.env.CLIENT_ORIGIN;
const allowedOrigins = clientOrigin
  ? clientOrigin.split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean)
  : null;
app.use(
  cors({
    origin: allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true
  })
);

app.use(express.json());

// In-memory rate limiter for authentication protection
const loginRateLimitMap = new Map();
const loginLimiter = (req, res, next) => {
  const ip = req.ip || req.connection?.remoteAddress || "127.0.0.1";
  const now = Date.now();
  const windowMs = 15 * 60 * 1000; // 15 minutes
  const maxAttempts = 20;

  const record = loginRateLimitMap.get(ip) || { count: 0, resetTime: now + windowMs };

  if (now > record.resetTime) {
    record.count = 1;
    record.resetTime = now + windowMs;
  } else {
    record.count += 1;
  }

  loginRateLimitMap.set(ip, record);

  if (record.count > maxAttempts) {
    return res.status(429).json({
      success: false,
      message: "Too many login attempts. Please try again after 15 minutes."
    });
  }

  next();
};

// Rate limited login route
app.use("/api/auth/login", loginLimiter);

// Application Routes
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
    message: "AgriTrace X API is working!",
    timestamp: new Date().toISOString()
  });
});

// 404 Catch-All Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found"
  });
});

// Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  console.error("Internal server error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error"
  });
});

// Start server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = app;
