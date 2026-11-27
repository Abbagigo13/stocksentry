import { useEffect, useState } from "react";

import { api } from "../lib/api.js";

/** Polls the API health endpoint so the UI shows real system status. */
export function useHealth(intervalMs = 60_000) {
  const [health, setHealth] = useState({ state: "checking", environment: null });

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const res = await api.get("/health");
        if (!cancelled) setHealth({ state: "ok", environment: res.environment, database: res.database });
      } catch (err) {
        if (!cancelled) setHealth({ state: "down", environment: null, message: err.message });
      }
    };

    check();
    const timer = setInterval(check, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [intervalMs]);

  return health;
}

export const HEALTH_LABEL = {
  checking: "Checking",
  ok: "Operational",
  down: "Unreachable",
};
