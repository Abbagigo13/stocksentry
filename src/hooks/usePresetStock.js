import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { api } from "../lib/api.js";

/**
 * Resolves a token from a URL parameter (for example /app/research?token=NVDAc),
 * so buttons on the Markets page can open a page with that token selected.
 */
export function usePresetStock(param) {
  const [params] = useSearchParams();
  const ref = params.get(param);
  const [stock, setStock] = useState(null);

  useEffect(() => {
    if (!ref) return undefined;
    let cancelled = false;

    api
      .get("/market/stocks", { q: ref, limit: 5 })
      .then((res) => {
        const match =
          res.data.find((s) => s.symbol.toLowerCase() === ref.toLowerCase()) ?? res.data[0];
        if (!cancelled && match) setStock(match);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [ref]);

  return { stock, ref };
}
