import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";

import TokenIcon from "./site/TokenIcon.jsx";
import { ErrorBox, Loading } from "./dashboard/DashboardUI.jsx";
import { useStocks } from "../hooks/useMarket.js";
import { num, timeAgo, usd } from "../lib/format.js";

const PAGE = 50;

/**
 * Tokenized stocks on Base, most issued first. Only a few publish a NAV
 * reference price; the rest show "No NAV" instead of a made-up number.
 * variant "app" adds research and portfolio actions.
 */
export default function MarketsTable({ variant = "public" }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState("supply");
  const [onlyNav, setOnlyNav] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => setLimit(PAGE), [debounced, sort, onlyNav]);

  const { data, loading, error, reload } = useStocks({
    sort,
    q: debounced,
    hasNav: onlyNav,
    limit,
  });

  const rows = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const app = variant === "app";

  return (
    <>
      <div className="market-toolbar">
        <label className="ss-search-field" style={{ maxWidth: 360 }}>
          <Search size={16} />
          <span className="sr-only">Search tokenized stocks</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or ticker"
          />
        </label>

        <div className="chip-row" role="group" aria-label="Sort and filter">
          <button className={`chip ${sort === "supply" ? "selected" : ""}`} onClick={() => setSort("supply")}>
            Most issued
          </button>
          <button className={`chip ${sort === "name" ? "selected" : ""}`} onClick={() => setSort("name")}>
            A to Z
          </button>
          <button className={`chip ${onlyNav ? "selected" : ""}`} onClick={() => setOnlyNav((v) => !v)}>
            NAV price only
          </button>
        </div>
      </div>

      {error && <ErrorBox error={error} onRetry={reload} />}

      <div className="market-table-wrap">
        <table className="market-table">
          <thead>
            <tr>
              <th>#</th>
              <th>TOKEN</th>
              <th className="num">NAV PRICE</th>
              <th>NAV UPDATED</th>
              <th className="num">TOKENS ISSUED</th>
              <th className="num">SHARES PER TOKEN</th>
              {app && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.contractAddress}>
                <td className="rank">{i + 1}</td>
                <td>
                  <div className="ss-token">
                    <TokenIcon stock={s} />
                    <div>
                      <strong>{s.symbol}</strong>
                      <span>{s.name}</span>
                    </div>
                  </div>
                </td>
                <td className="num">
                  {s.nav.hasNav ? <strong>{usd(s.navPrice)}</strong> : <span className="ss-muted">No NAV</span>}
                </td>
                <td>
                  {s.nav.hasNav ? (
                    <span className={`ss-badge ${s.nav.stale ? "warn" : "ok"}`}>
                      {s.nav.stale ? "Stale " : ""}
                      {timeAgo(s.nav.ageSeconds)}
                    </span>
                  ) : (
                    <span className="ss-muted">Not published</span>
                  )}
                </td>
                <td className="num">{s.totalSupply ? num(s.totalSupply, 0) : "—"}</td>
                <td className="num">{num(s.multiplier, 4)}</td>
                {app && (
                  <td>
                    <div className="market-actions">
                      <Link to={`/app/research?token=${s.symbol}`}>Research</Link>
                      <Link to={`/app/portfolio?add=${s.symbol}`}>Add</Link>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {loading && !rows.length && <Loading label="Loading tokenized stocks..." />}
        {!loading && !rows.length && !error && (
          <div className="ss-empty-state" style={{ border: 0 }}>No tokenized stocks match your search.</div>
        )}
      </div>

      <div className="market-foot">
        <span>
          Showing {rows.length} of {total} tokenized stocks on Base. NAV is a reference value from Chainlink,
          not a live trading price, and holds its last value when markets are closed.
        </span>
        {rows.length < total && (
          <button className="ss-secondary-button" onClick={() => setLimit((l) => l + PAGE)} disabled={loading}>
            Show 50 more
          </button>
        )}
      </div>
    </>
  );
}
