import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  OpenWorld,
  WORLD_HALF,
  getTerrainHeight,
  getSurfaceKind,
} from "../world/openWorld";
import { DustParticles } from "../world/dustParticles";
import { TrackMarks } from "../world/trackMarks";
import { makeContactShadow, collectWheelNodes, type WheelRig } from "../world/contactShadow";
import { buildWillysJeep, tryUpgradeWillysJeep } from "./willysJeep";

export type VehicleId = "jeep" | "sherman" | "truck";
export type VehicleRole = "primary_transport" | "armor_showcase" | "supply_truck";
export type VehicleCameraMode = "chase" | "hatch" | "orbit";
export type SurfaceKind = "bridge" | "mud" | "road" | "stream" | "meadow";

export const VEHICLE_ORDER: readonly VehicleId[] = ["jeep", "sherman", "truck"];
export const PRIMARY_TRANSPORT_ID: VehicleId = "jeep";

export interface VehicleProfile {
  id: VehicleId;
  role: VehicleRole;
  displayName: string;
  enterLabel: string;
  shortLabel: string;
  colorHex: string;
  maxForward: number;   // m/s
  maxReverse: number;   // m/s
  accel: number;        // m/s^2
  brakeDecel: number;   // m/s^2 (active reverse/down braking while moving forward)
  handbrakeDecel: number; // m/s^2 (Space crisp brake/handbrake)
  coastDrag: number;    // m/s^2
  turnRate: number;     // rad/s
  pivotInPlace: boolean;
  pivotTurnRate: number;
  halfLen: number;
  halfWid: number;
  colliderRadius: number;
  interactRadius: number;
  exitSideOffset: number;
  chaseDist: number;
  chaseHeight: number;
  chaseLookAhead: number;
  chaseLookY: number;
  hatchEyeOffset: [number, number, number];
  hatchLookOffset: [number, number, number];
  hasTracks: boolean;
  dustScale: number;
  spawn: { x: number; z: number; heading: number };
}

export const VEHICLE_PROFILES: Record<VehicleId, VehicleProfile> = {
  jeep: {
    id: "jeep",
    role: "primary_transport",
    displayName: "Willys MB Jeep",
    enterLabel: "Drive Willys MB Jeep",
    shortLabel: "Jeep",
    colorHex: "#f1c764",
    maxForward: 20.5, // ~74 km/h — primary everyday transport, fast & nimble!
    maxReverse: 8.6,
    accel: 13.4,
    brakeDecel: 26.0,
    handbrakeDecel: 34.0,
    coastDrag: 5.0,
    turnRate: 2.3,
    pivotInPlace: false,
    pivotTurnRate: 0,
    halfLen: 1.45,
    halfWid: 0.72,
    colliderRadius: 1.55,
    interactRadius: 5.0,
    exitSideOffset: -2.15,
    chaseDist: 7.4,
    chaseHeight: 3.0,
    chaseLookAhead: 3.2,
    chaseLookY: 1.35,
    hatchEyeOffset: [0.32, 1.74, 0.14],
    hatchLookOffset: [0.32, 1.54, 16],
    hasTracks: false,
    dustScale: 0.62,
    spawn: { x: -11.5, z: -61.5, heading: 2.35 },
  },
  sherman: {
    id: "sherman",
    role: "armor_showcase",
    displayName: "M4A3(76)W Sherman",
    enterLabel: "Enter Sherman",
    shortLabel: "Sherman",
    colorHex: "#9fb380",
    maxForward: 11.6, // ~42 km/h
    maxReverse: 4.9,
    accel: 6.2,
    brakeDecel: 16.0,
    handbrakeDecel: 21.0,
    coastDrag: 3.1,
    turnRate: 1.18,
    pivotInPlace: true,
    pivotTurnRate: 0.86,
    halfLen: 2.6,
    halfWid: 1.45,
    colliderRadius: 2.65,
    interactRadius: 6.4,
    exitSideOffset: -3.7,
    chaseDist: 13.8,
    chaseHeight: 5.4,
    chaseLookAhead: 3.8,
    chaseLookY: 2.35,
    hatchEyeOffset: [0, 4.45, -0.35],
    hatchLookOffset: [0, 3.8, 18],
    hasTracks: true,
    dustScale: 1.0,
    spawn: { x: 1.5, z: -50.5, heading: Math.PI - 0.35 },
  },
  truck: {
    id: "truck",
    role: "supply_truck",
    displayName: "GMC CCKW 6×6",
    enterLabel: "Drive GMC CCKW 6×6",
    shortLabel: "CCKW",
    colorHex: "#d49b62",
    maxForward: 15.0, // ~54 km/h — heavy 6×6, torquey yet genuinely drivable!
    maxReverse: 5.8,
    accel: 7.4,
    brakeDecel: 18.5,
    handbrakeDecel: 24.0,
    coastDrag: 3.2,
    turnRate: 1.02,
    pivotInPlace: false,
    pivotTurnRate: 0,
    halfLen: 3.1,
    halfWid: 1.15,
    colliderRadius: 2.85,
    interactRadius: 6.2,
    exitSideOffset: -3.2,
    chaseDist: 14.6,
    chaseHeight: 5.9,
    chaseLookAhead: 4.0,
    chaseLookY: 2.4,
    hatchEyeOffset: [0.42, 2.58, 1.1],
    hatchLookOffset: [0.42, 2.2, 18],
    hasTracks: false,
    dustScale: 0.85,
    spawn: { x: 41.5, z: -35.5, heading: 0.65 },
  },
};

