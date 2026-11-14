import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";

// Pages
import LoginPage from "./pages/LoginPage";
import AdminDashboard from "./pages/AdminDashboard";
import CollectionCenterDashboard from "./pages/CollectionCenterDashboard";
import WarehouseDashboard from "./pages/WarehouseDashboard";
import InspectorDashboard from "./pages/InspectorDashboard";
import ExporterDashboard from "./pages/ExporterDashboard";
import TracePage from "./pages/TracePage";

// Styles
import "./styles/dashboard.css";

function App() {
  return (
    <AuthProvider>
      <div className="app-root">
        <Navbar />
        <Routes>
          {/* Public Consumer Traceability Passport */}
          <Route path="/" element={<Navigate to="/trace/APPLE001" replace />} />
          <Route path="/trace/:batchId" element={<TracePage />} />

          {/* Authentication */}
          <Route path="/login" element={<LoginPage />} />

          {/* Role-Based Protected Dashboards */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/collection-center"
            element={
              <ProtectedRoute allowedRoles={["collection_center", "farmer", "admin"]}>
                <CollectionCenterDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/warehouse"
            element={
              <ProtectedRoute allowedRoles={["warehouse", "admin"]}>
                <WarehouseDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/inspector"
            element={
              <ProtectedRoute allowedRoles={["inspector", "admin"]}>
                <InspectorDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/exporter"
            element={
              <ProtectedRoute allowedRoles={["exporter", "admin"]}>
                <ExporterDashboard />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route
            path="*"
            element={
              <div style={{ textAlign: "center", padding: "60px 20px" }}>
                <h2>404 - Page Not Found</h2>
                <p style={{ color: "var(--text-muted)" }}>The requested page does not exist on AgriTrace X.</p>
                <a href="/" style={{ color: "var(--primary)", fontWeight: "600" }}>Return to Passport</a>
              </div>
            }
          />
        </Routes>
      </div>
    </AuthProvider>
  );
}

export default App;
