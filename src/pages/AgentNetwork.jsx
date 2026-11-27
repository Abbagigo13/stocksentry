import React, { useState } from "react";
import {
  BrainCircuit,
  FileSearch,
  Wallet,
  ShieldCheck,
  Activity,
  CheckCircle2,
  ChevronDown,
  RefreshCw,
  Zap,
  AlertTriangle,
} from "lucide-react";
import { NavLink } from "react-router-dom";

import {
  EmptyState,
  ErrorBox,
  Loading,
  Metric,
  Panel,
  PageHeading,
} from "../components/dashboard/DashboardUI.jsx";
import { useApi, useAction } from "../hooks/useApi.js";
import { useWorkspace } from "../hooks/Workspace.jsx";
import { api } from "../lib/api.js";
import { shortDateTime } from "../lib/format.js";

const ICONS = {
  research_agent: FileSearch,
  quant_agent: Activity,
  portfolio_agent: Wallet,
  risk_guardian: ShieldCheck,
};

const AGENT_LABELS = {
  research_agent: "Research Agent",
  quant_agent: "Quant Agent",
  portfolio_agent: "Portfolio Agent",
  risk_guardian: "Risk Guardian",
};

function AgentActions({ agent, onRan }) {
  const { portfolioId } = useWorkspace();

  const [note, setNote] = useState(null);

  const run = useAction(async () => {
    setNote(null);
    const res = await api.post(`/agents/${agent.name}/run`, { portfolioId });
    if (agent.name === "portfolio_agent") {
      setNote(
        res.data.output?.noChange
          ? res.data.output.summary
          : "Proposal ready. Review and approve it on the Portfolio page."
      );
    }
    onRan();
  });

  if (!agent.runnable) return null;

  if (agent.name === "research_agent") {
    return (
      <NavLink className="ss-secondary-button" to="/app/research">
        Open research workspace
      </NavLink>
    );
  }

  return (
    <>
      <button
        className="ss-secondary-button"
        disabled={!portfolioId || run.pending}
        onClick={() => run.run()}
      >
        <Zap size={14} />
        {run.pending
          ? "Running..."
          : agent.name === "portfolio_agent"
            ? "Suggest a rebalance"
            : "Run on active portfolio"}
      </button>
      {agent.name === "portfolio_agent" && (
        <NavLink className="ss-secondary-button" to="/app/portfolio">
          Open proposals
        </NavLink>
      )}
      {note && <span className="ss-muted">{note}</span>}
      {!portfolioId && <span className="ss-muted">Create a portfolio first.</span>}
      {run.error && <ErrorBox error={run.error} />}
    </>
  );
}

export default function AgentNetwork() {
  const [expanded, setExpanded] = useState("research_agent");
  const agents = useApi(() => api.get("/agents"), []);
  const runs = useApi(() => api.get("/agents/runs", { limit: 10 }), []);

  const refresh = () => {
    agents.reload();
    runs.reload();
  };

  const list = agents.data?.data ?? [];
  const runnable = list.filter((a) => a.runnable).length;
  const failed = (runs.data?.data ?? []).filter((r) => r.status === "failed").length;

  return (
    <>
      <PageHeading
        eyebrow="AUTONOMOUS INTELLIGENCE"
        title="Agent network"
        description="The specialist agents behind research and risk oversight, and what they have run."
        action={
          <button className="ss-secondary-button" onClick={refresh}>
            <RefreshCw size={14} />
            Refresh status
          </button>
        }
      />

      <section className="ss-metrics-grid">
        <Metric
          label="REGISTERED AGENTS"
          value={String(list.length).padStart(2, "0")}
          note="In the backend registry"
          icon={BrainCircuit}
        />
        <Metric
          label="RUNNABLE"
          value={String(runnable).padStart(2, "0")}
          note="Quant needs price history"
          icon={CheckCircle2}
        />
        <Metric
          label="RUNS LOGGED"
          value={String(runs.data?.meta?.total ?? 0).padStart(2, "0")}
          note="All time"
          icon={Zap}
        />
        <Metric
          label="RECENT FAILURES"
          value={String(failed).padStart(2, "0")}
          note="Of the last 10 runs"
          tone={failed ? "negative" : undefined}
          icon={AlertTriangle}
        />
      </section>

      <Panel eyebrow="AGENT DIRECTORY" title="Specialist agents">
        {agents.loading && !agents.data ? (
          <Loading />
        ) : agents.error ? (
          <ErrorBox error={agents.error} onRetry={agents.reload} />
        ) : (
          <div className="ss-agent-directory">
            {list.map((agent) => {
              const Icon = ICONS[agent.name] ?? BrainCircuit;
              const open = expanded === agent.name;
              const status = agent.runnable
                ? (agent.lastRun?.status ?? "ready")
                : "unavailable";

              return (
                <div
                  className={`ss-agent-card ${open ? "expanded" : ""}`}
                  key={agent.name}
                >
                  <button
                    className="ss-agent-card-main"
                    onClick={() => setExpanded(open ? null : agent.name)}
                  >
                    <div className="ss-agent-icon">
                      <Icon size={20} />
                    </div>

                    <div className="ss-agent-info">
                      <strong>{agent.label}</strong>
                      <span>{agent.description}</span>
                    </div>

                    <span className={`ss-agent-status ${status}`}>
                      <i />
                      {status}
                    </span>

                    <ChevronDown size={16} />
                  </button>

                  {open && (
                    <div className="ss-agent-details">
                      <div>
                        <span>Availability</span>
                        <strong>
                          {agent.runnable
                            ? "Runnable"
                            : `Not available. Needs: ${agent.requires}`}
                        </strong>
                      </div>
                      <div>
                        <span>Last run</span>
                        <strong>
                          {agent.lastRun?.completedAt
                            ? shortDateTime(agent.lastRun.completedAt)
                            : "Never"}
                        </strong>
                      </div>
                      <AgentActions agent={agent} onRan={refresh} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel eyebrow="EXECUTION LOG" title="Recent runs">
        {runs.loading && !runs.data ? (
          <Loading />
        ) : runs.error ? (
          <ErrorBox error={runs.error} onRetry={runs.reload} />
        ) : runs.data.data.length === 0 ? (
          <EmptyState>No agent runs yet.</EmptyState>
        ) : (
          <div className="ss-activity-list">
            {runs.data.data.map((run) => (
              <div className="ss-activity" key={run.id}>
                <span className="ss-activity-dot" />
                <div>
                  <strong>
                    {AGENT_LABELS[run.agentName] ?? run.agentName} · {run.status}
                  </strong>
                  <p>{run.error ?? run.output?.summary ?? run.task}</p>
                  <span>{shortDateTime(run.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