export interface ManagedVehicle {
  profile: VehicleProfile;
  group: THREE.Group;
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  displaySpeedKmh: number;
  pitch: number;
  roll: number;
  surface: SurfaceKind;
  steerAngle: number;
  wheelRig: WheelRig;
}

/**
 * Unified "Fortnite-Style" Vehicle Sandbox Manager:
 * - Holds all parked/drivable vehicles (M4A3(76)W Sherman, Willys Jeep, Supply Truck)
 * - Each vehicle persists wherever the player parked it
 * - Distinct handling, acceleration, turning circle, dust, tracks & chase camera
 * - Dynamic collision between player vehicles, terrain props, and each other
 */
export class VehicleManager {
  readonly vehicles = new Map<VehicleId, ManagedVehicle>();
  readonly fleetGroup = new THREE.Group();
  activeId: VehicleId | null = null;
  cameraMode: VehicleCameraMode = "chase";

  private chaseCamPos = new THREE.Vector3(0, 6, -13);
  private chaseLookTarget = new THREE.Vector3(0, 2, 0);
  // Reusable scratch vectors to eliminate per-frame GC allocations on mobile
  private readonly _camDesired = new THREE.Vector3();
  private readonly _camTarget = new THREE.Vector3();
  private readonly _eyeOffset = new THREE.Vector3();
  private readonly _lookOffset = new THREE.Vector3();
  private readonly _delta = new THREE.Vector3();

  constructor(
    private shermanGroup: THREE.Group,
    private world: OpenWorld,
    private dust: DustParticles,
    private tracks?: TrackMarks
  ) {
    this.fleetGroup.name = "DrivableFleet";

    // Register Willys MB Jeep first as the primary everyday player transport
    const jeepHolder = new THREE.Group();
    jeepHolder.add(buildWillysJeep());
    jeepHolder.add(makeContactShadow(1.05, 1.95, 0.56, 0.032));
    this.fleetGroup.add(jeepHolder);
    const jeep = this.createEntry("jeep", jeepHolder);
    this.vehicles.set("jeep", jeep);

    // Register M4A3(76)W Sherman (mesh is loaded externally by TankController)
    shermanGroup.add(makeContactShadow(1.95, 3.45, 0.62, 0.032));
    const sherman = this.createEntry("sherman", shermanGroup);
    this.vehicles.set("sherman", sherman);

    // Placeholder group for GMC CCKW 6×6 Supply Truck
    const truckHolder = new THREE.Group();
    truckHolder.add(makeContactShadow(1.55, 3.85, 0.58, 0.032));
    this.fleetGroup.add(truckHolder);
    const truck = this.createEntry("truck", truckHolder);
    this.vehicles.set("truck", truck);
  }

