import * as THREE from "three";
import { getTerrainHeight } from "../world/openWorld";
import { FRYE_CLEARING_POS } from "../data/phase3Dialogue";
import { hasStoryFlag, type SavedProgress } from "../data/saveStore";

export type FryeEscortMode = "waiting" | "following" | "hidden" | "in_jeep" | "safe_hq";

export interface FryeEscortState {
  mode: FryeEscortMode;
  pos: THREE.Vector3;
  crouched: boolean;
  sweepTriggered: boolean;
}

export interface FryeEscortController {
  getState: () => FryeEscortState;
  getMode: () => FryeEscortMode;
  startSecondHalf: (fryeObj: THREE.Object3D | null) => boolean;
  setMode: (mode: FryeEscortMode) => void;
  toggleFollowOrHide: () => FryeEscortMode;
  isPlayerNearFrye: (playerPos: THREE.Vector3, radius?: number) => boolean;
  isJeepNearFrye: (jeepPos: THREE.Vector3, radius?: number) => boolean;
  restoreFromSave: (progress: SavedProgress, hqPos: { x: number; z: number }) => void;
  writeToSave: (progress: SavedProgress) => void;
  update: (
    dt: number,
    playerPos: THREE.Vector3,
    playerCrouching: boolean,
    inJeep: boolean,
    hqPos: { x: number; z: number },
    fryeObj: THREE.Object3D | null
  ) => { arrivedHq: boolean; pickedUpByJeep: boolean; fellBehind: boolean };
  reset: () => void;
}

const FRYE_FOLLOW_SPEED = 2.45; // intentionally slower than sprint/walk so escort feels tense
const FRYE_FOLLOW_DIST = 2.6;
const FRYE_MAX_FOLLOW_RANGE = 12.0;
const FRYE_HQ_ARRIVE_RADIUS = 18.0;

/**
 * Second-half mission controller after finding T/5 Daniel Frye:
 * - Triggers patrol sweep toward the clearing.
 * - Lets the player walk Frye to HQ (follows slowly, mirrors crouch)
 *   OR hide him in place and bring the Willys Jeep to pick him up.
 */
