
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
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

  if (loading) return <p>Loading batch journey...</p>;
  if (error) return <p>{error}</p>;
  if (!data) return <p>Batch not found</p>;

  const { batch, journey, transfers, blockchainVerified } = data;

  return (
    <main className="trace-page">
      <header className="trace-header">
        <h1>AgriTrace X</h1>
        <p>Digital Agricultural Product Passport</p>
      </header>

      <section className="trace-card">
        <h2>{batch.crop}</h2>
        <p>Batch ID: {batch.batchId}</p>
        <p>Origin: {batch.origin}</p>
        <p>Registered Quantity: {batch.quantity} {batch.unit}</p>
        <p>Current Status: {batch.status}</p>

        <div className="qr-container">
          <QRCodeSVG
            value={window.location.href}
            size={180}
          />
          <p>Scan to view this batch</p>
        </div>

        <p className="verification">
          Blockchain verification:{" "}
          <strong>
            {blockchainVerified ? "Verified" : "Not yet verified"}
          </strong>
        </p>
      </section>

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
                  {new Date(event.createdAt).toLocaleString()}
                </small>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="trace-card">
        <h2>Confirmed Transfers</h2>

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
