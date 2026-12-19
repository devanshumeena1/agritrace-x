import React, { useState, useEffect } from "react";
import { transferApi, inventoryApi, orgApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import QRScannerModal from "../components/QRScannerModal";

export default function WarehouseDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("incoming");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [incomingTransfers, setIncomingTransfers] = useState([]);
  const [allTransfers, setAllTransfers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [organizations, setOrganizations] = useState([]);

  // QR Scanner modal
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Outbound dispatch form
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
      const [inRes, allRes, invRes, orgRes] = await Promise.all([
        transferApi.getTransfers({ direction: "incoming", status: "Pending" }),
        transferApi.getTransfers(),
        inventoryApi.getInventory(),
        orgApi.getOrganizations()
      ]);

      if (inRes.success) setIncomingTransfers(inRes.data);
      if (allRes.success) setAllTransfers(allRes.data);
      if (invRes.success) setInventory(invRes.data);
      if (orgRes.success) {
        setOrganizations(orgRes.organizations.filter(o => ["exporter", "processor", "warehouse"].includes(o.type)));
      }
    } catch (err) {
      setError(err.message || "Failed to load warehouse data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReceive = async (transferId) => {
    setError("");
    setSuccessMsg("");
    try {
      const res = await transferApi.receiveTransfer(transferId);
      if (res.success) {
        setSuccessMsg(`Shipment ${transferId} confirmed and accepted! Inventory updated.`);
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to confirm receipt");
    }
  };

  const handleScanBatch = (scannedBatchId) => {
    // Find pending incoming transfer for this batch
    const match = incomingTransfers.find(
      t => t.batchId.toLowerCase() === scannedBatchId.toLowerCase()
    );

    if (match) {
      handleReceive(match._id);
    } else {
      setError(`No pending incoming shipment found for batch "${scannedBatchId}".`);
    }
  };

  const handleCreateDispatch = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!newDispatch.batchId || !newDispatch.toOrganizationId || !newDispatch.quantity) {
      setError("Please select a batch, recipient facility, and quantity");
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
        setSuccessMsg(`Outbound shipment created and stock decremented. Transfer ID: ${res.data._id}`);
        setNewDispatch({ batchId: "", toOrganizationId: "", quantity: "", notes: "" });
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to dispatch transfer");
    }
  };

  return (
    <div className="dashboard-layout">
      <div className="dashboard-header">
        <div>
          <h1>Warehouse Logistics Center</h1>
          <p className="dashboard-subtitle">
            Operating as <strong>{user?.organization?.name || "Regional Storage Facility"}</strong> ({user?.organization?.location})
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button className="btn-primary" onClick={() => setIsScannerOpen(true)}>
            Scan Inbound QR Code
          </button>
          <button className="btn-secondary" onClick={loadData}>Refresh</button>
        </div>
      </div>

      {error && <div className="alert-banner alert-error">{error}</div>}
      {successMsg && <div className="alert-banner alert-success">{successMsg}</div>}

      {/* Stats Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Pending Inbound</div>
            <span style={{ fontSize: "20px" }}>📥</span>
          </div>
          <div className="stat-value" style={{ color: incomingTransfers.length > 0 ? "var(--accent-amber)" : "var(--primary)" }}>
            {incomingTransfers.length}
          </div>
          <div className="stat-subtext">Awaiting gate confirmation</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Stored Inventory</div>
            <span style={{ fontSize: "20px" }}>🏢</span>
          </div>
          <div className="stat-value">
            {inventory.reduce((sum, item) => sum + (item.quantity || 0), 0)} <small style={{ fontSize: "16px", color: "var(--text-muted)" }}>kg</small>
          </div>
          <div className="stat-subtext">Across {inventory.length} distinct batches</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Processed Transfers</div>
            <span style={{ fontSize: "20px" }}>🚚</span>
          </div>
          <div className="stat-value">{allTransfers.filter(t => t.status === "Accepted").length}</div>
          <div className="stat-subtext">Lifetime movements</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === "incoming" ? "active" : ""}`}
          onClick={() => setActiveTab("incoming")}
        >
          Incoming Shipments ({incomingTransfers.length})
        </button>
        <button
          className={`tab-btn ${activeTab === "inventory" ? "active" : ""}`}
          onClick={() => setActiveTab("inventory")}
        >
          Facility Inventory ({inventory.length})
        </button>
        <button
          className={`tab-btn ${activeTab === "dispatch" ? "active" : ""}`}
          onClick={() => setActiveTab("dispatch")}
        >
          Dispatch Outbound
        </button>
        <button
          className={`tab-btn ${activeTab === "history" ? "active" : ""}`}
          onClick={() => setActiveTab("history")}
        >
          All Transfer Logs ({allTransfers.length})
        </button>
      </div>

      {/* Tab: Incoming Shipments */}
      {activeTab === "incoming" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Pending Inbound Shipments Awaiting Receipt</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Origin / Sender</th>
                  <th>Dispatched Qty</th>
                  <th>Departure Date</th>
                  <th>Notes</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {incomingTransfers.map(t => (
                  <tr key={t._id}>
                    <td className="mono"><strong>{t.batchId}</strong></td>
                    <td>{t.fromParty} ({t.fromLocation})</td>
                    <td><strong>{t.quantity} {t.unit}</strong></td>
                    <td>{new Date(t.dispatchedAt).toLocaleString()}</td>
                    <td>{t.notes || "—"}</td>
                    <td>
                      <button
                        className="btn-primary"
                        style={{ padding: "6px 14px", fontSize: "13px" }}
                        onClick={() => handleReceive(t._id)}
                      >
                        Accept & Intake Stock
                      </button>
                    </td>
                  </tr>
                ))}
                {incomingTransfers.length === 0 && (
                  <tr>
                    <td colSpan="6" style={{ textAlign: "center", padding: "30px 20px" }}>
                      No incoming shipments currently in transit for this facility.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Inventory */}
      {activeTab === "inventory" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Current Physical Inventory Stock</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Holder</th>
                  <th>Location</th>
                  <th>Stock Quantity</th>
                  <th>Last Updated</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map(inv => (
                  <tr key={inv._id}>
                    <td className="mono"><strong>{inv.batchId}</strong></td>
                    <td>{inv.holder}</td>
                    <td>{inv.location}</td>
                    <td><strong style={{ color: "var(--primary)" }}>{inv.quantity} {inv.unit}</strong></td>
                    <td>{new Date(inv.updatedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {inventory.length === 0 && (
                  <tr><td colSpan="5" style={{ textAlign: "center" }}>No inventory currently in storage.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Dispatch Outbound */}
      {activeTab === "dispatch" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Dispatch Stock to Exporter or Processor</h2>
          </div>
          <form onSubmit={handleCreateDispatch}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Select Batch from Storage</label>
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
                <label className="form-label">Recipient Organization</label>
                <select
                  className="form-select"
                  value={newDispatch.toOrganizationId}
                  onChange={e => setNewDispatch({ ...newDispatch, toOrganizationId: e.target.value })}
                  required
                >
                  <option value="">-- Choose Organization --</option>
                  {organizations.map(org => (
                    <option key={org._id} value={org._id}>
                      {org.name} ({org.type} - {org.location})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Quantity to Transfer</label>
                <input
                  type="number"
                  min="1"
                  className="form-input"
                  placeholder="e.g. 250"
                  value={newDispatch.quantity}
                  onChange={e => setNewDispatch({ ...newDispatch, quantity: e.target.value })}
                  required
                />
              </div>

              <div className="form-group" style={{ gridColumn: "span 2" }}>
                <label className="form-label">Dispatch Notes</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Cold storage freight container"
                  value={newDispatch.notes}
                  onChange={e => setNewDispatch({ ...newDispatch, notes: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary">Confirm & Dispatch</button>
          </form>
        </div>
      )}

      {/* Tab: All History */}
      {activeTab === "history" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Complete Movement Logs</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Quantity</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {allTransfers.map(t => (
                  <tr key={t._id}>
                    <td className="mono">{t.batchId}</td>
                    <td>{t.fromParty}</td>
                    <td>{t.toParty}</td>
                    <td>{t.quantity} {t.unit}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{new Date(t.dispatchedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inbound QR Scanner Modal */}
      <QRScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleScanBatch}
        title="Scan Inbound QR Code"
      />
    </div>
  );
}
