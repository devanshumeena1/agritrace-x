// Centralized API client for AgriTrace X

export const API_URL = (
  import.meta.env.VITE_API_URL ||
  `http://${window.location.hostname}:5000`
).replace(/\/+$/, "");

export async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem("agritrace_token");
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const url = `${API_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers
  });

  const contentType = response.headers.get("content-type");
  let data = null;
  if (contentType && contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = { message: await response.text() };
  }

  if (!response.ok) {
    const errorMsg = data?.message || `Request failed with status ${response.status}`;
    const error = new Error(errorMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

// Authentication
export const authApi = {
  login: (email, password) =>
    apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    }),
  getMe: () => apiFetch("/api/auth/me"),
  getUsers: () => apiFetch("/api/auth/users"),
  createUser: (userData) =>
    apiFetch("/api/auth/users", {
      method: "POST",
      body: JSON.stringify(userData)
    })
};

// Organizations
export const orgApi = {
  getOrganizations: () => apiFetch("/api/organizations"),
  getMyOrganization: () => apiFetch("/api/organizations/me"),
  createOrganization: (orgData) =>
    apiFetch("/api/organizations", {
      method: "POST",
      body: JSON.stringify(orgData)
    }),
  updateStatus: (organizationId, status) =>
    apiFetch(`/api/organizations/${organizationId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    }),
  assignUser: (organizationId, userId) =>
    apiFetch(`/api/organizations/${organizationId}/users/${userId}`, {
      method: "PATCH"
    })
};

// Batches
export const batchApi = {
  getBatches: () => apiFetch("/api/batches"),
  getBatchById: (batchId) => apiFetch(`/api/batches/${encodeURIComponent(batchId)}`),
  createBatch: (batchData) =>
    apiFetch("/api/batches", {
      method: "POST",
      body: JSON.stringify(batchData)
    }),
  splitBatch: (batchId, splitData) =>
    apiFetch(`/api/batches/${encodeURIComponent(batchId)}/split`, {
      method: "POST",
      body: JSON.stringify(splitData)
    })
};

// Transfers
export const transferApi = {
  getTransfers: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiFetch(`/api/transfers${query ? `?${query}` : ""}`);
  },
  getTransferById: (id) => apiFetch(`/api/transfers/${id}`),
  createTransfer: (transferData) =>
    apiFetch("/api/transfers", {
      method: "POST",
      body: JSON.stringify(transferData)
    }),
  receiveTransfer: (id, data = {}) =>
    apiFetch(`/api/transfers/${id}/receive`, {
      method: "PATCH",
      body: JSON.stringify(data)
    })
};

// Inventory
export const inventoryApi = {
  getInventory: () => apiFetch("/api/inventory"),
  getBatchInventory: (batchId) =>
    apiFetch(`/api/inventory/${encodeURIComponent(batchId)}`),
  initializeInventory: (data) =>
    apiFetch("/api/inventory/initialize", {
      method: "POST",
      body: JSON.stringify(data)
    })
};

// Trace (Public)
export const traceApi = {
  getTrace: (batchId) =>
    apiFetch(`/api/trace/${encodeURIComponent(batchId)}`)
};

// Blockchain
export const blockchainApi = {
  anchorBatch: (batchId) =>
    apiFetch(`/api/blockchain/anchor/${encodeURIComponent(batchId)}`, {
      method: "POST"
    }),
  verifyBatch: (batchId) =>
    apiFetch(`/api/blockchain/verify/${encodeURIComponent(batchId)}`)
};

// Inspections
export const inspectionApi = {
  getInspections: (batchId) =>
    apiFetch(`/api/inspections${batchId ? `?batchId=${encodeURIComponent(batchId)}` : ""}`),
  createInspection: (inspectionData) =>
    apiFetch("/api/inspections", {
      method: "POST",
      body: JSON.stringify(inspectionData)
    })
};
