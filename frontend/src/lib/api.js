const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}/api${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  const aiMode = response.headers.get("X-FocusWell-AI-Mode");

  if (!response.ok) {
    throw new Error(payload?.error || "Request failed");
  }

  if (payload && typeof payload === "object" && !Array.isArray(payload) && aiMode) {
    Object.defineProperty(payload, "_aiMode", {
      value: aiMode,
      enumerable: false
    });
  }

  return payload;
}

export const api = {
  getProfile: () => request("/profile"),
  saveProfile: (profile) => request("/profile", { method: "POST", body: JSON.stringify(profile) }),
  getLogs: () => request("/logs"),
  createLog: (log) => request("/logs", { method: "POST", body: JSON.stringify(log) }),
  analyzeLog: (logId) => request("/ai/analyze-log", { method: "POST", body: JSON.stringify({ logId }) }),
  chat: (message) => request("/ai/chat", { method: "POST", body: JSON.stringify({ message }) }),
  getInsights: () => request("/insights"),
  exportUrl: `${API_BASE}/api/export`
};
