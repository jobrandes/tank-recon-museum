import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { getStreamCenterX, getTerrainHeight } from "../world/openWorld";
import { hasStoryFlag, setStoryFlag, type SavedProgress } from "../data/saveStore";

export const EAST_TIMBER_BRIDGE_POS = { x: 88, z: 21 };
export type DawnState = "trucks_wait" | "column_hold" | "sherman_creek";

/**
 * Full-screen fade-to-black transition displaying "Dawn" while the world
 * switches into morning light after signing Lt. Miller's report.
 */
export function playDawnTransition(onMidpoint: () => void): void {
  const existing = document.getElementById("dawn-fade-overlay");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "dawn-fade-overlay";
  overlay.style.cssText = [
    "position:fixed",
    "inset:0",
    "z-index:90",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "background:#050608",
    "color:#f3efe6",
    "font-family:Georgia,serif",
    "font-size:clamp(2rem,5vw,3.4rem)",
    "letter-spacing:0.26em",
    "text-transform:uppercase",
    "opacity:0",
    "transition:opacity 0.65s ease",
    "pointer-events:auto",
  ].join(";");

  const label = document.createElement("span");
  label.textContent = "Dawn";
  label.style.cssText = "opacity:0;transition:opacity 0.55s ease;";
  overlay.appendChild(label);
  document.body.appendChild(overlay);

  // Trigger fade to black
  requestAnimationFrame(() => {
    overlay.style.opacity = "1";
  });

  window.setTimeout(() => {
    label.style.opacity = "1";
    onMidpoint();
  }, 680);

  window.setTimeout(() => {
    label.style.opacity = "0";
    overlay.style.opacity = "0";
    overlay.style.pointerEvents = "none";
  }, 1900);

  window.setTimeout(() => {
    overlay.remove();
  }, 2650);
}

export interface DawnSceneController {
  getSavedState: (progress: SavedProgress) => DawnState | null;
  applyState: (state: DawnState) => void;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    progress: SavedProgress
  ) => { revealed: boolean; state: DawnState | null };
  clear: () => void;
}

/**
 * Permanent dawn tableau at East Timber Bridge (Step 7):
 * Reuses existing Sherman, Truck, and Soldier meshes — no new assets.
 * - "trucks_wait": Trucks crossing while Shermans wait safely west of the bridge.
 * - "sherman_creek": A Sherman nose-down in the creek with its crew safe on the bank.
 */
