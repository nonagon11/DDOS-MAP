import { useCallback, useEffect, useState } from "react";
import { fetchAttacks } from "../lib/api.js";

// Matches the backend's CACHE_MS: asking more often would only get the same cached data back.
export const REFRESH_MS = 5 * 60 * 1000;

// Loads /attacks once, then again every REFRESH_MS.
// If a refresh fails, the last good data stays on screen and `error` explains what went wrong.
export function useAttacks() {
  const [attacks, setAttacks] = useState(null); // null = nothing loaded yet
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [reloadKey, setReloadKey] = useState(0); // bumping this re-runs the effect (manual retry)

  useEffect(() => {
    let controller = null;

    async function load() {
      controller?.abort(); // cancel a request that's still in flight
      controller = new AbortController();
      try {
        const data = await fetchAttacks(controller.signal);
        setAttacks(data);
        setError(null);
        setLastUpdated(new Date());
      } catch (err) {
        if (err.name === "AbortError") return; // we cancelled it ourselves: not an error
        setError(err.message);
      }
    }

    load();
    const intervalId = setInterval(load, REFRESH_MS);

    // Cleanup runs on unmount (and before re-running on retry): stop the timer, cancel the request.
    return () => {
      clearInterval(intervalId);
      controller?.abort();
    };
  }, [reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  return {
    attacks,
    error,
    lastUpdated,
    loading: attacks === null && error === null,
    retry,
  };
}
