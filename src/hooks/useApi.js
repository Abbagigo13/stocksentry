import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads data on mount and whenever `deps` change.
 *   const { data, loading, error, reload } = useApi(() => api.get("/x"), [id]);
 * Pass `enabled: false` to skip loading (for example until an id exists).
 */
export function useApi(fetcher, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({
    data: null,
    loading: enabled,
    error: null,
  });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setState((s) => ({ ...s, loading: true, error: null }));

    try {
      const data = await fetcherRef.current();
      if (id === requestId.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (id === requestId.current) {
        setState((s) => ({ ...s, loading: false, error }));
      }
    }
  }, []);

  useEffect(() => {
    if (enabled) load();
    else setState({ data: null, loading: false, error: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return { ...state, reload: load };
}

/** Runs a mutation and tracks its pending / error state. */
export function useAction(action) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(
    async (...args) => {
      setPending(true);
      setError(null);
      try {
        return await action(...args);
      } catch (err) {
        setError(err);
        return null;
      } finally {
        setPending(false);
      }
    },
    [action]
  );

  return { run, pending, error, clearError: () => setError(null) };
}
