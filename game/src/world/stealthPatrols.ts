import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { getTerrainHeight, type CircleCollider } from "./openWorld";
import { makeContactShadow } from "./contactShadow";

export type AlertState = "unseen" | "suspicious" | "spotted";

export interface StealthReconTarget {
  id: string;
  label: string;
  shortLabel: string;
  detail: string;
  x: number;
  z: number;
  yOffset: number;
  markerGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  tagged: boolean;
}

interface PatrolUnit {
  id: string;
  label: string;
  waypoints: Array<[number, number]>;
  wpIndex: number;
  waitTimer: number;
  speed: number;
  pos: THREE.Vector3;
  yaw: number;
  root: THREE.Group;
  coneMesh: THREE.Mesh;
  coneMat: THREE.MeshBasicMaterial;
  mixer?: THREE.AnimationMixer;
  walkAction?: THREE.AnimationAction;
  idleAction?: THREE.AnimationAction;
  activeState: "walk" | "idle";
}

export interface StealthUpdateResult {
  alertLevel: number; // 0..100
  alertState: AlertState;
  justSpotted: boolean;
  taggedCount: number;
  totalTargets: number;
  nearestPatrolDist: number;
  inMissionZone: boolean;
}

const RIGGED_SOLDIER_GLB = "/assets/characters/player_soldier.glb";

/**
 * Sprint 14: Non-violent, non-graphic Stealth-Recon Mission Controller.
 * - 2 opposing recon patrols looping along the hedgerow lane & village edge.
 * - Sightline cones (blocked by buildings/trees/boulders) + hearing radius.
 * - Alert meter: Unseen (0-19%) -> Suspicious (20-99%) -> Spotted (100%).
 * - 3 recon observation targets to tag with 6×30 binoculars from cover.
 */
export class StealthPatrolSystem {
  readonly group = new THREE.Group();
  readonly targets: StealthReconTarget[] = [];
  private readonly patrols: PatrolUnit[] = [];

  alertLevel = 0;
  alertState: AlertState = "unseen";
  spottedTriggered = false;
  active = true;

  private readonly sightRangeBase = 23;
  private readonly sightHalfAngleCos = Math.cos(THREE.MathUtils.degToRad(56));
  private readonly hearingQuiet = 4.6;
  private readonly hearingLoud = 10.5;
  private elapsed = 0;

  constructor(private readonly colliders: CircleCollider[]) {
    this.group.name = "Sprint14StealthPatrols";
    this.initTargets();
    this.initPatrols();
    this.loadPatrolModels();
  }

