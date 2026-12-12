const express = require("express");
const app = express();

// ---------- Config (all from environment variables) ----------
// Hosts choose the port and pass it in PORT; locally we fall back to 5000.
const PORT = Number(process.env.PORT) || 5000;

// Which websites may read this API from a browser (CORS). Comma-separated list.
// Locally the Vite dev server proxies requests, so this default is only a fallback.
// In production set it to the deployed frontend, e.g. FRONTEND_ORIGIN=https://ddos-map.vercel.app
const ALLOWED_ORIGINS = (process.env.FRONTEND_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, "")) // "https://x.app/" → "https://x.app"
  .filter(Boolean);

// /raw calls Cloudflare on every request (no cache), so it's off unless explicitly enabled.
const ENABLE_RAW = process.env.ENABLE_RAW === "true";

// ---------- Cloudflare Radar ----------
const CF_URL =
  "https://api.cloudflare.com/client/v4/radar/attacks/layer7/top/attacks?limit=100&dateRange=1d&format=json";

async function fetchAttacks() {
  // Fail early with a clear message if the token isn't set
  if (!process.env.CF_TOKEN) {
    throw new Error("CF_TOKEN missing. Locally: run with --env-file=.env. On a host: set it in the dashboard.");
  }

  const cfRes = await fetch(CF_URL, {                                  // wait for Cloudflare's reply
    headers: { Authorization: `Bearer ${process.env.CF_TOKEN}` },    // token from the environment
  });

  if (!cfRes.ok) {                                                     // fetch doesn't throw on 401/429
    throw new Error(`Cloudflare replied ${cfRes.status}`);
  }

  return await cfRes.json();                                           // wait for the body
}

// ---------- Cache ----------
// Lives at the top level, so it survives between requests (until the server restarts)
let cachedArcs = null;              // null = "nothing stored yet"
let cachedAt = 0;                   // when we last fetched (ms since 1970)
const CACHE_MS = 5 * 60 * 1000;     // 5 minutes

// Translate Cloudflare's format into the shape the globe needs: [{ from, to, size }]
function toArcs(cfData) {
  const rows = cfData?.result?.top_0;
  if (!cfData?.success || !Array.isArray(rows)) {
    throw new Error("Unexpected response shape from Cloudflare");
  }

  return rows.map((row) => ({
    from: row.originCountryAlpha2,
    to: row.targetCountryAlpha2,
    size: Number(row.value), // "11.715314" (string) → 11.715314 (number)
  }));
}

// ---------- CORS ----------
// Browsers block a page on one origin (e.g. https://ddos-map.vercel.app) from reading responses
// from another origin (this API) unless the API says it's allowed. We only answer GET requests
// with no custom headers ("simple requests"), so this one header is all that's needed: no preflight.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.set("Access-Control-Allow-Origin", origin);
  }
  res.set("Vary", "Origin"); // the response differs per Origin, so caches must not mix them up
  next();
});

// ---------- Routes ----------
app.get("/hello", (req, res) => {
  res.send("Hello World!");
});

app.get("/attacks", async (req, res) => {
  try {
    const isFresh = cachedArcs !== null && Date.now() - cachedAt < CACHE_MS;

    if (!isFresh) {
      console.log("Cache stale → fetching from Cloudflare");
      const cfData = await fetchAttacks();   // if this throws, the cache stays untouched
      cachedArcs = toArcs(cfData);
      cachedAt = Date.now();                 // only stamp the time AFTER success
    }

    res.json(cachedArcs);
  } catch (err) {
    console.error("Fetch failed:", err.message);

    // Serve stale: old data is better than an error page while Cloudflare has a hiccup
    if (cachedArcs !== null) {
      res.set("X-Data-Stale", "true");
      return res.json(cachedArcs);
    }

    res.status(500).json({ error: err.message });
  }
});

if (ENABLE_RAW) {
  // Debugging only: the raw Cloudflare JSON, uncached. Enable with ENABLE_RAW=true in .env.
  app.get("/raw", async (req, res) => {
    try {
      const data = await fetchAttacks();
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

// ---------- Start ----------
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`CORS allowed origins: ${ALLOWED_ORIGINS.join(", ")}`);
  if (ENABLE_RAW) console.log("/raw debug route is ENABLED");

  // Test the Cloudflare call once at startup (log a summary, not the whole payload)
  fetchAttacks()
    .then((data) => console.log(`Startup check OK: ${toArcs(data).length} attack pairs from Cloudflare`))
    .catch((err) => console.error("Startup check failed:", err.message));
});
