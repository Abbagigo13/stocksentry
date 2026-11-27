import React, { useState } from "react";
import { Loader2, ShieldCheck, Wallet } from "lucide-react";

import { ErrorBox, Loading, Panel } from "./DashboardUI.jsx";
import { useAuth } from "../../hooks/Auth.jsx";
import ThemeToggle from "../ThemeToggle.jsx";
import { friendlyError } from "../../lib/anchorLabels.js";

/** Shows the dashboard only for a signed-in wallet. */
export default function SignInGate({ children }) {
  const { session, checking } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (session && checking) {
    return (
      <div className="ss-dashboard ss-signin-page">
        <Loading label="Checking your session..." />
      </div>
    );
  }
  if (session) return children;

  return (
    <div className="ss-dashboard ss-signin-page">
      <ThemeToggle className="theme-floating" />
      <div className="ss-signin">
      <Panel eyebrow="WELCOME" title="Sign in with your wallet">
        <p className="ss-signin-copy">
          StockSentry keeps portfolios, research and decision records per wallet. Sign a short
          message to prove the address is yours. It sends no transaction and costs no gas.
        </p>

        <button
          className="ss-new-research"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              // viem is large, so it is loaded only when someone signs in.
              const { signInWithWallet } = await import("../../lib/signin.js");
              await signInWithWallet();
            } catch (err) {
              setError(friendlyError(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? (
            <>
              <Loader2 size={16} className="ss-spin" /> Waiting for your wallet...
            </>
          ) : (
            <>
              <Wallet size={16} /> Sign in with wallet
            </>
          )}
        </button>

        {error && <ErrorBox error={{ message: error }} />}

        <p className="ss-muted ss-form-hint">
          <ShieldCheck size={12} /> Works with MetaMask, Coinbase Wallet and other browser wallets.
          Smart contract wallets are not supported yet.
        </p>
      </Panel>
      </div>
    </div>
  );
}
