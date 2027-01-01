import { hasStoryFlag, type SavedProgress } from "./saveStore";
import {
  PHASE3_ENDING_FLAGS,
  PHASE3_LEADS,
  PHASE3_LEAD_FLAGS,
  UNMARKED_DISCOVERIES,
} from "./phase3Dialogue";

/** Persistent primary objective shown on the HUD for the whole run. */
export const PRIMARY_OBJECTIVE =
  "Find T/5 Daniel Frye and recover the missing dispatch.";

export type MissionStage = 1 | 2 | 3 | 4 | 5;

export interface ObjectiveHudState {
  tag: string;
  primary: string;
  support: string;
  complete: boolean;
  stage: MissionStage;
}

export interface ReconHudContext {
  taggedCount: number;
  targetCount: number;
  nextTargetLabel: string | null;
  bridgeTagged: boolean;
}

export function getLeadsFoundCount(progress: SavedProgress): number {
  return PHASE3_LEAD_FLAGS.filter((flag) => hasStoryFlag(progress, flag)).length;
}

export function getUnfoundLeads(progress: SavedProgress) {
  return PHASE3_LEADS.filter((lead) => !hasStoryFlag(progress, lead.flag));
}

export function getFoundLeads(progress: SavedProgress) {
  return PHASE3_LEADS.filter((lead) => hasStoryFlag(progress, lead.flag));
}

export function getDiscoveryWorldPos(
  discoveryId: string,
  fallback: { x: number; z: number },
  resolvePropPos?: (id: string) => { x: number; z: number } | null
): { x: number; z: number } {
  const propPos = resolvePropPos?.(discoveryId) ?? null;
  return propPos ? { x: propPos.x, z: propPos.z } : { x: fallback.x, z: fallback.z };
}

export function getLeadWorldPositions(
  progress: SavedProgress,
  found: boolean,
  resolvePropPos?: (id: string) => { x: number; z: number } | null
): Array<{ x: number; z: number; label: string; flag: string }> {
  const leads = found ? getFoundLeads(progress) : getUnfoundLeads(progress);
  const out: Array<{ x: number; z: number; label: string; flag: string }> = [];
  for (const lead of leads) {
    const disc = UNMARKED_DISCOVERIES.find((d) => d.id === lead.discoveryId);
    if (!disc) continue;
    const pos = getDiscoveryWorldPos(disc.id, disc, resolvePropPos);
    out.push({ ...pos, label: lead.compassLabel, flag: lead.flag });
  }
  return out;
}

