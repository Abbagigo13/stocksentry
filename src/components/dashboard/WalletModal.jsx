import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Loader2, ScanLine, ShieldCheck, Wallet, X } from "lucide-react";

import {
  WALLET_DOWNLOADS,
  connectWalletConnect,
  discoverWallets,
  walletConnectEnabled,
} from "../../lib/wallet.js";

function WalletIcon({ wallet }) {
  return (
    <span className="wallet-row-icon" aria-hidden="true">
      {wallet.icon ? <img src={wallet.icon} alt="" /> : <Wallet size={20} />}
    </span>
  );
}

/**
 * "Choose your wallet" dialog. Lists the wallet extensions found in the browser (plus WalletConnect
 * when it is configured) and hands the picked one to `onSelect`, which signs the visitor in.
 */
export default function WalletModal({ open, onClose, onSelect, busyId, error }) {
  const [wallets, setWallets] = useState(null);
  const [wcBusy, setWcBusy] = useState(false);
  const [wcError, setWcError] = useState(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setWallets(null);
    setWcError(null);
    discoverWallets().then((list) => {
      if (!cancelled) setWallets(list);
    });
    closeRef.current?.focus();

    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      cancelled = true;
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const busy = Boolean(busyId) || wcBusy;

  async function pickWalletConnect() {
    setWcBusy(true);
    setWcError(null);
    try {
      const wallet = await connectWalletConnect();
      await onSelect(wallet);
    } catch (err) {
      setWcError(err?.message || "Could not connect with WalletConnect.");
    } finally {
      setWcBusy(false);
    }
  }

  return createPortal(
    <div className="wallet-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="wallet-modal" role="dialog" aria-modal="true" aria-labelledby="wallet-modal-title">
        <div className="wallet-modal-head">
          <div>
            <p className="wallet-kicker">
              <Wallet size={13} /> CONNECT WALLET
            </p>
            <h2 id="wallet-modal-title">Choose your wallet</h2>
            <p className="wallet-lead">
              Use a browser extension you already have{walletConnectEnabled ? ", or scan with a mobile wallet" : ""}.
            </p>
          </div>
          <button ref={closeRef} type="button" className="wallet-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="wallet-list">
          {wallets === null && (
            <p className="wallet-empty">
              <Loader2 size={15} className="ss-spin" /> Looking for wallets...
            </p>
          )}

          {wallets?.map((wallet) => (
            <button
              key={wallet.id}
              type="button"
              className="wallet-row"
              disabled={busy}
              onClick={() => onSelect(wallet)}
            >
              <WalletIcon wallet={wallet} />
              <span className="wallet-row-text">
                <strong>{wallet.name}</strong>
                <span>Browser extension</span>
              </span>
              {busyId === wallet.id ? <Loader2 size={16} className="ss-spin" /> : <ChevronRight size={16} />}
            </button>
          ))}

          {walletConnectEnabled && (
            <button type="button" className="wallet-row" disabled={busy} onClick={pickWalletConnect}>
              <span className="wallet-row-icon" aria-hidden="true">
                <ScanLine size={20} />
              </span>
              <span className="wallet-row-text">
                <strong>WalletConnect</strong>
                <span>Scan a QR code with your phone</span>
              </span>
              {wcBusy ? <Loader2 size={16} className="ss-spin" /> : <ChevronRight size={16} />}
            </button>
          )}

          {wallets?.length === 0 && (
            <div className="wallet-empty">
              <p>No browser wallet found. Install one, then reopen this window.</p>
              <p className="wallet-downloads">
                {WALLET_DOWNLOADS.map((item) => (
                  <a key={item.name} href={item.url} target="_blank" rel="noreferrer">
                    Get {item.name}
                  </a>
                ))}
              </p>
            </div>
          )}
        </div>

        {(error || wcError) && <p className="wallet-error" role="alert">{error || wcError}</p>}

        <p className="wallet-foot">
          <ShieldCheck size={13} /> Signing in sends no transaction and costs no gas. Anchoring switches your
          wallet to Base Sepolia when you need it.
        </p>
      </div>
    </div>,
    document.body
  );
}
