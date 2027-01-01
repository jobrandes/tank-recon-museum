import type { FryeEscortMode } from "./fryeEscort";

export interface FryeBanterLine {
  id: string;
  triggerBelowZ: number;
  text: string;
}

/**
 * Short, human lines from T/5 Daniel Frye during the walk home.
 * Reuses the exact facts established in docs/phase3_dialogue_nodes.json.
 */
export const FRYE_BANTER_LINES: FryeBanterLine[] = [
  {
    id: "frye-line-spoon",
    triggerBelowZ: 76,
    text: "“A lady splinted this wrist with a wooden spoon. Told me I was heavy.”",
  },
  {
    id: "frye-line-tree",
    triggerBelowZ: 42,
    text: "“A tree came out of nowhere last night. Nobody ever believes that about trees.”",
  },
  {
    id: "frye-line-coffee",
    triggerBelowZ: 14,
    text: "“Kowalski had coffee on for me at 2140. Probably turned into axle grease by now.”",
  },
  {
    id: "frye-line-bridge",
    triggerBelowZ: -18,
    text: "“If I hadn't ditched that jeep, I'd have crossed the bridge first. Keep thinking about that.”",
  },
];

const BOOTS_WARN_RADIUS_M = 35;
const BOOTS_WARN_COOLDOWN_SEC = 18;

export interface EscortBeatsController {
  update: (
    dt: number,
    playerPos: { x: number; z: number },
    fryeMode: FryeEscortMode,
    nearestPatrolDist: number,
    onBanter: (line: string) => void
  ) => void;
  reset: () => void;
}

/**
 * Non-modal escort banter controller.
 * Patrol tension comes from real walking patrols on the route — zero pop-ups.
 * Frye warns "I hear boots." only when a patrol is actually within 35 m.
 */
export function createEscortBeatsController(): EscortBeatsController {
  const seenBanter = new Set<string>();
  let bootsCooldown = 0;

  return {
    update(dt, playerPos, fryeMode, nearestPatrolDist, onBanter) {
      if (bootsCooldown > 0) bootsCooldown -= dt;
      if (fryeMode !== "following" && fryeMode !== "in_jeep") return;

      if (nearestPatrolDist <= BOOTS_WARN_RADIUS_M && bootsCooldown <= 0) {
        bootsCooldown = BOOTS_WARN_COOLDOWN_SEC;
        onBanter("“I hear boots. Keep low or wait for the gap.”");
        return;
      }

      for (const line of FRYE_BANTER_LINES) {
        if (!seenBanter.has(line.id) && playerPos.z < line.triggerBelowZ) {
          seenBanter.add(line.id);
          onBanter(line.text);
          break;
        }
      }
    },
    reset() {
      seenBanter.clear();
      bootsCooldown = 0;
    },
  };
}
