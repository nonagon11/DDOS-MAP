import { formatShare, heatColor } from "../lib/attackData.js";
import { REFRESH_MS } from "../hooks/useAttacks.js";

function Status({ loading, error, lastUpdated, hasData, onRetry }) {
  if (loading) {
    return <p className="status">Loading attack data…</p>;
  }
  if (error) {
    return (
      <div className="status status--error" role="alert">
        <p>
          Couldn't load attack data: {error}
          {hasData && <> Showing the last data received.</>}
        </p>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  const time = lastUpdated?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <p className="status">
      Updated {time} · refreshes every {REFRESH_MS / 60000} min
    </p>
  );
}

function PairRow({ pair, maxSize, onSelect }) {
  const route = pair.sameCountry ? (
    <>
      {pair.fromName} <span className="muted">(within)</span>
    </>
  ) : (
    <>
      {pair.fromName} <span className="arrow">→</span> {pair.toName}
    </>
  );

  return (
    <li>
      <button
        type="button"
        className="pair"
        onClick={() => onSelect(pair)}
        disabled={!pair.plotted}
        title={pair.plotted ? "Show on the globe" : "Location unknown: not drawn on the globe"}
      >
        <span className="pair__rank">{pair.rank}</span>
        <span className="pair__route">{route}</span>
        <span className="pair__share">{formatShare(pair.size)}</span>
        <span className="pair__bar" aria-hidden="true">
          <span
            style={{
              width: `${maxSize > 0 ? (pair.size / maxSize) * 100 : 0}%`,
              background: heatColor(pair.intensity),
            }}
          />
        </span>
      </button>
    </li>
  );
}

function Legend() {
  return (
    <ul className="legend">
      <li>
        <span
          className="legend__arc"
          style={{ background: `linear-gradient(90deg, ${heatColor(0)}, ${heatColor(1)})` }}
        />
        Arc: origin → target. Redder and thicker = bigger share.
      </li>
      <li>
        <span className="legend__ring" style={{ borderColor: heatColor(1) }} />
        Ring: attack within one country.
      </li>
      <li>
        <span className="legend__dot" style={{ background: "rgb(255, 70, 90)" }} />
        Target country &nbsp;
        <span className="legend__dot" style={{ background: "rgb(255, 190, 80)" }} />
        Origin only
      </li>
    </ul>
  );
}

export default function Sidebar({
  pairs,
  maxSize,
  totalShare,
  unplotted,
  loading,
  error,
  lastUpdated,
  onRetry,
  onSelectPair,
  autoRotate,
  onToggleAutoRotate,
}) {
  const hasData = pairs.length > 0;

  return (
    <aside className="sidebar">
      <header>
        <h1>DDoS Attack Map</h1>
        <p className="subtitle">
          Top layer 7 (HTTP) DDoS attack routes over the last 24 hours, from Cloudflare Radar.
        </p>
      </header>

      <Status
        loading={loading}
        error={error}
        lastUpdated={lastUpdated}
        hasData={hasData}
        onRetry={onRetry}
      />

      {hasData && (
        <section>
          <h2>Top attack routes</h2>
          <ol className="pairs">
            {pairs.map((pair) => (
              <PairRow key={pair.key} pair={pair} maxSize={maxSize} onSelect={onSelectPair} />
            ))}
          </ol>
          <p className="note">
            Each % is a share of <em>all</em> L7 attack traffic Cloudflare saw. These {pairs.length} routes
            together make up {formatShare(totalShare)}.
          </p>
          {unplotted.length > 0 && (
            <p className="note">
              Not drawn (unknown location): {unplotted.map((p) => `${p.from} → ${p.to}`).join(", ")}
            </p>
          )}
        </section>
      )}

      {!loading && !error && !hasData && <p className="status">No attack data for this period.</p>}

      <section>
        <h2>Legend</h2>
        <Legend />
        <label className="toggle">
          <input type="checkbox" checked={autoRotate} onChange={onToggleAutoRotate} />
          Auto-rotate
        </label>
      </section>

      <footer>
        Data:{" "}
        <a href="https://radar.cloudflare.com/security/application-layer" target="_blank" rel="noreferrer">
          Cloudflare Radar
        </a>
        . Country = where the attack traffic came from / was aimed at, not who is behind it.
      </footer>
    </aside>
  );
}