  private createEntry(id: VehicleId, group: THREE.Group): ManagedVehicle {
    const p = VEHICLE_PROFILES[id];
    const v: ManagedVehicle = {
      profile: p,
      group,
      pos: new THREE.Vector3(p.spawn.x, getTerrainHeight(p.spawn.x, p.spawn.z), p.spawn.z),
      heading: p.spawn.heading,
      speed: 0,
      displaySpeedKmh: 0,
      pitch: 0,
      roll: 0,
      surface: getSurfaceKind(p.spawn.x, p.spawn.z),
      steerAngle: 0,
      wheelRig: collectWheelNodes(group),
    };
    this.syncTransform(v, 1.0);
    return v;
  }

  /** Load optional/external GLB models (Supply Truck GLB + optional Willys Jeep GLB upgrade). */
  async loadModels(): Promise<void> {
    const loader = new GLTFLoader();

    // Load WWII GMC CCKW 2½-ton 6×6 GLB into the truck holder (already normalized +Z forward, Z=0)
    try {
      const gltf = await loader.loadAsync("/assets/vehicles/gmc_cckw.glb");
      const raw = gltf.scene;
      raw.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      raw.rotation.y = 0;
      const truck = this.vehicles.get("truck")!;
      truck.group.clear();
      truck.group.add(raw);
      truck.group.add(makeContactShadow(1.55, 3.85, 0.58, 0.032));
      truck.wheelRig = collectWheelNodes(raw);
      this.syncTransform(truck, 1.0);
    } catch (err) {
      console.warn("Supply truck GLB failed to load:", err);
    }

    // Auto-upgrade hook in willysJeep.ts: keeps placeholder Jeep until real willys_jeep.glb is present
    const jeep = this.vehicles.get("jeep")!;
    if (await tryUpgradeWillysJeep(jeep.group, loader)) {
      jeep.group.add(makeContactShadow(1.05, 1.95, 0.56, 0.032));
      jeep.wheelRig = collectWheelNodes(jeep.group);
      this.syncTransform(jeep, 1.0);
    }
  }

  resetAllToSpawns(): void {
    for (const v of this.vehicles.values()) {
      v.pos.set(v.profile.spawn.x, getTerrainHeight(v.profile.spawn.x, v.profile.spawn.z), v.profile.spawn.z);
      v.heading = v.profile.spawn.heading;
      v.speed = 0;
      v.displaySpeedKmh = 0;
      v.pitch = 0;
      v.roll = 0;
      v.steerAngle = 0;
      this.syncTransform(v, 1.0);
    }
    this.dust.clear();
    this.tracks?.clear();
  }

  get active(): ManagedVehicle | null {
    return this.activeId ? this.vehicles.get(this.activeId) ?? null : null;
  }

  get all(): ManagedVehicle[] {
    return VEHICLE_ORDER.map((id) => this.vehicles.get(id)!).filter(Boolean);
  }

  getPrimaryTransport(): ManagedVehicle {
    return this.vehicles.get(PRIMARY_TRANSPORT_ID)!;
  }

  getVehicle(id: VehicleId): ManagedVehicle {
    return this.vehicles.get(id)!;
  }

  /** Place every vehicle cleanly on terrain at its spawn point when entering the open world. */
  ensureShermanInWorld(): void {
    const sherman = this.vehicles.get("sherman")!;
    if (sherman.group.parent !== this.fleetGroup) {
      // Leave Sherman in scene root (managed by TankController) but sync transform cleanly
    }
    this.syncTransform(sherman, 1.0);
  }

