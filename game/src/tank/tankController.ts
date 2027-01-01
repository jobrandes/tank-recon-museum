import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface TankMeta {
  id: string;
  display_name: string;
  era: string;
  dimensions_m?: [number, number, number];
  triangle_count?: number;
  mesh_count?: number;
  file_size_mb?: number;
  pivots?: {
    hull?: string | null;
    turret?: string | null;
    barrel?: string | null;
  };
  pivot_status?: string;
  elevation_deg?: { min: number; max: number };
}

export class TankController {
  readonly group = new THREE.Group();
  readonly box = new THREE.Box3();
  meta: TankMeta | null = null;

  private rootPivot: THREE.Object3D | null = null;
  private turretPivot: THREE.Object3D | null = null;
  private barrelPivot: THREE.Object3D | null = null;
  private hasSeparatedTurret = false;
  private hasSeparatedBarrel = false;

  yawDeg = 0;
  pitchDeg = 0;
  minPitch = -10;
  maxPitch = 25;

  async load(glbUrl: string, metaUrl?: string): Promise<TankMeta | null> {
    if (metaUrl) {
      try {
        const res = await fetch(metaUrl);
        if (res.ok) {
          this.meta = (await res.json()) as TankMeta;
          if (this.meta.elevation_deg) {
            this.minPitch = this.meta.elevation_deg.min;
            this.maxPitch = this.meta.elevation_deg.max;
          }
        }
      } catch {
        // Proceed cleanly without sidecar metadata
      }
    }

    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(glbUrl);
    const model = gltf.scene;

    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = 1.05;
          }
        }
      }
    });

    // Ground the hull in the model's own space, before parenting. The group may already be
    // placed on the terrain by now, so a world-space box would sink the tank by that height.
    model.updateMatrixWorld(true);
    this.box.setFromObject(model);
    if (isFinite(this.box.min.y)) {
      model.position.y -= this.box.min.y;
      model.updateMatrixWorld(true);
      this.box.setFromObject(model);
    }

    this.group.add(model);
    this.group.updateMatrixWorld(true);

    // Look up rig pivot empties exported by tank_pipeline.py
    const turretName = this.meta?.pivots?.turret ?? "PIVOT_Turret";
    const barrelName = this.meta?.pivots?.barrel ?? "PIVOT_Barrel";
    this.rootPivot = model;
    this.turretPivot = turretName ? model.getObjectByName(turretName) ?? null : null;
    this.barrelPivot = barrelName ? model.getObjectByName(barrelName) ?? null : null;
    this.hasSeparatedTurret = Boolean(this.turretPivot);
    this.hasSeparatedBarrel = Boolean(this.barrelPivot);

    return this.meta;
  }

  get canControlTurret(): boolean {
    return this.hasSeparatedTurret;
  }

  get canControlBarrel(): boolean {
    return this.hasSeparatedBarrel;
  }

  setYaw(deg: number): void {
    this.yawDeg = THREE.MathUtils.clamp(deg, -180, 180);
    const rad = THREE.MathUtils.degToRad(this.yawDeg);
    if (this.turretPivot) {
      this.turretPivot.rotation.y = rad;
    } else if (this.rootPivot) {
      // Fallback: gently rotate the tank on its display pad when mesh is fused
      this.rootPivot.rotation.y = rad;
    }
  }

  setPitch(deg: number): void {
    this.pitchDeg = THREE.MathUtils.clamp(deg, this.minPitch, this.maxPitch);
    if (this.barrelPivot) {
      this.barrelPivot.rotation.x = THREE.MathUtils.degToRad(this.pitchDeg);
    }
  }

  /** Convert normalized [0..1] hotspot coordinate into live world-space position. */
  getHotspotWorldPos(anchorNorm: [number, number, number], out = new THREE.Vector3()): THREE.Vector3 {
    // Recompute in local coordinates so rotating the fused display pad moves hotspots accurately
    const localBox = new THREE.Box3();
    if (this.rootPivot) {
      const prevRot = this.rootPivot.rotation.y;
      this.rootPivot.rotation.y = 0;
      this.group.updateMatrixWorld(true);
      localBox.setFromObject(this.group);
      this.rootPivot.rotation.y = prevRot;
      this.group.updateMatrixWorld(true);
    } else {
      localBox.copy(this.box);
    }

    const size = new THREE.Vector3();
    localBox.getSize(size);
    out.set(
      localBox.min.x + size.x * anchorNorm[0],
      localBox.min.y + size.y * anchorNorm[1],
      localBox.min.z + size.z * anchorNorm[2]
    );
    if (this.rootPivot && !this.hasSeparatedTurret) {
      out.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rootPivot.rotation.y);
    }
    return out;
  }
}
