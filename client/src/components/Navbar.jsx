import React from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, isAuthenticated, logout, getDashboardPath } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const dashboardPath = user ? getDashboardPath(user.role) : "/login";

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <div className="navbar-left">
          <Link to={isAuthenticated ? dashboardPath : "/"} className="navbar-brand">
            <div className="brand-icon-wrapper">
              <svg className="brand-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <span className="brand-text">AgriTrace <span className="brand-accent">X</span></span>
          </Link>

          <div className="navbar-links">
            {isAuthenticated && (
              <Link
                to={dashboardPath}
                className={`nav-link ${location.pathname === dashboardPath ? "active" : ""}`}
              >
                Dashboard
              </Link>
            )}
            <Link
              to="/trace/APPLE001"
              className={`nav-link ${location.pathname.startsWith("/trace") ? "active" : ""}`}
            >
              Public Passport
            </Link>
          </div>
        </div>

        <div className="navbar-right">
          {isAuthenticated ? (
            <div className="user-profile-menu">
              <div className="user-info">
                <span className="user-name">{user.name}</span>
                <div className="user-badges">
                  <span className="role-tag">{user.role?.replace("_", " ")}</span>
                  {user.organization?.name && (
                    <span className="org-tag" title={user.organization.name}>
                      {user.organization.name}
                    </span>
                  )}
                </div>
              </div>
              <button onClick={handleLogout} className="btn-logout" title="Sign out of AgriTrace X">
                Logout
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn-login-nav">
              Staff Portal Login
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
