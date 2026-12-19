import React, { useState, useEffect } from "react";
import { orgApi, authApi, batchApi, transferApi } from "../services/api";
import StatusBadge from "../components/StatusBadge";

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [organizations, setOrganizations] = useState([]);
  const [users, setUsers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [transfers, setTransfers] = useState([]);

  // Forms
  const [newOrg, setNewOrg] = useState({ name: "", type: "warehouse", email: "", location: "" });
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "warehouse", organizationId: "" });
  const [assignData, setAssignData] = useState({ userId: "", organizationId: "" });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [orgRes, userRes, batchRes, transferRes] = await Promise.all([
        orgApi.getOrganizations(),
        authApi.getUsers(),
        batchApi.getBatches(),
        transferApi.getTransfers()
      ]);

      if (orgRes.success) setOrganizations(orgRes.organizations);
      if (userRes.success) setUsers(userRes.users);
      if (batchRes.success) setBatches(batchRes.data);
      if (transferRes.success) setTransfers(transferRes.data);
    } catch (err) {
      setError(err.message || "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    try {
      const res = await orgApi.createOrganization(newOrg);
      if (res.success) {
        setSuccessMsg(`Organization "${res.organization.name}" created successfully`);
        setNewOrg({ name: "", type: "warehouse", email: "", location: "" });
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to create organization");
    }
  };

  const handleUpdateOrgStatus = async (orgId, status) => {
    setError("");
    setSuccessMsg("");
    try {
      const res = await orgApi.updateStatus(orgId, status);
      if (res.success) {
        setSuccessMsg(`Organization status updated to ${status}`);
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to update organization status");
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    try {
      const payload = {
        name: newUser.name,
        email: newUser.email,
        password: newUser.password,
        role: newUser.role,
        ...(newUser.organizationId ? { organizationId: newUser.organizationId } : {})
      };
      const res = await authApi.createUser(payload);
      if (res.success) {
        setSuccessMsg(`User "${res.user.name}" created successfully`);
        setNewUser({ name: "", email: "", password: "", role: "warehouse", organizationId: "" });
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to create user");
    }
  };

  const handleAssignUser = async (e) => {
    e.preventDefault();
    if (!assignData.userId || !assignData.organizationId) {
      setError("Please select both a user and an organization");
      return;
    }
    setError("");
    setSuccessMsg("");
    try {
      const res = await orgApi.assignUser(assignData.organizationId, assignData.userId);
      if (res.success) {
        setSuccessMsg("User assigned to organization successfully");
        setAssignData({ userId: "", organizationId: "" });
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to assign user");
    }
  };

  return (
    <div className="dashboard-layout">
      <div className="dashboard-header">
        <div>
          <h1>Platform Administration</h1>
          <p className="dashboard-subtitle">
            Manage system-wide participants, organizations, supply chain nodes, and global operations
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button className="btn-secondary" onClick={loadData}>Refresh Data</button>
        </div>
      </div>

      {error && <div className="alert-banner alert-error">{error}</div>}
      {successMsg && <div className="alert-banner alert-success">{successMsg}</div>}

      {/* Stats Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Total Organizations</div>
            <span style={{ fontSize: "20px" }}>🏢</span>
          </div>
          <div className="stat-value">{organizations.length}</div>
          <div className="stat-subtext">Approved: {organizations.filter(o => o.status === "approved").length}</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Active Users</div>
            <span style={{ fontSize: "20px" }}>👥</span>
          </div>
          <div className="stat-value">{users.length}</div>
          <div className="stat-subtext">Across {organizations.length} organizations</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Registered Batches</div>
            <span style={{ fontSize: "20px" }}>🌾</span>
          </div>
          <div className="stat-value">{batches.length}</div>
          <div className="stat-subtext">Immutable on-chain anchors</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Total Shipments</div>
            <span style={{ fontSize: "20px" }}>🚚</span>
          </div>
          <div className="stat-value">{transfers.length}</div>
          <div className="stat-subtext">Accepted: {transfers.filter(t => t.status === "Accepted").length}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          Overview & Activity
        </button>
        <button
          className={`tab-btn ${activeTab === "organizations" ? "active" : ""}`}
          onClick={() => setActiveTab("organizations")}
        >
          Organizations ({organizations.length})
        </button>
        <button
          className={`tab-btn ${activeTab === "users" ? "active" : ""}`}
          onClick={() => setActiveTab("users")}
        >
          Users & Assignments ({users.length})
        </button>
      </div>

      {/* Tab: Overview */}
      {activeTab === "overview" && (
        <div>
          <div className="content-card">
            <div className="card-title-bar">
              <h2>Recent Global Batches</h2>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Batch ID</th>
                    <th>Crop</th>
                    <th>Quantity</th>
                    <th>Origin</th>
                    <th>Status</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.slice(0, 5).map(b => (
                    <tr key={b._id}>
                      <td className="mono"><strong>{b.batchId}</strong></td>
                      <td>{b.crop}</td>
                      <td>{b.quantity} {b.unit}</td>
                      <td>{b.origin}</td>
                      <td><StatusBadge status={b.status} /></td>
                      <td>{new Date(b.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                  {batches.length === 0 && (
                    <tr><td colSpan="6" style={{ textAlign: "center" }}>No batches registered yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="content-card">
            <div className="card-title-bar">
              <h2>Recent Global Transfers</h2>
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
                    <th>Dispatched</th>
                  </tr>
                </thead>
                <tbody>
                  {transfers.slice(0, 5).map(t => (
                    <tr key={t._id}>
                      <td className="mono">{t.batchId}</td>
                      <td>{t.fromParty}</td>
                      <td>{t.toParty}</td>
                      <td>{t.quantity} {t.unit}</td>
                      <td><StatusBadge status={t.status} /></td>
                      <td>{new Date(t.dispatchedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {transfers.length === 0 && (
                    <tr><td colSpan="6" style={{ textAlign: "center" }}>No transfers dispatched yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Organizations */}
      {activeTab === "organizations" && (
        <div>
          <div className="content-card">
            <div className="card-title-bar">
              <h2>Register New Organization</h2>
            </div>
            <form onSubmit={handleCreateOrg}>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Organization Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Salinas Valley Co-Op"
                    value={newOrg.name}
                    onChange={e => setNewOrg({ ...newOrg, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Organization Type</label>
                  <select
                    className="form-select"
                    value={newOrg.type}
                    onChange={e => setNewOrg({ ...newOrg, type: e.target.value })}
                    required
                  >
                    <option value="collection_center">Collection Center</option>
                    <option value="warehouse">Warehouse</option>
                    <option value="exporter">Exporter</option>
                    <option value="laboratory">Laboratory / Inspector</option>
                    <option value="farmer">Farmer</option>
                    <option value="processor">Processor</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Contact Email</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="contact@org.com"
                    value={newOrg.email}
                    onChange={e => setNewOrg({ ...newOrg, email: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Physical Location</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Monterey County, CA"
                    value={newOrg.location}
                    onChange={e => setNewOrg({ ...newOrg, location: e.target.value })}
                    required
                  />
                </div>
              </div>
              <button type="submit" className="btn-primary">Register Organization</button>
            </form>
          </div>

          <div className="content-card">
            <div className="card-title-bar">
              <h2>All Organizations</h2>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Email</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {organizations.map(org => (
                    <tr key={org._id}>
                      <td><strong>{org.name}</strong></td>
                      <td style={{ textTransform: "capitalize" }}>{org.type.replace("_", " ")}</td>
                      <td>{org.email}</td>
                      <td>{org.location}</td>
                      <td><StatusBadge status={org.status} /></td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          {org.status !== "approved" && (
                            <button
                              className="btn-action-sm"
                              onClick={() => handleUpdateOrgStatus(org._id, "approved")}
                            >
                              Approve
                            </button>
                          )}
                          {org.status !== "suspended" && (
                            <button
                              className="btn-action-sm"
                              style={{ color: "#c62828" }}
                              onClick={() => handleUpdateOrgStatus(org._id, "suspended")}
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Users & Assignments */}
      {activeTab === "users" && (
        <div>
          <div className="content-card">
            <div className="card-title-bar">
              <h2>Create New User Account</h2>
            </div>
            <form onSubmit={handleCreateUser}>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. John Doe"
                    value={newUser.name}
                    onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="john@example.com"
                    value={newUser.email}
                    onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Password (Min 12 characters)</label>
                  <input
                    type="password"
                    className="form-input"
                    placeholder="••••••••••••"
                    value={newUser.password}
                    onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                    required
                    minLength={12}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Operational Role</label>
                  <select
                    className="form-select"
                    value={newUser.role}
                    onChange={e => setNewUser({ ...newUser, role: e.target.value })}
                    required
                  >
                    <option value="collection_center">Collection Center</option>
                    <option value="warehouse">Warehouse</option>
                    <option value="inspector">Inspector</option>
                    <option value="exporter">Exporter</option>
                    <option value="farmer">Farmer</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Assign Organization (Optional)</label>
                  <select
                    className="form-select"
                    value={newUser.organizationId}
                    onChange={e => setNewUser({ ...newUser, organizationId: e.target.value })}
                  >
                    <option value="">-- None / Assign Later --</option>
                    {organizations.map(o => (
                      <option key={o._id} value={o._id}>{o.name} ({o.type})</option>
                    ))}
                  </select>
                </div>
              </div>
              <button type="submit" className="btn-primary">Create User Account</button>
            </form>
          </div>

          <div className="content-card">
            <div className="card-title-bar">
              <h2>Assign Employee to Organization</h2>
            </div>
            <form onSubmit={handleAssignUser} style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end" }}>
              <div className="form-group" style={{ flex: 1, minWidth: "220px", margin: 0 }}>
                <label className="form-label">Select User</label>
                <select
                  className="form-select"
                  value={assignData.userId}
                  onChange={e => setAssignData({ ...assignData, userId: e.target.value })}
                  required
                >
                  <option value="">-- Choose User --</option>
                  {users.filter(u => u.role !== "admin").map(u => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.email}) - Role: {u.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ flex: 1, minWidth: "220px", margin: 0 }}>
                <label className="form-label">Select Organization</label>
                <select
                  className="form-select"
                  value={assignData.organizationId}
                  onChange={e => setAssignData({ ...assignData, organizationId: e.target.value })}
                  required
                >
                  <option value="">-- Choose Organization --</option>
                  {organizations.filter(o => o.status === "approved").map(o => (
                    <option key={o._id} value={o._id}>{o.name} ({o.type})</option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn-primary">Confirm Assignment</button>
            </form>
          </div>

          <div className="content-card">
            <div className="card-title-bar">
              <h2>Platform Users</h2>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Assigned Organization</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u._id}>
                      <td><strong>{u.name}</strong></td>
                      <td>{u.email}</td>
                      <td><span className="role-tag">{u.role}</span></td>
                      <td>
                        {u.organizationId?.name ? (
                          <span className="org-tag">{u.organizationId.name}</span>
                        ) : (
                          <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>Unassigned</span>
                        )}
                      </td>
                      <td><StatusBadge status={u.isActive ? "active" : "inactive"} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
