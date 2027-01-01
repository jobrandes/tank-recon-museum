import * as THREE from "three";
import { getTerrainHeight } from "../world/openWorld";

const STRUCTURE_NAME_RE =
  /farmhouse|barn|cafe|café|motorpool|motor.?pool|bunker|outpost|building|wall|roof|house|shed|church|gable|facade|plaster|brick|masonry|depot|crate/i;

const SKIP_NAME_RE =
  /terrain|water|stream|sky|grass|flower|leaf|leaves|foliage|canopy|marker|beacon|ring|shaft|shadow|decal|particle|dust|cloud|wire|rope/i;

export interface BinoLosChecker {
  refreshOccluders: () => void;
  hasClearLineOfSight: (origin: THREE.Vector3, target: THREE.Vector3) => boolean;
}

/**
 * Checks whether the binoculars have an unobstructed line of sight between the
 * camera origin and a recon target — blocked by both hills (terrain heightfield)
 * and buildings/walls (cached structure meshes).
 */
export function createBinoLosChecker(worldRoot: THREE.Object3D): BinoLosChecker {
  const raycaster = new THREE.Raycaster();
  const dir = new THREE.Vector3();
  const occluders: THREE.Object3D[] = [];
  let cached = false;

  const box = new THREE.Box3();
  const size = new THREE.Vector3();

  const refreshOccluders = () => {
    occluders.length = 0;
    worldRoot.updateMatrixWorld(true);
    worldRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!obj.visible) return;
      if (obj instanceof THREE.InstancedMesh) return;

      // Walk names from mesh up to root to classify structure vs terrain/foliage
      let isStructure = false;
      let shouldSkip = false;
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== worldRoot) {
        if (cur.name) {
          if (SKIP_NAME_RE.test(cur.name)) {
            shouldSkip = true;
            break;
          }
          if (STRUCTURE_NAME_RE.test(cur.name)) {
            isStructure = true;
          }
        }
        cur = cur.parent;
      }
      if (shouldSkip) return;

      // Fallback heuristic for unnamed solid wall/building meshes
      if (!isStructure) {
        if (!obj.geometry) return;
        obj.geometry.computeBoundingBox();
        if (!obj.geometry.boundingBox) return;
        box.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.getSize(size);
        const maxFootprint = Math.max(size.x, size.z);
        if (maxFootprint > 80) return; // terrain / ground plane
        if (size.y < 1.8 || maxFootprint < 1.5) return; // tiny prop / curb
      }

      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat && mat.transparent && mat.opacity < 0.7) return;

      occluders.push(obj);
    });
    cached = true;
  };

  const terrainBlocks = (origin: THREE.Vector3, target: THREE.Vector3): boolean => {
    const dx = target.x - origin.x;
    const dz = target.z - origin.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist < 4) return false;

    // Sample every ~2.5 m along the segment, leaving a small margin at both ends
    const stepM = 2.5;
    const steps = Math.min(96, Math.max(4, Math.floor((horizDist - 3.0) / stepM)));
    for (let i = 1; i <= steps; i++) {
      const t = (i * stepM) / horizDist;
      if (t >= 0.96) break;
      const sx = origin.x + dx * t;
      const sz = origin.z + dz * t;
      const rayY = origin.y + (target.y - origin.y) * t;
      const groundY = getTerrainHeight(sx, sz);
      if (groundY + 0.25 > rayY) {
        return true;
      }
    }
    return false;
  };

  const hasClearLineOfSight = (origin: THREE.Vector3, target: THREE.Vector3): boolean => {
    if (!cached) refreshOccluders();

    const dist = origin.distanceTo(target);
    if (dist < 3.0) return true;

    // 1. Hills / terrain crests
    if (terrainBlocks(origin, target)) return false;

    // 2. Buildings / walls
    if (occluders.length > 0) {
      dir.subVectors(target, origin).normalize();
      raycaster.set(origin, dir);
      raycaster.near = 0.8;
      raycaster.far = Math.max(1.0, dist - 2.0);
      const hits = raycaster.intersectObjects(occluders, false);
      if (hits.length > 0) return false;
    }

    return true;
  };

  return {
    refreshOccluders,
    hasClearLineOfSight,
  };
}
