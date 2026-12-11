import { useCallback, useEffect, useRef, useState } from "react";
import Globe from "react-globe.gl";
import { countryName, escapeHtml, formatShare, heatColor } from "../lib/attackData.js";

// Files in /public are served from the site root. BASE_URL keeps this working if the
// app is ever deployed under a sub-path (e.g. GitHub Pages: /DDOS-MAP/).
const asset = (path) => `${import.meta.env.BASE_URL}${path}`;

// The Natural Earth dataset has ISO_A2 = "-99" for a few countries; fix the ones that matter.
const ISO_FIXES = { FRA: "FR", NOR: "NO" };
const isoCode = (props) => (props.ISO_A2 !== "-99" ? props.ISO_A2 : ISO_FIXES[props.ADM0_A3] ?? null);

const INITIAL_VIEW = { lat: 25, lng: 15, altitude: 2.4 };
const polygonSideColor = () => "rgba(0, 0, 0, 0)";
const polygonStrokeColor = () => "rgba(255, 255, 255, 0.12)";

export default function AttackGlobe({
  width,
  height,
  arcs,
  rings,
  points,
  countryTotals,
  maxTargetShare,
  autoRotate,
  focus,
}) {
  const globeRef = useRef(null);
  const [countries, setCountries] = useState([]);
  const [hovered, setHovered] = useState(null);

  // Country outlines: loaded once, separately from the attack data (they never change).
  useEffect(() => {
    const controller = new AbortController();

    async function loadCountries() {
      try {
        const res = await fetch(asset("data/countries.geojson"), { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const geo = await res.json();
        setCountries(
          geo.features.map((feature) => ({
            ...feature,
            code: isoCode(feature.properties),
            name: feature.properties.NAME,
          }))
        );
      } catch (err) {
        // Borders are decoration: the arcs still work without them, so just log it.
        if (err.name !== "AbortError") console.warn("Country borders failed to load:", err.message);
      }
    }

    loadCountries();
    return () => controller.abort();
  }, []);

  // Starting camera position (the ref is ready once the component has mounted).
  useEffect(() => {
    globeRef.current?.pointOfView(INITIAL_VIEW, 0);
  }, []);

  // Spin slowly, but hold still while the user is hovering a country to read it.
  useEffect(() => {
    const controls = globeRef.current?.controls();
    if (!controls) return;
    controls.autoRotate = autoRotate && !hovered;
    controls.autoRotateSpeed = 0.35;
  }, [autoRotate, hovered]);

  // Fly to a country when one is picked in the sidebar.
  useEffect(() => {
    if (!focus) return;
    globeRef.current?.pointOfView({ lat: focus.lat, lng: focus.lng, altitude: 1.7 }, 1200);
  }, [focus]);

  const handlePolygonHover = useCallback((polygon) => setHovered(polygon ?? null), []);

  // Countries that are attack targets are tinted by how much traffic they receive.
  const polygonCapColor = useCallback(
    (d) => {
      const share = countryTotals.get(d.code)?.asTarget ?? 0;
      if (share > 0 && maxTargetShare > 0) {
        const intensity = share / maxTargetShare;
        return heatColor(intensity, (d === hovered ? 0.3 : 0.12) + 0.4 * intensity);
      }
      return d === hovered ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 0, 0, 0)";
    },
    [countryTotals, maxTargetShare, hovered]
  );

  const polygonAltitude = useCallback((d) => (d === hovered ? 0.014 : 0.006), [hovered]);

  const polygonLabel = useCallback(
    (d) => {
      const totals = countryTotals.get(d.code);
      const name = escapeHtml(d.code ? countryName(d.code) : d.name);
      if (!totals) return `<b>${name}</b><br/>Not in the top attack routes`;
      return (
        `<b>${name}</b><br/>` +
        `Target of ${formatShare(totals.asTarget)}<br/>` +
        `Origin of ${formatShare(totals.asOrigin)}`
      );
    },
    [countryTotals]
  );

  return (
    <Globe
      ref={globeRef}
      width={width}
      height={height}
      backgroundColor="#00000a"
      backgroundImageUrl={asset("textures/night-sky.png")}
      globeImageUrl={asset("textures/earth-night.jpg")}
      bumpImageUrl={asset("textures/earth-topology.png")}
      atmosphereColor="#4a7fd4"
      atmosphereAltitude={0.18}
      // Countries
      polygonsData={countries}
      polygonCapColor={polygonCapColor}
      polygonSideColor={polygonSideColor}
      polygonStrokeColor={polygonStrokeColor}
      polygonAltitude={polygonAltitude}
      polygonLabel={polygonLabel}
      polygonsTransitionDuration={200}
      onPolygonHover={handlePolygonHover}
      // Cross-border attacks
      arcsData={arcs}
      arcStartLat="startLat"
      arcStartLng="startLng"
      arcEndLat="endLat"
      arcEndLng="endLng"
      arcColor="colors"
      arcStroke="stroke"
      arcDashLength={0.4}
      arcDashGap={0.6}
      arcDashInitialGap="dashInitialGap"
      arcDashAnimateTime="dashAnimateTime"
      arcLabel="label"
      // Same-country attacks
      ringsData={rings}
      ringLat="lat"
      ringLng="lng"
      ringColor="color"
      ringMaxRadius="maxRadius"
      ringPropagationSpeed="speed"
      ringRepeatPeriod="period"
      // Every country involved
      pointsData={points}
      pointLat="lat"
      pointLng="lng"
      pointColor="color"
      pointRadius="radius"
      pointAltitude={0.012}
      pointLabel="label"
    />
  );
}
