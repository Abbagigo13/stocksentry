const usdFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

export const usd = (n) =>
  n === null || n === undefined || Number.isNaN(Number(n))
    ? "—"
    : usdFmt.format(Number(n));

export const signedUsd = (n) =>
  n === null || n === undefined
    ? "—"
    : `${Number(n) >= 0 ? "+" : "-"}${usdFmt.format(Math.abs(Number(n)))}`;

export const pct = (n, dp = 1) =>
  n === null || n === undefined ? "—" : `${Number(n).toFixed(dp)}%`;

export const num = (n, dp = 4) =>
  n === null || n === undefined
    ? "—"
    : Number(n).toLocaleString("en-US", { maximumFractionDigits: dp });

export function shortDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeAgo(seconds) {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds < 90) return `${seconds}s ago`;
  if (seconds < 5400) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 172800) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

export const shortHash = (h) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : "—");

export const RECORD_TYPE_LABELS = {
  research: "Research",
  risk_assessment: "Risk assessment",
  portfolio: "Portfolio",
  quant_analysis: "Quant analysis",
  agent_action: "Agent action",
};
