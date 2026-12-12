# DDoS Attack Map

A 3D globe showing where today's application-layer (layer 7) DDoS attack traffic comes from and where it's aimed, using live data from the [Cloudflare Radar](https://radar.cloudflare.com/) API.

**Live demo: https://ddos-map-nine.vercel.app**

![DDoS Attack Map: a 3D globe with attack arcs between countries and a ranked list of attack routes](docs/screenshot.png)

> The backend runs on a free tier that sleeps when idle, so the first load after a quiet period can take up to a minute.

## What it shows

- **Arcs** go from the country the attack traffic came from to the country it targeted. Redder, thicker arcs carry a bigger share.
- **Rings** mark attacks where the origin and target are the same country (for example US → US).
- **Tinted countries** are attack targets, shaded by how much traffic they receive.
- The **sidebar** ranks the top 100 routes. Each percentage is a share of *all* layer 7 attack traffic Cloudflare saw in the last 24 hours. Click a route to fly to the target.
- Data refreshes every 5 minutes.

### Reading the data correctly

- **Origin ≠ attacker.** "From Belgium" means the bots sending the traffic were in Belgium, often rented cloud servers or hijacked devices. Whoever controls them can be anywhere. Traffic routed through Tor shows up as `T1` and can't be placed on the map.
- **Target** is where the attacked website is hosted.
- These are **24-hour shares**, not individual attacks in real time.
- It's **Cloudflare's view** of the internet: very large, but not everything.

## How it works

```mermaid
flowchart LR
    B["Browser<br/>React + react-globe.gl<br/>(Vercel)"] -- "GET /attacks" --> A["Express API<br/>5-min in-memory cache<br/>(Render)"]
    A -- "Bearer token<br/>(cache miss only)" --> C["Cloudflare Radar API"]
```

- **The API token never reaches the browser.** The frontend only talks to my backend, and the backend holds the Cloudflare token as an environment variable.
- **Caching:** the backend keeps the last result in memory for 5 minutes, so Cloudflare is called at most once per 5 minutes no matter how many people visit (first request ~450 ms, cached ~2 ms).
- **Graceful failure:** if Cloudflare is down, the backend keeps serving the last good data (marked with an `X-Data-Stale: true` header) instead of an error. The frontend also keeps old data on screen and offers a Retry button.
- **CORS:** in production the backend only lets the deployed frontend's origin read its responses. In development, Vite's dev server proxies `/attacks` to the backend, so no CORS is needed locally.
- **Country positions:** a lookup table of country centre points (ISO alpha-2 code → latitude/longitude), checked automatically against Natural Earth country shapes. Unknown codes are listed as "not drawn" instead of breaking the map.

## Tech stack

| Part | Tech |
|---|---|
| Frontend | React 19, Vite, [react-globe.gl](https://github.com/vasturiano/react-globe.gl) (three.js / WebGL) |
| Backend | Node.js (20+), Express 5, built-in `fetch` |
| Data | Cloudflare Radar API: layer 7 attacks, top origin → target pairs |
| Hosting | Vercel (frontend), Render (backend) |

## Run it locally

You need **Node.js 20+** and a **Cloudflare API token with Radar read access** (create one in the Cloudflare dashboard under *My Profile → API Tokens*).

```bash
git clone https://github.com/nonagon11/DDOS-MAP.git
cd DDOS-MAP
```

**1. Backend** (port 5000)

```bash
cd backend
npm install
cp .env.example .env      # then put your token after CF_TOKEN=
npm run dev
```

Check http://localhost:5000/attacks: you should get a JSON array.

**2. Frontend** (port 5173), in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

### Environment variables

| Where | Variable | Purpose |
|---|---|---|
| backend | `CF_TOKEN` | Cloudflare API token (**required**, never commit it) |
| backend | `PORT` | Port to listen on (default `5000`; hosts set it automatically) |
| backend | `FRONTEND_ORIGIN` | Frontend URL(s) allowed by CORS, comma-separated (default `http://localhost:5173`) |
| backend | `ENABLE_RAW` | `true` enables `/raw` (uncached raw Cloudflare JSON, for debugging). Keep it off in production. |
| frontend | `VITE_API_URL` | Backend URL for production builds. Leave empty locally (the Vite proxy handles it). Read at **build** time. |

## Deploying

1. **Backend → Render** (Web Service): root directory `backend`, build `npm install`, start `npm start`. Set `CF_TOKEN`.
2. **Frontend → Vercel**: root directory `frontend`, framework Vite. Set `VITE_API_URL` to the backend URL **before** building.
3. Back on Render, set `FRONTEND_ORIGIN` to the Vercel URL so the browser is allowed to read the API.

## Project structure

```
backend/
  index.js                 Express API: Cloudflare fetch, cache, CORS, routes
  .env.example             documented environment variables
frontend/
  vite.config.js           dev proxy /attacks → localhost:5000
  public/textures/         earth, topology and star textures
  public/data/             country shapes (GeoJSON)
  src/
    lib/attackData.js      rows → arcs, rings, points, colour scale (pure functions)
    lib/api.js             fetch wrapper for the backend
    hooks/useAttacks.js    loading, 5-min refresh, error + retry
    components/            AttackGlobe (the 3D globe) and Sidebar
    data/countryCentroids.js   country code → [lat, lng]
```

## API

| Route | Returns |
|---|---|
| `GET /attacks` | `[{ "from": "CN", "to": "US", "size": 16.7 }, ...]`: top 100 origin → target pairs, `size` = % share of all L7 attack traffic (24 h) |
| `GET /hello` | `Hello World!` (health check) |

## Credits

- Attack data: [Cloudflare Radar](https://radar.cloudflare.com/)
- Globe rendering and textures: [react-globe.gl / three-globe](https://github.com/vasturiano/react-globe.gl) by Vasco Asturiano (MIT)
- Country shapes: [Natural Earth](https://www.naturalearthdata.com/) (public domain)
