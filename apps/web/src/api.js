// Le serveur redige ses messages d'erreur dans la langue de l'interface.
import { getState } from "./store.js";

const API_ROOT = import.meta.env.VITE_API_URL || "/api";

let csrfToken = null;

async function ensureCsrf() {
  if (csrfToken) return csrfToken;
  const response = await fetch(`${API_ROOT}/auth/csrf/`, { credentials: "include" });
  const data = await response.json();
  csrfToken = data.csrfToken;
  return csrfToken;
}

export async function api(path, options = {}, retryingCsrf = false) {
  const method = options.method || "GET";
  const headers = { ...(options.headers || {}), "Accept-Language": getState().language };
  if (options.body && typeof options.body !== "string") {
    headers["Content-Type"] = "application/json";
    options = { ...options, body: JSON.stringify(options.body) };
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
    headers["X-CSRFToken"] = await ensureCsrf();
  }
  const response = await fetch(`${API_ROOT}${path}`, { ...options, method, headers, credentials: "include" });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (response.status === 403 && !retryingCsrf && String(data.detail || "").startsWith("CSRF Failed")) {
    csrfToken = null;
    return api(path, { ...options, headers }, true);
  }
  if (!response.ok) {
    const detail = Array.isArray(data.detail) ? data.detail.join(" ") : data.detail;
    // `detail` : la phrase du serveur, affichable. Une panne reseau n'en a pas.
    throw Object.assign(new Error(detail || `HTTP ${response.status}`), { detail });
  }
  if (path === "/auth/register/" || path === "/auth/login/" || path === "/auth/logout/") csrfToken = null;
  return data;
}
