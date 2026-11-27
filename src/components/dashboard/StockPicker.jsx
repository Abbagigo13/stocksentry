import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";

import { api } from "../../lib/api.js";
import { usd } from "../../lib/format.js";

/**
 * Search the synced Coinbase tokenized-stock catalog. Stocks that publish a
 * NAV price are listed first and marked.
 */
export default function StockPicker({ value, onSelect, placeholder }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return undefined;

    const timer = setTimeout(async () => {
      try {
        const res = await api.get("/market/stocks", { q: query, limit: 8 });
        setResults(res.data);
        setError(null);
      } catch (err) {
        setError(err.message);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, open]);

  return (
    <div className="ss-picker">
      <div className="ss-search-field">
        <Search size={16} />
        <input
          value={value ? `${value.symbol} · ${value.name}` : query}
          placeholder={placeholder ?? "Search tokenized stocks..."}
          onFocus={() => {
            setOpen(true);
            if (value) {
              onSelect(null);
              setQuery("");
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
      </div>

      {open && (
        <div className="ss-picker-menu" role="listbox">
          {error && <div className="ss-picker-empty">{error}</div>}

          {!error && results.length === 0 && (
            <div className="ss-picker-empty">
              No match. Has the catalog been synced?
            </div>
          )}

          {results.map((stock) => (
            <button
              type="button"
              key={stock.contractAddress}
              className="ss-picker-option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onSelect(stock);
                setOpen(false);
              }}
            >
              <strong>{stock.symbol}</strong>
              <span>{stock.name}</span>
              <em className={stock.nav.hasNav ? "has-nav" : ""}>
                {stock.nav.hasNav ? `NAV ${usd(stock.navPrice)}` : "No NAV"}
              </em>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
