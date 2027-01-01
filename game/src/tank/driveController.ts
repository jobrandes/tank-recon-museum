import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  OpenWorld,
  WORLD_HALF,
  getTerrainHeight,
  getSurfaceKind,
} from "../world/openWorld";
import { DustParticles } from "../world/dustParticles";
import { TrackMarks } from "../world/trackMarks";

export type DriveCameraMode = "chase" | "hatch" | "orbit";

/**
 * Arcade-realistic Sherman tank driving controller:
 * - Momentum, acceleration, rolling drag, extra soft mud drag
 * - Hull steering + neutral in-place pivot turns
 * - 4-corner terrain sampling for smooth hill pitch & slope roll
 * - Circle collision sliding against trees, boulders, bridge rails, perimeter fence
 * - Chase Cam / Commander's Hatch / Free Orbit camera modes
 */
export class DriveController {
  pos = new THREE.Vector3(0, 0, 0);
  heading = 0; // radians; 0 faces +Z (matches Sherman exported glTF forward!)
  speed = 0;   // m/s signed (+forward, -reverse)
  displaySpeedKmh = 0; // smoothed speedometer needle value
  pitch = 0;
  roll = 0;
  cameraMode: DriveCameraMode = "chase";
  surface: "bridge" | "mud" | "road" | "stream" | "meadow" = "meadow";

  private chaseCamPos = new THREE.Vector3(0, 6, -13);
  private chaseLookTarget = new THREE.Vector3(0, 2, 0);
  // Reusable scratch vectors to eliminate per-frame GC allocations on mobile
  private readonly _camDesired = new THREE.Vector3();
  private readonly _camTarget = new THREE.Vector3();
  private readonly _eyeOffset = new THREE.Vector3();
  private readonly _lookOffset = new THREE.Vector3();
  private readonly _delta = new THREE.Vector3();
  private tankRadius = 2.65;

  private readonly maxForward = 11.6; // ~41.7 km/h (~42 km/h M4A3(76)W road top speed)
  private readonly maxReverse = 4.9;
  private readonly accel = 6.2;
  private readonly brakeDecel = 16.0;
  private readonly handbrakeDecel = 21.0;

  constructor(
    private tankGroup: THREE.Group,
    private world: OpenWorld,
    private dust: DustParticles,
    private tracks?: TrackMarks
  ) {}

  resetToSpawn(): void {
    this.pos.set(0, getTerrainHeight(0, 0), 0);
    this.heading = 0.0;
    this.speed = 0;
    this.pitch = 0;
    this.roll = 0;
    this.syncTankTransform(1.0);
    this.chaseCamPos.set(-5, 6.2, -13.5);
    this.chaseLookTarget.set(0, 2.2, 1.5);
    this.dust.clear();
    this.tracks?.clear();
    this.displaySpeedKmh = 0;
  }

  cycleCameraMode(): DriveCameraMode {
    const order: DriveCameraMode[] = ["chase", "hatch", "orbit"];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    return next;
  }

  update(
    dt: number,
    keys: Set<string>,
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    stick?: { x: number; y: number }
  ): void {
    const keyFwd =
      (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
      (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const keyTurn =
      (keys.has("a") || keys.has("arrowleft") ? 1 : 0) -
      (keys.has("d") || keys.has("arrowright") ? 1 : 0);
    const fwdInput = Math.abs(stick?.y ?? 0) > 0.12 ? (stick?.y ?? 0) : keyFwd;
    const turnInput = Math.abs(stick?.x ?? 0) > 0.12 ? -(stick?.x ?? 0) : keyTurn;
    const handbrake = keys.has(" ");

    this.surface = getSurfaceKind(this.pos.x, this.pos.z);

    // Extra rolling resistance in the mud test pit & shallow stream
    const surfaceMaxMult =
      this.surface === "mud" ? 0.54 : this.surface === "stream" ? 0.68 : this.surface === "road" ? 1.06 : 0.94;
    const drag = this.surface === "mud" ? 4.4 : 3.1;

    if (handbrake) {
      if (Math.abs(this.speed) <= this.handbrakeDecel * dt) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * this.handbrakeDecel * dt;
    } else if (fwdInput > 0) {
      if (this.speed < -0.15) {
        this.speed = Math.min(0, this.speed + this.brakeDecel * dt);
      } else {
        this.speed = Math.min(this.maxForward * surfaceMaxMult, this.speed + this.accel * dt);
      }
    } else if (fwdInput < 0) {
      if (this.speed > 0.15) {
        this.speed = Math.max(0, this.speed - this.brakeDecel * dt);
      } else {
        this.speed = Math.max(-this.maxReverse * surfaceMaxMult, this.speed - this.accel * 0.85 * dt);
      }
    } else {
      // Natural coasting drag
      if (Math.abs(this.speed) < drag * dt) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag * dt;
    }

    // Differential steering (supports slow neutral pivot turns in place!)
    const turnRate = Math.abs(this.speed) > 0.6 ? 1.18 : 0.86;
    const dirSign = this.speed < -0.5 ? -1 : 1;
    this.heading += turnInput * turnRate * dirSign * dt;

    // Move along forward vector (+Z when heading = 0)
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);

    // Gentle steep-slope resistance/slowdown on cliffs (no hard stops!)
    const hHere = getTerrainHeight(this.pos.x, this.pos.z);
    const hAhead = getTerrainHeight(this.pos.x + fx * 2.5, this.pos.z + fz * 2.5);
    const slopeAhead = (hAhead - hHere) / 2.5;
    if (this.speed > 0 && slopeAhead > 0.24) {
      const gradeDrag = Math.min(0.45, (slopeAhead - 0.24) * 1.15);
      this.speed *= 1 - gradeDrag * dt * 2.2;
    }

    this.pos.x += fx * this.speed * dt;
    this.pos.z += fz * this.speed * dt;

    // Wide soft outer terrain edge guard (no tight circular wall)
    const edgeLimit = WORLD_HALF - 16;
    if (Math.abs(this.pos.x) > edgeLimit) {
      this.pos.x = Math.sign(this.pos.x) * edgeLimit;
      this.speed *= 0.72;
    }
    if (Math.abs(this.pos.z) > edgeLimit) {
      this.pos.z = Math.sign(this.pos.z) * edgeLimit;
      this.speed *= 0.72;
    }

    // Circle collision resolution (smooth bump/slide)
    for (const c of this.world.colliders) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const minD = this.tankRadius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
        this.speed *= 0.52;
      }
    }