  private initTargets(): void {
    const specs: Array<{
      id: string;
      label: string;
      shortLabel: string;
      detail: string;
      x: number;
      z: number;
    }> = [
      {
        id: "recon-roadblock",
        label: "North Lane Roadblock",
        shortLabel: "Roadblock",
        detail: "Barricade blocking the north hedgerow lane — armor cannot pass.",
        x: -118,
        z: -6,
      },
      {
        id: "recon-ambush",
        label: "South Hedge Ambush",
        shortLabel: "Ambush",
        detail: "Opposing spotters positioned along the south village approach.",
        x: -108,
        z: 36,
      },
      {
        id: "recon-relay",
        label: "Field Radio Relay",
        shortLabel: "Radio Relay",
        detail: "Forward listening post overlooking the crossroads approach.",
        x: -126,
        z: 18,
      },
    ];

    for (const s of specs) {
      const markerGroup = new THREE.Group();
      const gy = getTerrainHeight(s.x, s.z);
      markerGroup.position.set(s.x, gy, s.z);

      // Clean diegetic wooden recon marker / sandbag cluster (zero gore, clear silhouette)
      const crateMat = new THREE.MeshStandardMaterial({
        color: s.id === "recon-relay" ? 0x4b5346 : 0x5c5346,
        roughness: 0.9,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 1.0), crateMat);
      base.position.y = 0.37;
      base.castShadow = true;
      base.receiveShadow = true;
      markerGroup.add(base);

      if (s.id === "recon-roadblock") {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(4.2, 0.28, 0.22),
          new THREE.MeshStandardMaterial({ color: 0xb08a42, roughness: 0.78 })
        );
        bar.position.set(0, 1.05, 0);
        bar.rotation.y = 0.32;
        bar.castShadow = true;
        markerGroup.add(bar);
      } else if (s.id === "recon-relay") {
        const mast = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.055, 3.4, 6),
          new THREE.MeshStandardMaterial({ color: 0x353835, metalness: 0.6, roughness: 0.5 })
        );
        mast.position.set(0.35, 1.7, 0);
        markerGroup.add(mast);
      } else {
        const bagMat = new THREE.MeshStandardMaterial({ color: 0x7b715a, roughness: 0.96 });
        for (let i = -1; i <= 1; i++) {
          const bag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.48), bagMat);
          bag.position.set(i * 0.92, 0.21, 0.55);
          bag.castShadow = true;
          markerGroup.add(bag);
        }
      }

      // Ground halo ring (amber when untagged, crisp emerald green when tagged)
      const ringGeo = new THREE.RingGeometry(1.55, 1.9, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe6b557,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.08;
      markerGroup.add(ringMesh);

      this.group.add(markerGroup);
      this.targets.push({
        id: s.id,
        label: s.label,
        shortLabel: s.shortLabel,
        detail: s.detail,
        x: s.x,
        z: s.z,
        yOffset: 1.5,
        markerGroup,
        ringMesh,
        tagged: false,
      });
    }
  }

  private createSightConeGeometry(range: number, halfAngleRad: number): THREE.BufferGeometry {
    const segs = 16;
    const verts: number[] = [0, 0.09, 0];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = -halfAngleRad + (i / segs) * (halfAngleRad * 2);
      verts.push(Math.sin(a) * range, 0.09, Math.cos(a) * range);
      if (i > 0) indices.push(0, i, i + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private initPatrols(): void {
    const defs: Array<{
      id: string;
      label: string;
      speed: number;
      waypoints: Array<[number, number]>;
    }> = [
      {
        id: "patrol-alpha",
        label: "Patrol Alpha",
        speed: 2.05,
        waypoints: [
          [-126, -16],
          [-106, -4],
          [-118, 12],
          [-134, 2],
        ],
      },
      {
        id: "patrol-bravo",
        label: "Patrol Bravo",
        speed: 1.9,
        waypoints: [
          [-130, 44],
          [-104, 42],
          [-102, 22],
          [-124, 26],
        ],
      },
    ];

    const coneGeo = this.createSightConeGeometry(19, THREE.MathUtils.degToRad(50));

    for (const d of defs) {
      const root = new THREE.Group();
      root.name = d.id;
      const [sx, sz] = d.waypoints[0];
      const sy = getTerrainHeight(sx, sz);
      root.position.set(sx, sy, sz);

      // Subtle translucent sightline cone on ground
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xe6c36e,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      root.add(coneMesh);

      // Contact shadow + temporary silhouette while GLB loads
      root.add(makeContactShadow(0.56, 0.56, 0.5, 0.045));
      const placeholder = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.28, 1.15, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x4b5450, roughness: 0.85 })
      );
      placeholder.name = "placeholder";
      placeholder.position.y = 0.92;
      placeholder.castShadow = true;
      root.add(placeholder);

      this.group.add(root);
      this.patrols.push({
        id: d.id,
        label: d.label,
        waypoints: d.waypoints,
        wpIndex: 1,
        waitTimer: 0,
        speed: d.speed,
        pos: new THREE.Vector3(sx, sy, sz),
        yaw: 0,
        root,
        coneMesh,
        coneMat,
        activeState: "walk",
      });
    }
  }

  private loadPatrolModels(): void {
    const loader = new GLTFLoader();
    loader
      .loadAsync(RIGGED_SOLDIER_GLB)
      .then((gltf) => {
        const walkClip =
          gltf.animations.find((c) => c.name === "Walk") ||
          gltf.animations.find((c) => c.name.toLowerCase().includes("walk"));
        const idleClip =
          gltf.animations.find((c) => c.name === "Idle") ||
          gltf.animations.find((c) => c.name.toLowerCase().includes("idle"));

        for (let i = 0; i < this.patrols.length; i++) {
          const p = this.patrols[i];
          const clone = SkeletonUtils.clone(gltf.scene);
          // Distinct muted field-gray tint so opposing patrols read clearly from US allies
          clone.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              obj.frustumCulled = false;
              if (obj.material instanceof THREE.MeshStandardMaterial) {
                const mat = obj.material.clone();
                mat.color.multiply(new THREE.Color(0x889396));
                obj.material = mat;
              }
            }
          });
          const ph = p.root.getObjectByName("placeholder");
          if (ph) p.root.remove(ph);
          p.root.add(clone);

          const mixer = new THREE.AnimationMixer(clone);
          p.mixer = mixer;
          if (walkClip) {
            const act = mixer.clipAction(walkClip);
            act.setLoop(THREE.LoopRepeat, Infinity);
            act.setEffectiveTimeScale(0.92);
            act.play();
            p.walkAction = act;
          }
          if (idleClip) {
            const act = mixer.clipAction(idleClip);
            act.setLoop(THREE.LoopRepeat, Infinity);
            p.idleAction = act;
          }
          p.activeState = "walk";
        }
      })
      .catch((err) => {
        console.warn("Patrol GLB load fallback active:", err);
      });
  }

  private hasLineOfSight(px: number, pz: number, tx: number, tz: number): boolean {
    const dx = tx - px;
    const dz = tz - pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.2) return true;
    const nx = dx / dist;
    const nz = dz / dist;

    // Check against substantial trees, boulders, and buildings in colliders
    for (const c of this.colliders) {
      if (c.radius < 0.85) continue;
      const vx = c.x - px;
      const vz = c.z - pz;
      const proj = vx * nx + vz * nz;
      if (proj <= 0.6 || proj >= dist - 0.6) continue;
      const perpSq = vx * vx + vz * vz - proj * proj;
      const blockR = c.radius * 0.82;
      if (perpSq < blockR * blockR) {
        return false;
      }
    }
    return true;
  }

  tagTarget(id: string): StealthReconTarget | null {
    const t = this.targets.find((item) => item.id === id);
    if (!t || t.tagged) return null;
    t.tagged = true;
    const mat = t.ringMesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(0x6bd07b);
    mat.opacity = 0.68;
    return t;
  }

  get taggedCount(): number {
    return this.targets.filter((t) => t.tagged).length;
  }

  resetAlertOnly(): void {
    this.alertLevel = 0;
    this.alertState = "unseen";
    this.spottedTriggered = false;
  }

  resetMission(): void {
    this.resetAlertOnly();
    for (const t of this.targets) {
      t.tagged = false;
      const mat = t.ringMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(0xe6b557);
      mat.opacity = 0.52;
    }
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    playerCrouching: boolean,
    detectionMultiplier: number,
    inStealthEligibleState: boolean
  ): StealthUpdateResult {
    this.elapsed += dt;

    // Gentle pulse on untagged recon marker rings
    for (const t of this.targets) {
      if (!t.tagged) {
        const s = 1 + Math.sin(this.elapsed * 2.6 + t.x) * 0.08;
        t.ringMesh.scale.set(s, s, 1);
      } else {
        t.ringMesh.scale.set(1, 1, 1);
      }
    }

    let nearestDist = Infinity;
    let maxGainRate = 0;

    for (const p of this.patrols) {
      const [wx, wz] = p.waypoints[p.wpIndex];
      const dx = wx - p.pos.x;
      const dz = wz - p.pos.z;
      const dist = Math.hypot(dx, dz);

      if (p.waitTimer > 0) {
        p.waitTimer -= dt;
        // Gentle lookout scan during brief waypoint pause
        p.yaw += Math.sin(this.elapsed * 1.4 + p.wpIndex) * 0.28 * dt;
        if (p.activeState !== "idle" && p.idleAction && p.walkAction) {
          p.walkAction.crossFadeTo(p.idleAction, 0.25, false);
          p.idleAction.reset().play();
          p.activeState = "idle";
        }
      } else if (dist < 0.7) {
        p.wpIndex = (p.wpIndex + 1) % p.waypoints.length;
        p.waitTimer = 1.6;
      } else {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * Math.min(1, dt * 4.5);

        p.pos.x += (dx / dist) * p.speed * dt;
        p.pos.z += (dz / dist) * p.speed * dt;
        p.pos.y = getTerrainHeight(p.pos.x, p.pos.z);

        if (p.activeState !== "walk" && p.walkAction && p.idleAction) {
          p.idleAction.crossFadeTo(p.walkAction, 0.25, false);
          p.walkAction.reset().play();
          p.activeState = "walk";
        }
      }

      p.root.position.set(p.pos.x, p.pos.y - 0.02, p.pos.z);
      p.root.rotation.y = p.yaw;
      if (p.mixer) p.mixer.update(Math.min(0.05, dt));

      // Sightline & hearing check against on-foot player
      const pdx = playerPos.x - p.pos.x;
      const pdz = playerPos.z - p.pos.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < nearestDist) nearestDist = pDist;

      if (inStealthEligibleState && !this.spottedTriggered) {
        const effSightRange = this.sightRangeBase * detectionMultiplier;
        let seen = false;
        if (pDist <= effSightRange) {
          const fx = Math.sin(p.yaw);
          const fz = Math.cos(p.yaw);
          const dot = (pdx * fx + pdz * fz) / Math.max(0.001, pDist);
          if (dot >= this.sightHalfAngleCos && this.hasLineOfSight(p.pos.x, p.pos.z, playerPos.x, playerPos.z)) {
            seen = true;
            const closeness = 1 - pDist / Math.max(1, effSightRange);
            const rate = 28 + closeness * 72;
            if (rate > maxGainRate) maxGainRate = rate;
          }
        }

        // Hearing radius check (sprinting/standing loud; crouched quiet)
        const loud = playerSpeed > 4.6 && !playerCrouching;
        const hearR = loud ? this.hearingLoud : playerSpeed > 0.4 ? this.hearingQuiet * detectionMultiplier : 0;
        if (!seen && hearR > 0 && pDist <= hearR) {
          const closeness = 1 - pDist / Math.max(1, hearR);
          const rate = 22 + closeness * 46;
          if (rate > maxGainRate) maxGainRate = rate;
        }
      }
    }

    let justSpotted = false;
    if (inStealthEligibleState && !this.spottedTriggered) {
      if (maxGainRate > 0) {
        this.alertLevel = Math.min(100, this.alertLevel + maxGainRate * dt);
      } else {
        this.alertLevel = Math.max(0, this.alertLevel - 24 * dt);
      }

      if (this.alertLevel >= 100) {
        this.alertState = "spotted";
        this.spottedTriggered = true;
        justSpotted = true;
      } else if (this.alertLevel >= 20) {
        this.alertState = "suspicious";
      } else {
        this.alertState = "unseen";
      }
    } else if (!inStealthEligibleState && !this.spottedTriggered) {
      this.alertLevel = Math.max(0, this.alertLevel - 32 * dt);
      this.alertState = this.alertLevel >= 20 ? "suspicious" : "unseen";
    }

    // Tint ground sightline cones to mirror alert state
    const coneColor =
      this.alertState === "spotted"
        ? 0xd9534f
        : this.alertState === "suspicious"
          ? 0xf0a63e
          : 0xe6c36e;
    const coneOpacity =
      this.alertState === "spotted"
        ? 0.28
        : this.alertState === "suspicious"
          ? 0.22
          : 0.14;
    for (const p of this.patrols) {
      p.coneMat.color.setHex(coneColor);
      p.coneMat.opacity = coneOpacity;
    }

    return {
      alertLevel: this.alertLevel,
      alertState: this.alertState,
      justSpotted,
      taggedCount: this.taggedCount,
      totalTargets: this.targets.length,
      nearestPatrolDist: nearestDist,
      inMissionZone: nearestDist < 58,
    };
  }
}
