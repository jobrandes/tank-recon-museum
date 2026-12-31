import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getTerrainHeight, type CircleCollider } from "./openWorld";

/**
 * Animates non-combat living WWII traffic in the countryside:
 * 1. P-51 Mustang flying a wide, slow figure-oval route overhead with banking
 * 2. WWII Supply Truck parked at the Supply Depot + a second truck driving a
 *    polite, slow logistics loop along the dirt road (pausing if the Sherman is near!)
 */
export class LivingWorld {
  readonly group = new THREE.Group();
  private planeGroup: THREE.Group | null = null;
  private planeInner: THREE.Group | null = null;
  private patrolTruck: THREE.Group | null = null;
  private roadAngle = 0.65; // radians along the dirt road loop
  readonly planePos = new THREE.Vector3(0, 50, 120);

  constructor(private colliders: CircleCollider[]) {
    this.group.name = "LivingWWIITraffic";
  }

  async load(): Promise<void> {
    const loader = new GLTFLoader();

    // 1. P-51 Mustang overhead flyover
    try {
      const gltf = await loader.loadAsync("/assets/aircraft/p51_mustang.glb");
      const raw = gltf.scene;
      raw.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = false;
        }
      });
      // Nose in exported GLB points along -Z; rotate inner wrapper Math.PI so +Z is forward for lookAt()
      this.planeInner = new THREE.Group();
      raw.rotation.y = Math.PI;
      this.planeInner.add(raw);

      this.planeGroup = new THREE.Group();
      this.planeGroup.add(this.planeInner);
      this.group.add(this.planeGroup);
    } catch (err) {
      console.warn("P-51 load skipped:", err);
    }

    // 2. Looping road convoy truck (the parked Depot supply truck is now drivable via VehicleManager!)
    try {
      const gltf = await loader.loadAsync("/assets/vehicles/heavy_truck.glb");
      const base = gltf.scene;
      base.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });

      // Looping road convoy truck (long axis in GLB is X -> rotate inner by -PI/2 so +Z is forward)
      const movingWrapper = new THREE.Group();
      const movingMesh = base.clone(true);
      movingMesh.rotation.y = -Math.PI / 2;
      movingWrapper.add(movingMesh);
      this.patrolTruck = movingWrapper;
      this.group.add(movingWrapper);
    } catch (err) {
      console.warn("Supply truck load skipped:", err);
    }
  }

  private sampleRoadPos(angle: number, out = new THREE.Vector3()): THREE.Vector3 {
    const r = 78 + 14 * Math.sin(angle * 2 + 0.5) + 9 * Math.cos(angle * 3 - 0.8);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    out.set(x, getTerrainHeight(x, z), z);
    return out;
  }

  update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    // 1. Update P-51 Mustang wide scenic loop overhead
    if (this.planeGroup && this.planeInner) {
      const omega = 0.175; // ~36 seconds per wide circuit
      const t = elapsed * omega;
      const calcPos = (tau: number, out: THREE.Vector3) => {
        const x = Math.cos(tau) * 126;
        const z = Math.sin(tau) * 104 + Math.sin(tau * 2) * 18;
        const y = 44 + Math.sin(tau * 2 + 0.6) * 4.5;
        return out.set(x, y, z);
      };

      calcPos(t, this.planePos);
      const ahead = calcPos(t + 0.04, new THREE.Vector3());
      this.planeGroup.position.copy(this.planePos);
      this.planeGroup.lookAt(ahead);
      // Graceful inward wing bank on turns
      this.planeInner.rotation.z = -0.34 - Math.cos(t * 2) * 0.12;
    }

    // 2. Update road supply truck along the dirt road loop
    if (this.patrolTruck) {
      const cur = this.sampleRoadPos(this.roadAngle);
      const distToPlayer = Math.hypot(cur.x - playerPos.x, cur.z - playerPos.z);
      // Politely yield / pause when the Sherman drives close!
      const speedRad = distToPlayer < 13.5 ? 0 : 0.058; // ~4.6 m/s (~17 km/h)
      this.roadAngle = (this.roadAngle + speedRad * dt) % (Math.PI * 2);

      const pos = this.sampleRoadPos(this.roadAngle);
      const next = this.sampleRoadPos(this.roadAngle + 0.025);
      this.patrolTruck.position.copy(pos);
      this.patrolTruck.lookAt(next);
    }
  }
}
