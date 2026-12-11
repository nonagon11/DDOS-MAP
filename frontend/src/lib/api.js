// Talks to our Express backend. The browser never talks to Cloudflare directly,
// so the CF_TOKEN stays on the server.
//
// In development VITE_API_URL is empty and requests go to the same origin (Vite, port 5173),
// which proxies /attacks to the backend on port 5000 (see vite.config.js), so no CORS is needed.
// In production, set VITE_API_URL to the deployed backend's URL (e.g. https://my-api.example.com).
const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export async function fetchAttacks(signal) {
  const res = await fetch(`${API_BASE}/attacks`, { signal });

  if (!res.ok) {
    // fetch doesn't throw on 4xx/5xx, so we check ourselves (same lesson as the backend).
    let message = `Backend replied ${res.status}`;
    try {
      const body = await res.json();
      if (body && body.error) message += `: ${body.error}`;
    } catch {
      // The body wasn't JSON (e.g. the backend is down and the proxy sent an HTML error page).
    }
    throw new Error(message);
  }

  const data = await res.json();
  if (!Array.isArray(data)) {
    throw new Error("Unexpected response from /attacks (expected an array)");
  }
  return data;
}
