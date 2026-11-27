import React from "react";
import {
  ShieldCheck,
  ChartNoAxesCombined,
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

import {
  AllocationBars,
  EmptyState,
  ErrorBox,
  Loading,
  Metric,
  Panel,
  PageHeading,
  PortfolioGate,
} from "../components/dashboard/DashboardUI.jsx";
import { useApi, useAction } from "../hooks/useApi.js";
import { useWorkspace } from "../hooks/Workspace.jsx";
import { api } from "../lib/api.js";
import { pct, shortDateTime } from "../lib/format.js";

const LEVEL_CLASS = {
  low: "positive",
  moderate: "neutral",
  high: "watch",
  critical: "negative",
};

function RiskBody({ portfolio }) {
  const history = useApi(
    () => api.get("/risk", { portfolioId: portfolio.id, limit: 1 }),
    [portfolio.id]
  );

  const latest = history.data?.data?.[0];

  if (history.loading && !history.data) return <Loading />;
  if (history.error) return <ErrorBox error={history.error} onRetry={history.reload} />;

  if (!latest) {
    return (
      <EmptyState>
        No assessment yet for {portfolio.name}. Press Run assessment to check it
        against the risk policy.
      </EmptyState>
    );
  }

  const m = latest.metrics ?? {};
  const failedChecks = (latest.checks ?? []).filter((c) => !c.passed).length;
  const score = Number(latest.riskScore);

  return (
    <>
      <section className="ss-metrics-grid">
        <Metric
          label="OVERALL RISK SCORE"
          value={`${score.toFixed(0)} / 100`}
          note={latest.riskLevel}
          icon={ShieldCheck}
        />
        <Metric
          label="LARGEST POSITION"
          value={m.largestPosition ? pct(m.largestPosition.weightPct) : "—"}
          note={m.largestPosition?.symbol}
          icon={ChartNoAxesCombined}
        />
        <Metric
          label="TOP 3 CONCENTRATION"
          value={pct(m.top3Pct)}
          note={`${m.effectivePositions ?? "—"} effective positions`}
          icon={Activity}
        />
        <Metric
          label="POLICY FAILURES"
          value={String(failedChecks).padStart(2, "0")}
          note={`Valued on ${m.basis ?? "cost"} basis`}
          tone={failedChecks ? "negative" : "positive"}
          icon={AlertTriangle}
        />
      </section>

      <section className="ss-primary-grid">
        <Panel eyebrow="RISK PROFILE" title="Portfolio risk assessment">
          <div className="ss-risk-score">
            <div>
              <strong>{score.toFixed(0)}</strong>
              <span>/100</span>
            </div>
            <span className={`ss-signal ${LEVEL_CLASS[latest.riskLevel]}`}>
              {latest.riskLevel}
            </span>
          </div>

          <div className="ss-risk-track">
            <span style={{ width: `${Math.min(100, score)}%` }} />
          </div>

          <div className="ss-risk-scale">
            <span>Lower risk</span>
            <span>Higher risk</span>
          </div>

          <p className="ss-muted ss-risk-description">
            {latest.summary} Assessed {shortDateTime(latest.createdAt)}. Score is
            driven by concentration (HHI {m.hhi ?? "—"}) and policy failures. It
            is a simple rules-based check, not a validated risk model or
            investment advice.
          </p>
        </Panel>

        <Panel eyebrow="POLICY MONITOR" title="Control checks">
          {(latest.checks ?? []).map((check) => (
            <div className="ss-risk-check" key={check.id}>
              {check.passed ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}

              <div>
                <strong>{check.label}</strong>
                <span>{check.detail}</span>
              </div>

              <b className={check.passed ? "ss-positive" : "ss-warning"}>
                {check.passed ? "Passed" : "Failed"}
              </b>
            </div>
          ))}
        </Panel>
      </section>

      <Panel eyebrow="EXPOSURE BREAKDOWN" title="Position weights">
        <AllocationBars
          positions={(m.weights ?? []).map((w) => ({
            id: w.symbol,
            symbol: w.symbol,
            weightPct: w.weightPct,
          }))}
        />
      </Panel>
    </>
  );
}

export default function RiskCenter() {
  const { portfolioId } = useWorkspace();
  const [version, setVersion] = React.useState(0);

  const run = useAction(async () => {
    await api.post("/risk/assessments", { portfolioId });
    setVersion((v) => v + 1);
  });

  return (
    <>
      <PageHeading
        eyebrow="RISK OVERSIGHT"
        title="Risk center"
        description="Check portfolio concentration and diversification against the risk policy."
        action={
          <button
            className="ss-secondary-button"
            disabled={!portfolioId || run.pending}
            onClick={() => run.run()}
          >
            <RefreshCw size={14} className={run.pending ? "ss-spin" : ""} />
            {run.pending ? "Running..." : "Run assessment"}
          </button>
        }
      />

      {run.error && <ErrorBox error={run.error} />}

      <PortfolioGate>
        {(portfolio) => <RiskBody key={`${portfolio.id}-${version}`} portfolio={portfolio} />}
      </PortfolioGate>
    </>
  );
}