export function createDawnSceneController(
  worldRoot: THREE.Object3D,
  truckTemplate: THREE.Object3D,
  shermanTemplate: THREE.Object3D,
  crewTemplate: THREE.Object3D | null
): DawnSceneController {
  const group = new THREE.Group();
  group.name = "DawnBridgeTableau";
  group.visible = false;
  worldRoot.add(group);

  let activeState: DawnState | null = null;
  let crossingTruck: THREE.Object3D | null = null;
  let crewGroup: THREE.Group | null = null;
  let revealedThisSession = false;

  const clear = () => {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    crossingTruck = null;
    crewGroup = null;
    activeState = null;
    group.visible = false;
  };

  const getSavedState = (progress: SavedProgress): DawnState | null => {
    if (hasStoryFlag(progress, "md.dawn.sherman_creek")) return "sherman_creek";
    if (hasStoryFlag(progress, "md.dawn.column_hold")) return "column_hold";
    if (hasStoryFlag(progress, "md.dawn.trucks_wait")) return "trucks_wait";
    return null;
  };

  const applyState = (state: DawnState) => {
    if (activeState === state && group.children.length > 0) return;
    clear();
    activeState = state;
    group.visible = true;

    const by = getTerrainHeight(EAST_TIMBER_BRIDGE_POS.x, EAST_TIMBER_BRIDGE_POS.z);

    if (state === "trucks_wait") {
      // Truck steadily crossing East Timber Bridge
      const truck = SkeletonUtils.clone(truckTemplate);
      truck.name = "DawnCrossingTruck";
      truck.visible = true;
      truck.position.set(82, by + 0.15, EAST_TIMBER_BRIDGE_POS.z);
      truck.rotation.set(0, Math.PI * 0.5, 0);
      group.add(truck);
      crossingTruck = truck;

      // Two Shermans waiting safely on the west approach
      const shermanA = SkeletonUtils.clone(shermanTemplate);
      shermanA.name = "DawnWaitingShermanA";
      shermanA.visible = true;
      const ay = getTerrainHeight(69, 20.5);
      shermanA.position.set(69, ay, 20.5);
      shermanA.rotation.set(0, Math.PI * 0.5, 0);
      group.add(shermanA);

      const shermanB = SkeletonUtils.clone(shermanTemplate);
      shermanB.name = "DawnWaitingShermanB";
      shermanB.visible = true;
      const cy = getTerrainHeight(58, 22.0);
      shermanB.position.set(58, cy, 22.0);
      shermanB.rotation.set(0, Math.PI * 0.48, 0);
      group.add(shermanB);
    } else if (state === "column_hold") {
      // Empty bridge — full column waiting west of East Timber Bridge
      const truck = SkeletonUtils.clone(truckTemplate);
      truck.name = "DawnHoldingTruck";
      truck.visible = true;
      const ty = getTerrainHeight(68, 21.4);
      truck.position.set(68, ty, 21.4);
      truck.rotation.set(0, Math.PI * 0.5, 0);
      group.add(truck);

      const shermanA = SkeletonUtils.clone(shermanTemplate);
      shermanA.name = "DawnWaitingShermanA";
      shermanA.visible = true;
      const ay = getTerrainHeight(59, 20.4);
      shermanA.position.set(59, ay, 20.4);
      shermanA.rotation.set(0, Math.PI * 0.5, 0);
      group.add(shermanA);

      const shermanB = SkeletonUtils.clone(shermanTemplate);
      shermanB.name = "DawnWaitingShermanB";
      shermanB.visible = true;
      const cy = getTerrainHeight(48, 21.8);
      shermanB.position.set(48, cy, 21.8);
      shermanB.rotation.set(0, Math.PI * 0.48, 0);
      group.add(shermanB);
    } else {
      // Sherman clearly nose-down in the creek north of the bridge, well clear of the overturned Jeep clue (87, 33)
      const sherman = SkeletonUtils.clone(shermanTemplate);
      sherman.name = "DawnCreekSherman";
      sherman.visible = true;
      const sz = 7.5;
      const sx = getStreamCenterX(sz);
      const sy = getTerrainHeight(sx, sz);
      sherman.position.set(sx, sy + 0.05, sz);
      sherman.rotation.order = "YXZ";
      // Facing east-northeast into the creek channel, pitched nose-down into the water
      sherman.rotation.set(0.32, Math.PI * 0.42, -0.08);
      group.add(sherman);

      // Crew safe on the dry west bank — zero gore, zero visible deaths
      if (crewTemplate) {
        crewGroup = new THREE.Group();
        crewGroup.name = "DawnSafeCrew";
        const spots: Array<[number, number, number]> = [
          [sx - 10.5, sz + 0.8, 1.3],
          [sx - 11.8, sz + 3.2, 1.15],
          [sx - 9.8, sz - 2.0, 1.45],
        ];
        for (const [cx, cz, yaw] of spots) {
          const soldier = SkeletonUtils.clone(crewTemplate);
          soldier.visible = true;
          soldier.scale.set(1, 1, 1);
          soldier.position.set(cx, getTerrainHeight(cx, cz), cz);
          soldier.rotation.set(0, yaw, 0);
          crewGroup.add(soldier);
        }
        group.add(crewGroup);
      }
    }
  };

  return {
    getSavedState,
    applyState,
    update(dt, elapsed, playerPos, progress) {
      const saved = getSavedState(progress);
      if (!saved) return { revealed: false, state: null };

      if (activeState !== saved) {
        applyState(saved);
      }

      // Gentle live animation for the truck crossing or crew standing safe
      if (activeState === "trucks_wait" && crossingTruck) {
        const span = ((elapsed * 2.4) % 24) - 12; // loops calmly across deck
        const tx = EAST_TIMBER_BRIDGE_POS.x + span;
        crossingTruck.position.x = tx;
        crossingTruck.position.y = getTerrainHeight(tx, EAST_TIMBER_BRIDGE_POS.z) + 0.12;
      }
      if (crewGroup) {
        crewGroup.children.forEach((child, idx) => {
          child.position.y =
            getTerrainHeight(child.position.x, child.position.z) +
            Math.sin(elapsed * 2.0 + idx) * 0.015;
        });
      }

      const dist = Math.hypot(
        playerPos.x - EAST_TIMBER_BRIDGE_POS.x,
        playerPos.z - EAST_TIMBER_BRIDGE_POS.z
      );
      if (dist <= 48 && (!revealedThisSession || !hasStoryFlag(progress, "md.dawn.seen"))) {
        revealedThisSession = true;
        setStoryFlag(progress, "md.dawn.seen");
        void dt;
        return { revealed: true, state: saved };
      }

      return { revealed: false, state: saved };
    },
    clear,
  };
}
