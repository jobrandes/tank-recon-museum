import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  OpenWorld,
  WORLD_HALF,
  VILLAGE_CROSSROADS,
  getTerrainHeight,
  getSurfaceKind,
} from "../world/openWorld";
import { FieldHqInterior, type InteriorInteractable } from "../world/fieldHqInterior";
import { WW2PeopleManager, type SpawnedNpc } from "../world/ww2People";
import { makeContactShadow } from "../world/contactShadow";
import { SoundEngine } from "../audio/soundEngine";

export type FootCameraMode = "first" | "third";

export type FootPromptAction =
  | { kind: "npc"; label: string; npc: SpawnedNpc }
  | { kind: "enter-hq"; label: string }
  | { kind: "bunker-slit"; label: string }
  | { kind: "interior-item"; label: string; item: InteriorInteractable };

/**
 * Grounded On-Foot Recon Controller (3rd-Person Scout Avatar + 1st-Person Eye View):
 * - Seamless mount/dismount next to the parked Sherman tank ([F])
 * - Outdoor terrain hugging & collisions + Indoor Farmhouse Field HQ room navigation
 * - Mouse-drag orbit/look + WASD movement + Shift jog + footstep audio
 */
export class FootController {
  pos = new THREE.Vector3(0, 0, 0);
  yaw = 0; // camera/look heading in radians
  pitch = 0.18;
  avatarYaw = 0;
  speed = 0;
  crouching = false;
  private crouchBlend = 0; // 0 = standing, 1 = crouched
  cameraMode: FootCameraMode = "first";
  insideHq = false;
  cameraSensitivity = 1.0;
  invertY = false;
  reducedMotion = false;
  private readonly reducedMotionQuery =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  private readonly onReducedMotionChange = (e: MediaQueryListEvent) => {
    this.reducedMotion = e.matches;
  };