  enter(id: VehicleId, currentCamPos: THREE.Vector3, currentCamTarget: THREE.Vector3): ManagedVehicle {
    const v = this.vehicles.get(id)!;
    this.activeId = id;
    this.cameraMode = "chase";
    v.speed = 0;
    this.chaseCamPos.copy(currentCamPos);
    this.chaseLookTarget.copy(currentCamTarget);
    return v;
  }

  exit(): { vehicle: ManagedVehicle; exitPos: THREE.Vector3; exitYaw: number } | null {
    const v = this.active;
    if (!v) return null;
    v.speed = 0;
    v.displaySpeedKmh = 0;
    this.activeId = null;

    const rx = Math.cos(v.heading);
    const rz = -Math.sin(v.heading);
    // Try driver-side door first, fall back to passenger side if near a collider
    let sideSign = 1;
    const tryPos = (sign: number) => ({
      x: v.pos.x + rx * v.profile.exitSideOffset * sign,
      z: v.pos.z + rz * v.profile.exitSideOffset * sign,
    });
    const left = tryPos(1);
    const blocked = this.world.colliders.some(
      (c) => Math.hypot(left.x - c.x, left.z - c.z) < c.radius + 0.65
    );
    if (blocked) sideSign = -1;
    const chosen = tryPos(sideSign);
    return {
      vehicle: v,
      exitPos: new THREE.Vector3(chosen.x, getTerrainHeight(chosen.x, chosen.z), chosen.z),
      exitYaw: v.heading,
    };
  }

  /** Nearest drivable vehicle within interaction distance (slightly favors Willys MB Jeep as primary transport). */
  findNearestInteractable(playerPos: THREE.Vector3): ManagedVehicle | null {
    let best: ManagedVehicle | null = null;
    let bestScore = Infinity;
    for (const v of this.all) {
      const d = Math.hypot(playerPos.x - v.pos.x, playerPos.z - v.pos.z);
      if (d <= v.profile.interactRadius) {
        const bias = v.profile.id === PRIMARY_TRANSPORT_ID ? -0.75 : 0;
        const score = d + bias;
        if (score < bestScore) {
          best = v;
          bestScore = score;
        }
      }
    }
    return best;
  }

  /** Nearest parked vehicle adjacent to the currently driven vehicle for quick swap prompts. */
  findNearbySwapVehicle(current: ManagedVehicle): ManagedVehicle | null {
    let best: ManagedVehicle | null = null;
    let bestDist = Infinity;
    for (const other of this.all) {
      if (other.profile.id === current.profile.id) continue;
      const d = Math.hypot(current.pos.x - other.pos.x, current.pos.z - other.pos.z);
      const reach = current.profile.colliderRadius + other.profile.interactRadius + 1.6;
      if (d <= reach && d < bestDist) {
        bestDist = d;
        best = other;
      }
    }
    return best;
  }

  cycleCameraMode(): VehicleCameraMode {
    const order: VehicleCameraMode[] = ["chase", "hatch", "orbit"];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    return this.cameraMode;
  }

