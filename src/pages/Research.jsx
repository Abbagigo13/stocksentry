import React, { useEffect, useState } from "react";
import {
  Search,
  FileSearch,
  TrendingUp,
  AlertTriangle,
  Clock3,
  ChevronDown,
  BrainCircuit,
  Loader2,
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
import StockPicker from "../components/dashboard/StockPicker.jsx";
import { usePresetStock } from "../hooks/usePresetStock.js";
import { useApi, useAction } from "../hooks/useApi.js";
import { api } from "../lib/api.js";
import { shortDateTime, usd } from "../lib/format.js";

function BulletList({ title, items }) {
  if (!items?.length) return null;

  return (
    <div className="ss-report-block">
      <h4>{title}</h4>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function ReportDetails({ report }) {
  const a = report.analysis ?? {};
  const facts = a.facts ?? {};

  if (report.status !== "completed") {
    return (
      <div className="ss-report">
        <p>
          {report.status === "failed"
            ? "This report failed to generate. Run the research agent again."
            : "This report is still being generated."}
        </p>
      </div>
    );
  }

  return (
    <div className="ss-report">
      <p>{report.thesis}</p>

      <div className="ss-report-columns">
        <BulletList title="Bull case" items={a.bullCase} />
        <BulletList title="Bear case" items={a.bearCase} />
        <BulletList title="Risks" items={a.risks} />
        <BulletList title="Data gaps" items={a.dataGaps} />
      </div>

      <div className="ss-report-meta">
        <span>Confidence: <strong>{a.confidence ?? "—"}</strong></span>
        <span>Model: <strong>{a.model ?? "—"}</strong></span>
        <span>
          NAV at the time:{" "}
          <strong>{facts.navPrice ? usd(facts.navPrice) : "none published"}</strong>
        </span>
        <span>Generated: <strong>{shortDateTime(report.completedAt)}</strong></span>
      </div>

      <p className="ss-muted ss-report-disclaimer">
        AI-generated educational analysis from token reference data only. It is
        not investment advice and contains no verified financial statements.
      </p>
    </div>
  );
}

function RunResearch({ onDone }) {
  const [stock, setStock] = useState(null);
  const preset = usePresetStock("token").stock;
  useEffect(() => {
    if (preset) setStock(preset);
  }, [preset]);

  const run = useAction(async () => {
    const res = await api.post("/agents/research_agent/run", {
      symbol: stock.contractAddress,
    });
    setStock(null);
    onDone(res.data);
  });

  return (
    <Panel eyebrow="RESEARCH AGENT" title="Generate a report">
      <div className="ss-form-row">
        <div className="ss-picker-wrap">
          <StockPicker value={stock} onSelect={setStock} placeholder="Pick a tokenized stock to research..." />
        </div>

        <button
          className="ss-new-research"
          disabled={!stock || run.pending}
          onClick={() => run.run()}
        >
          {run.pending ? (
            <>
              <Loader2 size={16} className="ss-spin" /> Researching...
            </>
          ) : (
            <>
              <BrainCircuit size={16} /> Run research
            </>
          )}
        </button>
      </div>

      {run.pending && (
        <p className="ss-muted ss-form-hint">
          The agent is writing the report. This usually takes 10 to 30 seconds.
        </p>
      )}
      {run.error && <ErrorBox error={run.error} />}
    </Panel>
  );
}

export default function Research() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const reports = useApi(() => api.get("/research", { limit: 100 }), []);

  const items = reports.data?.data ?? [];
  const filtered = items.filter((r) =>
    `${r.symbol} ${r.companyName ?? ""}`.toLowerCase().includes(query.toLowerCase())
  );

  const completed = items.filter((r) => r.status === "completed");
  const positive = completed.filter((r) => r.analysis?.signal === "Positive").length;
  const failed = items.filter((r) => r.status === "failed").length;
  const last = completed[0]?.completedAt;

  return (
    <>
      <PageHeading
        eyebrow="EQUITY INTELLIGENCE"
        title="Research workspace"
        description="Generate and review structured research on Coinbase tokenized stocks."
      />

      <RunResearch
        onDone={(run) => {
          reports.reload();
          setSelected(run.output?.reportId ?? null);
        }}
      />

      <section className="ss-metrics-grid">
        <Metric
          label="RESEARCH REPORTS"
          value={String(reports.data?.meta?.total ?? 0).padStart(2, "0")}
          note="Stored in the backend"
          icon={FileSearch}
        />
        <Metric
          label="POSITIVE SIGNALS"
          value={String(positive).padStart(2, "0")}
          note={`of ${completed.length} completed`}
          icon={TrendingUp}
        />
        <Metric
          label="FAILED"
          value={String(failed).padStart(2, "0")}
          note="Runs that errored"
          tone={failed ? "negative" : undefined}
          icon={AlertTriangle}
        />
        <Metric
          label="LAST ANALYSIS"
          value={last ? shortDateTime(last) : "—"}
          note="Most recent completed report"
          icon={Clock3}
        />
      </section>

      <div className="ss-research-toolbar">
        <div className="ss-search-field">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter reports by ticker or company..."
          />
        </div>
      </div>

      <Panel
        eyebrow="RESEARCH LIBRARY"
        title="Company intelligence"
        action={<span className="ss-muted">{filtered.length} records</span>}
      >
        {reports.loading && !reports.data ? (
          <Loading />
        ) : reports.error ? (
          <ErrorBox error={reports.error} onRetry={reports.reload} />
        ) : filtered.length === 0 ? (
          <EmptyState>
            {items.length === 0
              ? "No reports yet. Pick a token above and run the research agent."
              : "No reports match that filter."}
          </EmptyState>
        ) : (
          <div className="ss-research-list">
            {filtered.map((item) => {
              const open = selected === item.id;
              const signal = item.analysis?.signal;

              return (
                <div key={item.id}>
                  <button
                    className={`ss-research-item ${open ? "is-selected" : ""}`}
                    onClick={() => setSelected(open ? null : item.id)}
                  >
                    <div className="ss-research-symbol">
                      {item.symbol.slice(0, 2)}
                    </div>

                    <div className="ss-research-main">
                      <strong>
                        {item.symbol} <span>{item.companyName}</span>
                      </strong>
                      <small>{shortDateTime(item.createdAt)}</small>
                      {open && item.summary && <p>{item.summary}</p>}
                    </div>

                    <div className="ss-research-score">
                      <strong>
                        {item.overallScore ? Number(item.overallScore).toFixed(0) : "—"}
                      </strong>
                      <small>Research score</small>
                    </div>

                    <span className={`ss-signal ${(signal ?? item.status).toLowerCase()}`}>
                      {signal ?? item.status}
                    </span>

                    <ChevronDown size={15} />
                  </button>

                  {open && <ReportDetails report={item} />}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="ss-info-strip">
        <BrainCircuit size={18} />
        <div>
          <strong>How reports are made</strong>
          <p>
            Each report is recorded in the{" "}
            <NavLink to="/app/ledger">decision ledger</NavLink> with the exact
            token data the model saw, so it can be reviewed and its hash
            re-verified later.
          </p>
        </div>
      </div>
    </>
  );
}
