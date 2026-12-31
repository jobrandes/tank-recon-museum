import * as THREE from "three";

/** One detail step: the mesh parts to draw for instances closer than `maxDist` metres. */
export interface LodLevel {
  maxDist: number;
  castShadow: boolean;
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
}

const BASE_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(42 / 2));
/** Extra distance an instance must travel before dropping detail, so it never flickers at a boundary. */
const HYSTERESIS = 1.12;
const UPDATE_STEP_M = 2;

/**
 * GPU-instanced scenery that draws full detail up close and light stand-ins further away.
 * Each instance lives in exactly one level at a time.
 */
export class LodInstances {
  private meshes: THREE.InstancedMesh[][];
  private current: Int8Array;
  private lastPos = new THREE.Vector3(Infinity, 0, 0);
  private lastFov = 0;

  constructor(
    parent: THREE.Object3D,
    private levels: LodLevel[],
    private matrices: THREE.Matrix4[],
    private colors: Array<THREE.Color | undefined>
  ) {
    this.current = new Int8Array(matrices.length).fill(-1);

    // Shared bounds over every placement, so off-screen culling stays correct as instances move between levels
    const bounds = new THREE.Sphere();
    const box = new THREE.Box3();
    for (const { geometry } of levels[0].parts) {
      geometry.computeBoundingBox();
      for (const m of matrices) box.union(geometry.boundingBox!.clone().applyMatrix4(m));
    }
    box.getBoundingSphere(bounds);

    this.meshes = levels.map((level) =>
      level.parts.map(({ geometry, material }) => {
        const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
        mesh.count = 0;
        mesh.castShadow = level.castShadow;
        mesh.receiveShadow = true;
        mesh.boundingSphere = bounds;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (colors.some(Boolean)) {
          mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(matrices.length * 3).fill(1), 3);
          mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        }
        parent.add(mesh);
        return mesh;
      })
    );
  }

  update(camera: THREE.PerspectiveCamera): void {
    if (camera.fov === this.lastFov && camera.position.distanceTo(this.lastPos) < UPDATE_STEP_M) return;
    this.lastPos.copy(camera.position);
    this.lastFov = camera.fov;

    // Binoculars magnify distant scenery, so treat it as proportionally closer
    const zoom = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / BASE_FOV_TAN;
    let changed = false;
    for (let i = 0; i < this.matrices.length; i++) {
      const e = this.matrices[i].elements;
      const dist = Math.hypot(e[12] - camera.position.x, e[14] - camera.position.z) * zoom;
      let level = this.levels.findIndex((l) => dist < l.maxDist);
      const cur = this.current[i];
      if (cur >= 0 && level > cur && dist < this.levels[cur].maxDist * HYSTERESIS) level = cur;
      if (level !== cur) {
        this.current[i] = level;
        changed = true;
      }
    }
    if (changed) this.rebuild();
  }

  private rebuild(): void {
    this.meshes.forEach((parts, level) => {
      for (const mesh of parts) {
        let n = 0;
        for (let i = 0; i < this.matrices.length; i++) {
          if (this.current[i] !== level) continue;
          mesh.setMatrixAt(n, this.matrices[i]);
          const color = this.colors[i];
          if (color) mesh.setColorAt(n, color);
          n++;
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    });
  }
}