  readonly avatarGroup = new THREE.Group();
  private avatarModel: THREE.Group | null = null;
  private avatarMixer: THREE.AnimationMixer | null = null;
  private animActions: Partial<
    Record<"idle" | "walk" | "run" | "crouchIdle" | "crouchWalk", THREE.AnimationAction>
  > = {};
  private activeAnim: "idle" | "walk" | "run" | "crouchIdle" | "crouchWalk" | null = null;
  private avatarAllowed = true;
  private animPaused = false;
  private avatarLoadPromise: Promise<void> | null = null;
  private camBlend = 0; // 0 = 1st-person, 1 = 3rd-person over-the-shoulder
  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.pauseAnimation(true);
    } else if (this.avatarAllowed) {
      this.resumeAnimation();
    }
  };

  private stepAccum = 0;
  private bobTime = 0;
  private outdoorReturnPos = new THREE.Vector3(-12.2, 0, -67.2);
  private outdoorReturnYaw = 0;
  private isDragging = false;
  private lookPointerId: number | null = null;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private pendingYawDelta = 0;
  private pendingPitchDelta = 0;

  // Reusable scratch vectors to avoid per-frame GC allocations on mobile
  private readonly _tpPivot = new THREE.Vector3();
  private readonly _tpDesired = new THREE.Vector3();
  private readonly _tpSample = new THREE.Vector3();
  private readonly _tpLook = new THREE.Vector3();
  private readonly _fpPos = new THREE.Vector3();
  private readonly _fpLook = new THREE.Vector3();

  // Exterior building doorway triggers (exact transformed center of Farmhouse HQ double doors)
  readonly farmhouseDoor = new THREE.Vector3(-15.23, 0, -72.29);
  readonly bunkerSlit = new THREE.Vector3(16.0, 0, -98.8);

  /** Live world center of the Farmhouse HQ front double door (matches GLB transform exactly). */
  private get activeFarmhouseDoor(): THREE.Vector3 {
    return this.world.hqDoorWorldPos ?? this.farmhouseDoor;
  }

  // Sprint 19.1: Proximity auto-opening double oak door state & cooldown
  private extDoorOpen = false;
  private extDoorBlend = 0;
  private doorCooldown = 0;
  onAutoDoorTransition?: (dir: "enter" | "exit") => void;

  constructor(
    canvas: HTMLCanvasElement,
    private world: OpenWorld,
    private people: WW2PeopleManager,
    private hq: FieldHqInterior,
    private sound: SoundEngine
  ) {
    this.avatarGroup.name = "PlayerSoldierAvatar";
    this.avatarGroup.visible = false;
    canvas.addEventListener("pointerdown", (e) => {
      if (this.lookPointerId !== null) return;
      this.isDragging = true;
      this.lookPointerId = e.pointerId;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
    const endDrag = (e: PointerEvent) => {
      if (this.lookPointerId !== null && e.pointerId !== this.lookPointerId) return;
      this.isDragging = false;
      this.lookPointerId = null;
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    window.addEventListener("pointermove", (e) => {
      if (!this.isDragging || (this.lookPointerId !== null && e.pointerId !== this.lookPointerId)) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      const sens = (e.pointerType === "touch" ? 0.0058 : 0.0045) * this.cameraSensitivity;
      const pitchSign = this.invertY ? -1 : 1;
      this.yaw -= dx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * (sens * 0.78) * pitchSign, -0.45, 0.72);
    });
    if (this.reducedMotionQuery) {
      this.reducedMotion = this.reducedMotionQuery.matches;
      this.reducedMotionQuery.addEventListener?.("change", this.onReducedMotionChange);
    }
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  spawnAt(x: number, z: number, yaw: number, pitch = 0.08): void {
    this.insideHq = false;
    this.hq.group.visible = false;
    this.world.group.visible = true;
    this.pos.set(x, getTerrainHeight(x, z), z);
    this.yaw = yaw;
    this.avatarYaw = yaw;
    this.pitch = pitch;
    this.speed = 0;
    this.resetAnimation();
    this.syncAvatar();
  }

  loadAvatar(): Promise<void> {
    if (this.avatarLoadPromise) return this.avatarLoadPromise;
    const loader = new GLTFLoader();
    this.avatarLoadPromise = loader
      .loadAsync("/assets/characters/player_soldier.glb?v=17")
      .then((gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            // Ensure skinned meshes stay crisp in 3rd-person and never get culled off-axis
            obj.frustumCulled = false;
          }
        });
        this.avatarModel = model;
        this.avatarGroup.clear();
        this.avatarGroup.add(model);
        this.avatarGroup.add(makeContactShadow(0.54, 0.54, 0.52, 0.045));

        if (gltf.animations && gltf.animations.length > 0) {
          this.avatarMixer = new THREE.AnimationMixer(model);
          for (const clip of gltf.animations) {
            const action = this.avatarMixer.clipAction(clip);
            action.setLoop(THREE.LoopRepeat, Infinity);
            action.clampWhenFinished = false;
            const exact = clip.name;
            const key = clip.name.toLowerCase();
            if (exact === "Idle" || (!this.animActions.idle && key.includes("idle") && !key.includes("crouch"))) {
              this.animActions.idle = action;
            } else if (exact === "Walk" || (!this.animActions.walk && key.includes("walk") && !key.includes("crouch"))) {
              this.animActions.walk = action;
            } else if (exact === "Run" || (!this.animActions.run && (key.includes("run") || key.includes("jog")))) {
              this.animActions.run = action;
            } else if (exact === "CrouchIdle" || (!this.animActions.crouchIdle && key.includes("crouch") && key.includes("idle"))) {
              this.animActions.crouchIdle = action;
            } else if (exact === "CrouchWalk" || (!this.animActions.crouchWalk && key.includes("crouch") && key.includes("walk"))) {
              this.animActions.crouchWalk = action;
            }
          }
          this.resetAnimation();
        }
        // Attach period-accurate slung M1 Carbine to player's upper-spine bone (moves with Idle/Walk/Run, hides in 1st-person)
        loader
          .loadAsync("/assets/weapons/m1_carbine.glb")
          .then((wGltf) => {
            const raw = wGltf.scene;
            raw.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            raw.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(raw);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());

            const centered = new THREE.Group();
            raw.position.sub(center);
            centered.add(raw);

            const weapon = new THREE.Group();
            weapon.name = "PlayerSlungM1Carbine";
            if (size.z >= size.y && size.z >= size.x) {
              centered.rotation.x = Math.PI / 2;
              const flat = new THREE.Group();
              flat.add(centered);
              flat.rotation.y = Math.PI / 2;
              weapon.add(flat);
            } else {
              weapon.add(centered);
            }

            const spineBone =
              model.getObjectByName("Spine1") ||
              model.getObjectByName("Spine2") ||
              model.getObjectByName("Spine") ||
              model.getObjectByName("Hips");
            if (spineBone) {
              // Tucked cleanly beside the right shoulder/pack (local +Y along spine, -Z behind back)
              weapon.position.set(-0.18, 0.04, -0.22);
              weapon.rotation.set(0.06, 0, -0.44);
              spineBone.add(weapon);
            } else {
              weapon.position.set(-0.18, 1.24, -0.24);
              weapon.rotation.set(0.06, 0, -0.44);
              model.add(weapon);
            }
          })
          .catch((err) => console.warn("Player M1 Carbine load skipped:", err));

        this.syncAvatar();
      })
      .catch((err) => {
        console.warn("Failed to load player_soldier.glb avatar:", err);
      });
    return this.avatarLoadPromise;
  }

  private setAvatarAnimState(
    next: "idle" | "walk" | "run" | "crouchIdle" | "crouchWalk",
    fadeSec = 0.22
  ): void {
    if (this.activeAnim === next) return;
    const nextAction = this.animActions[next];
    if (!nextAction) return;
    const prevAction = this.activeAnim ? this.animActions[this.activeAnim] : undefined;
    nextAction.enabled = true;
    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
      nextAction.play();
    } else {
      nextAction.fadeIn(fadeSec).play();
    }
    this.activeAnim = next;
  }

  /**
   * Immediately reset skeletal animation to a crisp neutral Idle frame (used when
   * spawning, entering/exiting HQ, exiting a vehicle, or resuming from tab hide).
   */
  resetAnimation(): void {
    this.speed = 0;
    if (!this.avatarMixer) return;
    this.avatarMixer.stopAllAction();
    this.avatarMixer.setTime(0);
    this.activeAnim = null;
    if (this.animActions.idle) {
      const idle = this.animActions.idle;
      idle.enabled = true;
      idle.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      this.activeAnim = "idle";
    }
    this.avatarMixer.update(0);
  }

  /**
   * Pause mixer advancement cleanly (e.g. tab hidden via `visibilitychange` or entering a vehicle).
   */
  pauseAnimation(resetToIdle = false): void {
    this.animPaused = true;
    if (resetToIdle) {
      this.resetAnimation();
    }
    if (this.avatarMixer) {
      this.avatarMixer.timeScale = 0;
    }
  }

  /**
   * Resume mixer advancement cleanly after returning from background or exiting a vehicle.
   */
  resumeAnimation(): void {
    this.animPaused = false;
    if (this.avatarMixer) {
      this.avatarMixer.timeScale = 1;
    }
    this.syncAvatar();
  }

  toggleCrouch(): boolean {
    this.crouching = !this.crouching;
    return this.crouching;
  }

  setCrouch(v: boolean): void {
    this.crouching = v;
  }

  /** Detection radius multiplier based on posture & movement noise. */
  get detectionMultiplier(): number {
    if (this.crouching) {
      return this.speed < 0.25 ? 0.42 : 0.56;
    }
    if (this.speed > 4.9) return 1.38;
    return 1.0;
  }

  getEyeCameraPose(): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const eyeH = THREE.MathUtils.lerp(1.68, 1.04, this.crouchBlend);
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + eyeH, this.pos.z);
    const look = new THREE.Vector3(
      this.pos.x + fx * 6,
      this.pos.y + (eyeH - 0.04) - Math.sin(this.pitch) * 4.5,
      this.pos.z + fz * 6
    );
    return { pos: eye, look };
  }

  private computeThirdPersonPose(bob = 0): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const rx = -Math.cos(this.yaw);
    const rz = Math.sin(this.yaw);

    const shoulderOffset = this.insideHq ? 0.42 : 0.58;
    const baseDist = this.insideHq ? 2.15 : 3.35;
    const crouchDrop = this.crouchBlend * 0.52;
    const pivotY = this.pos.y + (this.insideHq ? 1.54 : 1.62) - crouchDrop + bob * 0.25;
    const pivot = this._tpPivot.set(
      this.pos.x + rx * shoulderOffset,
      pivotY,
      this.pos.z + rz * shoulderOffset
    );

    const horizDist = Math.max(1.1, baseDist * Math.cos(this.pitch * 0.65));
    const vertOffset = baseDist * Math.sin(this.pitch * 0.8) + 0.34;
    const desired = this._tpDesired.set(
      pivot.x - fx * horizDist,
      pivot.y + vertOffset,
      pivot.z - fz * horizDist
    );

    // Wall / collider clearance check
    if (this.insideHq) {
      pivot.x = THREE.MathUtils.clamp(
        pivot.x,
        this.hq.origin.x - this.hq.roomHalfW + 0.36,
        this.hq.origin.x + this.hq.roomHalfW - 0.36
      );
      pivot.z = THREE.MathUtils.clamp(
        pivot.z,
        this.hq.origin.z - this.hq.roomHalfD + 0.36,
        this.hq.origin.z + this.hq.roomHalfD - 0.36
      );
      desired.x = THREE.MathUtils.clamp(
        desired.x,
        this.hq.origin.x - this.hq.roomHalfW + 0.34,
        this.hq.origin.x + this.hq.roomHalfW - 0.34
      );
      desired.z = THREE.MathUtils.clamp(
        desired.z,
        this.hq.origin.z - this.hq.roomHalfD + 0.34,
        this.hq.origin.z + this.hq.roomHalfD - 0.34
      );
      desired.y = THREE.MathUtils.clamp(desired.y, this.hq.origin.y + 0.72, this.hq.origin.y + 2.88);
      // Keep 3P camera clear of the central oak command table
      const tdx = desired.x - this.hq.origin.x;
      const tdz = desired.z - (this.hq.origin.z - 0.3);
      if (Math.abs(tdx) < 1.38 && Math.abs(tdz) < 0.88 && desired.y < this.hq.origin.y + 1.25) {
        desired.y = this.hq.origin.y + 1.25;
      }
    } else {
      // Sample along pivot -> desired to pull forward if a building, boulder, bocage tree trunk, or prop blocks the camera
      const steps = 8;
      const sample = this._tpSample;
      let safeT = 1;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        sample.lerpVectors(pivot, desired, t);
        let hit = false;
        for (const c of this.world.colliders) {
          if (c.radius < 0.38) continue;
          const dx = sample.x - c.x;
          const dz = sample.z - c.z;
          const padR = c.radius + 0.28;
          if (dx * dx + dz * dz < padR * padR) {
            hit = true;
            break;
          }
        }
        if (hit || sample.y < getTerrainHeight(sample.x, sample.z) + 0.42) {
          safeT = Math.max(0.24, (i - 1) / steps);
          break;
        }
      }
      if (safeT < 1) {
        desired.lerpVectors(pivot, desired, safeT);
      }
      const groundY = getTerrainHeight(desired.x, desired.z);
      if (desired.y < groundY + 0.56) {
        desired.y = groundY + 0.56;
      }
    }

    const look = this._tpLook.set(
      pivot.x + fx * 6.5,
      pivot.y - 0.08 - Math.sin(this.pitch) * 4.5,
      pivot.z + fz * 6.5
    );
    return { pos: desired, look };
  }

  getCameraPose(): { pos: THREE.Vector3; look: THREE.Vector3 } {
    if (this.cameraMode === "third") {
      return this.computeThirdPersonPose(0);
    }
    return this.getEyeCameraPose();
  }

  applyTouchLook(dx: number, dy: number, speedFactor = 1): void {
    const baseSens = 0.0046 * speedFactor * this.cameraSensitivity;
    const pitchSign = this.invertY ? -1 : 1;
    this.pendingYawDelta -= dx * baseSens;
    this.pendingPitchDelta += dy * (baseSens * 0.78) * pitchSign;
  }

  spawnBesideTank(tankPos: THREE.Vector3, tankHeading: number): void {
    this.insideHq = false;
    this.hq.group.visible = false;
    this.world.group.visible = true;

    // Dismount 3.6m to the left of the Sherman hull so we never spawn inside its collider
    const rx = Math.cos(tankHeading);
    const rz = -Math.sin(tankHeading);
    const sx = tankPos.x - rx * 3.8;
    const sz = tankPos.z - rz * 3.8;
    this.pos.set(sx, getTerrainHeight(sx, sz), sz);
    this.yaw = tankHeading;
    this.avatarYaw = tankHeading;
    this.pitch = 0.16;
    this.speed = 0;
    this.syncAvatar();
  }

  enterFieldHq(): void {
    // Save an exit position safely down the front steps (~4.3m out along the front facade normal)
    const door = this.activeFarmhouseDoor;
    const dx = this.pos.x - door.x;
    const dz = this.pos.z - door.z;
    const d = Math.hypot(dx, dz) || 1;
    const returnDist = Math.max(4.3, d);
    this.outdoorReturnPos.set(
      door.x + (dx / d) * returnDist,
      0,
      door.z + (dz / d) * returnDist
    );
    this.outdoorReturnYaw = Math.atan2(dx, dz); // face outward toward farmyard on exit

    this.insideHq = true;
    this.doorCooldown = 1.25;
    this.extDoorOpen = false;
    this.extDoorBlend = 0;
    if (this.world.hqDoorLeft) this.world.hqDoorLeft.rotation.y = 0;
    if (this.world.hqDoorRight) this.world.hqDoorRight.rotation.y = 0;
    this.hq.resetDoorHinges();

    this.world.group.visible = false;
    this.hq.group.visible = true;
    // Start comfortably inside the South timber door looking North toward the command table
    this.pos.set(this.hq.origin.x, this.hq.origin.y, this.hq.origin.z + 2.25);
    this.yaw = Math.PI;
    this.avatarYaw = Math.PI;
    this.pitch = 0.14;
    this.speed = 0;
    this.syncAvatar();
    this.sound.footstep("wood");
  }

  exitFieldHq(): void {
    this.insideHq = false;
    this.doorCooldown = 1.25;
    this.hq.resetDoorHinges();
    this.hq.group.visible = false;
    this.world.group.visible = true;
    this.pos.copy(this.outdoorReturnPos);
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
    this.yaw = this.outdoorReturnYaw;
    this.avatarYaw = this.yaw;
    this.speed = 0;
    this.syncAvatar();
    this.sound.footstep("gravel");
  }

  toggleCameraMode(): FootCameraMode {
    return this.setCameraMode(this.cameraMode === "first" ? "third" : "first");
  }

  setCameraMode(mode: FootCameraMode): FootCameraMode {
    this.cameraMode = mode;
    if (this.reducedMotion) {
      this.camBlend = mode === "third" ? 1 : 0;
    }
    this.syncAvatar();
    return this.cameraMode;
  }

  setCameraPreferences(prefs: { sensitivity?: number; invertY?: boolean; reducedMotion?: boolean }): void {
    if (prefs.sensitivity !== undefined) {
      this.cameraSensitivity = THREE.MathUtils.clamp(prefs.sensitivity, 0.35, 2.5);
    }
    if (prefs.invertY !== undefined) {
      this.invertY = prefs.invertY;
    }
    if (prefs.reducedMotion !== undefined) {
      this.reducedMotion = prefs.reducedMotion;
    }
  }

  setAvatarVisible(v: boolean): void {
    this.avatarAllowed = v;
    if (!v) {
      this.pauseAnimation(true);
    } else if (!document.hidden) {
      this.resumeAnimation();
    }
    this.syncAvatar();
  }

  update(
    dt: number,
    keys: Set<string>,
    camera: THREE.PerspectiveCamera,
    collideExtra?: (pos: THREE.Vector3) => void,
    stick?: { x: number; y: number; magnitude?: number }
  ): void {
    // Smoothly drain right-thumb touch look deltas for silky camera rotation
    if (Math.abs(this.pendingYawDelta) > 0.00001 || Math.abs(this.pendingPitchDelta) > 0.00001) {
      const blend = 1 - Math.exp(-26 * dt);
      const stepYaw = this.pendingYawDelta * blend;
      const stepPitch = this.pendingPitchDelta * blend;
      this.yaw += stepYaw;
      this.pitch = THREE.MathUtils.clamp(this.pitch + stepPitch, -0.45, 0.72);
      this.pendingYawDelta -= stepYaw;
      this.pendingPitchDelta -= stepPitch;
    }

    // Allow Left/Right arrow keys to smoothly turn camera on laptops without mouse dragging
    const turnKey = (keys.has("arrowleft") ? 1 : 0) - (keys.has("arrowright") ? 1 : 0);
    if (turnKey !== 0) {
      this.yaw += turnKey * 1.95 * this.cameraSensitivity * dt;
    }

    const keyFwd = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const keyStrafe = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
    const stickMag = stick?.magnitude ?? Math.hypot(stick?.x ?? 0, stick?.y ?? 0);
    const useStick = stick !== undefined && stickMag > 0.001;
    const fwd = useStick ? stick.y : keyFwd;
    const strafe = useStick ? stick.x : keyStrafe;

    // Smooth proportional analog speed on touch (walk -> jog -> sprint at full push)
    let isJog = false;
    let targetMaxSpeed = this.insideHq ? 3.2 : 4.3;
    if (this.crouching) {
      if (useStick) {
        targetMaxSpeed = THREE.MathUtils.lerp(0.95, 2.2, Math.min(1, stickMag));
      } else {
        targetMaxSpeed = this.insideHq ? 1.8 : 2.15;
      }
      isJog = false;
    } else if (useStick) {
      const clampedMag = Math.min(1, stickMag);
      if (this.insideHq) {
        targetMaxSpeed = THREE.MathUtils.lerp(1.3, 3.2, clampedMag);
      } else {
        targetMaxSpeed = THREE.MathUtils.lerp(1.6, 7.4, clampedMag);
        isJog = clampedMag > 0.62;
      }
    } else {
      isJog = keys.has("shift");
      targetMaxSpeed = this.insideHq ? 3.2 : isJog ? 6.8 : 4.3;
    }

    // Smoothly blend crouch camera/posture height
    const targetCrouch = this.crouching ? 1 : 0;
    this.crouchBlend = THREE.MathUtils.lerp(this.crouchBlend, targetCrouch, 1 - Math.exp(-11 * dt));
    if (Math.abs(this.crouchBlend - targetCrouch) < 0.002) {
      this.crouchBlend = targetCrouch;
    }

    // Camera forward in XZ plane (note: camera looks along (sin(yaw), 0, cos(yaw)))
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const rx = -Math.cos(this.yaw);
    const rz = Math.sin(this.yaw);

    let mx = fx * fwd + rx * strafe;
    let mz = fz * fwd + rz * strafe;
    const mLen = Math.hypot(mx, mz);

    if (mLen > 0.01) {
      mx /= mLen;
      mz /= mLen;
      this.speed = THREE.MathUtils.lerp(this.speed, targetMaxSpeed, 1 - Math.exp(-10 * dt));
      this.pos.x += mx * this.speed * dt;
      this.pos.z += mz * this.speed * dt;

      // Smoothly update heading
      const targetAvatarYaw = Math.atan2(mx, mz);
      let diff = targetAvatarYaw - this.avatarYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.avatarYaw += diff * Math.min(1, dt * 12);

      // Footstep cadence & gentle head-bob
      this.stepAccum += this.speed * dt;
      this.bobTime += dt * (isJog ? 13 : 9.5);
      const stride = isJog ? 2.25 : 1.75;
      if (this.stepAccum >= stride) {
        this.stepAccum = 0;
        if (this.insideHq) {
          this.sound.footstep("wood");
        } else {
          const surf = getSurfaceKind(this.pos.x, this.pos.z);
          this.sound.footstep(surf === "bridge" ? "wood" : surf === "road" ? "gravel" : "grass");
        }
      }
    } else {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.exp(-12 * dt));
    }

    // Collisions & ground snapping
    if (this.insideHq) {
      const minX = this.hq.origin.x - this.hq.roomHalfW + 0.45;
      const maxX = this.hq.origin.x + this.hq.roomHalfW - 0.45;
      const minZ = this.hq.origin.z - this.hq.roomHalfD + 0.45;
      const maxZ = this.hq.origin.z + this.hq.roomHalfD - 0.35;
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, minX, maxX);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, minZ, maxZ);

      // Central oak command table box collision
      const tx = this.pos.x - this.hq.origin.x;
      const tz = this.pos.z - (this.hq.origin.z - 0.3);
      if (Math.abs(tx) < 1.45 && Math.abs(tz) < 0.95) {
        if (Math.abs(tx) / 1.45 > Math.abs(tz) / 0.95) {
          this.pos.x = this.hq.origin.x + Math.sign(tx || 1) * 1.45;
        } else {
          this.pos.z = this.hq.origin.z - 0.3 + Math.sign(tz || 1) * 0.95;
        }
      }
      this.pos.y = this.hq.origin.y;
    } else {
      const edgeLimit = WORLD_HALF - 14;
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, -edgeLimit, edgeLimit);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, -edgeLimit, edgeLimit);

      const scoutR = 0.45;
      // Collide against trees, boulders, buildings, crates & NPCs (2 passes prevent corner wedging)
      for (let pass = 0; pass < 2; pass++) {
        for (const c of this.world.colliders) {
          const dx = this.pos.x - c.x;
          const dz = this.pos.z - c.z;
          const minD = scoutR + c.radius;
          const dSq = dx * dx + dz * dz;
          if (dSq < minD * minD && dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            this.pos.x += (dx / d) * (minD - d);
            this.pos.z += (dz / d) * (minD - d);
          }
        }
      }

      // Collide against all parked vehicles (Sherman, Willys Jeep, Supply Truck)
      if (collideExtra) collideExtra(this.pos);

      this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
    }

    this.syncAvatar();
    if (this.avatarMixer && !this.animPaused && this.avatarGroup.visible) {
      this.avatarMixer.update(Math.min(0.05, dt));
    }

    // Sprint 19.1: Proximity hinge animation + seamless walk-through auto-trigger (with cooldown)
    if (this.doorCooldown > 0) {
      this.doorCooldown = Math.max(0, this.doorCooldown - dt);
    }
    if (this.insideHq) {
      const doorWX = this.hq.origin.x + this.hq.exitDoorLocalPos.x;
      const doorWZ = this.hq.origin.z + this.hq.exitDoorLocalPos.z;
      const dist = Math.hypot(this.pos.x - doorWX, this.pos.z - doorWZ);
      this.hq.updateDoorHinges(dist, dt);
      if (this.doorCooldown <= 0 && dist <= 1.25 && this.pos.z - this.hq.origin.z >= this.hq.roomHalfD - 1.05) {
        this.doorCooldown = 1.25;
        this.onAutoDoorTransition?.("exit");
      }
    } else {
      const door = this.activeFarmhouseDoor;
      const dist = Math.hypot(this.pos.x - door.x, this.pos.z - door.z);
      if (dist <= 3.6) {
        this.extDoorOpen = true;
      } else if (dist > 4.6) {
        this.extDoorOpen = false;
      }
      const targetOpen = this.extDoorOpen ? 1 : 0;
      this.extDoorBlend = THREE.MathUtils.lerp(this.extDoorBlend, targetOpen, 1 - Math.exp(-6.5 * dt));
      if (Math.abs(this.extDoorBlend - targetOpen) < 0.002) {
        this.extDoorBlend = targetOpen;
      }
      // Swing outward toward the steps (+Z in Three.js Y-up) on outer-edge hinges
      const openRad = this.extDoorBlend * 1.54; // ~88°
      if (this.world.hqDoorLeft) this.world.hqDoorLeft.rotation.y = -openRad;
      if (this.world.hqDoorRight) this.world.hqDoorRight.rotation.y = openRad;

      if (this.doorCooldown <= 0 && dist <= 1.85) {
        this.doorCooldown = 1.25;
        this.onAutoDoorTransition?.("enter");
      }
    }

    // Smoothly blend between 1st-person eye view and over-the-shoulder 3rd-person camera
    // (snaps instantly when user prefers reduced motion)
    const targetBlend = this.cameraMode === "third" ? 1 : 0;
    if (this.reducedMotion) {
      this.camBlend = targetBlend;
    } else {
      this.camBlend = THREE.MathUtils.lerp(this.camBlend, targetBlend, 1 - Math.exp(-10 * dt));
      if (Math.abs(this.camBlend - targetBlend) < 0.002) {
        this.camBlend = targetBlend;
      }
    }

    // First-person pose with subtle grounded head-bob & smooth crouch height
    const eyeH = THREE.MathUtils.lerp(1.68, 1.04, this.crouchBlend);
    const bobScale = this.reducedMotion ? 0 : THREE.MathUtils.lerp(1, 0.55, this.crouchBlend);
    const bob = this.speed > 0.35 ? Math.sin(this.bobTime) * 0.036 * bobScale : 0;
    const sway = this.speed > 0.35 ? Math.cos(this.bobTime * 0.5) * 0.015 * bobScale : 0;
    const fpPos = this._fpPos.set(
      this.pos.x + Math.cos(this.yaw) * sway,
      this.pos.y + eyeH + bob,
      this.pos.z - Math.sin(this.yaw) * sway
    );
    const fpLook = this._fpLook.set(
      this.pos.x + fx * 6,
      this.pos.y + (eyeH - 0.04) - Math.sin(this.pitch) * 4.5 + bob * 0.5,
      this.pos.z + fz * 6
    );

    if (this.camBlend <= 0.001) {
      camera.position.copy(fpPos);
      camera.lookAt(fpLook);
    } else {
      const tp = this.computeThirdPersonPose(bob);
      const t = this.camBlend * this.camBlend * (3 - 2 * this.camBlend);
      camera.position.lerpVectors(fpPos, tp.pos, t);
      const look = fpLook.lerp(tp.look, t);
      camera.lookAt(look);
    }
  }

  private syncAvatar(): void {
    const show = this.avatarAllowed && this.camBlend > 0.18 && this.avatarModel !== null;
    this.avatarGroup.visible = show;
    if (!this.avatarModel) return;

    // Flush on flat HQ oak floorboards; slightly tucked outdoors to hug slopes & bocage berms
    const groundY = this.insideHq ? this.pos.y : this.pos.y - 0.015;
    this.avatarGroup.position.set(this.pos.x, groundY, this.pos.z);
    this.avatarGroup.rotation.y = this.avatarYaw;

    // Drive real Mixamo skeletal Idle / Walk / Run / CrouchIdle / CrouchWalk clips via AnimationMixer
    if (
      this.avatarMixer &&
      (this.animActions.idle ||
        this.animActions.walk ||
        this.animActions.run ||
        this.animActions.crouchIdle ||
        this.animActions.crouchWalk)
    ) {
      if (show && !this.animPaused) {
        if (this.crouching) {
          if (this.speed > 0.35 && this.animActions.crouchWalk) {
            this.setAvatarAnimState("crouchWalk", 0.22);
            this.animActions.crouchWalk.setEffectiveTimeScale(
              THREE.MathUtils.clamp(this.speed / 2.15, 0.72, 1.32)
            );
          } else if (this.animActions.crouchIdle) {
            this.setAvatarAnimState("crouchIdle", 0.24);
            this.animActions.crouchIdle.setEffectiveTimeScale(1.0);
          } else {
            this.setAvatarAnimState("idle", 0.24);
          }
        } else if (this.speed > 4.9 && this.animActions.run) {
          this.setAvatarAnimState("run", 0.2);
          this.animActions.run.setEffectiveTimeScale(THREE.MathUtils.clamp(this.speed / 6.6, 0.85, 1.38));
        } else if (this.speed > 0.35 && this.animActions.walk) {
          this.setAvatarAnimState("walk", 0.2);
          this.animActions.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(this.speed / 3.8, 0.72, 1.35));
        } else {
          this.setAvatarAnimState("idle", 0.24);
          this.animActions.idle?.setEffectiveTimeScale(1.0);
        }
      }
      // Feet are planted at y = 0 with uniform scale; real Mixamo CrouchIdle / CrouchWalk drive posture.
      this.avatarModel.position.set(0, 0, 0);
      this.avatarModel.rotation.set(0, 0, 0);
      this.avatarModel.scale.set(1, 1, 1);
    }
  }

  canMountTank(parkedTankPos: THREE.Vector3): boolean {
    if (this.insideHq) return false;
    return Math.hypot(this.pos.x - parkedTankPos.x, this.pos.z - parkedTankPos.z) <= 6.8;
  }

  /** Score of the last prompt from getNearestPrompt, comparable with targetScore. */
  promptScore = Infinity;

  /** How strongly the player is aiming at something they can use: lower is better (near and in view). */
  targetScore(x: number, z: number, reach: number): number {
    const dx = x - this.pos.x;
    const dz = z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1e-3;
    const facing = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / dist; // 1 = straight ahead
    return dist / reach + (1 - facing) * 1.5;
  }

  getNearestPrompt(): FootPromptAction | null {
    if (this.insideHq) {
      let best: InteriorInteractable | null = null;
      let bestD = Infinity;
      for (const item of this.hq.interactables) {
        if (item.isExit) continue; // Sprint 19.1: Seamless walk-through auto-exit
        const wx = this.hq.origin.x + item.localPos.x;
        const wz = this.hq.origin.z + item.localPos.z;
        const d = Math.hypot(this.pos.x - wx, this.pos.z - wz);
        if (d <= item.radius && d < bestD) {
          best = item;
          bestD = d;
        }
      }
      return best ? { kind: "interior-item", label: best.promptLabel, item: best } : null;
    }

    // Offer whichever slit or soldier the player is nearest to and facing (HQ door opens automatically!)
    let best: FootPromptAction | null = null;
    let bestScore = Infinity;
    const consider = (x: number, z: number, reach: number, make: () => FootPromptAction) => {
      if (Math.hypot(this.pos.x - x, this.pos.z - z) >= reach) return;
      const score = this.targetScore(x, z, reach);
      if (score < bestScore) {
        bestScore = score;
        best = make();
      }
    };

    consider(this.bunkerSlit.x, this.bunkerSlit.z, 4.5, () => ({
      kind: "bunker-slit",
      label: "Peer Inside OP-4 Observation Slit",
    }));
    const door = this.activeFarmhouseDoor;
    const nearHqThreshold = Math.hypot(this.pos.x - door.x, this.pos.z - door.z) < 3.85;
    for (const npc of this.people.npcs) {
      // T/5 Frye is handled through a single unified narrative-npc path using his live position
      if (npc.spec.id === "npc-frye") continue;
      // Tighten Pfc. Sam Callahan's reach and suppress near the open HQ doorway threshold
      const reach = npc.spec.id === "npc-farmhouse-guard" ? 2.1 : 4.2;
      if (nearHqThreshold && npc.spec.id === "npc-farmhouse-guard") continue;
      const nx = npc.root.position.x;
      const nz = npc.root.position.z;
      consider(nx, nz, reach, () => ({ kind: "npc", label: `Talk to ${npc.spec.name}`, npc }));
    }

    this.promptScore = bestScore;
    return best;
  }

  getZoneLabel(): string {
    if (this.insideHq) return "Field HQ Interior";
    if (Math.hypot(this.pos.x + 14, this.pos.z + 76) < 20) return "Normandy Farmyard";
    if (Math.hypot(this.pos.x - VILLAGE_CROSSROADS.x, this.pos.z - VILLAGE_CROSSROADS.z) < 34) return "Village Crossroads";
    if (Math.hypot(this.pos.x - 16, this.pos.z + 100) < 18) return "OP-4 Bunker";
    if (Math.hypot(this.pos.x - 48, this.pos.z + 32) < 18) return "Old Supply Depot";
    if (Math.hypot(this.pos.x + 88, this.pos.z + 74) < 22) return "Ridge Overlook";
    const s = getSurfaceKind(this.pos.x, this.pos.z);
    if (s === "bridge") return "Timber Bridge";
    if (s === "mud") return "Mud Test Pit";
    if (s === "road") return "Dirt Road";
    return "Countryside";
  }

  get speedKmh(): number {
    return Math.round(this.speed * 3.6);
  }
}
