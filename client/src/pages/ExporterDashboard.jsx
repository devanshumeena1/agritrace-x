import React, { useState, useEffect } from "react";
import { batchApi, transferApi, inventoryApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import QRLabelModal from "../components/QRLabelModal";

export default function ExporterDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("inventory");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [inventory, setInventory] = useState([]);
  const [batches, setBatches] = useState([]);
  const [transfers, setTransfers] = useState([]);

  // Modals & QR
  const [selectedBatchForQR, setSelectedBatchForQR] = useState(null);
  const [selectedCartonInfo, setSelectedCartonInfo] = useState(null);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);

  // Split / Packing form
  const [splitForm, setSplitForm] = useState({
    parentBatchId: "",
    cartonCount: 50,
    cartonQuantity: 10,
    unit: "kg"
  });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [invRes, batchRes, transferRes] = await Promise.all([
        inventoryApi.getInventory(),
        batchApi.getBatches(),
        transferApi.getTransfers()
      ]);

      if (invRes.success) setInventory(invRes.data);
      if (batchRes.success) setBatches(batchRes.data);
      if (transferRes.success) setTransfers(transferRes.data);
    } catch (err) {
      setError(err.message || "Failed to load exporter data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSplitBatch = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const count = Number(splitForm.cartonCount);
    const qtyPerCarton = Number(splitForm.cartonQuantity);

    if (!splitForm.parentBatchId || count <= 0 || qtyPerCarton <= 0) {
      setError("Please specify valid batch, carton count, and quantity per carton");
      return;
    }

    try {
      const res = await batchApi.splitBatch(splitForm.parentBatchId, {
        cartonCount: count,
        cartonQuantity: qtyPerCarton,
        unit: splitForm.unit
      });

      if (res.success) {
        setSuccessMsg(`Batch ${splitForm.parentBatchId} successfully packed into ${count} export cartons (${count * qtyPerCarton} ${splitForm.unit} total)!`);
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to pack / split batch");
    }
  };

  const openBatchQR = (batch, carton = null) => {
    setSelectedBatchForQR(batch);
    setSelectedCartonInfo(carton);
    setIsQRModalOpen(true);
  };

  // Group cartons by parentBatchId
  const parentBatches = batches.filter(b => !b.parentBatchId);
  const cartonBatches = batches.filter(b => b.parentBatchId);

  return (
    <div className="dashboard-layout">
      <div className="dashboard-header">
        <div>
          <h1>Global Export & Packing Terminal</h1>
          <p className="dashboard-subtitle">
            Operating as <strong>{user?.organization?.name || "International Export Terminal"}</strong> ({user?.organization?.location})
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button className="btn-secondary" onClick={loadData}>Refresh</button>
        </div>
      </div>

      {error && <div className="alert-banner alert-error">{error}</div>}
      {successMsg && <div className="alert-banner alert-success">{successMsg}</div>}

      {/* Stats Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Export Stock Available</div>
            <span style={{ fontSize: "20px" }}>🚢</span>
          </div>
          <div className="stat-value">
            {inventory.reduce((sum, item) => sum + (item.quantity || 0), 0)} <small style={{ fontSize: "16px", color: "var(--text-muted)" }}>kg</small>
          </div>
          <div className="stat-subtext">Across {inventory.length} lots</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Packed Child Cartons</div>
            <span style={{ fontSize: "20px" }}>📦</span>
          </div>
          <div className="stat-value" style={{ color: "var(--accent-sky)" }}>
            {cartonBatches.length}
          </div>
          <div className="stat-subtext">Traceable container units</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Parent Consignments</div>
            <span style={{ fontSize: "20px" }}>🌾</span>
          </div>
          <div className="stat-value">{parentBatches.length}</div>
          <div className="stat-subtext">Source harvests</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === "inventory" ? "active" : ""}`}
          onClick={() => setActiveTab("inventory")}
        >
          Export Stock & Consignments
        </button>
        <button
          className={`tab-btn ${activeTab === "packing" ? "active" : ""}`}
          onClick={() => setActiveTab("packing")}
        >
          Pack into Cartons (Genealogy)
        </button>
        <button
          className={`tab-btn ${activeTab === "cartons" ? "active" : ""}`}
          onClick={() => setActiveTab("cartons")}
        >
          Carton QR Labels ({cartonBatches.length})
        </button>
      </div>

      {/* Tab: Inventory */}
      {activeTab === "inventory" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Warehouse Stock Ready for Export</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Crop</th>
                  <th>Available Stock</th>
                  <th>Holder</th>
                  <th>Location</th>
                  <th>Passport</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map(inv => {
                  const matchingBatch = batches.find(b => b.batchId === inv.batchId);
                  return (
                    <tr key={inv._id}>
                      <td className="mono"><strong>{inv.batchId}</strong></td>
                      <td>{matchingBatch ? matchingBatch.crop : "Agricultural Product"}</td>
                      <td><strong style={{ color: "var(--primary)" }}>{inv.quantity} {inv.unit}</strong></td>
                      <td>{inv.holder}</td>
                      <td>{inv.location}</td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            className="btn-action-sm"
                            onClick={() => openBatchQR(matchingBatch || { batchId: inv.batchId, crop: "Product", unit: inv.unit, origin: inv.location, quantity: inv.quantity })}
                          >
                            Print QR
                          </button>
                          <a
                            href={`/trace/${encodeURIComponent(inv.batchId)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-action-sm"
                            style={{ textDecoration: "none" }}
                          >
                            Trace
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {inventory.length === 0 && (
                  <tr><td colSpan="6" style={{ textAlign: "center" }}>No inventory currently in stock for export.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Packing */}
      {activeTab === "packing" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Pack Parent Batch into Retail/Export Cartons</h2>
          </div>
          <p style={{ color: "var(--text-muted)", fontSize: "14px", marginTop: 0 }}>
            Splits parent bulk consignment stock into serialized child carton barcodes while conserving exact mass and recording processing events on the blockchain timeline.
          </p>

          <form onSubmit={handleSplitBatch}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Parent Batch Consignment</label>
                <select
                  className="form-select mono"
                  value={splitForm.parentBatchId}
                  onChange={e => {
                    const bId = e.target.value;
                    const inv = inventory.find(i => i.batchId === bId);
                    setSplitForm({
                      ...splitForm,
                      parentBatchId: bId,
                      unit: inv?.unit || "kg"
                    });
                  }}
                  required
                >
                  <option value="">-- Choose Parent Stock --</option>
                  {inventory.filter(i => i.quantity > 0).map(inv => (
                    <option key={inv._id} value={inv.batchId}>
                      {inv.batchId} (Available: {inv.quantity} {inv.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Number of Child Cartons to Pack</label>
                <input
                  type="number"
                  min="1"
                  className="form-input"
                  placeholder="e.g. 50"
                  value={splitForm.cartonCount}
                  onChange={e => setSplitForm({ ...splitForm, cartonCount: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Quantity per Carton</label>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  className="form-input"
                  placeholder="e.g. 10"
                  value={splitForm.cartonQuantity}
                  onChange={e => setSplitForm({ ...splitForm, cartonQuantity: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Total Allocated Weight</label>
                <input
                  type="text"
                  className="form-input"
                  disabled
                  value={`${Number(splitForm.cartonCount || 0) * Number(splitForm.cartonQuantity || 0)} ${splitForm.unit}`}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary">Execute Packaging & Split</button>
          </form>
        </div>
      )}

      {/* Tab: Cartons */}
      {activeTab === "cartons" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Serialized Carton Inventory & QR Labels</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Carton Code</th>
                  <th>Parent Consignment</th>
                  <th>Carton Index</th>
                  <th>Weight</th>
                  <th>Packed Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {cartonBatches.map(cb => (
                  <tr key={cb._id}>
                    <td className="mono"><strong>{cb.batchId}</strong></td>
                    <td className="mono">{cb.parentBatchId}</td>
                    <td>Carton #{cb.cartonIndex}</td>
                    <td>{cb.quantity} {cb.unit}</td>
                    <td>{new Date(cb.createdAt).toLocaleDateString()}</td>
                    <td>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          className="btn-action-sm"
                          onClick={() => openBatchQR(cb, { batchId: cb.batchId, cartonIndex: cb.cartonIndex, totalCartons: cb.cartonCount || "N", quantity: cb.quantity })}
                        >
                          Print Carton Label
                        </button>
                        <a
                          href={`/trace/${encodeURIComponent(cb.batchId)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-action-sm"
                          style={{ textDecoration: "none" }}
                        >
                          Passport
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
                {cartonBatches.length === 0 && (
                  <tr><td colSpan="6" style={{ textAlign: "center" }}>No packed cartons created yet. Use the "Pack into Cartons" tab above.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable QR Modal */}
      <QRLabelModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
        batch={selectedBatchForQR}
        cartonInfo={selectedCartonInfo}
      />
    </div>
  );
}
