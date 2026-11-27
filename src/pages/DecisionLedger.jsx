import React, { useState } from "react";
import {
  Database,
  CheckCircle2,
  ShieldCheck,
  LockKeyhole,
  ChevronDown,
  BadgeCheck,
  Anchor,
  ExternalLink,
  Loader2,
} from "lucide-react";

import {
  EmptyState,
  ErrorBox,
  Loading,
  Metric,
  Panel,
  PageHeading,
} from "../components/dashboard/DashboardUI.jsx";
import { useApi, useAction } from "../hooks/useApi.js";
import { api } from "../lib/api.js";
import { friendlyError, STEP_LABELS } from "../lib/anchorLabels.js";
import { RECORD_TYPE_LABELS, shortDateTime, shortHash } from "../lib/format.js";

const FILTERS = [
  ["All", undefined],
  ["Research", "research"],
  ["Risk assessment", "risk_assessment"],
  ["Portfolio", "portfolio"],
  ["Agent action", "agent_action"],
];

function AnchorPanel({ record, config, onAnchored }) {
  const [step, setStep] = useState(null);
  const [error, setError] = useState(null);

  const explorer = (path) => `${config.explorerBase}${path}`;

  if (record.verifiedOnChain) {
    return (
      <>
        <div>
          <span>Anchored on</span>
          <strong>
            {config.chainName}, block {record.anchorBlockNumber}
          </strong>
        </div>
        <div>
          <span>Anchored by</span>
          <strong className="ss-mono">{record.anchoredBy}</strong>
        </div>
        <div>
          <span>Anchored at</span>
          <strong>{shortDateTime(record.anchoredAt)}</strong>
        </div>
        {record.transactionHash && config.explorerBase && (
          <div>
            <span>Transaction</span>
            <strong>
              <a
                className="ss-mono"
                href={explorer(`/tx/${record.transactionHash}`)}
                target="_blank"
                rel="noreferrer"
              >
                {shortHash(record.transactionHash)} <ExternalLink size={11} />
              </a>
            </strong>
          </div>
        )}
      </>
    );
  }

  if (!config.enabled) {
    return (
      <div>
        <span>Onchain anchor</span>
        <strong>Not configured on this server</strong>
      </div>
    );
  }

  return (
    <>
      <div>
        <span>Onchain anchor</span>
        <strong>Not anchored yet</strong>
      </div>

      <div className="ss-form-actions">
        <button
          className="ss-new-research"
          disabled={Boolean(step)}
          onClick={async () => {
            setError(null);
            try {
              // viem is large; load it only when someone actually anchors.
              const { anchorRecord } = await import("../lib/anchor.js");
              await anchorRecord(record, config, setStep);
              onAnchored();
            } catch (err) {
              setError(friendlyError(err));
            } finally {
              setStep(null);
            }
          }}
        >
          {step ? (
            <>
              <Loader2 size={16} className="ss-spin" /> {STEP_LABELS[step]}
            </>
          ) : (
            <>
              <Anchor size={16} /> Anchor on {config.chainName}
            </>
          )}
        </button>
      </div>

      <p className="ss-muted ss-form-hint">
        You sign from your own wallet and pay a small testnet gas fee. Only the
        hash is published, not the record contents.
      </p>
      {error && (
        <div className="ss-state ss-state-error" role="alert">
          <span>{error}</span>
        </div>
      )}
    </>
  );
}

function RecordDetails({ record, config, onAnchored }) {
  const verify = useAction(async () => (await api.get(`/ledger/${record.id}/verify`)).data);
  const [result, setResult] = useState(null);

  return (
    <div className="ss-ledger-details">
      <div>
        <span>Record ID</span>
        <strong className="ss-mono">{record.id}</strong>
      </div>
      <div>
        <span>Evidence hash (SHA-256)</span>
        <strong className="ss-mono">{record.evidenceHash}</strong>
      </div>

      {config && <AnchorPanel record={record} config={config} onAnchored={onAnchored} />}

      {record.description && <p>{record.description}</p>}

      <div className="ss-form-actions">
        <button
          className="ss-secondary-button"
          disabled={verify.pending}
          onClick={async () => setResult(await verify.run())}
        >
          <BadgeCheck size={14} />
          {verify.pending ? "Verifying..." : "Re-verify hash"}
        </button>

        {result && (
          <span className={result.hashMatches ? "ss-positive" : "ss-negative"}>
            {result.hashMatches
              ? "Hash matches the stored evidence."
              : "Hash does NOT match. The record was altered."}
            {result.onchain?.checked &&
              (result.onchain.anchored
                ? " Registry confirms it was anchored."
                : " Not anchored in the registry.")}
          </span>
        )}
      </div>

      {verify.error && <ErrorBox error={verify.error} />}
    </div>
  );
}

