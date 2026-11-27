import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { api } from "../lib/api.js";

const WorkspaceContext = createContext(null);
const STORAGE_KEY = "stocksentry.portfolioId";

/**
 * Holds the active portfolio for the dashboard. Portfolios live in the
 * backend; only the selected id is remembered in the browser.
 */
export function WorkspaceProvider({ children }) {
  const [portfolios, setPortfolios] = useState([]);
  const [portfolioId, setPortfolioId] = useState(
    () => localStorage.getItem(STORAGE_KEY) || null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    try {
      const res = await api.get("/portfolios", { status: "active", limit: 100 });
      setPortfolios(res.data);
      setError(null);
      setPortfolioId((current) =>
        res.data.some((p) => p.id === current) ? current : res.data[0]?.id ?? null
      );
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (portfolioId) localStorage.setItem(STORAGE_KEY, portfolioId);
  }, [portfolioId]);

  const createPortfolio = useCallback(async (name) => {
    const res = await api.post("/portfolios", { name });
    setPortfolios((list) => [res.data, ...list]);
    setPortfolioId(res.data.id);
    return res.data;
  }, []);

  const value = useMemo(
    () => ({
      portfolios,
      portfolio: portfolios.find((p) => p.id === portfolioId) ?? null,
      portfolioId,
      setPortfolioId,
      createPortfolio,
      loading,
      error,
      reload,
    }),
    [portfolios, portfolioId, createPortfolio, loading, error, reload]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
