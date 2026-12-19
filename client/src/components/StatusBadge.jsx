import React from "react";

export default function StatusBadge({ status, type = "status" }) {
  const norm = (status || "").toString().toLowerCase().trim();

  // Modern soft palette with matching indicator dot
  let bg = "#ecfdf5";
  let color = "#065f46";
  let border = "#a7f3d0";
  let dot = "#059669";

  if (["in transit", "pending", "conditional"].includes(norm)) {
    bg = "#fffbeb";
    color = "#92400e";
    border = "#fde68a";
    dot = "#d97706";
  } else if (["rejected", "suspended", "failed"].includes(norm)) {
    bg = "#fef2f2";
    color = "#991b1b";
    border = "#fecaca";
    dot = "#dc2626";
  } else if (["at warehouse", "stored", "processed"].includes(norm)) {
    bg = "#f0f9ff";
    color = "#075985";
    border = "#bae6fd";
    dot = "#0284c7";
  } else if (["accepted", "approved", "delivered", "passed", "verified"].includes(norm)) {
    bg = "#ecfdf5";
    color = "#065f46";
    border = "#a7f3d0";
    dot = "#059669";
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "3.5px 10px",
        fontSize: "12px",
        fontWeight: "600",
        borderRadius: "9999px",
        backgroundColor: bg,
        color: color,
        border: `1px solid ${border}`,
        textTransform: "capitalize",
        letterSpacing: "0.02em",
        whiteSpace: "nowrap"
      }}
    >
      <span
        style={{
          width: "6px",
          height: "6px",
          borderRadius: "50%",
          backgroundColor: dot,
          display: "inline-block"
        }}
      />
      {status}
    </span>
  );
}
