import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import StatusBadge from "../components/StatusBadge";
import "./TracePage.css";

const API_URL = (
  import.meta.env.VITE_API_URL ||
  `http://${window.location.hostname}:5000`
).replace(/\/+$/, "");

export default function TracePage() {
  const { batchId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [searchId, setSearchId] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    setCopied(false);

    fetch(`${API_URL}/api/trace/${encodeURIComponent(batchId)}`)
      .then(async (res) => {
        const result = await res.json();
        if (!res.ok) {
          throw new Error(result.message || "Unable to load batch passport");
        }
        return result;
      })
      .then((result) => setData(result.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [batchId]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchId.trim()) {
      navigate(`/trace/${encodeURIComponent(searchId.trim())}`);
      setSearchId("");
    }
  };

  if (loading) {
    return (
      <main className="trace-page" style={{ textAlign: "center", paddingTop: "80px" }}>
        <div style={{ display: "inline-block", padding: "30px", background: "#ffffff", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "32px", marginBottom: "12px" }}>🌾</div>
          <h2 style={{ fontSize: "18px", color: "#064e3b", margin: 0 }}>Verifying Cryptographic Passport...</h2>
          <p style={{ color: "#64748b", fontSize: "14px", marginTop: "6px" }}>Querying Polygon Amoy anchor and supply chain nodes</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="trace-page" style={{ textAlign: "center", paddingTop: "80px" }}>
        <div style={{ maxWidth: "480px", margin: "0 auto", background: "#ffffff", padding: "36px", borderRadius: "16px", boxShadow: "0 4px 20px rgba(0,0,0,0.06)", border: "1px solid #fee2e2" }}>
          <div style={{ fontSize: "36px", marginBottom: "12px" }}>⚠️</div>
          <h2 style={{ color: "#991b1b", fontSize: "20px", margin: "0 0 8px" }}>Passport Verification Notice</h2>
          <p style={{ color: "#64748b", fontSize: "14px", marginBottom: "20px" }}>{error}</p>
          <form onSubmit={handleSearch} style={{ display: "flex", gap: "8px", marginBottom: "16px" }}>
            <input
              type="text"
              className="trace-search-input"
              style={{ border: "1.5px solid #cbd5e1", borderRadius: "8px" }}
              placeholder="e.g. APPLE001"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
            />
            <button type="submit" className="trace-search-btn">Search</button>
          </form>
          <Link to="/" style={{ color: "#059669", fontWeight: "600", fontSize: "13.5px" }}>Return to Home</Link>
        </div>
      </main>
    );
  }

  if (!data) return <main className="trace-page"><p>Batch not found</p></main>;

  const { batch, parentBatch, journey = [], transfers = [], inspections = [], blockchainVerified } = data;

  const getEventIcon = (eventType = "") => {
    const norm = eventType.toLowerCase();
    if (norm.includes("harvest")) return "🌱";
    if (norm.includes("storage") || norm.includes("intake") || norm.includes("warehouse")) return "🏢";
    if (norm.includes("transit") || norm.includes("dispatch") || norm.includes("shipment")) return "🚚";
    if (norm.includes("inspect") || norm.includes("quality") || norm.includes("lab")) return "🔬";
    if (norm.includes("pack") || norm.includes("split") || norm.includes("carton")) return "📦";
    if (norm.includes("export") || norm.includes("customs") || norm.includes("port")) return "🚢";
    return "📍";
  };

  return (
    <main className="trace-page">
      {/* Header & Quick Search Bar */}
      <header className="trace-header">
        <div className="passport-top-pill">
          <span className="pulse-dot" />
          <span>Decentralized Agricultural Passport</span>
        </div>
        <h1>AgriTrace X Provenance</h1>
        <p>Immutable farm-to-table traceability verified on Polygon Amoy blockchain</p>

        <form onSubmit={handleSearch} className="trace-search-bar">
          <input
            type="text"
            className="trace-search-input"
            placeholder="Search another Batch ID or Carton ID..."
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
          />
          <button type="submit" className="trace-search-btn">Lookup</button>
        </form>
      </header>

      {/* Main Passport Hero Card */}
      <section className="trace-card trace-card-hero">
        <div className="hero-product-header">
          <div>
            <h2 className="hero-crop-name">{batch.crop}</h2>
            <div className="hero-batch-id-box">
              <span>Batch: {batch.batchId}</span>
              <button
                type="button"
                className="btn-copy-id"
                onClick={handleCopyLink}
                title="Copy passport URL to clipboard"
              >
                {copied ? "Copied! ✓" : "Copy Link"}
              </button>
            </div>
          </div>
          <div>
            <StatusBadge status={batch.status} />
          </div>
        </div>

        {/* Carton Genealogy Information */}
        {batch.parentBatchId && (
          <div className="carton-genealogy-pill">
            <span style={{ fontSize: "18px" }}>📦</span>
            <span>
              <strong>Export Carton #{batch.cartonIndex}</strong> packed from parent consignment{" "}
              <Link to={`/trace/${encodeURIComponent(batch.parentBatchId)}`}>
                {batch.parentBatchId}
              </Link>
            </span>
          </div>
        )}

        {/* 4-Item Quick Specs Grid */}
        <div className="product-specs-grid">
          <div className="spec-tile">
            <span className="spec-tile-label">Origin Location</span>
            <span className="spec-tile-value">📍 {batch.origin}</span>
          </div>
          <div className="spec-tile">
            <span className="spec-tile-label">Registered Mass</span>
            <span className="spec-tile-value">⚖️ {batch.quantity} {batch.unit}</span>
          </div>
          <div className="spec-tile">
            <span className="spec-tile-label">Registration Date</span>
            <span className="spec-tile-value">📅 {new Date(batch.createdAt).toLocaleDateString()}</span>
          </div>
          <div className="spec-tile">
            <span className="spec-tile-label">Custody State</span>
            <span className="spec-tile-value">🛡️ {batch.status}</span>
          </div>
        </div>

        {/* QR Code and Sharing Section */}
        <div className="passport-qr-section">
          <div className="qr-box">
            <QRCodeSVG
              value={window.location.href}
              size={150}
              level="H"
              includeMargin
            />
          </div>
          <div className="qr-meta">
            <h4>Cryptographic QR Passport</h4>
            <p>
              Scan with any mobile camera or handheld 2D scanner to view real-time laboratory audits, custody transfers, and blockchain proofs.
            </p>
            <div className="qr-actions-row">
              <button type="button" className="btn-action-sm" onClick={() => window.print()}>
                🖨️ Print Certificate
              </button>
              <button type="button" className="btn-action-sm" onClick={handleCopyLink}>
                🔗 Share Passport
              </button>
            </div>
          </div>
        </div>

        {/* Blockchain Verification Badge Card */}
        <div className={`blockchain-badge-card ${blockchainVerified ? "blockchain-badge-verified" : "blockchain-badge-unverified"}`}>
          <div style={{ fontSize: "24px" }}>
            {blockchainVerified ? "🛡️" : "⏳"}
          </div>
          <div>
            <strong>
              {blockchainVerified
                ? "Cryptographically Anchored on Polygon Amoy Blockchain"
                : "Anchor Pending Polygon Amoy Settlement"}
            </strong>
            <div style={{ fontSize: "12.5px", marginTop: "2px", opacity: 0.85 }}>
              {blockchainVerified
                ? "Keccak-256 root hash verified against Polygon smart contract state."
                : "Batch registered in consensus pipeline awaiting block miner inclusion."}
            </div>
          </div>
        </div>
      </section>

      {/* Independent Laboratory Quality Certifications */}
      <section className="trace-card">
        <div className="trace-card-title">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
          <span>Independent Quality & Laboratory Certifications</span>
        </div>

        {inspections.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🔬</div>
            <div className="empty-state-title">No Laboratory Audits Yet</div>
            <div className="empty-state-text">
              Independent laboratory quality inspections will appear here once audited by accredited certifiers.
            </div>
          </div>
        ) : (
          <div>
            {inspections.map((insp, index) => (
              <article key={index} className="cert-card">
                <div className="cert-header">
                  <h3 className="cert-title">{insp.inspectionType}</h3>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <span className="cert-grade-tag">★ {insp.grade}</span>
                    <StatusBadge status={insp.result} />
                  </div>
                </div>

                <div className="cert-metrics-row">
                  <div className="metric-bar-item">
                    <div className="metric-label">Certified Grade</div>
                    <div className="metric-val">{insp.grade}</div>
                  </div>
                  {insp.metrics?.moisture !== undefined && (
                    <div className="metric-bar-item">
                      <div className="metric-label">Moisture Content</div>
                      <div className="metric-val">{insp.metrics.moisture}%</div>
                    </div>
                  )}
                  {insp.metrics?.defects !== undefined && (
                    <div className="metric-bar-item">
                      <div className="metric-label">Defect Tolerance</div>
                      <div className="metric-val">{insp.metrics.defects}%</div>
                    </div>
                  )}
                </div>

                {insp.remarks && (
                  <div className="cert-remarks">
                    "{insp.remarks}"
                  </div>
                )}

                <div className="cert-footer">
                  <span>
                    <strong>Audited By:</strong> {insp.organizationName || "Accredited Laboratory"} &middot;{" "}
                    {new Date(insp.createdAt).toLocaleDateString()}
                  </span>
                  {insp.evidenceUrl && (
                    <a
                      href={insp.evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cert-link"
                    >
                      View Official Lab Certificate ↗
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Supply Chain Journey Timeline */}
      <section className="trace-card">
        <div className="trace-card-title">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>
          <span>Immutable Supply Chain Journey</span>
        </div>

        {journey.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🌱</div>
            <div className="empty-state-title">No Journey Events Recorded Yet</div>
            <div className="empty-state-text">Events will be added as the consignment moves through nodes.</div>
          </div>
        ) : (
          <div className="timeline">
            {journey.map((event, index) => (
              <article className="timeline-item" key={index}>
                <div className="timeline-node">
                  {getEventIcon(event.eventType)}
                </div>
                <div className="timeline-content">
                  <div className="timeline-top">
                    <h3 className="timeline-type">{event.eventType}</h3>
                    <span className="timeline-time">
                      {new Date(event.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="timeline-desc">{event.description}</p>
                  <div className="timeline-meta">
                    <span className="meta-chip">📍 {event.location}</span>
                    <span className="meta-chip">👤 Performed by: {event.performedBy}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Confirmed Custody Transfers */}
      <section className="trace-card">
        <div className="trace-card-title">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="1" y="3" width="15" height="13" />
            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
            <circle cx="5.5" cy="18.5" r="2.5" />
            <circle cx="18.5" cy="18.5" r="2.5" />
          </svg>
          <span>Confirmed Custody Transfers</span>
        </div>

        {transfers.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🚚</div>
            <div className="empty-state-title">No Transfers Recorded Yet</div>
            <div className="empty-state-text">Transfer receipts confirmed between nodes will appear here.</div>
          </div>
        ) : (
          <div>
            {transfers.map((transfer, index) => (
              <article className="transfer-route-card" key={index}>
                <div className="transfer-route-flow">
                  <span>{transfer.fromParty}</span>
                  <span className="transfer-route-arrow">➔</span>
                  <span>{transfer.toParty}</span>
                </div>
                <div className="transfer-meta-right">
                  <strong style={{ color: "#064e3b" }}>{transfer.quantity} {transfer.unit}</strong>
                  <span>Received: {new Date(transfer.receivedAt).toLocaleString()}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="trace-footer">
        <p>
          Powered by <strong>AgriTrace X Decentralized Traceability Protocol</strong> &middot; Polygon Amoy Network
        </p>
        <p style={{ fontSize: "12px", opacity: 0.8 }}>
          Every event and custody transfer is cryptographically verified against on-chain smart contract hashes.
        </p>
      </footer>
    </main>
  );
}