export function createFryeEscortController(): FryeEscortController {
  const state: FryeEscortState = {
    mode: "waiting",
    pos: new THREE.Vector3(
      FRYE_CLEARING_POS.x,
      getTerrainHeight(FRYE_CLEARING_POS.x, FRYE_CLEARING_POS.z),
      FRYE_CLEARING_POS.z
    ),
    crouched: false,
    sweepTriggered: false,
  };

  let hudPill: HTMLDivElement | null = null;

  const ensureHudPill = () => {
    if (hudPill) return hudPill;
    const el = document.createElement("div");
    el.id = "frye-escort-pill";
    el.className = "frye-escort-pill hidden";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
    hudPill = el;
    return el;
  };

  const syncHudPill = () => {
    const el = ensureHudPill();
    if (state.mode === "waiting" || state.mode === "safe_hq") {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    if (state.mode === "following") {
      el.textContent = state.crouched
        ? "FRYE: FOLLOWING (CROUCHED)"
        : "FRYE: FOLLOWING — ESCORT TO HQ";
    } else if (state.mode === "hidden") {
      el.textContent = "FRYE: HIDDEN — BRING THE JEEP";
    } else if (state.mode === "in_jeep") {
      el.textContent = "FRYE: IN JEEP — DRIVE TO HQ";
    }
  };

  const applyFryeVisual = (fryeObj: THREE.Object3D | null) => {
    if (!fryeObj) return;
    if (state.mode === "in_jeep") {
      fryeObj.visible = false;
      return;
    }
    fryeObj.visible = true;
    state.pos.y = getTerrainHeight(state.pos.x, state.pos.z);
    // Keep uniform scale (never squash the model); lower slightly into low cover when crouched/hidden
    const isLow = state.crouched || state.mode === "hidden";
    const targetYOffset = isLow ? -0.24 : 0;
    fryeObj.position.set(state.pos.x, state.pos.y + targetYOffset, state.pos.z);
    fryeObj.scale.set(1, 1, 1);
  };

  return {
    getState: () => state,
    getMode: () => state.mode,

    startSecondHalf(fryeObj) {
      if (state.sweepTriggered) return false;
      state.sweepTriggered = true;
      if (fryeObj) {
        fryeObj.getWorldPosition(state.pos);
      }
      state.mode = "following";
      syncHudPill();
      return true;
    },

    setMode(mode) {
      state.mode = mode;
      state.crouched = mode === "hidden";
      syncHudPill();
    },

    toggleFollowOrHide() {
      if (state.mode === "following") {
        state.mode = "hidden";
        state.crouched = true;
      } else if (state.mode === "hidden" || state.mode === "waiting") {
        state.mode = "following";
        state.crouched = false;
      }
      syncHudPill();
      return state.mode;
    },

    isPlayerNearFrye(playerPos, radius = 4.6) {
      if (state.mode === "in_jeep" || state.mode === "safe_hq") return false;
      return Math.hypot(playerPos.x - state.pos.x, playerPos.z - state.pos.z) <= radius;
    },

    isJeepNearFrye(jeepPos, radius = 9.5) {
      if (state.mode === "in_jeep" || state.mode === "safe_hq") return false;
      return Math.hypot(jeepPos.x - state.pos.x, jeepPos.z - state.pos.z) <= radius;
    },

    restoreFromSave(progress, hqPos) {
      if (hasStoryFlag(progress, "md.frye.at_hq") || progress.fryeMode === "safe_hq") {
        state.mode = "safe_hq";
        state.crouched = false;
        state.sweepTriggered = true;
        const hx = hqPos.x + 2.8;
        const hz = hqPos.z + 1.4;
        state.pos.set(hx, getTerrainHeight(hx, hz), hz);
        syncHudPill();
        return;
      }
      if (progress.fryePos) {
        state.pos.set(
          progress.fryePos.x,
          getTerrainHeight(progress.fryePos.x, progress.fryePos.z),
          progress.fryePos.z
        );
      }
      if (progress.fryeMode === "hidden" || progress.fryeMode === "following" || progress.fryeMode === "in_jeep") {
        state.mode = progress.fryeMode === "in_jeep" ? "following" : progress.fryeMode;
        state.crouched = state.mode === "hidden";
        state.sweepTriggered = true;
        syncHudPill();
      } else if (hasStoryFlag(progress, "md.frye.found")) {
        state.mode = "following";
        state.crouched = false;
        state.sweepTriggered = true;
        syncHudPill();
      }
    },

    writeToSave(progress) {
      progress.fryeMode = state.mode;
      progress.fryePos = {
        x: Math.round(state.pos.x * 100) / 100,
        z: Math.round(state.pos.z * 100) / 100,
      };
    },

    update(dt, playerPos, playerCrouching, inJeep, hqPos, fryeObj) {
      let arrivedHq = false;
      let pickedUpByJeep = false;
      let fellBehind = false;

      if (state.mode === "safe_hq") {
        applyFryeVisual(fryeObj);
        return { arrivedHq: false, pickedUpByJeep: false, fellBehind: false };
      }

      if (inJeep && state.sweepTriggered && state.mode !== "in_jeep") {
        const dJeep = Math.hypot(playerPos.x - state.pos.x, playerPos.z - state.pos.z);
        if (dJeep <= 9.5) {
          state.mode = "in_jeep";
          state.crouched = false;
          pickedUpByJeep = true;
          syncHudPill();
        }
      }

      if (state.mode === "in_jeep") {
        state.pos.set(playerPos.x, getTerrainHeight(playerPos.x, playerPos.z), playerPos.z);
        if (!inJeep) {
          // Player stepped out of Jeep — Frye steps out beside them
          state.pos.x += 1.6;
          state.mode = "following";
          syncHudPill();
        }
      } else if (state.mode === "following") {
        state.crouched = playerCrouching;
        const dx = playerPos.x - state.pos.x;
        const dz = playerPos.z - state.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > FRYE_MAX_FOLLOW_RANGE) {
          // Player moved too far ahead — Frye stops and hides in place
          state.mode = "hidden";
          state.crouched = true;
          fellBehind = true;
        } else if (dist > FRYE_FOLLOW_DIST) {
          const speed = playerCrouching ? FRYE_FOLLOW_SPEED * 0.62 : FRYE_FOLLOW_SPEED;
          const step = Math.min(dist - FRYE_FOLLOW_DIST, speed * dt);
          state.pos.x += (dx / dist) * step;
          state.pos.z += (dz / dist) * step;
          if (fryeObj) {
            fryeObj.rotation.y = Math.atan2(dx, dz);
          }
        }
        syncHudPill();
      }

      // Check safe arrival at Farmhouse HQ
      if (state.mode === "following" || state.mode === "in_jeep") {
        const distHq = Math.hypot(state.pos.x - hqPos.x, state.pos.z - hqPos.z);
        if (distHq <= FRYE_HQ_ARRIVE_RADIUS) {
          state.mode = "safe_hq";
          state.crouched = false;
          state.pos.set(hqPos.x + 2.8, getTerrainHeight(hqPos.x + 2.8, hqPos.z + 1.4), hqPos.z + 1.4);
          arrivedHq = true;
          syncHudPill();
        }
      }

      applyFryeVisual(fryeObj);
      return { arrivedHq, pickedUpByJeep, fellBehind };
    },

    reset() {
      state.mode = "waiting";
      state.crouched = false;
      state.sweepTriggered = false;
      state.pos.set(
        FRYE_CLEARING_POS.x,
        getTerrainHeight(FRYE_CLEARING_POS.x, FRYE_CLEARING_POS.z),
        FRYE_CLEARING_POS.z
      );
      syncHudPill();
    },
  };
}
