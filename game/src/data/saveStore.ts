import type { GraphicsQuality, LightingPreset } from "../engine/sceneManager";

export const SAVE_SCHEMA_VERSION = 2;

export const PROGRESS_STORAGE_KEY = "sherman_recon_progress_v2";
export const LEGACY_PROGRESS_STORAGE_KEY = "sherman_recon_progress_v1";

export const SETTINGS_STORAGE_KEY = "recon_1944_settings_v2";
export const LEGACY_SETTINGS_STORAGE_KEY = "recon_1944_settings_v1";

export interface SavedProgress {
  schemaVersion: number;
  unlockedIds: string[];
  badgeEarned: boolean;
  bestScore: number;
  discoveredLandmarks: string[];
  discoveredHqItems: string[];
  storyStep: number;
  storyFlags: string[];
  debriefAnswered: boolean;
  everSpotted: boolean;
  timesSpotted: number;
  seenJournalIds: string[];
  fryeMode?: "waiting" | "following" | "hidden" | "in_jeep" | "safe_hq";
  fryePos?: { x: number; z: number };
}

export interface SavedSettings {
  schemaVersion: number;
  volume: number;
  quality: GraphicsQuality;
  lighting: LightingPreset;
  touchUi: boolean;
  sensitivity: number;
  invertY: boolean;
  reducedMotion: boolean;
  subtitles: boolean;
  hudScale: "sm" | "md" | "lg";
  guidedObjectives: boolean;
}

const VALID_QUALITIES: ReadonlySet<string> = new Set(["low", "medium", "high"]);
const VALID_LIGHTING: ReadonlySet<string> = new Set(["overcast", "golden", "hangar"]);
const VALID_HUD_SCALES: ReadonlySet<string> = new Set(["sm", "md", "lg"]);

function sanitizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function createDefaultProgress(): SavedProgress {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    unlockedIds: [],
    badgeEarned: false,
    bestScore: 0,
    discoveredLandmarks: [],
    discoveredHqItems: [],
    storyStep: 0,
    storyFlags: [],
    debriefAnswered: false,
    everSpotted: false,
    timesSpotted: 0,
    seenJournalIds: [],
  };
}

export function hasStoryFlag(progress: SavedProgress, flag: string): boolean {
  if (flag === "prologue.done") return progress.storyStep >= 3;
  return progress.storyFlags.includes(flag);
}

export function setStoryFlag(progress: SavedProgress, flag: string): boolean {
  if (!flag || flag === "prologue.done") return false;
  if (progress.storyFlags.includes(flag)) return false;
  progress.storyFlags.push(flag);
  return true;
}

export function clearStoryFlags(progress: SavedProgress, flags: readonly string[]): boolean {
  const drop = new Set(flags);
  const next = progress.storyFlags.filter((f) => !drop.has(f));
  if (next.length === progress.storyFlags.length) return false;
  progress.storyFlags = next;
  return true;
}

export function countTrustFlags(progress: SavedProgress): number {
  return progress.storyFlags.filter((f) => f.startsWith("md.trust.")).length;
}

export function migrateProgress(raw: unknown): SavedProgress {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultProgress();
  }
  const obj = raw as Record<string, unknown>;
  const bestScoreRaw = obj.bestScore;
  const bestScore =
    typeof bestScoreRaw === "number" && Number.isFinite(bestScoreRaw) && bestScoreRaw >= 0
      ? Math.floor(bestScoreRaw)
      : 0;
  const storyStepRaw = obj.storyStep;
  const storyStep =
    typeof storyStepRaw === "number" && Number.isFinite(storyStepRaw)
      ? Math.max(0, Math.min(3, Math.floor(storyStepRaw)))
      : 0;

  const timesSpottedRaw = obj.timesSpotted;
  const timesSpotted =
    typeof timesSpottedRaw === "number" && Number.isFinite(timesSpottedRaw) && timesSpottedRaw >= 0
      ? Math.floor(timesSpottedRaw)
      : 0;

  const VALID_FRYE_MODES = new Set(["waiting", "following", "hidden", "in_jeep", "safe_hq"]);
  const fryeMode =
    typeof obj.fryeMode === "string" && VALID_FRYE_MODES.has(obj.fryeMode)
      ? (obj.fryeMode as SavedProgress["fryeMode"])
      : undefined;
  let fryePos: SavedProgress["fryePos"];
  if (obj.fryePos && typeof obj.fryePos === "object" && !Array.isArray(obj.fryePos)) {
    const fp = obj.fryePos as Record<string, unknown>;
    if (
      typeof fp.x === "number" &&
      Number.isFinite(fp.x) &&
      typeof fp.z === "number" &&
      Number.isFinite(fp.z)
    ) {
      fryePos = { x: fp.x, z: fp.z };
    }
  }

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    unlockedIds: sanitizeStringList(obj.unlockedIds),
    badgeEarned: Boolean(obj.badgeEarned),
    bestScore,
    discoveredLandmarks: sanitizeStringList(obj.discoveredLandmarks),
    discoveredHqItems: sanitizeStringList(obj.discoveredHqItems),
    storyStep,
    storyFlags: sanitizeStringList(obj.storyFlags),
    debriefAnswered: Boolean(obj.debriefAnswered),
    everSpotted: Boolean(obj.everSpotted) || timesSpotted > 0,
    timesSpotted,
    seenJournalIds: sanitizeStringList(obj.seenJournalIds),
    fryeMode,
    fryePos,
  };
}

