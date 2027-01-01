import type { SavedProgress } from "../data/saveStore";
import { hasStoryFlag, setStoryFlag } from "../data/saveStore";
import type { StealthPatrolSystem } from "../world/stealthPatrols";

export interface AlarmEscalationResult {
  alarmRaisedNow: boolean;
  routeClosed: "north";
  secondPatrolDeployed: boolean;
  lostUnreadDispatch: boolean;
  escapePos: { x: number; z: number; yaw: number } | null;
}

const ALARM_PATROL_WAYPOINTS: Array<[number, number]> = [
  [-92, -32],
  [-86, 6],
  [-116, 18],
  [-114, -18],
];

const SAFE_ESCAPE_POS = { x: -74, z: -46, yaw: -0.6 };

/**
 * Dynamic patrol alarm escalation (Step 5):
 * - Never shows a Game Over screen.
 * - Raising the alarm closes North Lane and deploys an extra patrol.
 * - If caught carrying an unread dispatch, the player gets away but loses it.
 */
export function handlePlayerSpotted(
  progress: SavedProgress,
  stealth: StealthPatrolSystem
): AlarmEscalationResult {
  const alreadyRaised = hasStoryFlag(progress, "md.alarm.raised");
  setStoryFlag(progress, "md.alarm.raised");
  setStoryFlag(progress, "md.route.north_closed");

  const secondPatrolDeployed = stealth.spawnAlarmPatrol(ALARM_PATROL_WAYPOINTS);

  let lostUnreadDispatch = false;
  let escapePos: { x: number; z: number; yaw: number } | null = null;

  // Player found Frye / sealed pouch, hasn't reached HQ with it yet -> gets away but drops it
  const hasUnreadDispatch =
    hasStoryFlag(progress, "md.frye.found") &&
    !hasStoryFlag(progress, "md.frye.at_hq") &&
    !hasStoryFlag(progress, "md.dispatch.read") &&
    !hasStoryFlag(progress, "md.dispatch.lost");

  if (hasUnreadDispatch) {
    setStoryFlag(progress, "md.dispatch.lost");
    lostUnreadDispatch = true;
    escapePos = SAFE_ESCAPE_POS;
  }

  return {
    alarmRaisedNow: !alreadyRaised,
    routeClosed: "north",
    secondPatrolDeployed,
    lostUnreadDispatch,
    escapePos,
  };
}

export interface AlarmHudIndicator {
  sync: (progress: SavedProgress) => void;
  destroy: () => void;
}

export function createAlarmHudIndicator(): AlarmHudIndicator {
  const el = document.createElement("div");
  el.id = "alarm-status-pill";
  el.className = "alarm-status-pill hidden";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);

  return {
    sync(progress) {
      const raised = hasStoryFlag(progress, "md.alarm.raised");
      const lost = hasStoryFlag(progress, "md.dispatch.lost");
      if (!raised) {
        el.classList.add("hidden");
        return;
      }
      el.classList.remove("hidden");
      el.textContent = lost
        ? "ALARM • NORTH LANE CLOSED • DISPATCH LOST"
        : "ALARM • NORTH LANE CLOSED • EXTRA PATROL";
    },
    destroy() {
      el.remove();
    },
  };
}
