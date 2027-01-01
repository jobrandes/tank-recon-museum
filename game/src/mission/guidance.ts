import {
  canFindFrye,
  getActiveDecoyZones,
  getValidLeadsCount,
} from "../data/objectiveHierarchy";
import { hasStoryFlag, type SavedProgress } from "../data/saveStore";
import type { FryeEscortMode } from "./fryeEscort";
import { FRYE_SEARCH_AREA } from "./searchAreas";

/**
 * One plain next step at a time. The HUD, on-screen marker, compass, minimap and
 * full map all read this, so they can never disagree with each other.
 */
export interface GuidanceStep {
  title: string;
  how: string;
  marker: string;
  target: { x: number; z: number } | null;
  /** Set when the player should search a zone rather than walk to a point. */
  areaRadius?: number;
  complete?: boolean;
}

export interface GuidanceContext {
  briefed: boolean;
  miller: { x: number; z: number };
  op4: { x: number; z: number };
  bridge: { x: number; z: number };
  frye: { x: number; z: number };
  fryeMode: FryeEscortMode;
  cluePos: (flag: string) => { x: number; z: number } | null;
}

export const OP4_BRIDGE_FLAG = "md.op4.bridge";

const CLUE_STEPS: ReadonlyArray<{ flag: string; title: string; how: string; marker: string }> = [
  {
    flag: "md.lead.mark",
    title: "Go to the supply depot",
    how: "Look for a chalk drawing on a crate",
    marker: "Supply depot",
  },
  {
    flag: "md.lead.jeep",
    title: "Go to the overturned Jeep",
    how: "Work out which way the driver went",
    marker: "Overturned Jeep",
  },
  {
    flag: "md.lead.wire",
    title: "Go to the cut phone wire",
    how: "Look at how it was cut. Patrols are close here",
    marker: "Cut wire",
  },
];

export function getGuidanceStep(progress: SavedProgress, ctx: GuidanceContext): GuidanceStep {
  const has = (flag: string) => hasStoryFlag(progress, flag);

  if (has("md.report.signed") || has("md.complete")) {
    if (has("md.report.signed") && !has("md.dawn.seen")) {
      return {
        title: "Go to East Timber Bridge",
        how: "See what your report caused",
        marker: "Bridge",
        target: ctx.bridge,
      };
    }
    return {
      title: "Mission complete",
      how: "Talk to Lt. Miller to change your report, or keep exploring",
      marker: "",
      target: null,
      complete: true,
    };
  }

  if (has("md.frye.at_hq")) {
    return {
      title: "Report to Lt. Miller",
      how: "Tell him what you know about the bridge",
      marker: "Lt. Miller",
      target: ctx.miller,
    };
  }

  if (has("md.frye.found")) {
    if (ctx.fryeMode === "hidden") {
      return {
        title: "Go back for Frye",
        how: "Collect him on foot, or bring the Jeep to him",
        marker: "Frye",
        target: ctx.frye,
      };
    }
    return {
      title: "Get Frye to Farmhouse HQ",
      how: ctx.fryeMode === "in_jeep" ? "Drive. Patrols can hear the engine" : "Patrols ahead. The creek side is longer but quieter",
      marker: "Farmhouse HQ",
      target: ctx.miller,
    };
  }

  if (!ctx.briefed) {
    return {
      title: "Talk to Lt. Miller",
      how: "He is standing outside the farmhouse",
      marker: "Lt. Miller",
      target: ctx.miller,
    };
  }

  const decoy = getActiveDecoyZones(progress)[0];
  if (decoy && !has("md.frye.known")) {
    return {
      title: `Search ${decoy.label}`,
      how: "Your clue points here. Look for any sign of Frye",
      marker: decoy.label,
      target: { x: decoy.x, z: decoy.z },
      areaRadius: decoy.radius,
    };
  }

  if (canFindFrye(progress)) {
    return {
      title: "Search the south clearing for Frye",
      how: "The clues agree. He is hiding somewhere in this area",
      marker: "South clearing",
      target: { x: FRYE_SEARCH_AREA.x, z: FRYE_SEARCH_AREA.z },
      areaRadius: FRYE_SEARCH_AREA.radius,
    };
  }

  const clues = getValidLeadsCount(progress);
  if (clues === 0 && !has(OP4_BRIDGE_FLAG)) {
    return {
      title: "Go to the lookout post, OP-4",
      how: "Look through the window and mark the bridge",
      marker: "OP-4",
      target: ctx.op4,
    };
  }

  for (const clue of CLUE_STEPS) {
    if (has(clue.flag)) continue;
    const pos = ctx.cluePos(clue.flag);
    if (!pos) continue;
    return {
      title: clue.title,
      how: `${clue.how} (clue ${clues + 1} of 2)`,
      marker: clue.marker,
      target: pos,
    };
  }

  return {
    title: "Talk to Lt. Miller",
    how: "Ask him what to do next",
    marker: "Lt. Miller",
    target: ctx.miller,
  };
}
