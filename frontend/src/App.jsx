import { useMemo, useState } from "react";
import AttackGlobe from "./components/AttackGlobe.jsx";
import Sidebar from "./components/Sidebar.jsx";
import { useAttacks } from "./hooks/useAttacks.js";
import { useWindowSize } from "./hooks/useWindowSize.js";
import { buildGlobeData } from "./lib/attackData.js";
import "./App.css";

const NO_ATTACKS = [];

function App() {
  const { attacks, error, lastUpdated, loading, retry } = useAttacks();
  const { width, height } = useWindowSize();
  const [autoRotate, setAutoRotate] = useState(true);
  const [focus, setFocus] = useState(null);

  // Recompute only when new data arrives. Keeping the same arrays between renders matters:
  // the globe restarts its arc animations whenever it receives a new arcs array.
  const globe = useMemo(() => buildGlobeData(attacks ?? NO_ATTACKS), [attacks]);

  function handleSelectPair(pair) {
    if (!pair.target) return;
    setFocus({ ...pair.target }); // a new object each click, so clicking the same row again re-flies
    setAutoRotate(false);         // otherwise the globe would spin away from what you picked
  }

  return (
    <div className="app">
      <AttackGlobe
        width={width}
        height={height}
        arcs={globe.arcs}
        rings={globe.rings}
        points={globe.points}
        countryTotals={globe.countryTotals}
        maxTargetShare={globe.maxTargetShare}
        autoRotate={autoRotate}
        focus={focus}
      />
      <Sidebar
        pairs={globe.pairs}
        maxSize={globe.maxSize}
        totalShare={globe.totalShare}
        unplotted={globe.unplotted}
        loading={loading}
        error={error}
        lastUpdated={lastUpdated}
        onRetry={retry}
        onSelectPair={handleSelectPair}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((on) => !on)}
      />
    </div>
  );
}

export default App;
