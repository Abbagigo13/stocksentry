import React, { useState } from "react";
import {
  ArrowRight,
  BrainCircuit,
  Check,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";

import { EmptyState, ErrorBox, Loading, Panel } from "./DashboardUI.jsx";
import { useApi, useAction } from "../../hooks/useApi.js";
import { api } from "../../lib/api.js";
import { num, pct, shortDateTime, usd } from "../../lib/format.js";

const LEVEL_CLASS = { low: "positive", moderate: "neutral", high: "watch", critical: "negative" };

function RiskShift({ before, after }) {
  const failed = (r) => (r.checks ?? []).filter((c) => !c.passed).length;

  return (
    <div className="ss-risk-shift">
      <div>
        <span className="ss-muted">Before</span>
        <strong>{Number(before.riskScore).toFixed(0)}</strong>
        <span className={`ss-signal ${LEVEL_CLASS[before.riskLevel]}`}>{before.riskLevel}</span>
        <small>{failed(before)} policy failures</small>
      </div>
      <ArrowRight size={18} />
      <div>
        <span className="ss-muted">After</span>
        <strong>{Number(after.riskScore).toFixed(0)}</strong>
        <span className={`ss-signal ${LEVEL_CLASS[after.riskLevel]}`}>{after.riskLevel}</span>
        <small>{failed(after)} policy failures</small>
      </div>
    </div>
  );
}

function StatusBadge({ proposal }) {
  const label = proposal.expired ? "expired" : proposal.status;
  const cls = proposal.status === "approved" ? "positive" : proposal.status === "rejected" || proposal.expired ? "negative" : "neutral";
  return <span className={`ss-signal ${cls}`}>{label}</span>;
}

function ProposalView({ proposal, onDecided }) {
  const [note, setNote] = useState("");

  const decide = useAction(async (kind) => {
    await api.post(`/proposals/${proposal.id}/${kind}`, note.trim() ? { note: note.trim() } : {});
    onDecided(kind);
  });

  const r = proposal.rationale;
  const pending = proposal.status === "pending";

  return (
    <>
      <div className="ss-proposal-head">
        <StatusBadge proposal={proposal} />
        <span className="ss-muted">
          {shortDateTime(proposal.createdAt)} · {r.model ?? "no AI model (fallback order)"}
        </span>
      </div>

      <p className="ss-proposal-summary">{r.summary}</p>

      <RiskShift before={proposal.before} after={proposal.after} />

      <div className="ss-table-scroll">
        <table className="ss-holdings-table">
          <thead>
            <tr>
              <th>TRADE</th>
              <th>VALUE</th>
              <th>WEIGHT</th>
              <th>WHY</th>
            </tr>
          </thead>
          <tbody>
            {proposal.trades.map((t) => (
              <tr key={`${t.action}-${t.symbol}`}>
                <td>
                  <strong className={t.action === "buy" ? "ss-positive" : "ss-negative"}>
                    {t.action.toUpperCase()} {t.symbol}
                  </strong>
                  <span>
                    {num(t.quantity, 4)} tokens @ {usd(t.navPrice)}
                    {t.isNewPosition ? " · new position" : ""}
                  </span>
                </td>
                <td>{usd(t.valueUsd)}</td>
                <td>
                  {pct(t.fromWeightPct)} → {pct(t.toWeightPct)}
                </td>
                <td className="ss-trade-reason">{t.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {r.cautions?.length > 0 && (
        <ul className="ss-proposal-cautions">
          {r.cautions.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}

      <details className="ss-proposal-assumptions">
        <summary>Assumptions of this simulation</summary>
        <ul>
          {proposal.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>

      {pending && !proposal.policyPassed && (
        <div className="ss-state ss-state-error">
          <ShieldCheck size={16} />
          <span>
            This proposal does not fully pass the risk policy, so it cannot be approved. Reject it,
            or fix the cause and run the agent again.
          </span>
        </div>
      )}

      {pending && proposal.expired && (
        <div className="ss-state ss-state-error">
          <span>This proposal has expired. Run the Portfolio Agent again for fresh prices.</span>
        </div>
      )}

      {pending && !proposal.expired && (
        <div className="ss-proposal-actions">
          <input
            className="ss-input"
            placeholder="Optional note for the ledger"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            className="ss-new-research"
            disabled={!proposal.canApprove || decide.pending}
            onClick={() => decide.run("approve")}
          >
            <Check size={16} /> Approve (simulate)
          </button>
          <button
            className="ss-secondary-button"
            disabled={decide.pending}
            onClick={() => decide.run("reject")}
          >
            <X size={14} /> Reject
          </button>
        </div>
      )}

      {proposal.decisionNote && (
        <p className="ss-muted">Note: {proposal.decisionNote}</p>
      )}
      {decide.error && <ErrorBox error={decide.error} />}

      <p className="ss-muted ss-form-hint">
        Every proposal and decision is recorded in the{" "}
        <NavLink to="/app/ledger">decision ledger</NavLink>. Approving updates the tracked
        holdings only. No order is placed anywhere.
      </p>
    </>
  );
}

/**
 * Portfolio Agent: asks for a rebalance proposal, shows the newest one, and
 * lets the owner approve or reject it.
 */
export default function RebalancePanel({ portfolioId, onApplied }) {
  const latest = useApi(
    () => api.get("/proposals", { portfolioId, limit: 1 }),
    [portfolioId]
  );
  const [message, setMessage] = useState(null);

  const run = useAction(async () => {
    setMessage(null);
    const res = await api.post("/agents/portfolio_agent/run", { portfolioId });
    if (res.data.output?.noChange) setMessage(res.data.output.summary);
    latest.reload();
  });

  const proposal = latest.data?.data?.[0];

  return (
    <Panel
      eyebrow="PORTFOLIO AGENT"
      title="Rebalance proposal"
      action={
        <button className="ss-secondary-button" disabled={run.pending} onClick={() => run.run()}>
          {run.pending ? (
            <>
              <Loader2 size={14} className="ss-spin" /> Thinking...
            </>
          ) : (
            <>
              <BrainCircuit size={14} /> Suggest rebalance
            </>
          )}
        </button>
      }
    >
      {run.error && <ErrorBox error={run.error} />}
      {message && <div className="ss-state">{message}</div>}

      {latest.loading && !latest.data ? (
        <Loading />
      ) : latest.error ? (
        <ErrorBox error={latest.error} onRetry={latest.reload} />
      ) : !proposal ? (
        <EmptyState>
          No proposals yet. The agent suggests trades that bring a concentrated portfolio inside
          the risk policy, and you decide whether to apply them.
        </EmptyState>
      ) : (
        <ProposalView
          key={proposal.id}
          proposal={proposal}
          onDecided={(kind) => {
            latest.reload();
            if (kind === "approve") onApplied();
          }}
        />
      )}
    </Panel>
  );
}
