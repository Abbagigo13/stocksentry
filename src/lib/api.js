import { clearSession, getSession } from "./session.js";

// In dev, Vite proxies /api to the backend. For a separately hosted API set
// VITE_API_URL (for example https://api.example.com).
const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;

/** Address of a token logo. The API serves it, because the issuer's own link is blocked by browsers. */
export const tokenIconUrl = (contractAddress) => `${BASE}/market/icons/${contractAddress}`;

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, { query, body } = {}) {
  const url = new URL(`${BASE}${path}`, window.location.origin);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, value);
    }
  }

  const token = getSession()?.token;
  const headers = {
    ...(body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the StockSentry API. Is the server running?", {
      code: "NETWORK_ERROR",
    });
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    // Non-JSON error body (for example a proxy error page).
  }

  if (res.status === 401 && token && !path.startsWith("/auth/")) {
    // The session expired or was revoked: send the user back to sign-in.
    clearSession();
  }

  if (!res.ok || json?.success === false) {
    const fields = json?.error?.details
      ?.map((d) => `${d.path}: ${d.message}`)
      .join(", ");

    throw new ApiError(
      [json?.error?.message ?? `Request failed (HTTP ${res.status}).`, fields]
        .filter(Boolean)
        .join(" "),
      {
        status: res.status,
        code: json?.error?.code,
        details: json?.error?.details,
      }
    );
  }

  return json;
}

export const api = {
  get: (path, query) => request("GET", path, { query }),
  post: (path, body) => request("POST", path, { body: body ?? {} }),
  patch: (path, body) => request("PATCH", path, { body }),
  delete: (path) => request("DELETE", path),
};
