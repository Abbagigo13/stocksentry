import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import SiteLayout from "../components/SiteLayout.jsx";

const LAYERS = [
  ["Market data", "Coinbase's public Tokenized Stocks API supplies token contracts, supply, multipliers and Chainlink NAV reference prices. The catalog refreshes every few minutes.", "live"],
  ["Agents", "The Research Agent and Portfolio Agent call Meta Muse Spark. Their output is validated against a schema, and any text from outside the app is sanitized before it reaches a model.", "live"],
  ["Deterministic engines", "Valuation, the risk rules and the rebalancing engine are plain code with tests. Models never produce a number that is used for a trade size or a score.", "live"],
  ["Decision ledger", "PostgreSQL stores reports, risk checks, proposals and decisions, each with a SHA-256 evidence hash. Records are append-only and scoped to the signed-in wallet.", "live"],
  ["EvidenceRegistry on Base", "A small immutable contract stores hashes anchored from users' wallets. It has no owner and no upgrade path. The first anchor of a hash wins.", "live"],
  ["Quant engine", "Needs a price-history source before it can run.", "next"],
];

export default function Architecture() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">Architecture</span>
          <h1>Models explain. Code decides the numbers.</h1>
          <p className="page-lead">
            StockSentry keeps model output away from anything that moves a number, and keeps every result inspectable.
          </p>
        </div>
      </section>

      <section className="page-body">
        <div className="site-wrap">
          <div className="layer-list">
            {LAYERS.map(([title, text, status], i) => (
              <article className="layer" key={title}>
                <span className="step-no">{i + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
                <span className={`tag ${status}`}>{status === "live" ? "Live" : "Next"}</span>
              </article>
            ))}
          </div>

          <p className="page-note">
            Sign-in is a wallet signature (Sign-In with Ethereum). No transaction is sent and no gas is paid to sign in.
            Anchoring a hash does send a transaction from your wallet.
          </p>

          <div style={{ marginTop: 28 }}>
            <Link className="btn" to="/docs">Documentation <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
