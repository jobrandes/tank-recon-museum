import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type AssetRole = "player_tank" | "ground_vehicle" | "character" | "aircraft";

export interface CatalogEntry {
  id: string;
  role: AssetRole;
  displayName: string;
  glbUrl: string;
  metaUrl?: string | null;
  rawPath: string;
  targetLengthM?: number;
  targetHeightM?: number;
  status: "active" | "slot_ready";
  notes?: string;
  spawn?: { x: number; z: number; headingDeg: number };
  flight?: { radiusM: number; altitudeM: number; speedMps: number };
}

export interface AssetCatalog {
  version: string;
  assets: CatalogEntry[];
}

export interface LoadedCatalogObject {
  entry: CatalogEntry;
  object: THREE.Group;
  mixer?: THREE.AnimationMixer;
}

/**
 * Loads the Sprint 2 asset catalog and gracefully spawns any optional `.glb`
 * assets that have actually been dropped into `public/assets/...`.
 */
export async function loadAssetCatalog(url = "/assets/catalog.json"): Promise<AssetCatalog | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as AssetCatalog;
  } catch {
    return null;
  }
}

export async function tryLoadOptionalAsset(entry: CatalogEntry): Promise<LoadedCatalogObject | null> {
  if (entry.role === "player_tank") return null;
  try {
    const probe = await fetch(entry.glbUrl, { method: "HEAD" });
    if (!probe.ok) return null;
    const ct = probe.headers.get("content-type") ?? "";
    if (ct.includes("text/html")) return null;
  } catch {
    return null;
  }

  let gltf;
  try {
    const loader = new GLTFLoader();
    gltf = await loader.loadAsync(entry.glbUrl);
  } catch {
    return null;
  }
  const root = gltf.scene;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Auto-normalize length or height to catalog real-world target meters
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (entry.targetHeightM && size.y > 0.001) {
    root.scale.setScalar(entry.targetHeightM / size.y);
  } else if (entry.targetLengthM) {
    const len = Math.max(size.x, size.z);
    if (len > 0.001) root.scale.setScalar(entry.targetLengthM / len);
  }

  let mixer: THREE.AnimationMixer | undefined;
  if (gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(gltf.animations[0]).play();
  }

  return { entry, object: root, mixer };
}
