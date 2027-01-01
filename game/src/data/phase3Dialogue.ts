import rawDialogue from "../../../docs/phase3_dialogue_nodes.json";
import { countTrustFlags, hasStoryFlag, type SavedProgress } from "./saveStore";

export interface DialogueCondition {
  all?: string[];
  none?: string[];
  minTrust?: number;
  maxTrust?: number;
}

export interface DialogueChoice {
  text: string;
  to: string | null;
  set?: string[];
  clear?: string[];
  when?: DialogueCondition;
}

export interface DialogueNode {
  speaker: string;
  text: string;
  set?: string[];
  choices?: DialogueChoice[];
}

interface EntryRule {
  node: string;
  all: string[];
}

interface DialoguePacket {
  entryOrder: Record<string, EntryRule[]>;
  nodes: Record<string, DialogueNode>;
}

const PACKET = rawDialogue as unknown as DialoguePacket;

export const PHASE3_ENDING_FLAGS = [
  "md.ending.whole",
  "md.ending.name",
  "md.ending.hold",
  "md.ending.yesterday",
] as const;

export const PHASE3_LEAD_FLAGS = [
  "md.lead.mark",
  "md.lead.jeep",
  "md.lead.wire",
] as const;

/** Missing Dispatch leads. Order is catalog-only; any lead may be found first or skipped. */
export const PHASE3_LEADS = [
  {
    flag: "md.lead.mark",
    discoveryId: "disc-depot-swallow",
    beatLabel: "Chalk Mark",
    compassLabel: "CHALK MARK",
  },
  {
    flag: "md.lead.jeep",
    discoveryId: "disc-bridge-jeep",
    beatLabel: "Stalled Jeep",
    compassLabel: "STALLED JEEP",
  },
  {
    flag: "md.lead.wire",
    discoveryId: "disc-north-wire",
    beatLabel: "Cut Wire",
    compassLabel: "CUT WIRE",
  },
] as const;

export const PHASE3_ENDING_LABELS: Record<string, string> = {
  "md.ending.whole": "Ending: Whole Truth",
  "md.ending.name": "Ending: Keep the Name",
  "md.ending.hold": "Ending: Hold the Report",
  "md.ending.yesterday": "Ending: Filed as Yesterday",
};

export interface MissingDispatchStatus {
  chapterLabel: string;
  entriesUnlocked: number;
  entriesTotal: number;
  leadsFound: number;
  leadsTotal: number;
  endingFlag: string | null;
  endingLabel: string;
}

export function getDiscoverySeenFlag(discoveryId: string): string {
  return `md.seen.${discoveryId}`;
}

export function getMissingDispatchStatus(progress: SavedProgress): MissingDispatchStatus {
  const discoveredCount = UNMARKED_DISCOVERIES.filter((d) =>
    hasStoryFlag(progress, getDiscoverySeenFlag(d.id))
  ).length;
  const leadsFound = PHASE3_LEAD_FLAGS.filter((f) => hasStoryFlag(progress, f)).length;
  const endingFlag = PHASE3_ENDING_FLAGS.find((f) => hasStoryFlag(progress, f)) ?? null;

  let chapterLabel = "Scout the sector";
  if (endingFlag) {
    chapterLabel = "Case Closed";
  } else if (hasStoryFlag(progress, "md.complete") || hasStoryFlag(progress, "md.frye.at_hq")) {
    chapterLabel = "Report to Lt. Miller";
  } else if (hasStoryFlag(progress, "md.frye.found") || hasStoryFlag(progress, "md.dispatch.read")) {
    chapterLabel = "Get Frye to HQ";
  } else if (hasStoryFlag(progress, "md.started") || progress.storyStep >= 3) {
    chapterLabel = "Follow the trail";
  }

  return {
    chapterLabel,
    entriesUnlocked: Math.min(12, discoveredCount + leadsFound),
    entriesTotal: 12,
    leadsFound,
    leadsTotal: PHASE3_LEAD_FLAGS.length,
    endingFlag,
    endingLabel: endingFlag ? (PHASE3_ENDING_LABELS[endingFlag] ?? endingFlag) : "Unresolved",
  };
}

export function getDialogueNode(nodeId: string): DialogueNode | null {
  return PACKET.nodes[nodeId] ?? null;
}

export function conditionMatches(progress: SavedProgress, cond?: DialogueCondition): boolean {
  if (!cond) return true;
  if (cond.all && cond.all.some((f) => !hasStoryFlag(progress, f))) return false;
  if (cond.none && cond.none.some((f) => hasStoryFlag(progress, f))) return false;
  if (cond.minTrust !== undefined || cond.maxTrust !== undefined) {
    const trust = countTrustFlags(progress);
    if (cond.minTrust !== undefined && trust < cond.minTrust) return false;
    if (cond.maxTrust !== undefined && trust > cond.maxTrust) return false;
  }
  return true;
}