  /** Resolve a walking player's circle collision against ALL parked vehicles. */
  collideFootWithVehicles(footPos: THREE.Vector3, footRadius = 0.48): void {
    for (const v of this.vehicles.values()) {
      const dx = footPos.x - v.pos.x;
      const dz = footPos.z - v.pos.z;
      const minD = v.profile.colliderRadius + footRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        footPos.x += (dx / d) * (minD - d);
        footPos.z += (dz / d) * (minD - d);
      }
    }
  }

  resetActiveToSpawn(): void {
    const v = this.active;
    if (!v) return;
    v.pos.set(v.profile.spawn.x, getTerrainHeight(v.profile.spawn.x, v.profile.spawn.z), v.profile.spawn.z);
    v.heading = v.profile.spawn.heading;
    v.speed = 0;
    v.displaySpeedKmh = 0;
    v.pitch = 0;
    v.roll = 0;
    this.syncTransform(v, 1.0);
  }

  updateActive(
    dt: number,
    keys: Set<string>,
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    stick?: { x: number; y: number }
  ): ManagedVehicle | null {
    const v = this.active;
    if (!v) return null;
    const p = v.profile;

    const keyFwd =
      (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
      (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const keyTurn =
      (keys.has("a") || keys.has("arrowleft") ? 1 : 0) -
      (keys.has("d") || keys.has("arrowright") ? 1 : 0);
    const fwdInput = Math.abs(stick?.y ?? 0) > 0.12 ? (stick?.y ?? 0) : keyFwd;
    const turnInput = Math.abs(stick?.x ?? 0) > 0.12 ? -(stick?.x ?? 0) : keyTurn;
    const handbrake = keys.has(" ");

    v.surface = getSurfaceKind(v.pos.x, v.pos.z);

    // Distinct mud/stream resistance per vehicle type:
    // Sherman VVSS tracks & GMC 6×6 AWD handle mud much better than light Jeep!
    const mudMult = p.id === "sherman" ? 0.58 : p.id === "truck" ? 0.56 : 0.48;
    const surfaceMaxMult =
      v.surface === "mud"
        ? mudMult
        : v.surface === "stream"
        ? p.id === "sherman"
          ? 0.68
          : p.id === "truck"
          ? 0.6
          : 0.52
        : v.surface === "road"
        ? 1.06
        : 0.96;
    const drag =
      v.surface === "mud"
        ? p.coastDrag * 1.65
        : v.surface === "stream"
        ? p.coastDrag * 1.35 + Math.abs(v.speed) * 0.16
        : p.coastDrag;

    // Heavy 6×6 torque curve: strong low-end pull off the line & on hills, tapering gently near top speed
    const maxFwdTarget = p.maxForward * surfaceMaxMult;
    const maxRevTarget = p.maxReverse * surfaceMaxMult;
    const speedRatio = Math.min(1, Math.abs(v.speed) / Math.max(0.1, maxFwdTarget));
    const torqueMult = p.id === "truck" ? 1.34 - 0.4 * speedRatio : 1.08 - 0.14 * speedRatio;

    if (handbrake) {
      const brakeForce = p.handbrakeDecel;
      if (Math.abs(v.speed) <= brakeForce * dt) v.speed = 0;
      else v.speed -= Math.sign(v.speed) * brakeForce * dt;
    } else if (fwdInput > 0) {
      if (v.speed < -0.15) {
        // Active braking when pressing forward while reversing
        v.speed = Math.min(0, v.speed + p.brakeDecel * dt);
      } else {
        v.speed = Math.min(maxFwdTarget, v.speed + p.accel * torqueMult * fwdInput * dt);
      }
    } else if (fwdInput < 0) {
      if (v.speed > 0.15) {
        // Responsive active braking when pressing reverse/down while moving forward
        v.speed = Math.max(0, v.speed - p.brakeDecel * dt);
      } else {
        v.speed = Math.max(-maxRevTarget, v.speed - p.accel * 0.9 * Math.abs(fwdInput) * dt);
      }
    } else {
      if (Math.abs(v.speed) <= drag * dt) v.speed = 0;
      else v.speed -= Math.sign(v.speed) * drag * dt;
    }

    // Steering feel: Sherman neutral-pivots; Jeep & Truck turn proportionally to speed
    // Faster steering self-return on the Willys MB Jeep when centering the wheel
    const steerLerpRate =
      p.id === "jeep" ? (Math.abs(turnInput) < 0.05 ? 16.5 : 11.5) : 9.5;
    const smoothSteer = THREE.MathUtils.lerp(
      v.steerAngle,
      turnInput,
      1 - Math.exp(-steerLerpRate * dt)
    );
    v.steerAngle = Math.abs(smoothSteer) < 0.002 && Math.abs(turnInput) < 0.05 ? 0 : smoothSteer;
    const dirSign = v.speed < -0.5 ? -1 : 1;

    if (p.pivotInPlace) {
      const turnRate = Math.abs(v.speed) > 0.6 ? p.turnRate : p.pivotTurnRate;
      v.heading += smoothSteer * turnRate * dirSign * dt;
    } else {
      const speedFactor = THREE.MathUtils.clamp(Math.abs(v.speed) / (p.id === "jeep" ? 2.6 : 3.4), 0, 1);
      // Slight high-speed steering damping on the nimble Jeep so it feels planted & controllable
      const hiSpeedDamp = p.id === "jeep" ? 1 - 0.22 * Math.min(1, Math.abs(v.speed) / p.maxForward) : 1;
      v.heading += smoothSteer * p.turnRate * speedFactor * hiSpeedDamp * dirSign * dt;
    }

    const fx = Math.sin(v.heading);
    const fz = Math.cos(v.heading);

    // Gentle steep-slope resistance on cliffs; Sherman & GMC 6×6 maintain solid hill-climb power,
    // and Jeep gets crisp reverse-escape forgiveness so it never stalls on hedgerow berms.
    const hHere = getTerrainHeight(v.pos.x, v.pos.z);
    const hAhead = getTerrainHeight(v.pos.x + fx * 2.5, v.pos.z + fz * 2.5);
    const slopeAhead = (hAhead - hHere) / 2.5; // positive uphill
    const slopeThreshold = p.id === "sherman" ? 0.32 : p.id === "truck" ? 0.3 : 0.28;
    if (v.speed > 0 && slopeAhead > slopeThreshold) {
      const gradeScale = p.id === "truck" ? 0.62 : p.id === "sherman" ? 0.55 : 0.78;
      const gradeDrag = Math.min(0.28, (slopeAhead - slopeThreshold) * gradeScale);
      v.speed *= 1 - gradeDrag * dt * 1.45;
      if (fwdInput > 0) {
        const climbFloor = p.id === "truck" ? 4.4 : p.id === "sherman" ? 3.8 : 5.4;
        v.speed = Math.max(v.speed, Math.min(maxFwdTarget, climbFloor));
      }
    } else if (fwdInput === 0 && Math.abs(v.speed) > 0.05 && Math.abs(slopeAhead) > 0.06) {
      // Gentle hill-hold deceleration so parked/coasting vehicles don't feel floaty on slopes
      const holdDecel = p.id === "jeep" ? 9.5 : 7.5;
      if (Math.abs(v.speed) <= holdDecel * dt) v.speed = 0;
      else v.speed -= Math.sign(v.speed) * holdDecel * dt;
    } else if (fwdInput < 0 && slopeAhead > 0.22 && v.speed < 0) {
      // Smooth downhill reverse recovery off steep embankments
      v.speed = Math.min(v.speed, -Math.min(maxRevTarget, 4.2));
    }

    v.pos.x += fx * v.speed * dt;
    v.pos.z += fz * v.speed * dt;

    // Wide soft outer terrain edge guard (no inner circle invisible wall!)
    const edgeLimit = WORLD_HALF - 16;
    if (Math.abs(v.pos.x) > edgeLimit) {
      v.pos.x = Math.sign(v.pos.x) * edgeLimit;
      v.speed *= 0.72;
    }
    if (Math.abs(v.pos.z) > edgeLimit) {
      v.pos.z = Math.sign(v.pos.z) * edgeLimit;
      v.speed *= 0.72;
    }

    // Collide against world trees/boulders/buildings/crates (2 passes prevent corner wedging)
    // Jeep glances along obstacles with gentle speed preservation so recovery feels nimble.
    const colRetain = p.id === "jeep" ? 0.68 : 0.5;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.world.colliders) {
        const dx = v.pos.x - c.x;
        const dz = v.pos.z - c.z;
        const minD = p.colliderRadius + c.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          const push = minD - d;
          v.pos.x += nx * push;
          v.pos.z += nz * push;
          if (pass === 0) {
            const headOn = Math.abs(nx * fx + nz * fz);
            v.speed *= THREE.MathUtils.lerp(0.86, colRetain, headOn);
          }
        }
      }
    }

    // Collide against other parked vehicles
    for (const other of this.vehicles.values()) {
      if (other.profile.id === v.profile.id) continue;
      const dx = v.pos.x - other.pos.x;
      const dz = v.pos.z - other.pos.z;
      const minD = p.colliderRadius + other.profile.colliderRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        v.pos.x += (dx / d) * push;
        v.pos.z += (dz / d) * push;
        v.speed *= 0.42;
      }
    }

    this.syncTransform(v, dt);

    // Emit dust plumes strictly behind rear wheels/treads while driving forward + tracks for Sherman
    const wheelHalfWidth = p.id === "jeep" ? 0.68 : p.id === "truck" ? 0.96 : 1.38;
    const rearOffset = p.id === "jeep" ? 1.95 : p.id === "truck" ? 3.25 : 3.55;
    const plumeScale = p.id === "jeep" ? 0.45 : p.id === "truck" ? 0.78 : 1.0;
    if (v.surface === "stream" && Math.abs(v.speed) > 0.55) {
      const frontSplashOffset = p.id === "jeep" ? 1.1 : p.id === "truck" ? 2.1 : 1.9;
      this.dust.emitWaterSplash(
        dt,
        v.pos,
        v.heading,
        Math.abs(v.speed),
        wheelHalfWidth,
        frontSplashOffset,
        p.id === "jeep" ? 0.72 : p.id === "truck" ? 0.95 : 1.1,
        p.id
      );
    }
    this.dust.emitFromTracks(
      dt,
      v.pos,
      v.heading,
      v.speed,
      v.surface,
      wheelHalfWidth,
      rearOffset,
      plumeScale,
      p.id
    );
    if (p.hasTracks) {
      this.tracks?.stampIfMoved(
        v.pos.x,
        v.pos.z,
        v.heading,
        v.pitch,
        v.roll,
        getTerrainHeight,
        v.surface
      );
    }

    // Spin separate wheel nodes proportional to ground speed & visually steer front wheels
    if (v.wheelRig.spinNodes.length > 0 && Math.abs(v.speed) > 0.01) {
      const defaultRadius = p.id === "jeep" ? 0.37 : p.id === "truck" ? 0.52 : 0.42;
      for (const w of v.wheelRig.spinNodes) {
        const radius = (w.userData?.wheelRadius as number | undefined) ?? defaultRadius;
        w.rotation.x += (v.speed * dt) / radius;
      }
    }
    if (v.wheelRig.steerNodes.length > 0) {
      for (const pivot of v.wheelRig.steerNodes) {
        pivot.rotation.y = smoothSteer * 0.46;
      }
    }

    const targetKmh = Math.abs(v.speed) * 3.6;
    v.displaySpeedKmh = THREE.MathUtils.lerp(
      v.displaySpeedKmh,
      targetKmh,
      1 - Math.exp(-(p.id === "jeep" ? 10 : 7) * dt)
    );

    // Update vehicle camera (zero per-frame allocations)
    if (this.cameraMode === "chase") {
      controls.enabled = false;
      const backDist = p.chaseDist;
      const camHeight = p.chaseHeight + Math.max(0, -v.pitch * 4.5);
      const desiredPos = this._camDesired.set(
        v.pos.x - fx * backDist,
        v.pos.y + camHeight,
        v.pos.z - fz * backDist
      );
      const terrainUnderCam = getTerrainHeight(desiredPos.x, desiredPos.z);
      if (desiredPos.y < terrainUnderCam + 1.8) {
        desiredPos.y = terrainUnderCam + 1.8;
      }
      const desiredTarget = this._camTarget.set(
        v.pos.x + fx * p.chaseLookAhead,
        v.pos.y + p.chaseLookY,
        v.pos.z + fz * p.chaseLookAhead
      );
      const k = 1 - Math.exp(-5.8 * dt);
      this.chaseCamPos.lerp(desiredPos, k);
      this.chaseLookTarget.lerp(desiredTarget, k);
      camera.position.copy(this.chaseCamPos);
      camera.lookAt(this.chaseLookTarget);
    } else if (this.cameraMode === "hatch") {
      controls.enabled = false;
      const eyeOffset = this._eyeOffset.set(
        p.hatchEyeOffset[0],
        p.hatchEyeOffset[1],
        p.hatchEyeOffset[2]
      );
      eyeOffset.applyEuler(v.group.rotation);
      camera.position.copy(v.pos).add(eyeOffset);
      const lookOffset = this._lookOffset.set(
        p.hatchLookOffset[0],
        p.hatchLookOffset[1],
        p.hatchLookOffset[2]
      );
      lookOffset.applyEuler(v.group.rotation);
      lookOffset.add(v.pos);
      camera.lookAt(lookOffset);
    } else {
      controls.enabled = true;
      const followTarget = this._camTarget.set(v.pos.x, v.pos.y + p.chaseLookY, v.pos.z);
      const delta = this._delta.copy(followTarget).sub(controls.target);
      controls.target.add(delta);
      camera.position.add(delta);
      controls.update();
    }

    return v;
  }

  private syncTransform(v: ManagedVehicle, dt: number): void {
    const p = v.profile;
    const fx = Math.sin(v.heading);
    const fz = Math.cos(v.heading);
    const rx = Math.cos(v.heading);
    const rz = -Math.sin(v.heading);

    const hFL = getTerrainHeight(v.pos.x + fx * p.halfLen + rx * p.halfWid, v.pos.z + fz * p.halfLen + rz * p.halfWid);
    const hFR = getTerrainHeight(v.pos.x + fx * p.halfLen - rx * p.halfWid, v.pos.z + fz * p.halfLen - rz * p.halfWid);
    const hRL = getTerrainHeight(v.pos.x - fx * p.halfLen + rx * p.halfWid, v.pos.z - fz * p.halfLen + rz * p.halfWid);
    const hRR = getTerrainHeight(v.pos.x - fx * p.halfLen - rx * p.halfWid, v.pos.z - fz * p.halfLen - rz * p.halfWid);

    const avgH = (hFL + hFR + hRL + hRR) * 0.25;
    const frontH = (hFL + hFR) * 0.5;
    const rearH = (hRL + hRR) * 0.5;
    const leftH = (hFL + hRL) * 0.5;
    const rightH = (hFR + hRR) * 0.5;

    const targetPitch = -Math.atan2(frontH - rearH, p.halfLen * 2);
    const targetRoll = Math.atan2(leftH - rightH, p.halfWid * 2);

    const alpha = Math.min(1, 1 - Math.exp(-8.5 * dt));
    v.pos.y = THREE.MathUtils.lerp(v.pos.y, avgH, alpha);
    v.pitch = THREE.MathUtils.lerp(v.pitch, THREE.MathUtils.clamp(targetPitch, -0.45, 0.45), alpha);
    v.roll = THREE.MathUtils.lerp(v.roll, THREE.MathUtils.clamp(targetRoll, -0.4, 0.4), alpha);

    // Subtle body roll feel when turning at speed (especially fun on Jeep & Truck!)
    const dynamicRoll = !p.pivotInPlace ? -v.steerAngle * Math.min(1, Math.abs(v.speed) / 14) * (p.id === "jeep" ? 0.065 : 0.045) : 0;

    v.group.position.copy(v.pos);
    v.group.rotation.order = "YXZ";
    v.group.rotation.set(v.pitch, v.heading, v.roll + dynamicRoll);
  }

  normalizedSpeed(v: ManagedVehicle | null): number {
    if (!v) return 0;
    return Math.min(1, Math.abs(v.speed) / v.profile.maxForward);
  }

  // Keep reference to unused helper avoided; shermanGroup is accessible via getVehicle("sherman").group
  getShermanGroup(): THREE.Group {
    return this.shermanGroup;
  }
}
