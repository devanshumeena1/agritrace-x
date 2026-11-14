import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import StatusBadge from "../components/StatusBadge";
import "./TracePage.css";

const API_URL =
  import.meta.env.VITE_API_URL ||
  `http://${window.location.hostname}:5000`;

export default function TracePage() {
  const { batchId } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");

    fetch(`${API_URL}/api/trace/${encodeURIComponent(batchId)}`)
      .then(async (res) => {
        const result = await res.json();
        if (!res.ok) {
          throw new Error(result.message || "Unable to load batch");
        }
        return result;
      })
      .then((result) => setData(result.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [batchId]);

  if (loading) {
    return (
      <main className="trace-page" style={{ textAlign: "center", paddingTop: "60px" }}>
        <p>Loading digital batch passport...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="trace-page" style={{ textAlign: "center", paddingTop: "60px" }}>
        <h2>Product Passport Notice</h2>
        <p style={{ color: "#c62828" }}>{error}</p>
        <Link to="/" style={{ color: "#16743c", fontWeight: "600" }}>Search Another Batch</Link>
      </main>
    );
  }

  if (!data) return <main className="trace-page"><p>Batch not found</p></main>;

  const { batch, parentBatch, journey = [], transfers = [], inspections = [], blockchainVerified } = data;

  return (
    <main className="trace-page">
      <header className="trace-header">
        <h1>AgriTrace X</h1>
        <p>Digital Agricultural Product Passport</p>
      </header>

      {/* Main Passport Card */}
      <section className="trace-card">
        <h2>{batch.crop}</h2>
        <p>Batch ID: <strong>{batch.batchId}</strong></p>

        {batch.parentBatchId && (
          <p style={{ background: "#e8f5e9", padding: "8px 12px", borderRadius: "6px", fontSize: "14px" }}>
            📦 <strong>Carton #{batch.cartonIndex}</strong> packed from parent consignment{" "}
            <Link to={`/trace/${encodeURIComponent(batch.parentBatchId)}`} style={{ color: "#16743c", fontWeight: "bold" }}>
              {batch.parentBatchId}
            </Link>
          </p>
        )}

        <p>Origin: {batch.origin}</p>
        <p>Registered Quantity: {batch.quantity} {batch.unit}</p>
        <p>Current Status: <StatusBadge status={batch.status} /></p>

        <div className="qr-container">
          <QRCodeSVG
            value={window.location.href}
            size={180}
            level="H"
            includeMargin
          />
          <p>Scan to verify this digital passport on any device</p>
        </div>

        <p className="verification">
          Blockchain verification:{" "}
          <strong style={{ color: blockchainVerified ? "#107c41" : "#c67c00" }}>
            {blockchainVerified ? "✓ Verified on Polygon Amoy Blockchain" : "Not yet anchored on Polygon"}
          </strong>
        </p>
      </section>

      {/* Independent Quality Certifications (Phase 4) */}
      <section className="trace-card">
        <h2>Independent Quality Certifications</h2>
        {inspections.length === 0 ? (
          <p style={{ color: "var(--text-muted, #666)" }}>
            No independent laboratory audits recorded for this batch yet.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {inspections.map((insp, index) => (
              <article
                key={index}
                style={{
                  border: "1px solid #d8e6dc",
                  borderRadius: "8px",
                  padding: "16px",
                  background: "#fbfdfb"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                  <h3 style={{ margin: 0, color: "#16743c", fontSize: "16px" }}>
                    {insp.inspectionType}
                  </h3>
                  <StatusBadge status={insp.result} />
                </div>

                <p style={{ margin: "4px 0", fontSize: "14px" }}>
                  <strong>Certified Grade:</strong> {insp.grade}
                </p>
                <p style={{ margin: "4px 0", fontSize: "14px" }}>
                  <strong>Audited By:</strong> {insp.organizationName || "Accredited Laboratory"}
                </p>

                {insp.metrics && (insp.metrics.moisture || insp.metrics.defects) ? (
                  <p style={{ margin: "4px 0", fontSize: "13px", color: "#555" }}>
                    Moisture: {insp.metrics.moisture}% &middot; Defect Tolerance: {insp.metrics.defects}%
                  </p>
                ) : null}

                <p style={{ margin: "6px 0", fontSize: "14px", fontStyle: "italic", color: "#333" }}>
                  "{insp.remarks}"
                </p>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px", fontSize: "12px", color: "#777" }}>
                  <span>Certified on: {new Date(insp.createdAt).toLocaleDateString()}</span>
                  {insp.evidenceUrl && (
                    <a
                      href={insp.evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: "#16743c", fontWeight: "bold" }}
                    >
                      View Lab Certificate ↗
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Supply Chain Journey */}
      <section className="trace-card">
        <h2>Supply Chain Journey</h2>

        {journey.length === 0 ? (
          <p>No events recorded yet.</p>
        ) : (
          <div className="timeline">
            {journey.map((event, index) => (
              <article className="timeline-item" key={index}>
                <h3>{event.eventType}</h3>
                <p>{event.description}</p>
                <p>Location: {event.location}</p>
                <small>
                  {new Date(event.createdAt).toLocaleString()} &middot; Performed by: {event.performedBy}
                </small>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Confirmed Transfers */}
      <section className="trace-card">
        <h2>Confirmed Custody Transfers</h2>

        {transfers.length === 0 ? (
          <p>No confirmed transfers yet.</p>
        ) : (
          transfers.map((transfer, index) => (
            <article className="transfer-item" key={index}>
              <h3>{transfer.fromParty} → {transfer.toParty}</h3>
              <p>
                Quantity: {transfer.quantity} {transfer.unit}
              </p>
              <p>
                Received:{" "}
                {new Date(transfer.receivedAt).toLocaleString()}
              </p>
            </article>
          ))
        )}
      </section>
    </main>
  );
}
