import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getTerrainHeight, getSurfaceKind, VILLAGE_CROSSROADS, type CircleCollider } from "./openWorld";
import type { DustParticles } from "./dustParticles";
import { makeContactShadow, collectWheelNodes, type WheelRig } from "./contactShadow";

interface ConvoyTruck {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  curveLength: number;
  u: number;
  speedMps: number;
  targetCruiseMps: number;
  heading: number;
  pitch: number;
  roll: number;
  pos: THREE.Vector3;
  wheelRig: WheelRig;
}

function makePropBlurDisc(radius = 1.42): THREE.Mesh {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  // Soft circular spinning blade blur with 4 faint streaked arcs
  const ring = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  ring.addColorStop(0, "rgba(215, 212, 198, 0.28)");
  ring.addColorStop(0.55, "rgba(195, 196, 188, 0.16)");
  ring.addColorStop(0.88, "rgba(240, 212, 118, 0.22)"); // faint yellow prop tip ring!
  ring.addColorStop(1, "rgba(240, 212, 118, 0)");
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  for (let b = 0; b < 4; b++) {
    const a = (b * Math.PI) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const bladeGrad = ctx.createLinearGradient(0, -18, 0, 18);
    bladeGrad.addColorStop(0, "rgba(40,42,40,0)");
    bladeGrad.addColorStop(0.5, "rgba(38,40,36,0.34)");
    bladeGrad.addColorStop(1, "rgba(40,42,40,0)");
    ctx.fillStyle = bladeGrad;
    ctx.fillRect(size * 0.08, -18, size * 0.39, 36);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  disc.name = "PropBlurDisc";
  return disc;
}

const outerLoopPt = (deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  const r = 205 + 22 * Math.sin(a * 2 - 0.4) + 14 * Math.cos(a * 3 + 0.6);
  return [Math.cos(a) * r, Math.sin(a) * r];
};

function makeRoadCurve(pts: Array<[number, number]>): THREE.CatmullRomCurve3 {
  const vecs = pts.map(([x, z]) => new THREE.Vector3(x, getTerrainHeight(x, z), z));
  return new THREE.CatmullRomCurve3(vecs, true, "centripetal", 0.45);
}

/**
 * Animates non-combat living WWII traffic in the Normandy countryside:
 * 1. P-51 Mustang flying a wide, slow figure-oval route overhead with banking
 * 2. Two ambient AI Supply Trucks looping smoothly along the connected road network
 *    past Farmhouse HQ, Village Crossroads, Supply Depot, and East Timber Bridge—
 *    yielding gently when the player stands near/in front, kicking up faint tire dust,
 *    and producing a subtle passing diesel hum.
 */
export class LivingWorld {
  readonly group = new THREE.Group();
  private planeGroup: THREE.Group | null = null;
  private planeInner: THREE.Group | null = null;
  private planePropMesh: THREE.Object3D | null = null;
  private planePropDisc: THREE.Mesh | null = null;
  private convoys: ConvoyTruck[] = [];
  readonly planePos = new THREE.Vector3(0, 50, 120);
  private readonly _planeAhead = new THREE.Vector3();
  nearestConvoyDist = 999;

  constructor(_colliders: CircleCollider[], private dust?: DustParticles) {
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
      // Nose/propeller in exported GLB points along +Z, matching lookAt(ahead)
      this.planeInner = new THREE.Group();
      raw.rotation.y = 0;
      this.planeInner.add(raw);

      // Hook for separate propeller node if split in Blender later (currently single-mesh GLB)
      raw.traverse((o) => {
        if (!this.planePropMesh && o instanceof THREE.Mesh && /(prop|blade|spinner)/i.test(o.name)) {
          this.planePropMesh = o;
        }
      });

      // Add translucent spinning prop-disc blur right at the P-51 propeller plane
      this.planePropDisc = makePropBlurDisc(1.42);
      this.planePropDisc.position.set(0.02, 0.51, 4.56);
      this.planeInner.add(this.planePropDisc);

      this.planeGroup = new THREE.Group();
      this.planeGroup.add(this.planeInner);
      this.group.add(this.planeGroup);
    } catch (err) {
      console.warn("P-51 load skipped:", err);
    }

    // 2. Two ambient AI GMC CCKW 6×6 Supply Trucks looping along the connected road network
    try {
      const gltf = await loader.loadAsync("/assets/vehicles/gmc_cckw.glb");
      const base = gltf.scene;
      base.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });

      const vx = VILLAGE_CROSSROADS.x;
      const vz = VILLAGE_CROSSROADS.z;

      // Convoy 1: Village Crossroads -> East Valley -> Supply Depot -> East Timber Bridge -> SE Spur -> Outer South -> Village S Ave
      const routeA = makeRoadCurve([
        [vx, vz],
        [-102, 23],
        [-56, 22],
        [0, 12],
        [26, -12],
        [51, -29],
        [65, -2],
        [78, 21],
        [89, 21],
        [104, 21],
        [130, 21],
        [148, 76],
        [165, 132],
        outerLoopPt(42),
        outerLoopPt(58),
        outerLoopPt(74),
        outerLoopPt(90),
        outerLoopPt(106),
        outerLoopPt(122),
        [-146, 178],
        [-147, 102],
      ]);

      // Convoy 2: Farmhouse HQ Yard Road -> NW Road -> Village Crossroads -> Village N Ave -> Outer NW/N/NE -> Depot NE Spur -> Central Clearing
      const routeB = makeRoadCurve([
        [-18, -56],
        [-46, -39],
        [-74, -22],
        [-105, -2],
        [-120, 22],
        [vx, vz],
        [-145, -18],
        [-138, -68],
        [-135, -118],
        [-132, -168],
        outerLoopPt(-126),
        outerLoopPt(-108),
        outerLoopPt(-90),
        outerLoopPt(-72),
        outerLoopPt(-54),
        outerLoopPt(-42),
        [152, -136],
        [100, -84],
        [51, -29],
        [24, -8],
        [0, 12],
        [-3, -24],
        [-10, -45],
      ]);

      const specs = [
        { curve: routeA, startU: 0.08, cruiseMps: 5.2 }, // starts entering valley toward bridge
        { curve: routeB, startU: 0.03, cruiseMps: 4.8 }, // starts rolling past Farmhouse HQ toward Village
      ];

      for (const spec of specs) {
        const wrapper = new THREE.Group();
        const mesh = base.clone(true);
        // Normalized gmc_cckw.glb already faces +Z forward
        mesh.rotation.y = 0;
        wrapper.add(mesh);
        wrapper.add(makeContactShadow(1.55, 3.85, 0.58, 0.035));
        this.group.add(wrapper);

        const p = spec.curve.getPointAt(spec.startU);
        const truck: ConvoyTruck = {
          group: wrapper,
          curve: spec.curve,
          curveLength: spec.curve.getLength(),
          u: spec.startU,
          speedMps: spec.cruiseMps,
          targetCruiseMps: spec.cruiseMps,
          heading: 0,
          pitch: 0,
          roll: 0,
          pos: new THREE.Vector3(p.x, getTerrainHeight(p.x, p.z), p.z),
          wheelRig: collectWheelNodes(mesh),
        };
        this.syncTruckTransform(truck, 1.0);
        this.convoys.push(truck);
      }
    } catch (err) {
      console.warn("Supply truck convoy load skipped:", err);
    }
  }

  private syncTruckTransform(truck: ConvoyTruck, dt: number): void {
    const p = truck.curve.getPointAt(truck.u);
    const tangent = truck.curve.getTangentAt((truck.u + 0.002) % 1);
    const targetHeading = Math.atan2(tangent.x, tangent.z);

    let diff = targetHeading - truck.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    truck.heading += diff * Math.min(1, dt * 6.5);

    const fx = Math.sin(truck.heading);
    const fz = Math.cos(truck.heading);
    const rx = Math.cos(truck.heading);
    const rz = -Math.sin(truck.heading);

    const halfLen = 2.6;
    const halfWid = 1.05;
    const hFL = getTerrainHeight(p.x + fx * halfLen + rx * halfWid, p.z + fz * halfLen + rz * halfWid);
    const hFR = getTerrainHeight(p.x + fx * halfLen - rx * halfWid, p.z + fz * halfLen - rz * halfWid);
    const hRL = getTerrainHeight(p.x - fx * halfLen + rx * halfWid, p.z - fz * halfLen + rz * halfWid);
    const hRR = getTerrainHeight(p.x - fx * halfLen - rx * halfWid, p.z - fz * halfLen - rz * halfWid);

    const avgH = (hFL + hFR + hRL + hRR) * 0.25;
    const targetPitch = -Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, halfLen * 2);
    const targetRoll = Math.atan2((hFL + hRL) * 0.5 - (hFR + hRR) * 0.5, halfWid * 2);

    const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
    truck.pos.set(p.x, THREE.MathUtils.lerp(truck.pos.y, avgH, alpha), p.z);
    truck.pitch = THREE.MathUtils.lerp(truck.pitch, THREE.MathUtils.clamp(targetPitch, -0.35, 0.35), alpha);
    truck.roll = THREE.MathUtils.lerp(truck.roll, THREE.MathUtils.clamp(targetRoll, -0.32, 0.32), alpha);

    truck.group.position.copy(truck.pos);
    truck.group.rotation.order = "YXZ";
    truck.group.rotation.set(truck.pitch, truck.heading, truck.roll);
  }

  /**
   * Gentle soft collision push against active moving convoy trucks so the player can't walk inside them.
   */
  collideCircle(pos: THREE.Vector3, radius: number): void {
    const truckR = 2.65;
    for (const truck of this.convoys) {
      const dx = pos.x - truck.pos.x;
      const dz = pos.z - truck.pos.z;
      const minD = radius + truckR;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        pos.x += (dx / d) * (minD - d);
        pos.z += (dz / d) * (minD - d);
      }
    }
  }

  update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    // 1. Update P-51 Mustang wide scenic loop overhead
    if (this.planeGroup && this.planeInner) {
      const omega = 0.175;
      const t = elapsed * omega;
      const calcPos = (tau: number, out: THREE.Vector3) => {
        const x = Math.cos(tau) * 126;
        const z = Math.sin(tau) * 104 + Math.sin(tau * 2) * 18;
        const y = 44 + Math.sin(tau * 2 + 0.6) * 4.5;
        return out.set(x, y, z);
      };

      calcPos(t, this.planePos);
      const ahead = calcPos(t + 0.04, this._planeAhead);
      this.planeGroup.position.copy(this.planePos);
      this.planeGroup.lookAt(ahead);
      // Graceful inward wing bank on turns + continuous high-RPM propeller/blur spin
      this.planeInner.rotation.z = -0.34 - Math.cos(t * 2) * 0.12;
      if (this.planePropMesh) {
        this.planePropMesh.rotation.z += dt * 42;
      }
      if (this.planePropDisc) {
        this.planePropDisc.rotation.z += dt * 36;
        (this.planePropDisc.material as THREE.MeshBasicMaterial).opacity =
          0.62 + Math.sin(elapsed * 28) * 0.1;
      }
    }

    // 2. Update ambient AI Supply Truck convoys
    let minDist = 999;
    for (let i = 0; i < this.convoys.length; i++) {
      const truck = this.convoys[i];
      const dx = playerPos.x - truck.pos.x;
      const dz = playerPos.z - truck.pos.z;
      const distToPlayer = Math.hypot(dx, dz);
      minDist = Math.min(minDist, distToPlayer);

      // Determine if player is right in front of the truck (or very close alongside)
      const fx = Math.sin(truck.heading);
      const fz = Math.cos(truck.heading);
      const forwardDot = distToPlayer > 0.01 ? (dx * fx + dz * fz) / distToPlayer : 1;
      const playerAhead = distToPlayer < 16.5 && forwardDot > 0.25;
      const playerClose = distToPlayer < 7.2;

      // Also yield politely to the other convoy truck if meeting at Village Crossroads / Depot
      let otherAhead = false;
      for (let j = 0; j < this.convoys.length; j++) {
        if (i === j) continue;
        const other = this.convoys[j];
        const ox = other.pos.x - truck.pos.x;
        const oz = other.pos.z - truck.pos.z;
        const od = Math.hypot(ox, oz);
        if (od < 13 && (ox * fx + oz * fz) / Math.max(od, 0.01) > 0.35) {
          otherAhead = true;
          break;
        }
      }

      const targetSpeed = playerAhead || playerClose || otherAhead ? 0 : truck.targetCruiseMps;
      // Gentle braking/acceleration feel
      const accel = targetSpeed < truck.speedMps ? 3.8 : 2.1;
      truck.speedMps = THREE.MathUtils.lerp(truck.speedMps, targetSpeed, Math.min(1, dt * accel));
      if (truck.speedMps < 0.08 && targetSpeed === 0) truck.speedMps = 0;

      truck.u = (truck.u + (truck.speedMps * dt) / truck.curveLength) % 1;
      this.syncTruckTransform(truck, dt);

      // Spin separate wheel nodes if split in Blender later (safe no-op for merged GLB)
      if (truck.wheelRig.spinNodes.length > 0 && truck.speedMps > 0.01) {
        const wheelSpin = (truck.speedMps * dt) / 0.52;
        for (const w of truck.wheelRig.spinNodes) {
          w.rotation.x += wheelSpin;
        }
      }

      // Faint tire dust behind moving convoy rear wheels (only when moving forward & near camera/world)
      if (this.dust && truck.speedMps > 1.2 && distToPlayer < 185) {
        const surf = getSurfaceKind(truck.pos.x, truck.pos.z);
        this.dust.emitFromTracks(
          dt,
          truck.pos,
          truck.heading,
          truck.speedMps,
          surf,
          0.96,
          3.25,
          0.55,
          `convoy-${i}`
        );
      }
    }
    this.nearestConvoyDist = minDist;
  }
}
