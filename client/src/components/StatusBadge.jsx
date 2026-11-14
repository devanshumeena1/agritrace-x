import React from "react";

export default function StatusBadge({ status, type = "status" }) {
  const norm = (status || "").toString().toLowerCase().trim();

  let bg = "#e8f5e9";
  let color = "#16743c";
  let border = "#a5d6a7";

  if (["in transit", "pending", "conditional"].includes(norm)) {
    bg = "#fff8e1";
    color = "#b78103";
    border = "#ffe082";
  } else if (["rejected", "suspended", "failed"].includes(norm)) {
    bg = "#ffebee";
    color = "#c62828";
    border = "#ef9a9a";
  } else if (["at warehouse", "stored", "processed"].includes(norm)) {
    bg = "#e3f2fd";
    color = "#1565c0";
    border = "#90caf9";
  } else if (["accepted", "approved", "delivered", "passed", "verified"].includes(norm)) {
    bg = "#e8f5e9";
    color = "#2e7d32";
    border = "#81c784";
  }

  return (
    <span
      style={{
        display: "inline-block",
        padding: "4px 10px",
        fontSize: "12px",
        fontWeight: "600",
        borderRadius: "12px",
        backgroundColor: bg,
        color: color,
        border: `1px solid ${border}`,
        textTransform: "capitalize",
        letterSpacing: "0.2px"
      }}
    >
      {status}
    </span>
  );
}