/** Nearest remaining lead — optional trail hint, never a required order. */
export function getNearestUnfoundLead(
  progress: SavedProgress,
  from: { x: number; z: number },
  resolvePropPos?: (id: string) => { x: number; z: number } | null
): { x: number; z: number; label: string; flag: string } | null {
  const remaining = getLeadWorldPositions(progress, false, resolvePropPos);
  if (remaining.length === 0) return null;
  let best = remaining[0];
  let bestDist = Math.hypot(best.x - from.x, best.z - from.z);
  for (let i = 1; i < remaining.length; i++) {
    const candidate = remaining[i];
    const dist = Math.hypot(candidate.x - from.x, candidate.z - from.z);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

export interface DecoyAreaMeta {
  id: string;
  leadFlag: string;
  rightFlag: string;
  wrongFlag: string;
  decoyCheckedFlag: string;
  label: string;
  x: number;
  z: number;
  radius: number;
}

/** Single source of truth for wrong-reading search zones (shared by HUD, compass, and map). */
export const DECOY_AREA_META: readonly DecoyAreaMeta[] = [
  {
    id: "decoy-mark-village",
    leadFlag: "md.lead.mark",
    rightFlag: "md.reading.mark.right",
    wrongFlag: "md.reading.mark.wrong",
    decoyCheckedFlag: "md.decoy.checked.mark",
    label: "Village Crossroads",
    x: -138,
    z: 24,
    radius: 30,
  },
  {
    id: "decoy-jeep-village-edge",
    leadFlag: "md.lead.jeep",
    rightFlag: "md.reading.jeep.right",
    wrongFlag: "md.reading.jeep.wrong",
    decoyCheckedFlag: "md.decoy.checked.jeep",
    label: "West Village Edge",
    x: -116,
    z: 48,
    radius: 30,
  },
  {
    id: "decoy-wire-east-bank",
    leadFlag: "md.lead.wire",
    rightFlag: "md.reading.wire.right",
    wrongFlag: "md.reading.wire.wrong",
    decoyCheckedFlag: "md.decoy.checked.wire",
    label: "East Creek Bank",
    x: 118,
    z: -14,
    radius: 30,
  },
];

export function getActiveDecoyZones(progress: SavedProgress): DecoyAreaMeta[] {
  return DECOY_AREA_META.filter(
    (meta) =>
      hasStoryFlag(progress, meta.wrongFlag) &&
      !hasStoryFlag(progress, meta.rightFlag) &&
      !hasStoryFlag(progress, meta.decoyCheckedFlag)
  );
}

/** Count of clues that are NOT currently misread with a wrong reading. */
export function getValidLeadsCount(progress: SavedProgress): number {
  const wrongLeadFlags = new Set(
    getActiveDecoyZones(progress).map((meta) => meta.leadFlag)
  );
  return PHASE3_LEAD_FLAGS.filter(
    (flag) => hasStoryFlag(progress, flag) && !wrongLeadFlags.has(flag)
  ).length;
}

/**
 * True once the player has enough to look for T/5 Frye in the south clearing:
 * Auvray says where he is, or two correctly-read clues agree, or one correctly-read clue backs up Cpl. Kowalski.
 */
export function canFindFrye(progress: SavedProgress): boolean {
  if (hasStoryFlag(progress, "md.frye.found") || hasStoryFlag(progress, "md.frye.known")) {
    return true;
  }
  const validLeads = getValidLeadsCount(progress);
  return validLeads >= 2 || (validLeads >= 1 && hasStoryFlag(progress, "md.kow.talked"));
}

export function isReadyToReport(progress: SavedProgress): boolean {
  return (
    hasStoryFlag(progress, "md.dispatch.read") || hasStoryFlag(progress, "md.frye.found")
  );
}

export function getActiveMissionStage(
  progress: SavedProgress,
  storyStep: number,
  taggedCount: number,
  targetCount: number
): MissionStage {
  const endingFlag = PHASE3_ENDING_FLAGS.find((flag) => hasStoryFlag(progress, flag));
  if (endingFlag) return 5;
  if (storyStep === 0 && !hasStoryFlag(progress, "md.started")) return 1;
  if (isReadyToReport(progress)) return 4;
  if (
    hasStoryFlag(progress, "md.started") ||
    storyStep >= 3 ||
    taggedCount >= targetCount
  ) {
    return 3;
  }
  return 2;
}

function reconSupport(ctx: ReconHudContext): string {
  if (!ctx.bridgeTagged) {
    return `Scout the sector — OP-4: tag the bridge and patrols (${ctx.taggedCount}/${ctx.targetCount})`;
  }
  if (ctx.nextTargetLabel) {
    return `Scout the sector — Tag ${ctx.nextTargetLabel} (${ctx.taggedCount}/${ctx.targetCount})`;
  }
  return `Scout the sector — Recon East Timber Bridge (${ctx.taggedCount}/${ctx.targetCount})`;
}

export function getObjectiveHudState(
  progress: SavedProgress,
  storyStep: number,
  recon: ReconHudContext
): ObjectiveHudState {
  const stage = getActiveMissionStage(
    progress,
    storyStep,
    recon.taggedCount,
    recon.targetCount
  );

  if (stage === 5) {
    if (hasStoryFlag(progress, "md.report.signed") && !hasStoryFlag(progress, "md.dawn.seen")) {
      return {
        tag: "DAWN",
        primary: PRIMARY_OBJECTIVE,
        support: "See what happened at East Timber Bridge",
        complete: false,
        stage,
      };
    }
    return {
      tag: "COMPLETE",
      primary: PRIMARY_OBJECTIVE,
      support: "After-action report filed — Normandy open to explore",
      complete: true,
      stage,
    };
  }

  let support = "Scout the sector";
  if (stage === 1) {
    support = "Scout the sector — Report to Lt. Miller at Farmhouse HQ";
  } else if (stage === 2) {
    support = reconSupport(recon);
  } else if (stage === 4) {
    support = hasStoryFlag(progress, "md.frye.at_hq")
      ? "Report to Lt. Miller"
      : "Get Frye to HQ";
  } else if (storyStep < 3 && !hasStoryFlag(progress, "md.started")) {
    support =
      recon.taggedCount >= recon.targetCount
        ? "Scout the sector — Check in at Motor Pool No. 2"
        : reconSupport(recon);
  } else {
    support = "Follow the trail";
  }

  // Once a trail has started it outranks the scouting tasks, so the player always knows what to do next
  if (stage === 2 || stage === 3) {
    const decoys = getActiveDecoyZones(progress);
    if (decoys.length > 0 && !hasStoryFlag(progress, "md.frye.known")) {
      support = `Search ${decoys[0].label}`;
    } else if (canFindFrye(progress)) {
      support = "Search the clearing south of Farmhouse HQ";
    } else if (getValidLeadsCount(progress) === 1) {
      support = "One clue found — find another, or ask Cpl. Kowalski at Motor Pool No. 2";
    }
  }

  return {
    tag: "PRIMARY",
    primary: PRIMARY_OBJECTIVE,
    support,
    complete: false,
    stage,
  };
}

export function getJournalBriefCopy(
  progress: SavedProgress,
  storyStep: number,
  recon: ReconHudContext
): { kicker: string; title: string; body: string } {
  const hud = getObjectiveHudState(progress, storyStep, recon);
  if (hud.stage === 1) {
    return {
      kicker: "ACTIVE BRIEF • LT. ARTHUR MILLER",
      title: PRIMARY_OBJECTIVE,
      body: "“Command wants a clean picture of the village crossroads and the two approaches before dusk. Report to Farmhouse HQ for orders.”",
    };
  }
  if (hud.stage === 2 || (hud.stage === 3 && storyStep < 3 && !hasStoryFlag(progress, "md.started"))) {
    return {
      kicker: `ACTIVE BRIEF • SCOUT THE SECTOR (${recon.taggedCount}/${recon.targetCount} TAGGED)`,
      title: PRIMARY_OBJECTIVE,
      body: "“North Lane roadblock, the hedge line south of the village, and the radio relay near the supply dump. Tag them from cover if you can.”",
    };
  }
  if (hud.stage === 4) {
    return {
      kicker: "ACTIVE BRIEF • FINAL DECISION",
      title: PRIMARY_OBJECTIVE,
      body: "“Bring what you found back to Lt. Arthur Miller. Tell him what you know, not what you'd like to be true.”",
    };
  }
  if (hud.stage === 5) {
    return {
      kicker: "OPERATION CLOSED",
      title: PRIMARY_OBJECTIVE,
      body: "“Road's moving, more or less. There's still plenty out there nobody's written down, if you feel like walking.”",
    };
  }
  return {
    kicker: "ACTIVE BRIEF • FOLLOW THE TRAIL",
    title: PRIMARY_OBJECTIVE,
    body: "“T/5 Daniel Frye signed out at 2140 last night with a sealed pouch for the motor pool. Column moves at dusk on yesterday's map unless we find it. Follow whatever trail you find — the leads can wait, or be skipped.”",
  };
}
