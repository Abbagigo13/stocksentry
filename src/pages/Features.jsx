import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, FileSearch, Scale, ShieldCheck, Stamp, Waypoints } from "lucide-react";

import SiteLayout from "../components/SiteLayout.jsx";

const FEATURES = [
  { icon: FileSearch, title: "Research Agent", status: "live", text: "Structured reports on any tokenized stock: thesis, bull and bear cases, risks, confidence and data gaps. Powered by Meta Muse Spark, with the facts it saw saved alongside the answer." },
  { icon: ShieldCheck, title: "Risk Guardian", status: "live", text: "Rules-based checks on position size, top-three concentration and diversification. No model involved, so the same portfolio always gets the same score." },
  { icon: Scale, title: "Portfolio Agent", status: "live", text: "Proposes a simulated rebalance for a concentrated portfolio. Code sizes every trade, the model only picks which candidates to add, and you approve or reject." },
  { icon: Stamp, title: "Decision Ledger and anchoring", status: "live", text: "Append-only records with SHA-256 evidence hashes. Anchor a hash on Base from your own wallet and verify it later, against our database or against the chain." },
  { icon: Waypoints, title: "NAV-aware valuation", status: "live", text: "Positions are valued at the latest Chainlink NAV reference where a token publishes one, with stale-price flags and share-equivalent sizing from each token's multiplier." },
  { icon: BarChart3, title: "Quant Agent", status: "next", text: "Signals and statistics need price history. The public API only publishes the latest NAV, so this agent waits for a history source." },
];

export default function Features() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">Features</span>
          <h1>Built so every claim can be checked.</h1>
          <p className="page-lead">
            What works today, and what does not yet. Anything marked "Next" is not available in the app.
          </p>
        </div>
      </section>

      <section className="page-body">
        <div className="site-wrap">
          <div className="feature-grid">
            {FEATURES.map(({ icon: Icon, title, text, status }) => (
              <article className="feature" key={title}>
                <span className="feature-icon"><Icon size={20} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{text}</p>
                <span className={`tag ${status}`}>{status === "live" ? "Live" : "Next"}</span>
              </article>
            ))}
          </div>

          <div style={{ marginTop: 32 }}>
            <Link className="btn" to="/app">Launch app <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
