import { RISK_POLICY, assessHoldings } from "./risk.js";

/**
 * Deterministic rebalancing engine. No AI is involved here: the Portfolio Agent
 * only chooses which candidate tokens to add and explains the result. Every
 * number in a proposal comes from this file, and the result is re-checked by
 * the same risk engine Risk Guardian uses.
 *
 * Model (stated to the user in every proposal):
 * - self-financing: sells fund buys, no cash is added or withdrawn
 * - trades fill at the latest NAV reference price, with no fees or slippage
 * - only positions with a fresh NAV can be traded; others are held as-is
 * - diversification is measured by weight concentration only (no sector or
 *   correlation data is available)
 */
export const REBALANCE_LIMITS = {
  // Per-position target weight cap. Kept below the policy limits so the
  // result passes with margin: single <= 25 and top 3 <= 60.
  targetCapPct: Math.min(
    RISK_POLICY.maxSinglePositionPct - 1,
    RISK_POLICY.maxTop3Pct / 3 - 0.5
  ),
  targetPositions: RISK_POLICY.minPositions + 1,
  minTradeUsd: 5,
};

export const REBALANCE_ASSUMPTIONS = [
  "Self-financing: sells fund buys. No cash is added or withdrawn.",
  "Trades fill at the latest NAV reference price, with no fees, taxes or slippage.",
  "Only tokens with a fresh NAV price are traded. Other positions are left unchanged.",
  "Diversification is measured by weight concentration only, not by sector or correlation.",
  "This is a simulation. No order is placed anywhere.",
];

const round = (n, dp = 2) => Number(n.toFixed(dp));
const sum = (arr) => arr.reduce((s, x) => s + x, 0);

/** Lower every value above level L so the total removed equals `excess`. */
function trimFromTop(values, excess) {
  let lo = 0;
  let hi = Math.max(...values, 0);

  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const cut = sum(values.map((v) => Math.max(0, v - mid)));
    if (cut > excess) lo = mid;
    else hi = mid;
  }

  return values.map((v) => Math.min(v, hi));
}

/**
 * @param positions  valued holdings (from valueHoldings): needs symbol,
 *   contractAddress, quantity, value, valuationBasis, navPrice, navStale
 * @param candidates NAV-priced tokens not already held, in preference order:
 *   { symbol, name, contractAddress, navPrice }
 */