export function loadProgress(): SavedProgress {
  const storage = getStorage();
  if (!storage) return createDefaultProgress();

  // Prefer v2 schema first
  try {
    const rawV2 = storage.getItem(PROGRESS_STORAGE_KEY);
    if (rawV2) {
      const migrated = migrateProgress(JSON.parse(rawV2));
      return migrated;
    }
  } catch {
    // Fall through to legacy migration or clean default
  }

  // Safely migrate legacy v1 save if present
  try {
    const rawV1 = storage.getItem(LEGACY_PROGRESS_STORAGE_KEY);
    if (rawV1) {
      const migrated = migrateProgress(JSON.parse(rawV1));
      saveProgress(migrated);
      return migrated;
    }
  } catch {
    // Malformed legacy JSON or blocked storage -> graceful default
  }

  return createDefaultProgress();
}

export function saveProgress(progress: SavedProgress): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const payload: SavedProgress = {
      ...progress,
      schemaVersion: SAVE_SCHEMA_VERSION,
    };
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota/privacy-mode storage errors
  }
}

export function detectDefaultTouchUi(): boolean {
  try {
    const isIosTouch =
      /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return (
      isIosTouch ||
      window.matchMedia("(pointer: coarse)").matches ||
      navigator.maxTouchPoints > 0
    );
  } catch {
    return false;
  }
}

export function detectDefaultReducedMotion(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
}

export function createDefaultSettings(defaultTouch = detectDefaultTouchUi()): SavedSettings {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    volume: 0.8,
    quality: "high",
    lighting: "golden",
    touchUi: defaultTouch,
    sensitivity: 1.0,
    invertY: false,
    reducedMotion: detectDefaultReducedMotion(),
    subtitles: true,
    hudScale: "md",
    guidedObjectives: true,
  };
}

export function migrateSettings(raw: unknown, defaultTouch = detectDefaultTouchUi()): SavedSettings {
  const fallback = createDefaultSettings(defaultTouch);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  const volume =
    typeof obj.volume === "number" && Number.isFinite(obj.volume)
      ? Math.max(0, Math.min(1, obj.volume))
      : fallback.volume;
  const quality =
    typeof obj.quality === "string" && VALID_QUALITIES.has(obj.quality)
      ? (obj.quality as GraphicsQuality)
      : fallback.quality;
  const lighting =
    typeof obj.lighting === "string" && VALID_LIGHTING.has(obj.lighting)
      ? (obj.lighting as LightingPreset)
      : fallback.lighting;
  const touchUi = typeof obj.touchUi === "boolean" ? obj.touchUi : fallback.touchUi;
  const sensitivity =
    typeof obj.sensitivity === "number" && Number.isFinite(obj.sensitivity)
      ? Math.max(0.5, Math.min(2.0, obj.sensitivity))
      : fallback.sensitivity;
  const invertY = typeof obj.invertY === "boolean" ? obj.invertY : fallback.invertY;
  const reducedMotion =
    typeof obj.reducedMotion === "boolean" ? obj.reducedMotion : fallback.reducedMotion;
  const subtitles = typeof obj.subtitles === "boolean" ? obj.subtitles : fallback.subtitles;
  const hudScale =
    typeof obj.hudScale === "string" && VALID_HUD_SCALES.has(obj.hudScale)
      ? (obj.hudScale as "sm" | "md" | "lg")
      : fallback.hudScale;
  // Stored under a new key: the old setting defaulted to off and left players with no marker
  const guidedObjectives =
    typeof obj.objectiveMarker === "boolean" ? obj.objectiveMarker : fallback.guidedObjectives;

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    volume,
    quality,
    lighting,
    touchUi,
    sensitivity,
    invertY,
    reducedMotion,
    subtitles,
    hudScale,
    guidedObjectives,
  };
}

export function loadSettings(): SavedSettings {
  const defaultTouch = detectDefaultTouchUi();
  const storage = getStorage();
  if (!storage) return createDefaultSettings(defaultTouch);

  try {
    const rawV2 = storage.getItem(SETTINGS_STORAGE_KEY);
    if (rawV2) {
      return migrateSettings(JSON.parse(rawV2), defaultTouch);
    }
  } catch {
    // Fall through to legacy migration or default
  }

  try {
    const rawV1 = storage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (rawV1) {
      const migrated = migrateSettings(JSON.parse(rawV1), defaultTouch);
      saveSettings(migrated);
      return migrated;
    }
  } catch {
    // Malformed payload -> graceful default
  }

  return createDefaultSettings(defaultTouch);
}

export function saveSettings(settings: SavedSettings): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const payload: SavedSettings & { objectiveMarker: boolean } = {
      ...settings,
      objectiveMarker: settings.guidedObjectives,
      schemaVersion: SAVE_SCHEMA_VERSION,
    };
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota/privacy-mode storage errors
  }
}
