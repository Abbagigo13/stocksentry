import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { api } from "../lib/api.js";
import { clearSession, getSession } from "../lib/session.js";
import { forgetWallet } from "../lib/wallet.js";

const AuthContext = createContext(null);

/**
 * Tracks the wallet session. The token is checked with the server on load, so
 * an expired or revoked session cannot linger in the UI.
 */
export function AuthProvider({ children }) {
  const [session, setSessionState] = useState(() => getSession());
  const [checking, setChecking] = useState(Boolean(getSession()));
  const [legacyClaimAvailable, setLegacyClaimAvailable] = useState(false);

  // Keep in step with sign-in, sign-out and 401 handling anywhere in the app.
  useEffect(() => {
    const sync = () => setSessionState(getSession());
    window.addEventListener("ss-auth-changed", sync);
    return () => window.removeEventListener("ss-auth-changed", sync);
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!session) {
      setChecking(false);
      return undefined;
    }

    setChecking(true);
    api
      .get("/auth/me")
      .then((res) => {
        if (!cancelled) setLegacyClaimAvailable(Boolean(res.data.legacyClaimAvailable));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  const signOut = useCallback(() => {
    localStorage.removeItem("stocksentry.portfolioId");
    forgetWallet();
    clearSession();
  }, []);

  const value = useMemo(
    () => ({
      session,
      address: session?.address ?? null,
      checking,
      legacyClaimAvailable,
      signOut,
    }),
    [session, checking, legacyClaimAvailable, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
