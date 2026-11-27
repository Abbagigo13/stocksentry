// The session token is a signed, expiring bearer token issued after a wallet
// signature. It lives in localStorage; the server re-verifies it on every call.
const KEY = "stocksentry.session";

export function getSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw?.token || new Date(raw.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function setSession(session) {
  localStorage.setItem(KEY, JSON.stringify(session));
  window.dispatchEvent(new Event("ss-auth-changed"));
}

export function clearSession() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event("ss-auth-changed"));
}
