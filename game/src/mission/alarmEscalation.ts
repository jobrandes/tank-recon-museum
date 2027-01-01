import * as THREE from "three";
import type { SavedProgress } from "../data/saveStore";
import { hasStoryFlag, setStoryFlag } from "../data/saveStore";
import { getTerrainHeight, type CircleCollider } from "../world/openWorld";
import type { StealthPatrolSystem } from "../world/stealthPatrols";

export interface AlarmEscalationResult {
  alarmRaisedNow: boolean;
  routeClosed: "north";
  secondPatrolDeployed: boolean;
  lostUnreadDispatch: boolean;
  /** First sighting while carrying the dispatch: a warning, not a loss. */
  warned: boolean;
  escapePos: { x: number; z: number; yaw: number } | null;
}

export const ALARM_PATROL_WAYPOINTS: Array<[number, number]> = [
  [-104, -18],
  [-120, -10],
  [-124, -2],
  [-108, -12],
];

const NORTH_LANE_BARRIER_SPOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -105.9, z: -18.3, rotY: 0.42 },
  { x: -108.7, z: -16.4, rotY: 0.42 },
  { x: -111.5, z: -14.5, rotY: 0.42 },
  { x: -114.2, z: -12.6, rotY: 0.36 },
  { x: -117.0, z: -10.8, rotY: 0.48 },
  { x: -119.8, z: -9.0, rotY: 0.46 },
  { x: -122.6, z: -7.2, rotY: 0.44 },
];

const SAFE_ESCAPE_POS = { x: -74, z: -46, yaw: -0.6 };

function makeBarrierSawhorse(): THREE.Group {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x624d36, roughness: 0.92 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc29e57, roughness: 0.84 });
  const darkStripeMat = new THREE.MeshStandardMaterial({ color: 0x2c2823, roughness: 0.88 });
  const g = new THREE.Group();
  for (const sx of [-1.2, 1.2]) {
    for (const sz of [-0.34, 0.34]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.18, 0.11), woodMat);
      leg.position.set(sx, 0.54, sz);
      leg.rotation.x = sz > 0 ? -0.26 : 0.26;
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);
    }
  }
  const lower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.08), woodMat);
  lower.position.set(0, 0.52, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.26, 0.09), stripeMat);
  top.position.set(0, 0.96, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  for (const bx of [-1.15, -0.38, 0.38, 1.15]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.27, 0.1), darkStripeMat);
    band.position.set(bx, 0.96, 0);
    g.add(band);
  }
  return g;
}

export interface NorthLaneClosureController {
  sync: (progress: SavedProgress, stealth: StealthPatrolSystem) => void;
  clear: () => void;
}

export function createNorthLaneClosure(
  worldRoot: THREE.Object3D,
  colliders: CircleCollider[]
): NorthLaneClosureController {
  const group = new THREE.Group();
  group.name = "NorthLaneClosedBarriers";
  group.visible = false;
  worldRoot.add(group);

  let deployed = false;
  const addedColliders: CircleCollider[] = [];

  const deploy = () => {
    if (deployed) return;
    deployed = true;
    group.visible = true;
    for (const spot of NORTH_LANE_BARRIER_SPOTS) {
      const sh = makeBarrierSawhorse();
      sh.position.set(spot.x, getTerrainHeight(spot.x, spot.z) - 0.02, spot.z);
      sh.rotation.y = spot.rotY;
      group.add(sh);
      const col: CircleCollider = { x: spot.x, z: spot.z, radius: 1.55, kind: "prop" };
      colliders.push(col);
      addedColliders.push(col);
    }
  };

  const clear = () => {
    if (!deployed) return;
    deployed = false;
    group.visible = false;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    for (const col of addedColliders) {
      const idx = colliders.indexOf(col);
      if (idx !== -1) colliders.splice(idx, 1);
    }
    addedColliders.length = 0;
  };

  return {
    sync(progress, stealth) {
      if (hasStoryFlag(progress, "md.route.north_closed")) {
        deploy();
        stealth.spawnAlarmPatrol(ALARM_PATROL_WAYPOINTS);
      }
    },
    clear,
  };
}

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
  const escapePos: { x: number; z: number; yaw: number } | null = null;

  // Player found Frye / sealed pouch, hasn't reached HQ with it yet -> gets away but drops it
  const hasUnreadDispatch =
    hasStoryFlag(progress, "md.frye.found") &&
    !hasStoryFlag(progress, "md.frye.at_hq") &&
    !hasStoryFlag(progress, "md.dispatch.read") &&
    !hasStoryFlag(progress, "md.dispatch.lost");

  // The first sighting is a warning. Only being seen again loses the dispatch.
  const warned = hasUnreadDispatch && setStoryFlag(progress, "md.escort.warned");
  if (hasUnreadDispatch && !warned) {
    setStoryFlag(progress, "md.dispatch.lost");
    lostUnreadDispatch = true;
  }

  return {
    alarmRaisedNow: !alreadyRaised,
    routeClosed: "north",
    secondPatrolDeployed,
    lostUnreadDispatch,
    warned,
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
