import { inArray } from "drizzle-orm";

import { db } from "../db/index.js";
import { tokenizedStocks } from "../db/schema.js";
import { navFreshness } from "./tokenizedStocks.js";

const round = (n, dp = 2) => Number(n.toFixed(dp));

/**
 * Values holdings. A holding linked to a tokenized stock with a published NAV
 * is valued at quantity x NAV (per token). Everything else falls back to cost
 * basis, and says so, because only a small share of tokens publish a NAV.
 *
 * `shareEquivalent` applies the token's current multiplier (1 token is not
 * always 1 share).
 */
export async function valueHoldings(rows) {
  const addresses = [
    ...new Set(rows.map((h) => h.contractAddress?.toLowerCase()).filter(Boolean)),
  ];

  const stocks = addresses.length
    ? await db
        .select()
        .from(tokenizedStocks)
        .where(inArray(tokenizedStocks.contractAddress, addresses))
    : [];
  const byAddress = new Map(stocks.map((s) => [s.contractAddress, s]));

  const positions = rows.map((h) => {
    const stock = h.contractAddress
      ? byAddress.get(h.contractAddress.toLowerCase())
      : undefined;
    const quantity = Number(h.quantity);
    const costValue = quantity * Number(h.averageCost);
    const nav = stock ? navFreshness(stock) : null;

    const useNav = Boolean(nav?.hasNav);
    const value = useNav ? quantity * Number(stock.navPrice) : costValue;

    return {
      ...h,
      costValue: round(costValue),
      value: round(value),
      valuationBasis: useNav ? "nav" : "cost",
      navPrice: useNav ? Number(stock.navPrice) : null,
      navUpdatedAt: useNav ? stock.navPriceUpdatedAt : null,
      navStale: nav?.stale ?? null,
      multiplier: stock ? Number(stock.multiplier) : null,
      shareEquivalent: stock ? round(quantity * Number(stock.multiplier), 8) : null,
      unrealizedPnl: useNav ? round(value - costValue) : null,
    };
  });

  const total = positions.reduce((s, p) => s + p.value, 0);
  const navCount = positions.filter((p) => p.valuationBasis === "nav").length;

  return {
    positions: positions.map((p) => ({
      ...p,
      weightPct: total > 0 ? round((p.value / total) * 100) : 0,
    })),
    totals: {
      totalValue: round(total),
      totalCost: round(positions.reduce((s, p) => s + p.costValue, 0)),
      valuationBasis:
        navCount === 0 ? "cost" : navCount === positions.length ? "nav" : "mixed",
      navPricedPositions: navCount,
      positionCount: positions.length,
      stalePositions: positions.filter((p) => p.navStale).length,
    },
  };
}
