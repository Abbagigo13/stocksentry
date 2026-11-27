/**
 * Deterministic portfolio risk engine.
 *
 * Takes positions already valued by `valueHoldings` (NAV where a token
 * publishes one, cost basis otherwise). Metrics report the valuation basis
 * ("nav", "cost" or "mixed") so the frontend can label them honestly.
 */

export const RISK_POLICY = {
  maxSinglePositionPct: 25,
  maxTop3Pct: 60,
  minPositions: 5,
};

const round = (n, dp = 2) => Number(n.toFixed(dp));

export function assessHoldings(rows, basis = "cost") {
  const positions = rows
    .map((h) => ({
      symbol: h.symbol,
      value: Number(h.value),
    }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value);

  const total = positions.reduce((sum, p) => sum + p.value, 0);

  if (positions.length === 0 || total === 0) {
    return {
      riskScore: 0,
      riskLevel: "low",
      summary: "Portfolio has no positions with a positive cost basis.",
      metrics: { basis, positionCount: 0, totalValue: 0 },
      checks: [],
    };
  }

  const weights = positions.map((p) => ({
    symbol: p.symbol,
    weightPct: round((p.value / total) * 100),
  }));

  const largest = weights[0];
  const top3Pct = round(
    weights.slice(0, 3).reduce((s, w) => s + w.weightPct, 0)
  );
  // Herfindahl-Hirschman Index on a 0-10,000 scale.
  const hhi = round(
    weights.reduce((s, w) => s + w.weightPct ** 2, 0)
  );
  const effectivePositions = round(10000 / hhi);

  const checks = [
    {
      id: "max_single_position",
      label: "Largest position within limit",
      limit: RISK_POLICY.maxSinglePositionPct,
      actual: largest.weightPct,
      passed: largest.weightPct <= RISK_POLICY.maxSinglePositionPct,
      detail: `${largest.symbol} is ${largest.weightPct}% of the portfolio.`,
    },
    {
      id: "max_top3_concentration",
      label: "Top 3 positions within limit",
      limit: RISK_POLICY.maxTop3Pct,
      actual: top3Pct,
      passed: top3Pct <= RISK_POLICY.maxTop3Pct,
      detail: `Top 3 positions make up ${top3Pct}% of the portfolio.`,
    },
    {
      id: "min_positions",
      label: "Minimum diversification",
      limit: RISK_POLICY.minPositions,
      actual: positions.length,
      passed: positions.length >= RISK_POLICY.minPositions,
      detail: `${positions.length} position(s); policy requires at least ${RISK_POLICY.minPositions}.`,
    },
  ];

  // Score 0-100 (higher = riskier): HHI contributes most, plus penalties per failed check.
  const failed = checks.filter((c) => !c.passed).length;
  const riskScore = round(
    Math.min(100, (Math.min(hhi, 5000) / 5000) * 70 + failed * 10)
  );

  const riskLevel =
    riskScore >= 75
      ? "critical"
      : riskScore >= 55
        ? "high"
        : riskScore >= 35
          ? "moderate"
          : "low";

  return {
    riskScore,
    riskLevel,
    summary:
      failed === 0
        ? "All policy checks passed."
        : `${failed} of ${checks.length} policy checks failed.`,
    metrics: {
      basis,
      positionCount: positions.length,
      totalValue: round(total),
      largestPosition: largest,
      top3Pct,
      hhi,
      effectivePositions,
      weights,
    },
    checks,
  };
}
