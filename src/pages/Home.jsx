import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, FileCheck2, FileSearch, Scale, ShieldCheck } from "lucide-react";

import SiteLayout, { BasePill } from "../components/SiteLayout.jsx";
import TokenIcon from "../components/site/TokenIcon.jsx";
import { Loading } from "../components/dashboard/DashboardUI.jsx";
import { useAnchorConfig, useMarketSummary, useStocks } from "../hooks/useMarket.js";
import { num, shortDateTime, timeAgo, usd } from "../lib/format.js";

const STEPS = [
  {
    icon: FileSearch,
    title: "Research",
    text: "The Research Agent reads real token data and writes a structured report: thesis, bull and bear cases, risks, and what it could not verify.",
  },
  {
    icon: ShieldCheck,
    title: "Check",
    text: "Risk Guardian tests a portfolio against fixed rules for position size, top-three concentration and diversification. The rules are code, not a model.",
  },
  {
    icon: Scale,
    title: "Propose",
    text: "The Portfolio Agent suggests a simulated rebalance. A deterministic engine sizes every trade, and the same risk rules re-check the result.",
  },
  {
    icon: FileCheck2,
    title: "Prove",
    text: "You approve or reject. Each decision is hashed, and the hash can be anchored on Base so anyone can verify when it existed.",
  },
];

function LiveMarketCard({ summary }) {
  const { data, loading } = useStocks({ sort: "nav", hasNav: true, limit: 5 });
  const rows = data?.data ?? [];

  return (
    <div className="live-card">
      <div className="live-card-head">
        <strong>Tokenized stocks on Base</strong>
        <span className={`live-dot ${rows.length ? "" : "off"}`}>
          <i /> NAV reference
        </span>
      </div>

      {loading && !rows.length && <Loading label="Loading live data..." />}

      {rows.map((s) => (
        <div className="live-row" key={s.contractAddress}>
          <div className="ss-token">
            <TokenIcon stock={s} />
            <div>
              <strong>{s.symbol}</strong>
              <span>{s.name}</span>
            </div>
          </div>
          <div className="live-price">
            <strong>{usd(s.navPrice)}</strong>
            <span>{timeAgo(s.nav.ageSeconds)}</span>
          </div>
        </div>
      ))}

      <div className="live-card-foot">
        <span>
          {summary?.navUpdatedAt
            ? `Latest NAV update ${shortDateTime(summary.navUpdatedAt)}`
            : "Waiting for NAV data"}
        </span>
        <Link to="/markets">All markets</Link>
      </div>
    </div>
  );
}

function StatBand({ summary, config }) {
  const v = (n) => (summary ? num(n, 0) : "—");

  return (
    <div className="stat-band">
      <div className="stat">
        <strong>{v(summary?.tokens)}</strong>
        <span>Tokenized stocks tracked</span>
      </div>
      <div className="stat">
        <strong>{v(summary?.withSupply)}</strong>
        <span>With tokens in circulation</span>
      </div>
      <div className="stat">
        <strong>{v(summary?.withNav)}</strong>
        <span>Publishing a NAV price</span>
      </div>
      <div className="stat">
        <strong style={{ fontSize: 28 }}>{config?.enabled ? config.chainName : "—"}</strong>
        <span>Where decision hashes are anchored</span>
      </div>
    </div>
  );
}

function MarketsPreview() {
  const { data, loading } = useStocks({ sort: "supply", limit: 8 });
  const rows = data?.data ?? [];

  return (
    <div className="market-table-wrap">
      <table className="market-table" style={{ minWidth: 560 }}>
        <thead>
          <tr>
            <th>TOKEN</th>
            <th className="num">NAV PRICE</th>
            <th className="num">TOKENS ISSUED</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.contractAddress}>
              <td>
                <div className="ss-token">
                  <TokenIcon stock={s} />
                  <div>
                    <strong>{s.symbol}</strong>
                    <span>{s.name}</span>
                  </div>
                </div>
              </td>
              <td className="num">
                {s.nav.hasNav ? <strong>{usd(s.navPrice)}</strong> : <span className="ss-muted">No NAV</span>}
              </td>
              <td className="num">{s.totalSupply ? num(s.totalSupply, 0) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {loading && !rows.length && <Loading label="Loading tokenized stocks..." />}
    </div>
  );
}

