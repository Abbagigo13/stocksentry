import React, { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Clock3,
  FileSearch,
  Menu,
  Plus,
  ShieldCheck,
  Wallet,
  TrendingUp,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

import Sidebar, { navigation } from "../components/dashboard/Sidebar.jsx";
import MarketsTable from "../components/MarketsTable.jsx";
import TokenIcon from "../components/site/TokenIcon.jsx";
import { HEALTH_LABEL, useHealth } from "../hooks/useHealth.js";
import { useStocks } from "../hooks/useMarket.js";
import {
  AllocationBars,
  EmptyState,
  ErrorBox,
  HoldingsTable,
  Loading,
  Metric,
  Panel,
  PageHeading,
  PortfolioGate,
  ValuationNotice,
} from "../components/dashboard/DashboardUI.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import SignInGate from "../components/dashboard/SignInGate.jsx";
import { AuthProvider, useAuth } from "../hooks/Auth.jsx";
import { WorkspaceProvider, useWorkspace } from "../hooks/Workspace.jsx";
import { useApi } from "../hooks/useApi.js";
import { api } from "../lib/api.js";
import {
  RECORD_TYPE_LABELS,
  shortDateTime,
  signedUsd,
  timeAgo,
  usd,
} from "../lib/format.js";
import Research from "./Research.jsx";
import Portfolio from "./Portfolio.jsx";
import AgentNetwork from "./AgentNetwork.jsx";
import RiskCenter from "./RiskCenter.jsx";
import DecisionLedger from "./DecisionLedger.jsx";

const AGENT_ICONS = {
  research_agent: FileSearch,
  quant_agent: Activity,
  portfolio_agent: Wallet,
  risk_guardian: ShieldCheck,
};

/* MARKET PULSE: live NAV reference prices, public data */

function MarketPulse() {
  const { data, loading, error, reload } = useStocks({ sort: "nav", hasNav: true, limit: 6 });
  const rows = data?.data ?? [];

  return (
    <Panel
      eyebrow="MARKETS"
      title="Live NAV reference prices"
      action={
        <NavLink className="ss-panel-link" style={{ marginTop: 0 }} to="/app/markets">
          Top 50 tokens <ArrowUpRight size={14} />
        </NavLink>
      }
    >
      {loading && !rows.length ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : (
        <div className="ss-table-scroll">
          <table className="ss-holdings-table">
            <thead>
              <tr>
                <th>TOKEN</th>
                <th>NAV PRICE</th>
                <th>UPDATED</th>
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
                  <td><strong>{usd(s.navPrice)}</strong></td>
                  <td>
                    <span className={`ss-badge ${s.nav.stale ? "warn" : "ok"}`}>
                      {s.nav.stale ? "Stale " : ""}
                      {timeAgo(s.nav.ageSeconds)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function MarketsPage() {
  return (
    <>
      <PageHeading
        eyebrow="TOKENIZED STOCKS"
        title="Markets"
        description="The most issued tokenized stocks on Base. Research a token or add it to your portfolio."
      />
      <MarketsTable variant="app" />
    </>
  );
}

/* OVERVIEW */

function OverviewBody({ portfolio }) {
  const detail = useApi(
    () => api.get(`/portfolios/${portfolio.id}`),
    [portfolio.id]
  );
  const risk = useApi(
    () => api.get("/risk", { portfolioId: portfolio.id, limit: 1 }),
    [portfolio.id]
  );
  const agents = useApi(() => api.get("/agents"), []);
  const ledger = useApi(() => api.get("/ledger", { limit: 5 }), []);

  if (detail.loading && !detail.data) return <Loading />;
  if (detail.error) return <ErrorBox error={detail.error} onRetry={detail.reload} />;

  const { holdings, valuation } = detail.data.data;
  const latestRisk = risk.data?.data?.[0];
  const pnlPositions = holdings.filter((h) => h.unrealizedPnl !== null);
  const pnl = pnlPositions.reduce((s, h) => s + h.unrealizedPnl, 0);

  return (
    <>
      <ValuationNotice totals={valuation} />

      <section className="ss-metrics-grid">
        <Metric
          label="PORTFOLIO VALUE"
          value={usd(valuation.totalValue)}
          note={`Basis: ${valuation.valuationBasis}`}
          icon={Wallet}
        />
        <Metric
          label="UNREALIZED P&L"
          value={pnlPositions.length ? signedUsd(pnl) : "—"}
          note={
            pnlPositions.length
              ? `${pnlPositions.length} NAV-priced position(s)`
              : "Needs a NAV-priced position"
          }
          tone={pnl >= 0 ? "positive" : "negative"}
          icon={TrendingUp}
        />
        <Metric
          label="POSITIONS"
          value={String(valuation.positionCount).padStart(2, "0")}
          note={`${valuation.navPricedPositions} with NAV`}
          icon={Activity}
        />
        <Metric
          label="RISK SCORE"
          value={latestRisk ? `${Number(latestRisk.riskScore).toFixed(0)} / 100` : "—"}
          note={latestRisk ? latestRisk.riskLevel : "Not assessed yet"}
          icon={ShieldCheck}
        />
      </section>

      <section className="ss-primary-grid">
        <Panel
          eyebrow="PORTFOLIO COMPOSITION"
          title="Allocation"
          action={
            <NavLink className="ss-panel-link" to="/app/portfolio">
              View portfolio <ArrowUpRight size={14} />
            </NavLink>
          }
        >
          {holdings.length === 0 ? (
            <EmptyState>No positions yet. Add one on the Portfolio page.</EmptyState>
          ) : (
            <AllocationBars positions={holdings} />
          )}
        </Panel>

        <Panel
          eyebrow="AGENT NETWORK"
          title="Intelligence agents"
          action={<BrainCircuit size={19} />}
        >
          {agents.loading && !agents.data ? (
            <Loading />
          ) : agents.error ? (
            <ErrorBox error={agents.error} onRetry={agents.reload} />
          ) : (
            <div className="ss-agent-list">
              {agents.data.data.map((agent) => {
                const Icon = AGENT_ICONS[agent.name] ?? BrainCircuit;
                const status = agent.runnable
                  ? (agent.lastRun?.status ?? "ready")
                  : "unavailable";

                return (
                  <div className="ss-agent" key={agent.name}>
                    <div className="ss-agent-icon">
                      <Icon size={17} />
                    </div>

                    <div className="ss-agent-info">
                      <strong>{agent.label}</strong>
                      <span>{agent.runnable ? "Runnable" : "Not available yet"}</span>
                    </div>

                    <span className={`ss-agent-status ${status}`}>
                      <i /> {status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <NavLink className="ss-panel-link" to="/app/agents">
            View agent network <ArrowUpRight size={14} />
          </NavLink>
        </Panel>
      </section>

      <section className="ss-primary-grid ss-lower-grid">
        <Panel eyebrow="POSITIONS" title="Top holdings">
          {holdings.length === 0 ? (
            <EmptyState>No positions yet.</EmptyState>
          ) : (
            <HoldingsTable positions={holdings} limit={5} />
          )}
        </Panel>

        <Panel
          eyebrow="SYSTEM LOG"
          title="Recent activity"
          action={<Clock3 size={18} />}
        >
          {ledger.loading && !ledger.data ? (
            <Loading />
          ) : ledger.error ? (
            <ErrorBox error={ledger.error} onRetry={ledger.reload} />
          ) : ledger.data.data.length === 0 ? (
            <EmptyState>
              No decisions recorded yet. Run an agent to create the first one.
            </EmptyState>
          ) : (
            <div className="ss-activity-list">
              {ledger.data.data.map((item) => (
                <div className="ss-activity" key={item.id}>
                  <span className="ss-activity-dot" />
                  <div>
                    <strong>{item.title}</strong>
                    <p>
                      {item.agentName ?? "Manual"} · {RECORD_TYPE_LABELS[item.recordType]}
                    </p>
                    <span>{shortDateTime(item.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <NavLink className="ss-panel-link" to="/app/ledger">
            Open decision ledger <ArrowUpRight size={14} />
          </NavLink>
        </Panel>
      </section>

      <MarketPulse />
    </>
  );
}

function OverviewPage() {
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <>
      <PageHeading
        eyebrow={today.toUpperCase()}
        title="Overview"
        description="Your equity intelligence workspace at a glance."
        action={
          <NavLink className="ss-new-research" to="/app/research">
            <Plus size={16} />
            New research
          </NavLink>
        }
      />

      <PortfolioGate>{(portfolio) => <OverviewBody portfolio={portfolio} />}</PortfolioGate>
    </>
  );
}

/* PAGE ROUTER */

function DashboardContent({ page }) {
  switch (page) {
    case "markets":
      return <MarketsPage />;
    case "research":
      return <Research />;
    case "portfolio":
      return <Portfolio />;
    case "agents":
      return <AgentNetwork />;
    case "risk":
      return <RiskCenter />;
    case "ledger":
      return <DecisionLedger />;
    default:
      return <OverviewPage />;
  }
}

function PortfolioSwitcher() {
  const { portfolios, portfolioId, setPortfolioId } = useWorkspace();
  if (portfolios.length < 2) return null;

  return (
    <select
      className="ss-input ss-switcher"
      value={portfolioId ?? ""}
      onChange={(e) => setPortfolioId(e.target.value)}
      aria-label="Active portfolio"
    >
      {portfolios.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

function AccountChip() {
  const { address, signOut } = useAuth();
  if (!address) return null;

  return (
    <div className="ss-account">
      <span className="ss-mono" title={address}>
        {address.slice(0, 6)}…{address.slice(-4)}
      </span>
      <button className="ss-link-button" onClick={signOut}>
        Sign out
      </button>
    </div>
  );
}

function HealthChip() {
  const health = useHealth();
  return (
    <span className="ss-live-chip" title={health.message ?? ""}>
      <span className={`ss-status-dot ${health.state === "ok" ? "ok" : health.state === "down" ? "bad" : ""}`} />
      API {HEALTH_LABEL[health.state]}
    </span>
  );
}

function FooterStatus() {
  const health = useHealth();
  return <span>{health.environment ? `Environment: ${health.environment}` : ""}</span>;
}

/* DASHBOARD SHELL */

export default function Dashboard() {
  return (
    <AuthProvider>
      <SignInGate>
        <WorkspaceProvider>
          <DashboardShell />
        </WorkspaceProvider>
      </SignInGate>
    </AuthProvider>
  );
}

function DashboardShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const page = location.pathname.split("/")[2] || "overview";
  const current = navigation.find((item) => item.path === location.pathname);
  const pageLabel = current?.label || "Overview";

  return (
    <>
      <div className="ss-dashboard">
        <Sidebar
          mobileOpen={mobileOpen}
          closeMobile={() => setMobileOpen(false)}
        />

        <main className="ss-main">
          <header className="ss-topbar">
            <div className="ss-topbar-left">
              <button
                className="ss-mobile-menu"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <Menu size={20} />
              </button>

              <div className="ss-breadcrumb">
                Workspace <span>/</span> <strong>{pageLabel}</strong>
              </div>
            </div>

            <div className="ss-topbar-actions">
              <PortfolioSwitcher />

              <HealthChip />

              <ThemeToggle />
            </div>
          </header>

          <div className="ss-dashboard-content">
            <DashboardContent page={page} />

            <footer className="ss-dashboard-footer">
              <span>Analysis only. Not financial advice. No order is ever placed.</span>
              <FooterStatus />
            </footer>
          </div>
        </main>
      </div>
    </>
  );
}
