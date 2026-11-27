import React, { useState } from "react";
import {
  AlertTriangle,
  Info,
  Loader2,
  Plus,
} from "lucide-react";

import { useAuth } from "../../hooks/Auth.jsx";
import { useWorkspace } from "../../hooks/Workspace.jsx";
import { api } from "../../lib/api.js";
import { num, pct, signedUsd, timeAgo, usd } from "../../lib/format.js";

/* LAYOUT */

export function Metric({ label, value, note, tone, icon: Icon }) {
  return (
    <article className="ss-metric">
      <div className="ss-metric-top">
        <span>{label}</span>
        {Icon && <Icon size={17} />}
      </div>

      <strong>{value}</strong>

      {note && (
        <div
          className={`ss-metric-change ${tone === "positive" ? "positive" : ""} ${
            tone === "negative" ? "negative" : ""
          }`}
        >
          <span>{note}</span>
        </div>
      )}
    </article>
  );
}

export function Panel({ eyebrow, title, children, action }) {
  return (
    <section className="ss-panel ss-section-panel">
      <div className="ss-panel-heading">
        <div>
          {eyebrow && <span className="ss-kicker">{eyebrow}</span>}
          <h2>{title}</h2>
        </div>
        {action}
      </div>

      {children}
    </section>
  );
}

export function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="ss-page-heading">
      <div>
        <div className="ss-kicker">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      {action}
    </div>
  );
}

/* LOAD STATES */

export function Loading({ label = "Loading..." }) {
  return (
    <div className="ss-state">
      <Loader2 size={16} className="ss-spin" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="ss-state ss-state-error" role="alert">
      <AlertTriangle size={16} />
      <span>{error?.message ?? "Something went wrong."}</span>
      {onRetry && (
        <button className="ss-secondary-button" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ children }) {
  return <div className="ss-empty-state">{children}</div>;
}

/** Explains how a value was computed. Shown on every page that shows money. */
export function DataNotice({ children }) {
  return (
    <div className="ss-notice">
      <Info size={15} />
      <span>{children}</span>
    </div>
  );
}

export function ValuationNotice({ totals }) {
  if (!totals || totals.positionCount === 0) return null;

  const { valuationBasis, navPricedPositions, positionCount, stalePositions } =
    totals;

  const base =
    valuationBasis === "nav"
      ? "All positions are valued at the latest published NAV."
      : valuationBasis === "mixed"
        ? `${navPricedPositions} of ${positionCount} positions are valued at NAV. The rest use cost basis because the token publishes no NAV.`
        : "No position has a published NAV, so values use cost basis.";

  return (
    <DataNotice>
      {base} NAV is a reference value, not a live price
      {stalePositions > 0 ? `, and ${stalePositions} NAV(s) are stale` : ""}.
    </DataNotice>
  );
}

/**
 * Renders children once an active portfolio exists. Otherwise shows the load,
 * error or "create your first portfolio" state.
 */
export function PortfolioGate({ children }) {
  const { portfolio, loading, error, reload, createPortfolio } = useWorkspace();
  const { legacyClaimAvailable } = useAuth();
  const [claiming, setClaiming] = useState(false);
  const [name, setName] = useState("My portfolio");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(null);

  if (loading) return <Loading label="Loading workspace..." />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  if (!portfolio) {
    return (
      <Panel eyebrow="GET STARTED" title="Create your first portfolio">
        <form
          className="ss-form-row"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setFormError(null);
            try {
              await createPortfolio(name.trim());
            } catch (err) {
              setFormError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          <input
            className="ss-input"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            aria-label="Portfolio name"
          />
          <button
            className="ss-new-research"
            disabled={busy || !name.trim()}
            type="submit"
          >
            <Plus size={16} />
            Create portfolio
          </button>
        </form>
        {formError && <ErrorBox error={formError} />}

        {legacyClaimAvailable && (
          <p className="ss-muted ss-form-hint">
            Development server: data created before sign-in existed has no owner.{" "}
            <button
              className="ss-link-button"
              disabled={claiming}
              onClick={async () => {
                setClaiming(true);
                try {
                  await api.post("/auth/claim-legacy");
                  await reload();
                } catch (err) {
                  setFormError(err);
                } finally {
                  setClaiming(false);
                }
              }}
            >
              {claiming ? "Claiming..." : "Claim it for this wallet"}
            </button>
          </p>
        )}
      </Panel>
    );
  }

  return children(portfolio);
}

/* DATA DISPLAY */

export function NavBadge({ position }) {
  if (position.valuationBasis !== "nav") {
    return <span className="ss-badge">Cost basis</span>;
  }

  const age = position.navUpdatedAt
    ? Math.floor((Date.now() - new Date(position.navUpdatedAt)) / 1000)
    : null;

  return (
    <span className={`ss-badge ${position.navStale ? "warn" : "ok"}`}>
      NAV {position.navStale ? "stale" : "live"} · {timeAgo(age)}
    </span>
  );
}

export function HoldingsTable({ positions, limit, onRemove }) {
  const rows = limit ? positions.slice(0, limit) : positions;

  return (
    <div className="ss-table-scroll">
      <table className="ss-holdings-table">
        <thead>
          <tr>
            <th>ASSET</th>
            <th>WEIGHT</th>
            <th>VALUE</th>
            <th>P&amp;L (NAV)</th>
            <th>PRICING</th>
            {onRemove && <th />}
          </tr>
        </thead>

        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>{p.symbol}</strong>
                <span>
                  {num(p.quantity, 4)} tokens
                  {p.shareEquivalent !== null &&
                    ` · ${num(p.shareEquivalent, 4)} sh (x${num(p.multiplier, 6)})`}
                </span>
              </td>
              <td>{pct(p.weightPct)}</td>
              <td>{usd(p.value)}</td>
              <td
                className={
                  p.unrealizedPnl === null
                    ? ""
                    : p.unrealizedPnl >= 0
                      ? "ss-positive"
                      : "ss-negative"
                }
              >
                {signedUsd(p.unrealizedPnl)}
              </td>
              <td>
                <NavBadge position={p} />
              </td>
              {onRemove && (
                <td>
                  <button
                    className="ss-link-button"
                    onClick={() => onRemove(p)}
                    aria-label={`Remove ${p.symbol}`}
                  >
                    Remove
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PALETTE = ["#9487ff", "#67c5bd", "#d6ad6c", "#e57a8a", "#6c9bff", "#a3d977", "#c58cf0"];

export function AllocationBars({ positions }) {
  if (positions.length === 0) return null;

  return (
    <>
      <div className="ss-allocation-bar">
        {positions.map((p, i) => (
          <span
            key={p.id}
            style={{ width: `${p.weightPct}%`, background: PALETTE[i % PALETTE.length] }}
            title={`${p.symbol} ${pct(p.weightPct)}`}
          />
        ))}
      </div>

      {positions.map((p, i) => (
        <div className="ss-allocation-row" key={p.id}>
          <i style={{ background: PALETTE[i % PALETTE.length] }} />
          <span>{p.symbol}</span>
          <strong>{pct(p.weightPct)}</strong>
        </div>
      ))}
    </>
  );
}