export function buildRebalance({ positions, candidates }) {
  const cap = REBALANCE_LIMITS.targetCapPct / 100;
  const reasons = [];

  const held = positions
    .filter((p) => Number(p.value) > 0)
    .map((p) => ({
      ...p,
      quantity: Number(p.quantity),
      value: Number(p.value),
      tradable:
        p.valuationBasis === "nav" && !p.navStale && Number(p.navPrice) > 0,
    }));

  const V = sum(held.map((p) => p.value));
  const empty = {
    feasible: false,
    trades: [],
    afterPositions: [],
    cashResidualUsd: 0,
    turnoverUsd: 0,
    addedCandidates: [],
    reasons,
  };

  if (V <= 0) {
    reasons.push("The portfolio has no value to rebalance.");
    return empty;
  }

  const fixed = held.filter((p) => !p.tradable);
  const budget = V - sum(fixed.map((p) => p.value));

  if (budget <= 0 || held.every((p) => !p.tradable)) {
    reasons.push(
      "No position has a fresh NAV price, so nothing can be traded. Add NAV-priced tokens first."
    );
    return empty;
  }

  for (const p of fixed) {
    const w = (p.value / V) * 100;
    if (w > RISK_POLICY.maxSinglePositionPct) {
      reasons.push(
        `${p.symbol} is ${w.toFixed(1)}% of the portfolio but has no NAV price, so it cannot be trimmed here.`
      );
    }
  }

  const items = held
    .filter((p) => p.tradable)
    .map((p) => ({ kind: "held", ref: p, cur: p.value, price: Number(p.navPrice) }));

  const pool = [...candidates];
  const addedCandidates = [];
  const needMore = () =>
    fixed.length + items.length < REBALANCE_LIMITS.targetPositions ||
    items.length * cap * V < budget - 1e-6;

  while (needMore() && pool.length) {
    const c = pool.shift();
    items.push({ kind: "new", ref: c, cur: 0, price: Number(c.navPrice) });
    addedCandidates.push(c);
  }

  if (needMore()) {
    reasons.push(
      "There are not enough NAV-priced tokens available to diversify this portfolio."
    );
    return { ...empty, addedCandidates };
  }

  // Start from current values, capped. New tokens start at half an equal share.
  const capUsd = cap * V;
  const equalShare = budget / items.length;
  let target = items.map((i) =>
    i.kind === "new" ? Math.min(capUsd, 0.5 * equalShare) : Math.min(i.cur, capUsd)
  );

  // Too much allocated: trim only the largest positions down to a common level.
  const excess = sum(target) - budget;
  if (excess > 1e-6) {
    const heldIdx = items.map((i, k) => (i.kind === "held" ? k : -1)).filter((k) => k >= 0);
    const trimmed = trimFromTop(
      heldIdx.map((k) => target[k]),
      excess
    );
    heldIdx.forEach((k, n) => {
      target[k] = trimmed[n];
    });
  }

  // Too little allocated: give the rest equally to positions with room.
  let leftover = budget - sum(target);
  for (let guard = 0; leftover > 1e-6 && guard < 50; guard++) {
    const open = target.map((t, k) => (capUsd - t > 1e-6 ? k : -1)).filter((k) => k >= 0);
    if (!open.length) break;
    const share = leftover / open.length;
    for (const k of open) {
      const add = Math.min(capUsd - target[k], share);
      target[k] += add;
      leftover -= add;
    }
  }

  // Turn target values into whole token trades.
  const trades = [];
  const afterPositions = fixed.map((p) => ({
    symbol: p.symbol,
    contractAddress: p.contractAddress ?? null,
    quantity: p.quantity,
    value: p.value,
    tradable: false,
  }));

  items.forEach((item, k) => {
    const heldQty = item.kind === "held" ? item.ref.quantity : 0;
    const rawQty = (target[k] - item.cur) / item.price;
    let qty =
      rawQty >= 0
        ? Math.round(rawQty * 1e4) / 1e4
        : -Math.min(heldQty, Math.floor(-rawQty * 1e4) / 1e4);

    if (Math.abs(qty * item.price) < REBALANCE_LIMITS.minTradeUsd) qty = 0;

    const newQty = round(heldQty + qty, 8);
    if (qty !== 0) {
      trades.push({
        action: qty > 0 ? "buy" : "sell",
        symbol: item.ref.symbol,
        contractAddress: item.ref.contractAddress,
        isNewPosition: item.kind === "new",
        quantity: Math.abs(qty),
        navPrice: item.price,
        valueUsd: round(Math.abs(qty) * item.price),
        fromWeightPct: round((item.cur / V) * 100),
      });
    }

    if (newQty > 0) {
      afterPositions.push({
        symbol: item.ref.symbol,
        contractAddress: item.ref.contractAddress,
        quantity: newQty,
        value: round(newQty * item.price),
        tradable: true,
      });
    }
  });

  const afterTotal = sum(afterPositions.map((p) => p.value));
  const weighted = afterPositions.map((p) => ({
    ...p,
    weightPct: round((p.value / afterTotal) * 100),
  }));

  for (const t of trades) {
    t.toWeightPct = weighted.find((p) => p.symbol === t.symbol)?.weightPct ?? 0;
  }

  trades.sort((a, b) => (a.action === b.action ? b.valueUsd - a.valueUsd : a.action === "sell" ? -1 : 1));

  const buys = sum(trades.filter((t) => t.action === "buy").map((t) => t.valueUsd));
  const sells = sum(trades.filter((t) => t.action === "sell").map((t) => t.valueUsd));

  return {
    feasible: reasons.length === 0,
    trades,
    afterPositions: weighted,
    cashResidualUsd: round(sells - buys),
    turnoverUsd: round(buys + sells),
    addedCandidates,
    reasons,
  };
}

/** Run the shared risk engine on a position list. */
export function assessPositions(positions, basis = "nav") {
  return assessHoldings(
    positions.map((p) => ({ symbol: p.symbol, value: p.value })),
    basis
  );
}
