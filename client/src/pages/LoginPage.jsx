import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState("");

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError("");

    if (!email.trim() || !password) {
      setLocalError("Email and password are required");
      return;
    }

    setLoading(true);
    const result = await login(email.trim(), password);
    setLoading(false);

    if (result.success) {
      navigate(from || result.dashboard, { replace: true });
    } else {
      setLocalError(result.error || "Authentication failed");
    }
  };

  const handleDemoFill = (demoEmail, demoPass) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setLocalError("");
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
            <div className="brand-icon-wrapper" style={{ width: "48px", height: "48px", borderRadius: "14px" }}>
              <svg className="brand-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
          </div>
          <h1>AgriTrace X Portal</h1>
          <p>Sign in to access your enterprise supply chain node</p>
        </div>

        {localError && (
          <div className="alert-banner alert-error">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{localError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              className="form-input"
              placeholder="e.g. admin@agritrace.io"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="form-input"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: "100%", marginTop: "8px", padding: "12px", fontSize: "14.5px" }}
            disabled={loading}
          >
            {loading ? (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ animation: "spin 1s linear infinite" }}>
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                </svg>
                <span>Authenticating Node...</span>
              </>
            ) : (
              "Sign In to Node"
            )}
          </button>
        </form>

        <div style={{ marginTop: "28px", paddingTop: "20px", borderTop: "1px solid var(--border-light)", fontSize: "12px", color: "var(--text-muted)" }}>
          <p style={{ margin: "0 0 10px 0", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-secondary)" }}>
            Quick Demo Role Autofill:
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            <button
              type="button"
              className="btn-action-sm"
              onClick={() => handleDemoFill("admin@agritrace.io", "Admin12345!")}
            >
              👑 Admin
            </button>
            <button
              type="button"
              className="btn-action-sm"
              onClick={() => handleDemoFill("farm@salinas.com", "Farm12345!")}
            >
              🌾 Collection Center
            </button>
            <button
              type="button"
              className="btn-action-sm"
              onClick={() => handleDemoFill("wh@bayarea.com", "Warehouse12345!")}
            >
              🏢 Warehouse
            </button>
            <button
              type="button"
              className="btn-action-sm"
              onClick={() => handleDemoFill("inspector@agritrace.io", "Inspector12345!")}
            >
              🔬 Inspector
            </button>
            <button
              type="button"
              className="btn-action-sm"
              onClick={() => handleDemoFill("exporter@pacific.com", "Export12345!")}
            >
              🚢 Exporter
            </button>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
