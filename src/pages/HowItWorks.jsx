import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import SiteLayout from "../components/SiteLayout.jsx";

const STEPS = [
  ["Pick a token", "Choose from the tokenized stocks on Base. Positions are tracked by contract address, and quantities are converted to shares using each token's current multiplier."],
  ["Research it", "The Research Agent reads the token's real data and writes a report with a thesis, both sides of the case, risks and an explicit list of what it could not verify. The report is validated before it is saved."],
  ["Check the portfolio", "Risk Guardian applies fixed rules: no position above 25%, top three positions under 60%, at least five positions. The result is a score, a level and a pass or fail for each rule."],
  ["Review a proposal", "If a portfolio breaks the rules, the Portfolio Agent proposes a simulated rebalance. A deterministic engine sizes the trades, and the same risk rules re-check the outcome. A proposal that still fails cannot be approved."],
  ["Approve or reject", "You decide. Approving updates your tracked holdings only. Proposals expire after an hour and are refused if your holdings changed since they were made."],
  ["Anchor the proof", "Every report, check and decision is hashed. Anchor a hash on Base from your wallet and anyone can verify when it existed and that it was not altered."],
];

export default function HowItWorks() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">How it works</span>
          <h1>From a token to a verifiable decision.</h1>
          <p className="page-lead">
            Six steps. Models write and explain; code calculates and enforces; you approve; the chain keeps the receipt.
          </p>
        </div>
      </section>

      <section className="page-body">
        <div className="site-wrap">
          <div className="layer-list">
            {STEPS.map(([title, text], i) => (
              <article className="layer" key={title} style={{ gridTemplateColumns: "56px minmax(0, 1fr)" }}>
                <span className="step-no">{i + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>

          <div style={{ marginTop: 32, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link className="btn" to="/app">Launch app <ArrowRight size={16} /></Link>
            <Link className="btn-ghost" to="/architecture">See the architecture</Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
