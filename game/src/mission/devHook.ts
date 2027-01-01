import type { SavedProgress } from "../data/saveStore";
import { clearStoryFlags, countTrustFlags, setStoryFlag } from "../data/saveStore";
import { canFindFrye, getLeadsFoundCount, type MissionStage } from "../data/objectiveHierarchy";
import type { DawnState } from "./dawnScene";

export interface ReconDevHookDeps {
  getProgress: () => SavedProgress;
  getPlayerPos: () => { x: number; y: number; z: number };
  getInVehicle: () => string | null;
  getActiveStage: () => MissionStage;
  getDawnState: () => DawnState | null;
  getElapsedSeconds: () => number;
  teleportTo: (x: number, z: number, yaw?: number) => void;
  onFlagsChanged: () => void;
}

export interface ReconDevSnapshot {
  readonly storyStep: number;
  readonly storyFlags: readonly string[];
  readonly fryeMode: SavedProgress["fryeMode"] | null;
  readonly fryePos: Readonly<{ x: number; z: number }> | null;
  readonly playerPos: Readonly<{ x: number; y: number; z: number }>;
  readonly inVehicle: string | null;
  readonly activeStage: MissionStage;
  readonly canFindFrye: boolean;
  readonly leadsFound: number;
  readonly trustCount: number;
  readonly everSpotted: boolean;
  readonly timesSpotted: number;
  readonly dawnState: DawnState | null;
  readonly gameSeconds: number;
}

export interface ReconDevHook {
  readonly state: ReconDevSnapshot;
  teleport: (x: number, z: number, yaw?: number) => { x: number; y: number; z: number };
  setFlags: (flags: string[]) => readonly string[];
  gameSeconds: () => number;
}

declare global {
  interface Window {
    __recon?: ReconDevHook;
  }
}

export function isDevModeEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("dev") === "1";
  } catch {
    return false;
  }
}

/**
 * Exposes window.__recon ONLY when loaded with ?dev=1.
 * On the normal site this function is a strict no-op.
 */
export function installDevHook(deps: ReconDevHookDeps): boolean {
  if (!isDevModeEnabled()) return false;

  const readSnapshot = (): ReconDevSnapshot => {
    const p = deps.getProgress();
    const pos = deps.getPlayerPos();
    return Object.freeze({
      storyStep: p.storyStep,
      storyFlags: Object.freeze([...p.storyFlags]),
      fryeMode: p.fryeMode ?? null,
      fryePos: p.fryePos ? Object.freeze({ x: p.fryePos.x, z: p.fryePos.z }) : null,
      playerPos: Object.freeze({
        x: Math.round(pos.x * 100) / 100,
        y: Math.round(pos.y * 100) / 100,
        z: Math.round(pos.z * 100) / 100,
      }),
      inVehicle: deps.getInVehicle(),
      activeStage: deps.getActiveStage(),
      canFindFrye: canFindFrye(p),
      leadsFound: getLeadsFoundCount(p),
      trustCount: countTrustFlags(p),
      everSpotted: p.everSpotted,
      timesSpotted: p.timesSpotted,
      dawnState: deps.getDawnState(),
      gameSeconds: Math.round(deps.getElapsedSeconds() * 100) / 100,
    });
  };

  const api: ReconDevHook = {
    get state() {
      return readSnapshot();
    },
    teleport(x: number, z: number, yaw?: number) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) {
        throw new Error("teleport(x, z) requires finite numbers");
      }
      deps.teleportTo(x, z, yaw);
      const pos = deps.getPlayerPos();
      return {
        x: Math.round(pos.x * 100) / 100,
        y: Math.round(pos.y * 100) / 100,
        z: Math.round(pos.z * 100) / 100,
      };
    },
    setFlags(flags: string[]) {
      const p = deps.getProgress();
      const toClear: string[] = [];
      for (const raw of flags) {
        if (typeof raw !== "string" || !raw) continue;
        if (raw.startsWith("!")) {
          toClear.push(raw.slice(1));
        } else {
          setStoryFlag(p, raw);
        }
      }
      if (toClear.length > 0) {
        clearStoryFlags(p, toClear);
      }
      deps.onFlagsChanged();
      return Object.freeze([...p.storyFlags]);
    },
    gameSeconds() {
      return Math.round(deps.getElapsedSeconds() * 100) / 100;
    },
  };

  Object.defineProperty(window, "__recon", {
    value: Object.freeze(api),
    configurable: false,
    enumerable: false,
    writable: false,
  });

  return true;
}
