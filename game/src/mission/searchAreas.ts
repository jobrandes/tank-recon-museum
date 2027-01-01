import {
  canFindFrye,
  getActiveDecoyZones,
  getUnfoundLeads,
  getDiscoveryWorldPos,
} from "../data/objectiveHierarchy";
import { UNMARKED_DISCOVERIES } from "../data/phase3Dialogue";
import type { SavedProgress } from "../data/saveStore";

export interface ClueSearchArea {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
}

/** Deterministic slight offsets so clues sit inside the search ring, not dead center. */
const AREA_OFFSETS: Record<string, { dx: number; dz: number; radius: number }> = {
  "disc-depot-swallow": { dx: -7, dz: 6, radius: 34 },
  "disc-bridge-jeep": { dx: 8, dz: -6, radius: 36 },
  "disc-north-wire": { dx: -6, dz: -8, radius: 34 },
};

/** Broad zone around the south clearing, offset so T/5 Frye is inside it but not dead center. */
export const FRYE_SEARCH_AREA: ClueSearchArea = {
  id: "frye-clearing",
  label: "South Clearing",
  x: -16,
  z: 88,
  radius: 32,
};

/**
 * Returns broad map search zones for unfound Missing Dispatch clues.
 * Shown when the "Guided objectives" setting is off (the default).
 */
export function getClueSearchAreas(
  progress: SavedProgress,
  resolvePropPos?: (id: string) => { x: number; z: number } | null
): ClueSearchArea[] {
  // Wrong clue readings place the search circle in the wrong place until checked or corrected
  const decoys = getActiveDecoyZones(progress);
  if (decoys.length > 0) {
    return decoys.map((d) => ({
      id: d.id,
      label: d.label,
      x: d.x,
      z: d.z,
      radius: d.radius,
    }));
  }
  // The clues agree: point at the clearing only, so the map has one clear answer
  if (canFindFrye(progress)) return [FRYE_SEARCH_AREA];
  const unfound = getUnfoundLeads(progress);
  const out: ClueSearchArea[] = [];
  for (const lead of unfound) {
    const disc = UNMARKED_DISCOVERIES.find((d) => d.id === lead.discoveryId);
    if (!disc) continue;
    const pos = getDiscoveryWorldPos(disc.id, disc, resolvePropPos);
    const offset = AREA_OFFSETS[disc.id] ?? { dx: 0, dz: 0, radius: 34 };
    out.push({
      id: disc.id,
      label: lead.beatLabel,
      x: pos.x + offset.dx,
      z: pos.z + offset.dz,
      radius: offset.radius,
    });
  }
  return out;
}

/** Waypoints representing Missing Dispatch clue leads (hidden from beam/compass unless guided). */
export function isClueWaypoint(wp: { label: string } | null): boolean {
  if (!wp) return false;
  return wp.label === "TRAIL" || wp.label === "CHALK MARK" || wp.label === "STALLED JEEP" || wp.label === "CUT WIRE";
}
