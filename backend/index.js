const express = require("express");
const app = express();

// ---------- Cloudflare Radar ----------
const CF_URL =
  "https://api.cloudflare.com/client/v4/radar/attacks/layer7/top/attacks?limit=100&dateRange=1d&format=json";

async function fetchAttacks() {
  // Fail early with a clear message if .env wasn't loaded
  if (!process.env.CF_TOKEN) {
    throw new Error("CF_TOKEN missing. Did you run with --env-file=.env?");
  }

  const cfRes = await fetch(CF_URL, {                                  // wait for Cloudflare's reply
    headers: { Authorization: `Bearer ${process.env.CF_TOKEN}` },    // token from .env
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
  const rows = cfData.result.top_0;

  return rows.map((row) => ({
    from: row.originCountryAlpha2,
    to: row.targetCountryAlpha2,
    size: Number(row.value), // "11.715314" (string) → 11.715314 (number)
  }));
}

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
    res.status(500).json({ error: err.message });
  }
});

app.get("/raw", async (req, res) => {     // ← new, added here
  try {
    const data = await fetchAttacks();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- Start ----------
app.listen(5000, () => {
  console.log("Server is running on port 5000");

  // Test the Cloudflare call once at startup
  fetchAttacks()
    .then((data) => console.log(JSON.stringify(data, null, 2)))
    .catch((err) => console.error("Fetch failed:", err.message));
});