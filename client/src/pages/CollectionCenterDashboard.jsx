import React, { useState, useEffect } from "react";
import { batchApi, transferApi, inventoryApi, orgApi, blockchainApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import QRLabelModal from "../components/QRLabelModal";

export default function CollectionCenterDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("batches");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [batches, setBatches] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  // Modals & Active selections
  const [selectedBatchForQR, setSelectedBatchForQR] = useState(null);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);

  // Forms
  const [newBatch, setNewBatch] = useState({
    batchId: "",
    crop: "Organic Fuji Apples",
    quantity: 1000,
    unit: "kg",
    origin: user?.organization?.location || "Salinas Valley, CA"
  });

  const [newDispatch, setNewDispatch] = useState({
    batchId: "",
    toOrganizationId: "",
    quantity: "",
    notes: ""
  });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [batchRes, transferRes, invRes, orgRes] = await Promise.all([
        batchApi.getBatches(),
        transferApi.getTransfers({ direction: "outgoing" }),
        inventoryApi.getInventory(),
        orgApi.getOrganizations()
      ]);

      if (batchRes.success) setBatches(batchRes.data);
      if (transferRes.success) setTransfers(transferRes.data);
      if (invRes.success) setInventory(invRes.data);
      if (orgRes.success) {
        // Filter approved warehouses and processors
        setWarehouses(orgRes.organizations.filter(o => ["warehouse", "exporter", "processor"].includes(o.type)));
      }
    } catch (err) {
      setError(err.message || "Failed to load collection center data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    try {
      const res = await batchApi.createBatch({
        ...newBatch,
        quantity: Number(newBatch.quantity)
      });
      if (res.success) {
        setSuccessMsg(`Batch ${res.data.batchId} registered and inventory initialized successfully!`);
        // Offer anchor prompt
        try {
          await blockchainApi.anchorBatch(res.data.batchId);
          setSuccessMsg(`Batch ${res.data.batchId} registered and anchored on Polygon Amoy!`);
        } catch (anchorErr) {
          console.warn("Auto-anchor notice:", anchorErr.message);
        }

        setNewBatch({
          batchId: "",
          crop: "Organic Fuji Apples",
          quantity: 1000,
          unit: "kg",
          origin: user?.organization?.location || "Salinas Valley, CA"
        });
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to create batch");
    }
  };

  const handleCreateDispatch = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!newDispatch.batchId || !newDispatch.toOrganizationId || !newDispatch.quantity) {
      setError("Please select a batch, destination warehouse, and quantity");
      return;
    }

    try {
      const res = await transferApi.createTransfer({
        batchId: newDispatch.batchId,
        toOrganizationId: newDispatch.toOrganizationId,
        quantity: Number(newDispatch.quantity),
        notes: newDispatch.notes
      });

      if (res.success) {
        setSuccessMsg(`Shipment dispatched! Transfer ID: ${res.data._id}. Stock decremented.`);
        setNewDispatch({ batchId: "", toOrganizationId: "", quantity: "", notes: "" });
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to dispatch shipment");
    }
  };

  const openQRModal = (batch) => {
    setSelectedBatchForQR(batch);
    setIsQRModalOpen(true);
  };

  return (
    <div className="dashboard-layout">
      <div className="dashboard-header">
        <div>
          <h1>Collection Center Hub</h1>
          <p className="dashboard-subtitle">
            Operating as <strong>{user?.organization?.name || "Local Collection Node"}</strong> ({user?.organization?.location})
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
            <div className="stat-label">Batches Registered</div>
            <span style={{ fontSize: "20px" }}>🌾</span>
          </div>
          <div className="stat-value">{batches.length}</div>
          <div className="stat-subtext">Total collection volume</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">On-Hand Stock</div>
            <span style={{ fontSize: "20px" }}>📦</span>
          </div>
          <div className="stat-value">
            {inventory.reduce((sum, item) => sum + (item.quantity || 0), 0)} <small style={{ fontSize: "16px", color: "var(--text-muted)" }}>kg</small>
          </div>
          <div className="stat-subtext">Across {inventory.length} lots</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Active Dispatches</div>
            <span style={{ fontSize: "20px" }}>🚚</span>
          </div>
          <div className="stat-value">{transfers.filter(t => t.status === "Pending").length}</div>
          <div className="stat-subtext">In transit to warehouses</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Completed Transfers</div>
            <span style={{ fontSize: "20px" }}>✅</span>
          </div>
          <div className="stat-value">{transfers.filter(t => t.status === "Accepted").length}</div>
          <div className="stat-subtext">Successfully received</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === "batches" ? "active" : ""}`}
          onClick={() => setActiveTab("batches")}
        >
          Batches & Register
        </button>
        <button
          className={`tab-btn ${activeTab === "dispatch" ? "active" : ""}`}
          onClick={() => setActiveTab("dispatch")}
        >
          Dispatch Shipment
        </button>
        <button
          className={`tab-btn ${activeTab === "transfers" ? "active" : ""}`}
          onClick={() => setActiveTab("transfers")}
        >
          Shipment History ({transfers.length})
        </button>
      </div>

      {/* Tab: Batches */}
      {activeTab === "batches" && (
        <div>
          <div className="content-card">
            <div className="card-title-bar">
              <h2>Register New Agricultural Harvest Batch</h2>
            </div>
            <form onSubmit={handleCreateBatch}>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Batch ID / Code</label>
                  <input
                    type="text"
                    className="form-input mono"
                    placeholder="e.g. APPLE001 or BATCH-2026-01"
                    value={newBatch.batchId}
                    onChange={e => setNewBatch({ ...newBatch, batchId: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Agricultural Crop / Variety</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Organic Honeycrisp Apples"
                    value={newBatch.crop}
                    onChange={e => setNewBatch({ ...newBatch, crop: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Harvest Quantity</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    value={newBatch.quantity}
                    onChange={e => setNewBatch({ ...newBatch, quantity: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit of Measure</label>
                  <select
                    className="form-select"
                    value={newBatch.unit}
                    onChange={e => setNewBatch({ ...newBatch, unit: e.target.value })}
                  >
                    <option value="kg">kg (Kilograms)</option>
                    <option value="quintal">quintal</option>
                    <option value="ton">ton (Metric Tons)</option>
                  </select>
                </div>
                <div className="form-group" style={{ gridColumn: "span 2" }}>
                  <label className="form-label">Farm / Farm Location Origin</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Salinas Valley Orchards, Sector 4"
                    value={newBatch.origin}
                    onChange={e => setNewBatch({ ...newBatch, origin: e.target.value })}
                    required
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary">Register & Initialize Stock</button>
            </form>
          </div>

          <div className="content-card">
            <div className="card-title-bar">
              <h2>Registered Batches & Passports</h2>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Batch ID</th>
                    <th>Crop</th>
                    <th>Registered Qty</th>
                    <th>Origin</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map(b => (
                    <tr key={b._id}>
                      <td className="mono"><strong>{b.batchId}</strong></td>
                      <td>{b.crop}</td>
                      <td>{b.quantity} {b.unit}</td>
                      <td>{b.origin}</td>
                      <td><StatusBadge status={b.status} /></td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            className="btn-action-sm"
                            onClick={() => openQRModal(b)}
                          >
                            Print QR Label
                          </button>
                          <a
                            href={`/trace/${encodeURIComponent(b.batchId)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-action-sm"
                            style={{ textDecoration: "none" }}
                          >
                            View Passport
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {batches.length === 0 && (
                    <tr><td colSpan="6" style={{ textAlign: "center" }}>No batches registered yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Dispatch */}
      {activeTab === "dispatch" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Dispatch Stock to Warehouse / Destination</h2>
          </div>
          <form onSubmit={handleCreateDispatch}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Select Batch from Available Inventory</label>
                <select
                  className="form-select"
                  value={newDispatch.batchId}
                  onChange={e => setNewDispatch({ ...newDispatch, batchId: e.target.value })}
                  required
                >
                  <option value="">-- Choose Batch --</option>
                  {inventory.filter(i => i.quantity > 0).map(inv => (
                    <option key={inv._id} value={inv.batchId}>
                      {inv.batchId} (Available: {inv.quantity} {inv.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Destination Facility</label>
                <select
                  className="form-select"
                  value={newDispatch.toOrganizationId}
                  onChange={e => setNewDispatch({ ...newDispatch, toOrganizationId: e.target.value })}
                  required
                >
                  <option value="">-- Choose Facility --</option>
                  {warehouses.map(w => (
                    <option key={w._id} value={w._id}>
                      {w.name} ({w.type} - {w.location})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Transfer Quantity</label>
                <input
                  type="number"
                  min="1"
                  className="form-input"
                  placeholder="e.g. 500"
                  value={newDispatch.quantity}
                  onChange={e => setNewDispatch({ ...newDispatch, quantity: e.target.value })}
                  required
                />
              </div>

              <div className="form-group" style={{ gridColumn: "span 2" }}>
                <label className="form-label">Dispatch Notes / Bill of Lading</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Refrigerated transport vehicle #TR-8821"
                  value={newDispatch.notes}
                  onChange={e => setNewDispatch({ ...newDispatch, notes: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary">Confirm & Dispatch Shipment</button>
          </form>
        </div>
      )}

      {/* Tab: Transfers */}
      {activeTab === "transfers" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Outbound Dispatches & History</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Destination</th>
                  <th>Quantity</th>
                  <th>Status</th>
                  <th>Dispatched At</th>
                  <th>Receipt Details</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map(t => (
                  <tr key={t._id}>
                    <td className="mono"><strong>{t.batchId}</strong></td>
                    <td>{t.toParty}</td>
                    <td>{t.quantity} {t.unit}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{new Date(t.dispatchedAt).toLocaleString()}</td>
                    <td>
                      {t.status === "Accepted" ? (
                        <small>Received by {t.receivedBy} at {new Date(t.receivedAt).toLocaleTimeString()}</small>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>Awaiting arrival</span>
                      )}
                    </td>
                  </tr>
                ))}
                {transfers.length === 0 && (
                  <tr><td colSpan="6" style={{ textAlign: "center" }}>No outbound shipments recorded yet.</td></tr>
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
      />
    </div>
  );
}