export function resolveEntryNode(npcId: string, progress: SavedProgress): string | null {
  const rules = PACKET.entryOrder[npcId];
  if (!rules) return null;
  for (const rule of rules) {
    if (rule.all.every((f) => hasStoryFlag(progress, f))) {
      return rule.node;
    }
  }
  return null;
}

export function getAvailableChoices(node: DialogueNode, progress: SavedProgress): DialogueChoice[] {
  const choices = node.choices ?? [];
  return choices.filter((c) => conditionMatches(progress, c.when));
}

export interface UnmarkedDiscovery {
  id: string;
  zone: string;
  label: string;
  shortLabel?: string;
  x: number;
  z: number;
  radius: number;
  text: string;
  flag?: string;
  startsStoryIfPrologueDone?: boolean;
  unlockJournalId?: string;
}

export const AUVRAY_DOOR_POS = { x: -163, z: -4, radius: 4.5 };
export const FRYE_CLEARING_POS = { x: -24, z: 96, radius: 5.0 };

/**
 * Unmarked Phase 3 discoveries (exact verified dry/open coordinates from
 * docs/phase3_missing_dispatch.md — no map pin, compass marker, or counter).
 */
export const UNMARKED_DISCOVERIES: UnmarkedDiscovery[] = [
  {
    id: "disc-hq-flashlight",
    zone: "Farmhouse HQ",
    label: "Inspect Flashlight in Grass",
    x: -21,
    z: -49,
    radius: 3.4,
    text: "An olive-drab angle-head flashlight lies switched on in the grass by the gate. The battery is stone dead — T/5 Frye left in the dark without it.",
    unlockJournalId: "jrn-motor-messengers",
  },
  {
    id: "disc-op4-tallies",
    zone: "OP-4",
    label: "Inspect Sandbag Tally Marks",
    x: 27,
    z: -106,
    radius: 3.4,
    text: "Pencil tally marks on the lower sandbag: eleven nights, with the last one crossed out. Somebody here counts every night nothing goes wrong.",
    unlockJournalId: "jrn-op-4",
  },
  {
    id: "disc-depot-swallow",
    zone: "Supply Depot",
    label: "Inspect Chalk Mark on Crate",
    shortLabel: "Chalk Mark",
    x: 62,
    z: -37,
    radius: 3.8,
    text: "One fuel can is missing from the crate. Drawn cleanly in white chalk on the corner plank is a small swallow — like a receipt.",
    flag: "md.lead.mark",
    startsStoryIfPrologueDone: true,
    unlockJournalId: "jrn-women-couriers",
  },
  {
    id: "disc-bridge-jeep",
    zone: "Bridge & Creek",
    label: "Inspect Overturned Jeep Site",
    shortLabel: "Stalled Jeep",
    x: 87,
    z: 33,
    radius: 4.2,
    text: "Skid marks drop off the low bank toward the creek. Empty seat, wool blanket gone — somebody pulled the driver out.",
    flag: "md.lead.jeep",
    startsStoryIfPrologueDone: true,
    unlockJournalId: "jrn-east-timber-bridge",
  },
  {
    id: "disc-mud-bicycles",
    zone: "Mud Pit",
    label: "Inspect Bicycle Track",
    x: -66,
    z: 61,
    radius: 3.8,
    text: "A narrow bicycle track crosses the heavy tank ruts, heading south toward the clearing — noticeably deeper on the way out.",
    unlockJournalId: "jrn-women-couriers",
  },
  {
    id: "disc-ridge-apples",
    zone: "Ridge Overlook",
    label: "Inspect Flattened Grass",
    x: -96,
    z: -82,
    radius: 3.6,
    text: "Flattened grass facing Farmhouse HQ, and a neat row of apple cores. Someone local has been watching the road for days.",
    unlockJournalId: "jrn-recon-by-stealth",
  },
  {
    id: "disc-clearing-shoes",
    zone: "Maintenance Clearing",
    label: "Inspect Child's Shoes",
    x: -16,
    z: 101,
    radius: 3.8,
    text: "A pair of polished child's shoes hangs tied to the rail of the farm cart. Whoever left them planned on coming back.",
    unlockJournalId: "jrn-civilian-cost",
  },
  {
    id: "disc-village-chalk",
    zone: "Village Crossroads",
    label: "Read Chalked Names",
    x: -150,
    z: 44,
    radius: 3.8,
    text: "Names and arrows chalked across the stone wall — who went where, and which cousin still has a stove. How a scattered village finds itself again.",
    unlockJournalId: "jrn-civilian-cost",
  },
  {
    id: "disc-north-wire",
    zone: "North Lane",
    label: "Inspect Cut Phone Wire",
    shortLabel: "Cut Wire",
    x: -110,
    z: -20,
    radius: 3.8,
    text: "Field telephone wire trimmed clean with nippers, both ends tucked neatly beneath a flat stone. Shellfire doesn't cut wire like this.",
    flag: "md.lead.wire",
    startsStoryIfPrologueDone: true,
    unlockJournalId: "jrn-ee8-telephone",
  },
];
