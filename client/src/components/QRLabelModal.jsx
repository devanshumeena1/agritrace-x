import React from "react";
import { QRCodeSVG } from "qrcode.react";

export default function QRLabelModal({ isOpen, onClose, batch, cartonInfo = null }) {
  if (!isOpen || !batch) return null;

  const publicTraceUrl = `${window.location.origin}/trace/${encodeURIComponent(cartonInfo?.batchId || batch.batchId)}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container print-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Digital Traceability Label</h2>
          <button className="btn-close" onClick={onClose}>&times;</button>
        </div>

        <div className="label-preview printable-area">
          <div className="label-header">
            <h3>AgriTrace X Authenticated Label</h3>
            <span className="label-badge">Blockchain Verified</span>
          </div>

          <div className="label-body">
            <div className="qr-wrapper">
              <QRCodeSVG value={publicTraceUrl} size={160} level="H" includeMargin />
              <small className="qr-subtext">Scan to view Passport</small>
            </div>

            <div className="label-details">
              <div className="label-row">
                <span className="label-key">Product:</span>
                <strong className="label-value">{batch.crop}</strong>
              </div>
              <div className="label-row">
                <span className="label-key">Batch ID:</span>
                <span className="label-value mono">{cartonInfo?.batchId || batch.batchId}</span>
              </div>
              {cartonInfo && (
                <div className="label-row">
                  <span className="label-key">Carton:</span>
                  <span className="label-value">{cartonInfo.cartonIndex} of {cartonInfo.totalCartons} (Parent: {batch.batchId})</span>
                </div>
              )}
              <div className="label-row">
                <span className="label-key">Quantity:</span>
                <span className="label-value">{cartonInfo ? `${cartonInfo.quantity} ${batch.unit}` : `${batch.quantity} ${batch.unit}`}</span>
              </div>
              <div className="label-row">
                <span className="label-key">Origin:</span>
                <span className="label-value">{batch.origin}</span>
              </div>
              <div className="label-row">
                <span className="label-key">Registered:</span>
                <span className="label-value">{new Date(batch.createdAt || Date.now()).toLocaleDateString()}</span>
              </div>
            </div>
          </div>

          <div className="label-footer">
            <small>Immutable supply chain passport powered by Polygon Amoy blockchain</small>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Close</button>
          <button className="btn-primary" onClick={handlePrint}>Print Label</button>
        </div>
      </div>
    </div>
  );
}
