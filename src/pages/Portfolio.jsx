import React, { useEffect, useState } from "react";
import {
  Plus,
  Wallet,
  TrendingUp,
  ChartNoAxesCombined,
  Database,
  X,
} from "lucide-react";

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
import StockPicker from "../components/dashboard/StockPicker.jsx";
import RebalancePanel from "../components/dashboard/RebalancePanel.jsx";
import { useApi, useAction } from "../hooks/useApi.js";
import { usePresetStock } from "../hooks/usePresetStock.js";
import { api } from "../lib/api.js";
import { signedUsd, usd } from "../lib/format.js";

function AddPositionForm({ portfolioId, onAdded, onCancel }) {
  const [stock, setStock] = useState(null);
  const preset = usePresetStock("add").stock;
  useEffect(() => {
    if (preset) setStock(preset);
  }, [preset]);
  const [quantity, setQuantity] = useState("");
  const [averageCost, setAverageCost] = useState("");

  const add = useAction(async () => {
    await api.post(`/portfolios/${portfolioId}/holdings`, {
      contractAddress: stock.contractAddress,
      quantity: Number(quantity),
      averageCost: Number(averageCost),
    });
    onAdded();
  });

  const valid = stock && Number(quantity) > 0 && averageCost !== "" && Number(averageCost) >= 0;

  return (
    <Panel
      eyebrow="NEW POSITION"
      title="Add a tokenized stock"
      action={
        <button className="ss-icon-button" onClick={onCancel} aria-label="Close">
          <X size={16} />
        </button>
      }
    >
      <form
        className="ss-form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) add.run();
        }}
      >
        <label className="ss-field ss-field-wide">
          <span>Token</span>
          <StockPicker value={stock} onSelect={setStock} />
        </label>

        <label className="ss-field">
          <span>Quantity (tokens)</span>
          <input
            className="ss-input"
            type="number"
            min="0"
            step="any"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>

        <label className="ss-field">
          <span>Average cost (USD per token)</span>
          <input
            className="ss-input"
            type="number"
            min="0"
            step="any"
            value={averageCost}
            onChange={(e) => setAverageCost(e.target.value)}
          />
        </label>

        <div className="ss-form-actions">
          {stock && !stock.nav.hasNav && (
            <span className="ss-muted">
              {stock.symbol} publishes no NAV, so it will be valued at cost.
            </span>
          )}
          <button className="ss-new-research" disabled={!valid || add.pending} type="submit">
            <Plus size={16} />
            {add.pending ? "Adding..." : "Add position"}
          </button>
        </div>
      </form>

      {add.error && <ErrorBox error={add.error} />}
    </Panel>
  );
}

function PortfolioBody({ portfolio, adding, setAdding }) {
  const detail = useApi(
    () => api.get(`/portfolios/${portfolio.id}`),
    [portfolio.id]
  );
  const remove = useAction(async (position) => {
    await api.delete(`/holdings/${position.id}`);
    detail.reload();
  });

  if (detail.loading && !detail.data) return <Loading />;
  if (detail.error) return <ErrorBox error={detail.error} onRetry={detail.reload} />;

  const { holdings, valuation } = detail.data.data;
  const pnlPositions = holdings.filter((h) => h.unrealizedPnl !== null);
  const pnl = pnlPositions.reduce((s, h) => s + h.unrealizedPnl, 0);

  return (
    <>
      <ValuationNotice totals={valuation} />

      <section className="ss-metrics-grid">
        <Metric
          label="TOTAL VALUE"
          value={usd(valuation.totalValue)}
          note={`Basis: ${valuation.valuationBasis}`}
          icon={Wallet}
        />
        <Metric
          label="UNREALIZED P&L"
          value={pnlPositions.length ? signedUsd(pnl) : "—"}
          note={pnlPositions.length ? "NAV-priced positions only" : "No NAV-priced positions"}
          tone={pnl >= 0 ? "positive" : "negative"}
          icon={TrendingUp}
        />
        <Metric
          label="POSITIONS"
          value={String(valuation.positionCount).padStart(2, "0")}
          note={`${valuation.navPricedPositions} priced at NAV`}
          icon={ChartNoAxesCombined}
        />
        <Metric
          label="COST BASIS"
          value={usd(valuation.totalCost)}
          note="Quantity x average cost"
          icon={Database}
        />
      </section>

      {adding && (
        <AddPositionForm
          portfolioId={portfolio.id}
          onCancel={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            detail.reload();
          }}
        />
      )}

      <section className="ss-primary-grid">
        <Panel eyebrow="POSITIONS" title="Holdings and exposure">
          {holdings.length === 0 ? (
            <EmptyState>
              No positions yet. Use Add position to start tracking tokenized stocks.
            </EmptyState>
          ) : (
            <HoldingsTable positions={holdings} onRemove={(p) => remove.run(p)} />
          )}
          {remove.error && <ErrorBox error={remove.error} />}
        </Panel>

        <Panel eyebrow="ALLOCATION" title="Asset distribution">
          <div className="ss-allocation-total">
            <strong>{usd(valuation.totalValue)}</strong>
            <span>Total value ({valuation.valuationBasis})</span>
          </div>
          <AllocationBars positions={holdings} />
        </Panel>
      </section>

      {holdings.length > 0 && (
        <RebalancePanel portfolioId={portfolio.id} onApplied={detail.reload} />
      )}
    </>
  );
}

export default function Portfolio() {
  const presetRef = usePresetStock("add").ref;
  const [adding, setAdding] = useState(Boolean(presetRef));

  return (
    <>
      <PageHeading
        eyebrow="ASSET MANAGEMENT"
        title="Portfolio"
        description="Track tokenized stock positions valued at the latest NAV where one is published."
        action={
          <button className="ss-new-research" onClick={() => setAdding(true)}>
            <Plus size={16} />
            Add position
          </button>
        }
      />

      <PortfolioGate>
        {(portfolio) => (
          <PortfolioBody
            key={portfolio.id}
            portfolio={portfolio}
            adding={adding}
            setAdding={setAdding}
          />
        )}
      </PortfolioGate>
    </>
  );
}
