/**
 * ==========================================================
 * REGION LIST — which regions are known, and how to reach them
 *
 * Plain React, inline styles, every button at least 40 px high.
 * The list never keeps its own copy of the discovery: it reads
 * the regions from the store and asks the scene to fly there.
 * ==========================================================
 */

import React, { useCallback, useSyncExternalStore } from "react";
import { discovery, type Discovery } from "../../../../core/cosmos/space/Discovery";
import {
  parseSectorId,
  sectorAt,
  sectorsAround,
  type Sector,
} from "../../../../core/cosmos/space/Sectors";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";
import { visitSector } from "./Expanse";
import { sceneOpen } from "./flyThere";

const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };
const SHOWN = 12;

// The same look as the buttons of the motion panel.
const BUTTON: React.CSSProperties = {
  minHeight: 40,
  minWidth: 40,
  padding: "0 12px",
  fontSize: 14,
  cursor: "pointer",
  background: "rgba(255,255,255,0.08)",
  color: "inherit",
  border: "1px solid rgba(255,255,255,0.25)",
  borderRadius: 8,
};
const ROW: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  marginBottom: 8,
};
const KIND: React.CSSProperties = {
  fontSize: 11,
  opacity: 0.7,
  marginLeft: 6,
};

export interface RegionListProps {
  regions?: Discovery;
  go?: (sector: Sector) => void;
  /** Called after a flight when the scene is not mounted to hear it. */
  onGone?: () => void;
}

/** The centre of the newest region known, or the origin when none is. */
export function centreOf(regions: Discovery): Vec3 {
  const newest = regions.list()[0];
  if (!newest) return ORIGIN;
  const key = parseSectorId(newest.id);
  return key ? sectorAt(key).center : ORIGIN;
}

/** The nearest region not found yet and not empty space, or null. */
export function nextRegion(regions: Discovery): Sector | null {
  const centre = centreOf(regions);
  for (let reach = 1; reach <= 3; reach += 1) {
    for (const sector of sectorsAround(centre, reach)) {
      if (sector.kind === "void") continue;
      if (regions.has(sector.id)) continue;
      return sector;
    }
  }
  return null;
}

export default function RegionList({
  regions = discovery(),
  go = visitSector,
  onGone,
}: RegionListProps) {
  const subscribe = useCallback(
    (listener: () => void) => regions.subscribe(listener),
    [regions],
  );
  const snapshot = useCallback(() => regions.list().length, [regions]);
  useSyncExternalStore(subscribe, snapshot, snapshot);

  const all = regions.list();
  const shown = all.slice(0, SHOWN);

  const flyTo = (id: string) => {
    const key = parseSectorId(id);
    if (!key) return;
    go(sectorAt(key));
    if (!sceneOpen()) onGone?.();
  };

  const findNew = () => {
    const sector = nextRegion(regions);
    if (!sector) return;
    go(sector);
    if (!sceneOpen()) onGone?.();
  };

  return (
    <section aria-label="Regions" style={{ marginTop: 12 }}>
      <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>Regions</h3>
      <p style={{ margin: "0 0 8px" }}>
        {all.length === 1 ? "1 region found" : `${all.length} regions found`}
      </p>

      <div style={ROW}>
        {shown.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => flyTo(entry.id)}
            style={{ ...BUTTON, textAlign: "left" }}
          >
            {`Fly to ${entry.name}`}
            <small style={KIND}>{entry.kind}</small>
          </button>
        ))}
      </div>

      <div style={ROW}>
        <button type="button" onClick={findNew} style={BUTTON}>
          Find a new region
        </button>
      </div>
    </section>
  );
}
