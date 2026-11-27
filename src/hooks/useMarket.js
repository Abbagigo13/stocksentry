import { api } from "../lib/api.js";
import { useApi } from "./useApi.js";

/** Catalog totals: tokens tracked, how many publish a NAV, last refresh times. */
export function useMarketSummary() {
  return useApi(async () => (await api.get("/market/summary")).data, []);
}

/** Tokenized stocks, public data. `sort` is "supply", "nav" or "name". */
export function useStocks({ sort = "nav", q = "", hasNav, limit = 50, page = 1 } = {}) {
  return useApi(
    () => api.get("/market/stocks", { sort, q, hasNav: hasNav ? "true" : undefined, limit, page }),
    [sort, q, hasNav, limit, page]
  );
}

/** Public chain settings (registry address, explorer) or null when anchoring is off. */
export function useAnchorConfig() {
  return useApi(async () => (await api.get("/ledger/anchor-config")).data, []);
}
