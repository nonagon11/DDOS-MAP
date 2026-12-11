// Turns the backend's rows [{ from, to, size }] into everything the globe and the sidebar draw.
// Pure functions only (no React, no fetching), so this file is easy to reason about and test.

import { COUNTRY_CENTROIDS } from "../data/countryCentroids.js";

// ---------- Small helpers ----------

const regionNames =
  typeof Intl !== "undefined" && Intl.DisplayNames
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

// "US" → "United States". Falls back to the code itself if the browser doesn't know it.
export function countryName(code) {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code; // .of() throws a RangeError on malformed codes
  }
}

// Tooltips are rendered as HTML, so anything that came over the network must be escaped.
export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatShare(size) {
  return `${size.toFixed(2)}%`;
}

// Colour scale for "how big is this attack, relative to the biggest one shown".
// intensity 0 → amber, intensity 1 → hot red.
const LOW = [255, 190, 80];
const HIGH = [255, 40, 80];

export function heatColor(intensity, alpha = 1) {
  const t = Math.min(1, Math.max(0, intensity));
  const [r, g, b] = LOW.map((low, i) => Math.round(low + (HIGH[i] - low) * t));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// ---------- The main transform ----------

function isValidRow(row) {
  return (
    row &&
    typeof row.from === "string" &&
    typeof row.to === "string" &&
    typeof row.size === "number" &&
    Number.isFinite(row.size) &&
    row.size >= 0
  );
}

export function buildGlobeData(attacks) {
  const rows = attacks
    .filter(isValidRow)
    .map((row) => ({
      from: row.from.toUpperCase(),
      to: row.to.toUpperCase(),
      size: row.size,
    }))
    .sort((a, b) => b.size - a.size);

  const maxSize = rows.length ? Math.max(...rows.map((r) => r.size)) : 0;
  const totalShare = rows.reduce((sum, r) => sum + r.size, 0);

  const arcs = [];        // cross-border attacks: an arc from origin to target
  const rings = [];       // same-country attacks (US → US): a pulsing ring
  const pairs = [];       // every row, for the sidebar list
  const countryTotals = new Map(); // code → { asOrigin, asTarget }

  const addTotal = (code, key, size) => {
    const entry = countryTotals.get(code) ?? { asOrigin: 0, asTarget: 0 };
    entry[key] += size;
    countryTotals.set(code, entry);
  };

  rows.forEach((row, index) => {
    const { from, to, size } = row;
    const fromCoords = COUNTRY_CENTROIDS[from];
    const toCoords = COUNTRY_CENTROIDS[to];
    const intensity = maxSize > 0 ? size / maxSize : 0;
    const sameCountry = from === to;
    const plotted = Boolean(fromCoords && toCoords);
    const key = `${from}-${to}`;

    addTotal(from, "asOrigin", size);
    addTotal(to, "asTarget", size);

    const fromName = countryName(from);
    const toName = countryName(to);
    const label = sameCountry
      ? `<b>${escapeHtml(fromName)}</b> (within the country)<br/>${formatShare(size)} of L7 attack traffic`
      : `<b>${escapeHtml(fromName)}</b> → <b>${escapeHtml(toName)}</b><br/>${formatShare(size)} of L7 attack traffic`;

    pairs.push({
      key,
      rank: index + 1,
      from,
      to,
      fromName,
      toName,
      size,
      intensity,
      sameCountry,
      plotted,
      target: toCoords ? { lat: toCoords[0], lng: toCoords[1] } : null,
    });

    if (!plotted) return; // unknown country code: listed in the sidebar, not drawn

    if (sameCountry) {
      rings.push({
        key,
        lat: toCoords[0],
        lng: toCoords[1],
        maxRadius: 2 + intensity * 4,                 // degrees
        speed: 1.5 + intensity * 2,                   // degrees per second
        period: 1600 - intensity * 800,               // ms between rings
        color: (t) => heatColor(intensity, 1 - t),    // fades out as the ring grows
      });
    } else {
      arcs.push({
        key,
        startLat: fromCoords[0],
        startLng: fromCoords[1],
        endLat: toCoords[0],
        endLng: toCoords[1],
        colors: [heatColor(intensity, 0.25), heatColor(intensity, 1)], // dim at origin, bright at target
        stroke: 0.25 + intensity * 1.25,
        dashInitialGap: (index * 0.37) % 1,            // spread the dashes out, deterministically
        dashAnimateTime: 4000 - intensity * 2500,      // bigger attacks move faster
        label,
      });
    }
  });

  // A dot on every country involved, so same-country attacks and endpoints are hoverable.
  const points = [];
  for (const [code, totals] of countryTotals) {
    const coords = COUNTRY_CENTROIDS[code];
    if (!coords) continue;
    const involvement = maxSize > 0 ? (totals.asOrigin + totals.asTarget) / maxSize : 0;
    points.push({
      code,
      lat: coords[0],
      lng: coords[1],
      radius: 0.25 + Math.min(1, involvement) * 0.35,
      color: totals.asTarget > 0 ? "rgba(255, 70, 90, 0.95)" : "rgba(255, 190, 80, 0.95)",
      label:
        `<b>${escapeHtml(countryName(code))}</b><br/>` +
        `Target of ${formatShare(totals.asTarget)}<br/>` +
        `Origin of ${formatShare(totals.asOrigin)}`,
    });
  }

  const maxTargetShare = Math.max(0, ...[...countryTotals.values()].map((t) => t.asTarget));
  const unplotted = pairs.filter((p) => !p.plotted);

  return { arcs, rings, points, pairs, countryTotals, maxSize, maxTargetShare, totalShare, unplotted };
}