    this.syncTankTransform(dt);

    // Emit track dust plumes behind rear treads while driving forward + persistent fading track marks
    this.dust.emitFromTracks(dt, this.pos, this.heading, this.speed, this.surface, 1.38, 3.55, 1.0, "sherman");
    this.tracks?.stampIfMoved(
      this.pos.x,
      this.pos.z,
      this.heading,
      this.pitch,
      this.roll,
      getTerrainHeight,
      this.surface
    );

    // Smooth speedometer ramp for weighty needle feel
    const targetKmh = Math.abs(this.speed) * 3.6;
    this.displaySpeedKmh = THREE.MathUtils.lerp(this.displaySpeedKmh, targetKmh, 1 - Math.exp(-7.5 * dt));

    // Update active camera mode (zero per-frame allocations)
    if (this.cameraMode === "chase") {
      controls.enabled = false;
      const backDist = 13.8;
      const camHeight = 5.4 + Math.max(0, -this.pitch * 4.5);
      const desiredPos = this._camDesired.set(
        this.pos.x - fx * backDist,
        this.pos.y + camHeight,
        this.pos.z - fz * backDist
      );
      // Keep chase camera cleanly above hills behind the tank
      const terrainUnderCam = getTerrainHeight(desiredPos.x, desiredPos.z);
      if (desiredPos.y < terrainUnderCam + 2.1) {
        desiredPos.y = terrainUnderCam + 2.1;
      }
      const desiredTarget = this._camTarget.set(
        this.pos.x + fx * 3.8,
        this.pos.y + 2.35,
        this.pos.z + fz * 3.8
      );
      const k = 1 - Math.exp(-5.4 * dt);
      this.chaseCamPos.lerp(desiredPos, k);
      this.chaseLookTarget.lerp(desiredTarget, k);
      camera.position.copy(this.chaseCamPos);
      camera.lookAt(this.chaseLookTarget);
    } else if (this.cameraMode === "hatch") {
      controls.enabled = false;
      // Commander's cupola eye-level view looking forward over the barrel!
      const eyeOffset = this._eyeOffset.set(0, 4.45, -0.35);
      eyeOffset.applyEuler(this.tankGroup.rotation);
      camera.position.copy(this.pos).add(eyeOffset);

      const lookOffset = this._lookOffset.set(0, 3.8, 18);
      lookOffset.applyEuler(this.tankGroup.rotation);
      lookOffset.add(this.pos);
      camera.lookAt(lookOffset);
    } else {
      // Free orbit following the moving tank smoothly
      controls.enabled = true;
      const followTarget = this._camTarget.set(this.pos.x, this.pos.y + 2.2, this.pos.z);
      const delta = this._delta.copy(followTarget).sub(controls.target);
      controls.target.add(delta);
      camera.position.add(delta);
      controls.update();
    }
  }

  private syncTankTransform(dt: number): void {
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    // 4-corner track footprint sampling (meters)
    const halfLen = 2.6;
    const halfWid = 1.45;
    const hFL = getTerrainHeight(this.pos.x + fx * halfLen + rx * halfWid, this.pos.z + fz * halfLen + rz * halfWid);
    const hFR = getTerrainHeight(this.pos.x + fx * halfLen - rx * halfWid, this.pos.z + fz * halfLen - rz * halfWid);
    const hRL = getTerrainHeight(this.pos.x - fx * halfLen + rx * halfWid, this.pos.z - fz * halfLen + rz * halfWid);
    const hRR = getTerrainHeight(this.pos.x - fx * halfLen - rx * halfWid, this.pos.z - fz * halfLen - rz * halfWid);

    const avgH = (hFL + hFR + hRL + hRR) * 0.25;
    const frontH = (hFL + hFR) * 0.5;
    const rearH = (hRL + hRR) * 0.5;
    const leftH = (hFL + hRL) * 0.5;
    const rightH = (hFR + hRR) * 0.5;

    // Positive X rotation pitches +Z nose down, so uphill (+front) is negative pitch
    const targetPitch = -Math.atan2(frontH - rearH, halfLen * 2);
    const targetRoll = Math.atan2(leftH - rightH, halfWid * 2);

    const alpha = Math.min(1, 1 - Math.exp(-8.5 * dt));
    this.pos.y = THREE.MathUtils.lerp(this.pos.y, avgH, alpha);
    this.pitch = THREE.MathUtils.lerp(this.pitch, THREE.MathUtils.clamp(targetPitch, -0.45, 0.45), alpha);
    this.roll = THREE.MathUtils.lerp(this.roll, THREE.MathUtils.clamp(targetRoll, -0.4, 0.4), alpha);

    this.tankGroup.position.copy(this.pos);
    this.tankGroup.rotation.order = "YXZ";
    this.tankGroup.rotation.set(this.pitch, this.heading, this.roll);
  }

  get normalizedSpeed(): number {
    return Math.min(1, Math.abs(this.speed) / this.maxForward);
  }

  get speedKmh(): number {
    return Math.round(this.displaySpeedKmh);
  }
}
