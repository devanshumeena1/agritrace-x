import React, { useState } from "react";

export default function QRScannerModal({ isOpen, onClose, onScan, title = "Scan or Enter Batch / Carton ID" }) {
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = inputValue.trim();
    if (!clean) {
      setError("Please enter a valid batch ID or QR code URL");
      return;
    }

    // If input is full URL, extract the batchId from /trace/:batchId
    let extractedId = clean;
    if (clean.includes("/trace/")) {
      const parts = clean.split("/trace/");
      extractedId = decodeURIComponent(parts[parts.length - 1].split("?")[0].split("#")[0]);
    }

    onScan(extractedId);
    setInputValue("");
    setError("");
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="btn-close" onClick={onClose}>&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="scanner-form">
          <p className="scanner-instruction">
            Scan physical QR code with a handheld barcode/QR reader, or paste/type the batch identifier or passport link below:
          </p>

          <div className="form-group">
            <input
              type="text"
              autoFocus
              className="form-input mono"
              placeholder="e.g. APPLE001 or scan QR payload"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (error) setError("");
              }}
            />
          </div>

          {error && <div className="alert-banner alert-error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary">Confirm & Load</button>
          </div>
        </form>
      </div>
    </div>
  );
}
