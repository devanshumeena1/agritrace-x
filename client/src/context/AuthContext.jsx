import React, { createContext, useContext, useState, useEffect } from "react";
import { authApi } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("agritrace_token") || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Helper to determine dashboard path based on role
  const getDashboardPath = (role) => {
    switch (role) {
      case "admin":
        return "/admin";
      case "collection_center":
        return "/collection-center";
      case "warehouse":
        return "/warehouse";
      case "inspector":
        return "/inspector";
      case "exporter":
        return "/exporter";
      case "farmer":
        return "/collection-center";
      default:
        return "/trace/APPLE001";
    }
  };

  // Restore authenticated session on page reload
  useEffect(() => {
    const restoreSession = async () => {
      const storedToken = localStorage.getItem("agritrace_token");
      if (!storedToken) {
        setLoading(false);
        return;
      }

      try {
        const res = await authApi.getMe();
        if (res.success && res.user) {
          setUser(res.user);
        } else {
          logout();
        }
      } catch (err) {
        console.warn("Session restore failed:", err.message);
        logout();
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    setError(null);
    try {
      const res = await authApi.login(email, password);
      if (res.success && res.token) {
        localStorage.setItem("agritrace_token", res.token);
        setToken(res.token);
        setUser(res.user);
        return { success: true, user: res.user, dashboard: getDashboardPath(res.user.role) };
      }
      throw new Error(res.message || "Login failed");
    } catch (err) {
      const msg = err.data?.message || err.message || "Failed to log in";
      setError(msg);
      return { success: false, error: msg };
    }
  };

  const logout = () => {
    localStorage.removeItem("agritrace_token");
    setToken(null);
    setUser(null);
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        error,
        login,
        logout,
        getDashboardPath,
        isAuthenticated: !!user
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
