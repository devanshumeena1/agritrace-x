import React, { useState, useEffect } from "react";
import { batchApi, inspectionApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";

export default function InspectorDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("record");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [batches, setBatches] = useState([]);
  const [inspections, setInspections] = useState([]);

  // Inspection form
  const [form, setForm] = useState({
    batchId: "",
    inspectionType: "Phytosanitary & Quality Standard",
    result: "Passed",
    grade: "Grade A Export Quality",
    moisturePercent: "12.5",
    defectsPercent: "0.5",
    remarks: "Sample conforms to international export standards. Free from pests and pesticide residues.",
    evidenceUrl: "https://ipfs.io/ipfs/bafybeicg.../lab_analysis_report.pdf"
  });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [batchRes, inspRes] = await Promise.all([
        batchApi.getBatches(),
        inspectionApi.getInspections()
      ]);

      if (batchRes.success) setBatches(batchRes.data);
      if (inspRes.success) setInspections(inspRes.data);
    } catch (err) {
      setError(err.message || "Failed to load inspection workspace");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmitInspection = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!form.batchId) {
      setError("Please select a batch to inspect");
      return;
    }

    try {
      const res = await inspectionApi.createInspection({
        batchId: form.batchId,
        inspectionType: form.inspectionType,
        result: form.result,
        grade: form.grade,
        metrics: {
          moisture: Number(form.moisturePercent) || 0,
          defects: Number(form.defectsPercent) || 0
        },
        remarks: form.remarks,
        evidenceUrl: form.evidenceUrl
      });

      if (res.success) {
        setSuccessMsg(`Quality inspection for batch ${form.batchId} certified and recorded on timeline!`);
        loadData();
      }
    } catch (err) {
      setError(err.message || "Failed to submit inspection");
    }
  };

  return (
    <div className="dashboard-layout">
      <div className="dashboard-header">
        <div>
          <h1>Quality Inspection & Certification</h1>
          <p className="dashboard-subtitle">
            Accredited Laboratory: <strong>{user?.organization?.name || "Independent Inspection Authority"}</strong> ({user?.organization?.location})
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
            <div className="stat-label">Certified Inspections</div>
            <span style={{ fontSize: "20px" }}>🔬</span>
          </div>
          <div className="stat-value">{inspections.length}</div>
          <div className="stat-subtext">Independent audit reports</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Passed Batches</div>
            <span style={{ fontSize: "20px" }}>✨</span>
          </div>
          <div className="stat-value" style={{ color: "var(--primary)" }}>
            {inspections.filter(i => i.result === "Passed").length}
          </div>
          <div className="stat-subtext">Approved for global export</div>
        </div>
        <div className="stat-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="stat-label">Flagged / Conditional</div>
            <span style={{ fontSize: "20px" }}>⚠️</span>
          </div>
          <div className="stat-value" style={{ color: "var(--accent-rose)" }}>
            {inspections.filter(i => ["Failed", "Conditional"].includes(i.result)).length}
          </div>
          <div className="stat-subtext">Required quarantine or re-test</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === "record" ? "active" : ""}`}
          onClick={() => setActiveTab("record")}
        >
          Conduct Quality Inspection
        </button>
        <button
          className={`tab-btn ${activeTab === "history" ? "active" : ""}`}
          onClick={() => setActiveTab("history")}
        >
          Inspection Audit Logs ({inspections.length})
        </button>
      </div>

      {/* Tab: Record */}
      {activeTab === "record" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Record Independent Inspection & Grading</h2>
          </div>
          <form onSubmit={handleSubmitInspection}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Target Batch ID</label>
                <select
                  className="form-select mono"
                  value={form.batchId}
                  onChange={e => setForm({ ...form, batchId: e.target.value })}
                  required
                >
                  <option value="">-- Choose Harvest Batch --</option>
                  {batches.map(b => (
                    <option key={b._id} value={b.batchId}>
                      {b.batchId} - {b.crop} ({b.origin})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Inspection Standard / Protocol</label>
                <select
                  className="form-select"
                  value={form.inspectionType}
                  onChange={e => setForm({ ...form, inspectionType: e.target.value })}
                  required
                >
                  <option value="Phytosanitary & Quality Standard">Phytosanitary & Quality Standard</option>
                  <option value="USDA Organic Certification">USDA Organic Certification</option>
                  <option value="GlobalG.A.P. Compliance">GlobalG.A.P. Compliance</option>
                  <option value="Heavy Metals & Chemical Residue">Heavy Metals & Chemical Residue</option>
                  <option value="Moisture & Physical Purity">Moisture & Physical Purity</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Inspection Verdict</label>
                <select
                  className="form-select"
                  value={form.result}
                  onChange={e => setForm({ ...form, result: e.target.value })}
                  required
                >
                  <option value="Passed">Passed (Meets Standard)</option>
                  <option value="Conditional">Conditional (Remediation Needed)</option>
                  <option value="Failed">Failed (Unsafe / Rejected)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Official Quality Grade</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Grade A Export Quality"
                  value={form.grade}
                  onChange={e => setForm({ ...form, grade: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Moisture Content (%)</label>
                <input
                  type="number"
                  step="0.1"
                  className="form-input"
                  value={form.moisturePercent}
                  onChange={e => setForm({ ...form, moisturePercent: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Defect Tolerance (%)</label>
                <input
                  type="number"
                  step="0.1"
                  className="form-input"
                  value={form.defectsPercent}
                  onChange={e => setForm({ ...form, defectsPercent: e.target.value })}
                />
              </div>

              <div className="form-group" style={{ gridColumn: "span 2" }}>
                <label className="form-label">Supporting Evidence / Lab Certificate Link (IPFS / URL)</label>
                <input
                  type="url"
                  className="form-input mono"
                  placeholder="https://ipfs.io/ipfs/..."
                  value={form.evidenceUrl}
                  onChange={e => setForm({ ...form, evidenceUrl: e.target.value })}
                />
              </div>

              <div className="form-group" style={{ gridColumn: "span 2" }}>
                <label className="form-label">Laboratory Remarks & Evaluation Findings</label>
                <textarea
                  className="form-textarea"
                  value={form.remarks}
                  onChange={e => setForm({ ...form, remarks: e.target.value })}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn-primary">Sign & Certify Quality Report</button>
          </form>
        </div>
      )}

      {/* Tab: History */}
      {activeTab === "history" && (
        <div className="content-card">
          <div className="card-title-bar">
            <h2>Independent Quality Certificates & History</h2>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Protocol</th>
                  <th>Verdict</th>
                  <th>Grade</th>
                  <th>Audited By</th>
                  <th>Date Certified</th>
                  <th>Passport</th>
                </tr>
              </thead>
              <tbody>
                {inspections.map(insp => (
                  <tr key={insp._id}>
                    <td className="mono"><strong>{insp.batchId}</strong></td>
                    <td>{insp.inspectionType}</td>
                    <td><StatusBadge status={insp.result} /></td>
                    <td><strong>{insp.grade}</strong></td>
                    <td>{insp.performedBy || insp.organizationId?.name}</td>
                    <td>{new Date(insp.createdAt).toLocaleDateString()}</td>
                    <td>
                      <a
                        href={`/trace/${encodeURIComponent(insp.batchId)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-action-sm"
                        style={{ textDecoration: "none" }}
                      >
                        Verify
                      </a>
                    </td>
                  </tr>
                ))}
                {inspections.length === 0 && (
                  <tr><td colSpan="7" style={{ textAlign: "center" }}>No inspections recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