export default function DecisionLedger() {
  const [filter, setFilter] = useState(FILTERS[0]);
  const [selected, setSelected] = useState(null);

  const ledger = useApi(
    () => api.get("/ledger", { limit: 50, recordType: filter[1] }),
    [filter[1]]
  );

  const config = useApi(() => api.get("/ledger/anchor-config"), []).data?.data;
  const records = ledger.data?.data ?? [];
  const anchored = records.filter((r) => r.verifiedOnChain).length;

  return (
    <>
      <PageHeading
        eyebrow="AUDIT & VERIFIABILITY"
        title="Decision ledger"
        description="An append-only history of agent decisions, each sealed with a hash of its evidence."
      />

      <section className="ss-metrics-grid">
        <Metric
          label="RECORDS"
          value={String(ledger.data?.meta?.total ?? 0).padStart(2, "0")}
          note={filter[0] === "All" ? "All types" : filter[0]}
          icon={Database}
        />
        <Metric
          label="HASHED"
          value={String(records.length).padStart(2, "0")}
          note="Every record carries an evidence hash"
          icon={CheckCircle2}
        />
        <Metric
          label="RISK CHECKS"
          value={String(records.filter((r) => r.recordType === "risk_assessment").length).padStart(2, "0")}
          note="In this view"
          icon={ShieldCheck}
        />
        <Metric
          label="ONCHAIN"
          value={`${anchored} / ${records.length}`}
          note={config?.enabled ? `Anchored on ${config.chainName}` : "Anchoring not configured"}
          icon={LockKeyhole}
        />
      </section>

      <Panel
        eyebrow="AUDIT TRAIL"
        title="Recorded decisions"
        action={<span className="ss-muted">{records.length} shown</span>}
      >
        <div className="ss-ledger-filters">
          {FILTERS.map((item) => (
            <button
              key={item[0]}
              className={filter[0] === item[0] ? "selected" : ""}
              onClick={() => setFilter(item)}
            >
              {item[0]}
            </button>
          ))}
        </div>

        {ledger.loading && !ledger.data ? (
          <Loading />
        ) : ledger.error ? (
          <ErrorBox error={ledger.error} onRetry={ledger.reload} />
        ) : records.length === 0 ? (
          <EmptyState>
            No records yet. Running the research or risk agent creates one.
          </EmptyState>
        ) : (
          <div className="ss-ledger-list">
            {records.map((item) => (
              <div className="ss-ledger-entry" key={item.id}>
                <button
                  className="ss-ledger-entry-main"
                  onClick={() => setSelected(selected === item.id ? null : item.id)}
                >
                  <div className="ss-ledger-icon">
                    <Database size={17} />
                  </div>

                  <div className="ss-ledger-info">
                    <strong>{item.title}</strong>
                    <span>
                      {RECORD_TYPE_LABELS[item.recordType]} · {item.agentName ?? "Manual"}
                      {item.symbol ? ` · ${item.symbol}` : ""}
                    </span>
                  </div>

                  <span className="ss-ledger-time">{shortDateTime(item.createdAt)}</span>
                  <span className="ss-signal positive">{item.status}</span>
                  <ChevronDown size={15} />
                </button>

                {selected === item.id && (
                  <RecordDetails record={item} config={config} onAnchored={ledger.reload} />
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="ss-info-strip">
        <LockKeyhole size={18} />
        <div>
          <strong>Verification layer</strong>
          <p>
            Hashes are recomputed from the stored evidence on request. Anchoring
            publishes a hash to the EvidenceRegistry on Base Sepolia, so anyone
            can check when it existed and who anchored it.
          </p>
        </div>
      </div>
    </>
  );
}