export default function Home() {
  const { data: summary } = useMarketSummary();
  const { data: config } = useAnchorConfig();

  return (
    <SiteLayout>
      <section className="hero">
        <div className="site-wrap">
          <div className="hero-grid">
            <div>
              <BasePill />
              <h1>
                Research, risk and <em>proof</em> for tokenized stocks.
              </h1>
              <p className="hero-lead">
                AI agents research Coinbase tokenized stocks on Base. A rules engine checks every
                portfolio change. Each decision gets a hash you can anchor onchain, so the reasoning
                can be checked later.
              </p>
              <div className="hero-actions">
                <Link className="btn" to="/app">
                  Launch app <ArrowUpRight size={16} />
                </Link>
                <Link className="btn-ghost" to="/markets">
                  Browse markets
                </Link>
              </div>
              <p className="hero-note">
                Analysis only. StockSentry never places a trade or holds funds.
              </p>
            </div>

            <LiveMarketCard summary={summary} />
          </div>

          <div style={{ marginTop: 56 }}>
            <StatBand summary={summary} config={config} />
          </div>
        </div>
      </section>

      <section className="section section-tint">
        <div className="site-wrap">
          <div className="section-head">
            <span className="section-kicker">How it works</span>
            <h2>Agents propose. Rules check. You decide.</h2>
            <p className="section-lead">
              Each step is a separate component, so you can see which part used a model and which part
              is plain, testable code.
            </p>
          </div>

          <div className="steps">
            {STEPS.map(({ icon: Icon, title, text }) => (
              <article className="step" key={title}>
                <span className="step-no"><Icon size={18} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{text}</p>
                <span className="tag live">Live</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="site-wrap">
          <div className="section-head">
            <span className="section-kicker">Markets</span>
            <h2>The tokenized stocks you can research today.</h2>
            <p className="section-lead">
              Live from the public Tokenized Stocks API. Only some tokens publish a NAV price, and
              StockSentry shows "No NAV" instead of guessing one.
            </p>
          </div>

          <MarketsPreview />

          <div style={{ marginTop: 20 }}>
            <Link className="btn-ghost" to="/markets">
              See the top 50 and search all {summary ? num(summary.tokens, 0) : ""} tokens
            </Link>
          </div>
        </div>
      </section>

      <section className="section section-tint">
        <div className="site-wrap split">
          <div>
            <span className="section-kicker">Proof on Base</span>
            <h2>Every decision leaves a receipt.</h2>
            <p className="section-lead">
              Research reports, risk checks and rebalance decisions are stored with a SHA-256 hash of
              their evidence. Anchor a hash from your own wallet and the registry records who anchored
              it and when. Change one character of the record and the hash no longer matches.
            </p>
            <p className="page-note">
              Anchoring proves a record existed and was not altered. It does not prove the analysis is right.
            </p>
          </div>

          <div className="panel-card">
            <div className="kv">
              <span>Registry</span>
              <strong>EvidenceRegistry</strong>
            </div>
            <div className="kv">
              <span>Network</span>
              <strong>{config?.enabled ? config.chainName : "Not configured"}</strong>
            </div>
            <div className="kv">
              <span>Contract</span>
              {config?.enabled ? (
                <a
                  className="ss-mono"
                  href={`${config.explorerBase}/address/${config.registryAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {config.registryAddress}
                </a>
              ) : (
                <strong>—</strong>
              )}
            </div>
            <div className="kv">
              <span>Who can anchor</span>
              <strong>Anyone. First anchor of a hash wins and cannot be changed.</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="cta-band">
        <div className="site-wrap cta-band-inner">
          <div>
            <h2>Try it with your own portfolio.</h2>
            <p>Sign in with a wallet. No password, no gas, no funds moved.</p>
          </div>
          <Link className="btn btn-white" to="/app">
            Launch app <ArrowUpRight size={16} />
          </Link>
        </div>
      </section>
    </SiteLayout>
  );
}
