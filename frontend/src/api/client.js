import axios from "axios";

/**
 * Centralized API client.
 * - Browser auth = HttpOnly session cookie + X-CSRFToken header on unsafe methods.
 * - Supports both same-origin cookies and cross-domain (Vercel -> Render) CSRF token from /auth/csrf/.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || "/api",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

function getCookie(name) {
  const match = document.cookie.match(new RegExp("(^|;\\s*)" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[2]) : null;
}

let cachedCsrfToken = null;
let csrfReady = null;

async function ensureCsrf() {
  if (!csrfReady) {
    csrfReady = api
      .get("/auth/csrf/", { _skipAuthRedirect: true })
      .then((res) => {
        if (res?.data?.token) {
          cachedCsrfToken = res.data.token;
        }
        return res;
      })
      .catch(() => {
        csrfReady = null;
        return null;
      });
  }
  await csrfReady;
}

api.interceptors.request.use(async (config) => {
  const method = (config.method || "get").toLowerCase();
  if (["post", "put", "patch", "delete"].includes(method)) {
    await ensureCsrf();
    const token = getCookie("csrftoken") || cachedCsrfToken;
    if (token) config.headers["X-CSRFToken"] = token;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status;
    const url = original.url || "";
    const isAuthRoute =
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/csrf") ||
      url.includes("/auth/token");
    if (status === 401 && !original._skipAuthRedirect && !isAuthRoute) {
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
      }
    }
    return Promise.reject(error);
  }
);

/** Extract a friendly error message from an API error response. */
export function apiErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (error?.name === "AbortError" || error?.code === "ERR_CANCELED") return null;
  const data = error?.response?.data;
  if (!data) return error?.message === "Network Error" ? "Cannot reach the ADDA server. Check your connection." : fallback;
  if (typeof data === "string") return data;
  if (data.detail) {
    if (Array.isArray(data.detail)) return String(data.detail[0]);
    return String(data.detail);
  }
  for (const key of Object.keys(data)) {
    const value = data[key];
    if (Array.isArray(value)) return value.map(String).join(" ");
    if (typeof value === "string") return `${key}: ${value}`;
  }
  return fallback;
}

export default api;
