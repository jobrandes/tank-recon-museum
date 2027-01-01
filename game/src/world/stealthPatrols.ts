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
  recoveredFromSpotted: boolean;
  breakingLos: boolean;
  recoveryProgress: number; // 0..1 while alertState === "spotted"
  taggedCount: number;
  totalTargets: number;
  nearestPatrolDist: number;
  inMissionZone: boolean;
  detectionReason: "none" | "sight" | "sound";
  concealedInCover: boolean;
}

const RIGGED_SOLDIER_GLB = "/assets/characters/player_soldier.glb?v=17";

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
  private recoveryElapsed = 0;
  private readonly recoveryDuration = 4.2;

  private readonly sightRangeBase = 21;
  private readonly sightHalfAngleRad = THREE.MathUtils.degToRad(48);
  private readonly sightHalfAngleCos = Math.cos(THREE.MathUtils.degToRad(48));
  private readonly hearingQuiet = 4.2;
  private readonly hearingLoud = 9.8;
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

    const gltfLoader = new GLTFLoader();
    const groundModel = (obj: THREE.Object3D, targetHeight: number, sink = 0.02) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const scale = targetHeight / Math.max(0.05, size.y);
      obj.scale.setScalar(scale);
      obj.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(obj);
      const center = scaledBox.getCenter(new THREE.Vector3());
      obj.position.set(-center.x, -scaledBox.min.y - sink, -center.z);
    };

    const makeSawhorse = (xOff: number, zOff: number, rotY: number): THREE.Group => {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x624d36, roughness: 0.92 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc29e57, roughness: 0.84 });
      const darkStripeMat = new THREE.MeshStandardMaterial({ color: 0x2c2823, roughness: 0.88 });
      const g = new THREE.Group();
      // 4 grounded A-frame legs planted at y = 0
      for (const sx of [-1.2, 1.2]) {
        for (const sz of [-0.34, 0.34]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.18, 0.11), woodMat);
          leg.position.set(sx, 0.54, sz);
          leg.rotation.x = sz > 0 ? -0.26 : 0.26;
          leg.castShadow = true;
          leg.receiveShadow = true;
          g.add(leg);
        }
      }
      // Two horizontal barricade planks supported cleanly by the A-frame legs
      const lowerPlank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.08), woodMat);
      lowerPlank.position.set(0, 0.52, 0);
      lowerPlank.castShadow = true;
      lowerPlank.receiveShadow = true;
      g.add(lowerPlank);

      const topPlank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.26, 0.09), stripeMat);
      topPlank.position.set(0, 0.96, 0);
      topPlank.castShadow = true;
      topPlank.receiveShadow = true;
      g.add(topPlank);

      for (const bx of [-1.15, -0.38, 0.38, 1.15]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.27, 0.1), darkStripeMat);
        band.position.set(bx, 0.96, 0);
        g.add(band);
      }

      g.position.set(xOff, -0.02, zOff);
      g.rotation.y = rotY;
      return g;
    };

    const targetGroups = new Map<string, THREE.Group>();

    for (const s of specs) {
      const markerGroup = new THREE.Group();
      markerGroup.name = `ReconTarget_${s.id}`;
      const gy = getTerrainHeight(s.x, s.z);
      markerGroup.position.set(s.x, gy, s.z);

      // Contact shadow + real circle collider so players cannot walk through recon targets
      const radius = s.id === "recon-roadblock" ? 2.1 : s.id === "recon-ambush" ? 1.8 : 1.4;
      markerGroup.add(makeContactShadow(radius * 1.12, radius * 0.92, 0.48, 0.045));
      this.colliders.push({ x: s.x, z: s.z, radius, kind: "prop" });

      // Grounded structural detail per target (zero bare floating cubes)
      if (s.id === "recon-roadblock") {
        markerGroup.add(makeSawhorse(0, 0, 0.24));
      } else if (s.id === "recon-relay") {
        const mastMat = new THREE.MeshStandardMaterial({ color: 0x353934, metalness: 0.55, roughness: 0.52 });
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 3.6, 8), mastMat);
        mast.position.set(0.58, 1.76, -0.24);
        mast.castShadow = true;
        markerGroup.add(mast);
        const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 0.28, 6), mastMat);
        tripod.position.set(0.58, 0.12, -0.24);
        markerGroup.add(tripod);
      }

      // Subtle floating brass diamond marker above props (replaces slope-clipping flat yellow ground ring)
      const beaconGeo = new THREE.OctahedronGeometry(0.16, 0);
      const beaconMat = new THREE.MeshBasicMaterial({
        color: 0xf1c764,
        transparent: true,
        opacity: 0.72,
      });
      const ringMesh = new THREE.Mesh(beaconGeo, beaconMat);
      ringMesh.position.y = s.id === "recon-relay" ? 3.95 : 2.35;
      markerGroup.add(ringMesh);

      this.group.add(markerGroup);
      targetGroups.set(s.id, markerGroup);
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

    // Sprint 21: Dress all 3 recon targets + key Normandy approaches with Sketchfab CC-BY WWII props (`?v=21`)
    const placeLocalProp = (
      parent: THREE.Group,
      template: THREE.Object3D,
      xOff: number,
      zOff: number,
      ry: number,
      targetHeight: number,
      shadowRx?: number,
      shadowRz?: number,
      colliderR?: number
    ) => {
      const obj = template.clone(true);
      groundModel(obj, targetHeight, 0.03);
      obj.position.x += xOff;
      obj.position.z += zOff;
      obj.rotation.y = ry;
      parent.add(obj);
      if (shadowRx && shadowRz) {
        const sh = makeContactShadow(shadowRx, shadowRz, 0.48, 0.045);
        sh.position.set(xOff, 0.035, zOff);
        sh.rotation.y = ry;
        parent.add(sh);
      }
      if (colliderR && colliderR > 0) {
        this.colliders.push({
          x: parent.position.x + xOff,
          z: parent.position.z + zOff,
          radius: colliderR,
          kind: "prop",
        });
      }
    };

    const placeWorldProp = (
      template: THREE.Object3D,
      wx: number,
      wz: number,
      ry: number,
      targetHeight: number,
      shadowRx: number,
      shadowRz: number,
      colliderR?: number
    ) => {
      const holder = new THREE.Group();
      const gy = getTerrainHeight(wx, wz);
      holder.position.set(wx, gy, wz);
      const obj = template.clone(true);
      groundModel(obj, targetHeight, 0.04);
      obj.rotation.y = ry;
      holder.add(obj);
      const sh = makeContactShadow(shadowRx, shadowRz, 0.48, 0.045);
      sh.rotation.y = ry;
      holder.add(sh);
      this.group.add(holder);
      if (colliderR && colliderR > 0) {
        this.colliders.push({ x: wx, z: wz, radius: colliderR, kind: "prop" });
      }
    };

    Promise.allSettled([
      gltfLoader.loadAsync("/assets/models/ww2_sandbag_wall.glb?v=21"),
      gltfLoader.loadAsync("/assets/models/ww2_czech_hedgehog.glb?v=21"),
      gltfLoader.loadAsync("/assets/models/ww2_barbed_wire.glb?v=21"),
      gltfLoader.loadAsync("/assets/models/ww2_tarp_supply.glb?v=21"),
      gltfLoader.loadAsync("/assets/models/ww2_farm_cart.glb?v=21"),
      gltfLoader.loadAsync("/assets/models/ww2_oil_drum.glb?v=21"),
      gltfLoader.loadAsync("/assets/models/scanned_crate.glb"),
      gltfLoader.loadAsync("/assets/interior/field_radio.glb"),
    ]).then(([sandbagRes, hedgehogRes, wireRes, tarpRes, cartRes, drumRes, crateRes, radioRes]) => {
      const roadblockG = targetGroups.get("recon-roadblock");
      const ambushG = targetGroups.get("recon-ambush");
      const relayG = targetGroups.get("recon-relay");

      // 1. Stacked sandbag walls (Roadblock, Ambush, Radio Relay + Crossroads corner)
      if (sandbagRes.status === "fulfilled") {
        const sb = sandbagRes.value.scene;
        if (roadblockG) {
          placeLocalProp(roadblockG, sb, -1.65, 0.68, 0.25, 0.85, 0.8, 1.5, 0.85);
          placeLocalProp(roadblockG, sb, 1.65, -0.52, -0.30, 0.85, 0.8, 1.5, 0.85);
        }
        if (ambushG) {
          placeLocalProp(ambushG, sb, -1.05, 0.65, 0.55, 0.88, 0.8, 1.5, 0.82);
          placeLocalProp(ambushG, sb, 0.95, 0.65, -0.45, 0.88, 0.8, 1.5, 0.82);
        }
        if (relayG) {
          placeLocalProp(relayG, sb, -1.05, 0.52, 0.85, 0.82, 0.8, 1.5, 0.80);
        }
        // Village Crossroads defensive corner — placed fully on open terrain clear of NormandyRuralBarn's concrete slab (-130.5, 9.5)
        placeWorldProp(sb, -135.8, 16.8, 0.42, 0.90, 0.8, 1.6, 1.1);
      }

      // 2. Czech Hedgehog anti-tank obstacles (Roadblock + East Bridge approaches)
      if (hedgehogRes.status === "fulfilled") {
        const hh = hedgehogRes.value.scene;
        if (roadblockG) {
          placeLocalProp(roadblockG, hh, 0.85, 1.18, 0.45, 1.45, 0.85, 0.85, 0.82);
          placeLocalProp(roadblockG, hh, -1.15, -1.15, -0.32, 1.42, 0.85, 0.85, 0.82);
        }
        // Flanking the East Timber Bridge approach
        placeWorldProp(hh, 72.4, 15.8, 0.35, 1.45, 0.85, 0.85, 0.85);
        placeWorldProp(hh, 72.4, 26.2, -0.42, 1.45, 0.85, 0.85, 0.85);
      }

      // 3. Barbed wire wooden barriers (Roadblock hedgerow shoulder, Ambush edge, Crossroads)
      if (wireRes.status === "fulfilled") {
        const bw = wireRes.value.scene;
        if (roadblockG) {
          placeLocalProp(roadblockG, bw, -2.55, -0.25, 0.52, 0.88, 1.2, 0.55, 0.90);
        }
        if (ambushG) {
          placeLocalProp(ambushG, bw, 0.15, -1.15, 0.14, 0.86, 1.2, 0.55, 0.88);
        }
        placeWorldProp(bw, -133.8, 15.2, 0.38, 0.88, 1.2, 0.55, 0.9);
      }

      // 4. Tarp-covered supply crate stacks (muted olive-drab khaki, scaled down ~0.55x, clear of relay mast)
      if (tarpRes.status === "fulfilled") {
        const tp = tarpRes.value.scene;
        tp.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const mat of mats) {
              if (mat instanceof THREE.MeshStandardMaterial) {
                mat.color.setHex(0x6b6f57);
                mat.roughness = 0.92;
                mat.metalness = 0.0;
              }
            }
          }
        });
        if (ambushG) {
          placeLocalProp(ambushG, tp, 0.14, 0.04, 0.40, 0.46, 0.65, 0.95);
        }
        if (relayG) {
          placeLocalProp(relayG, tp, 1.18, 0.96, -0.35, 0.44, 0.62, 0.92);
        }
        placeWorldProp(tp, 49.5, -34.2, 0.28, 0.48, 0.72, 1.0, 0.85);
      }

      // 5. Rustic wooden Normandy farm carts (Farmhouse yard & village edge)
      if (cartRes.status === "fulfilled") {
        const ct = cartRes.value.scene;
        placeWorldProp(ct, -20.2, -68.8, 0.65, 1.12, 1.35, 0.72, 1.25);
        placeWorldProp(ct, -131.8, 34.5, -0.82, 1.10, 1.35, 0.72, 1.25);
      }

      // 6. Rusted 55-gallon steel oil drums (muted weathered olive-drab / dark rust tint)
      if (drumRes.status === "fulfilled") {
        const dr = drumRes.value.scene;
        dr.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const mat of mats) {
              if (mat instanceof THREE.MeshStandardMaterial) {
                mat.color.setHex(0x5c5b4f);
                mat.roughness = Math.max(mat.roughness, 0.78);
                mat.metalness = Math.min(mat.metalness, 0.35);
              }
            }
          }
        });
        if (relayG) {
          placeLocalProp(relayG, dr, -0.92, -0.58, 0.3, 0.90, 0.42, 0.42);
        }
        placeWorldProp(dr, 45.2, -30.5, 0.2, 0.90, 0.42, 0.42, 0.42);
        placeWorldProp(dr, 45.9, -29.9, -0.6, 0.90, 0.42, 0.42, 0.42);
        placeWorldProp(dr, 44.6, -29.7, 1.1, 0.90, 0.42, 0.42, 0.42);
      }

      // Keep existing scanned_crate + field_radio perched atop the Field Radio Relay
      if (crateRes.status === "fulfilled" && relayG) {
        const crate = crateRes.value.scene.clone(true);
        groundModel(crate, 0.78, 0.03);
        crate.position.x -= 0.04;
        crate.position.z -= 0.08;
        crate.rotation.y = -0.18;
        relayG.add(crate);

        if (radioRes.status === "fulfilled") {
          const radio = radioRes.value.scene.clone(true);
          groundModel(radio, 0.42, 0.01);
          radio.position.x -= 0.04;
          radio.position.y += 0.76;
          radio.position.z -= 0.08;
          radio.rotation.y = 0.4;
          relayG.add(radio);
        }
      }
    });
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
      {
        id: "patrol-south-gap",
        label: "Patrol Charlie",
        speed: 1.85,
        waypoints: [
          [-38, 54],
          [2, 54],
        ],
      },
      {
        id: "patrol-crossroads-lane",
        label: "Patrol Delta",
        speed: 1.95,
        waypoints: [
          [6, 6],
          [-36, 6],
        ],
      },
    ];

    const coneGeo = this.createSightConeGeometry(this.sightRangeBase, this.sightHalfAngleRad);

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
    const patrolVariants = [
      {
        // Patrol Alpha — cool slate field-gray scout, standard build, slung M1 Garand
        tint: 0x7a878c,
        gearTint: 0x626b6e,
        scale: new THREE.Vector3(1.0, 1.01, 1.0),
        walkRate: 0.96,
        phaseOffset: 0.0,
        weaponUrl: "/assets/weapons/m1_garand.glb",
      },
      {
        // Patrol Bravo — warmer olive-gray flank spotter, slightly stockier/shorter, slung M1 Carbine
        tint: 0x91947f,
        gearTint: 0x756c58,
        scale: new THREE.Vector3(1.04, 0.96, 1.04),
        walkRate: 0.87,
        phaseOffset: 0.45,
        weaponUrl: "/assets/weapons/m1_carbine.glb",
      },
    ];

    const normalizeWeapon = (raw: THREE.Group): THREE.Group => {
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
      const aligned = new THREE.Group();
      if (size.z >= size.y && size.z >= size.x) {
        centered.rotation.x = Math.PI / 2;
        const flat = new THREE.Group();
        flat.add(centered);
        flat.rotation.y = Math.PI / 2;
        aligned.add(flat);
      } else {
        aligned.add(centered);
      }
      return aligned;
    };

    Promise.all([
      loader.loadAsync(RIGGED_SOLDIER_GLB),
      ...patrolVariants.map((v) => loader.loadAsync(v.weaponUrl).catch(() => null)),
    ])
      .then(([gltf, ...weaponGltfs]) => {
        const walkClip =
          gltf.animations.find((c) => c.name === "Walk") ||
          gltf.animations.find((c) => c.name.toLowerCase().includes("walk"));
        const idleClip =
          gltf.animations.find((c) => c.name === "Idle") ||
          gltf.animations.find((c) => c.name.toLowerCase().includes("idle"));

        for (let i = 0; i < this.patrols.length; i++) {
          const p = this.patrols[i];
          const variant = patrolVariants[i % patrolVariants.length];
          const clone = SkeletonUtils.clone(gltf.scene);
          clone.scale.copy(variant.scale);

          // Distinct field-gray / olive-gray uniform & gear tints so Alpha and Bravo don't look like twins
          clone.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              obj.frustumCulled = false;
              if (obj.material instanceof THREE.MeshStandardMaterial) {
                const mat = obj.material.clone();
                const isGear = mat.name.includes("misc") || mat.name.includes("helm");
                mat.color.multiply(new THREE.Color(isGear ? variant.gearTint : variant.tint));
                obj.material = mat;
              }
            }
          });

          // Distinct slung weapon silhouette attached to Spine1
          const wGltf = weaponGltfs[i];
          if (wGltf) {
            const weapon = normalizeWeapon(wGltf.scene.clone(true));
            weapon.name = "PatrolSlungWeapon";
            const spineBone =
              clone.getObjectByName("Spine1") ||
              clone.getObjectByName("Spine2") ||
              clone.getObjectByName("Spine");
            if (spineBone) {
              weapon.position.set(-0.18, 0.04, -0.22);
              weapon.rotation.set(0.06, 0, i === 0 ? -0.42 : -0.52);
              spineBone.add(weapon);
            }
          }

          const ph = p.root.getObjectByName("placeholder");
          if (ph) p.root.remove(ph);
          p.root.add(clone);

          const mixer = new THREE.AnimationMixer(clone);
          p.mixer = mixer;
          if (walkClip) {
            const act = mixer.clipAction(walkClip);
            act.setLoop(THREE.LoopRepeat, Infinity);
            act.setEffectiveTimeScale(variant.walkRate);
            act.time = variant.phaseOffset;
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
    this.recoveryElapsed = 0;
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
    inStealthEligibleState: boolean,
    hearingRadiusOverride?: number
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
    let detectionReason: "none" | "sight" | "sound" = "none";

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
        // Resolve patrol separation against tree trunks, boulders, and roadblock props
        const patrolR = 0.48;
        for (const c of this.colliders) {
          const cdx = p.pos.x - c.x;
          const cdz = p.pos.z - c.z;
          const minD = patrolR + c.radius;
          const dSq = cdx * cdx + cdz * cdz;
          if (dSq < minD * minD && dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            p.pos.x += (cdx / d) * (minD - d);
            p.pos.z += (cdz / d) * (minD - d);
          }
        }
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

      if (inStealthEligibleState) {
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
            if (rate > maxGainRate) {
              maxGainRate = rate;
              detectionReason = "sight";
            }
          }
        }

        // Hearing radius check (sprinting/standing loud; crouched quiet; vehicles can override)
        const loud = playerSpeed > 4.6 && !playerCrouching;
        const hearR =
          hearingRadiusOverride !== undefined
            ? hearingRadiusOverride
            : loud
              ? this.hearingLoud
              : playerSpeed > 0.4
                ? this.hearingQuiet * detectionMultiplier
                : 0;
        if (!seen && hearR > 0 && pDist <= hearR) {
          const closeness = 1 - pDist / Math.max(1, hearR);
          const rate = 22 + closeness * 46;
          if (rate > maxGainRate) {
            maxGainRate = rate;
            detectionReason = "sound";
          }
        }
      }
    }

    let justSpotted = false;
    let recoveredFromSpotted = false;
    let breakingLos = false;

    if (this.spottedTriggered) {
      if (inStealthEligibleState && maxGainRate > 0) {
        // Still inside patrol sightline or loud radius — hold alert and slowly decay any recovery progress
        this.recoveryElapsed = Math.max(0, this.recoveryElapsed - dt * 1.4);
        this.alertLevel = 100;
        this.alertState = "spotted";
      } else {
        // Out of sight/hearing — fill recovery bar faster when crouched in cover/bocage
        breakingLos = true;
        const coverBoost = playerCrouching ? 1.45 : 1.0;
        this.recoveryElapsed = Math.min(this.recoveryDuration, this.recoveryElapsed + dt * coverBoost);
        const progress = this.recoveryElapsed / this.recoveryDuration;
        this.alertLevel = Math.max(0, Math.round((1 - progress) * 100));
        this.alertState = "spotted";
        if (this.recoveryElapsed >= this.recoveryDuration) {
          this.recoveryElapsed = 0;
          this.spottedTriggered = false;
          this.alertLevel = 0;
          this.alertState = "unseen";
          recoveredFromSpotted = true;
        }
      }
    } else if (inStealthEligibleState) {
      if (maxGainRate > 0) {
        this.alertLevel = Math.min(100, this.alertLevel + maxGainRate * dt);
      } else {
        // Crisp cool-down when breaking line of sight / slipping back into cover
        this.alertLevel = Math.max(0, this.alertLevel - 28 * dt);
      }

      if (this.alertLevel >= 100) {
        this.alertState = "spotted";
        this.spottedTriggered = true;
        this.recoveryElapsed = 0;
        justSpotted = true;
      } else if (this.alertLevel >= 20) {
        this.alertState = "suspicious";
      } else {
        this.alertState = "unseen";
      }
    } else {
      this.alertLevel = Math.max(0, this.alertLevel - 32 * dt);
      this.alertState = this.alertLevel >= 20 ? "suspicious" : "unseen";
    }

    const recoveryProgress = this.spottedTriggered
      ? Math.max(0, Math.min(1, this.recoveryElapsed / this.recoveryDuration))
      : 0;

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
      recoveredFromSpotted,
      breakingLos,
      recoveryProgress,
      taggedCount: this.taggedCount,
      totalTargets: this.targets.length,
      nearestPatrolDist: nearestDist,
      inMissionZone: nearestDist < 58,
      detectionReason,
      concealedInCover: playerCrouching && maxGainRate === 0 && this.alertState === "unseen",
    };
  }

  /** Direct Patrol Bravo to sweep toward a clearing coordinate (second half trigger). */
  triggerClearingSweep(targetX: number, targetZ: number): void {
    const p = this.patrols[1] ?? this.patrols[0];
    if (!p) return;
    p.waypoints = [
      [targetX - 10, targetZ - 14],
      [targetX + 4, targetZ - 2],
      [targetX + 12, targetZ + 12],
      [targetX - 12, targetZ + 8],
    ];
    p.wpIndex = 0;
    p.waitTimer = 0;
    p.speed = Math.max(p.speed, 2.35);
  }

  /** Check whether any active patrol currently has a clear line of sight on a world point (e.g., Frye). */
  isPointSeenByPatrol(x: number, z: number, rangeFactor = 0.78): boolean {
    const effRange = this.sightRangeBase * rangeFactor;
    for (const p of this.patrols) {
      const pdx = x - p.pos.x;
      const pdz = z - p.pos.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist > effRange) continue;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const dot = (pdx * fx + pdz * fz) / Math.max(0.001, pDist);
      if (dot >= this.sightHalfAngleCos && this.hasLineOfSight(p.pos.x, p.pos.z, x, z)) {
        return true;
      }
    }
    return false;
  }

  /** Remove the dynamically spawned alarm patrol (used when starting a new recon run). */
  removeAlarmPatrol(): void {
    const idx = this.patrols.findIndex((p) => p.id === "patrol-alarm");
    if (idx === -1) return;
    const [removed] = this.patrols.splice(idx, 1);
    this.group.remove(removed.root);
  }

  /** Distance from any world point to the nearest active patrol. */
  getNearestPatrolDist(x: number, z: number): number {
    let best = Infinity;
    for (const p of this.patrols) {
      const d = Math.hypot(x - p.pos.x, z - p.pos.z);
      if (d < best) best = d;
    }
    return best;
  }

  /** Number of active patrols currently deployed. */
  getPatrolCount(): number {
    return this.patrols.length;
  }

  /** Deploy an extra patrol reusing the first patrol's model when alarm escalates. */
  spawnAlarmPatrol(waypoints: Array<[number, number]>): boolean {
    if (this.patrols.some((p) => p.id === "patrol-alarm") || waypoints.length < 2) return false;
    const template = this.patrols[0];
    if (!template) return false;
    const [sx, sz] = waypoints[0];
    const sy = getTerrainHeight(sx, sz);
    const root = SkeletonUtils.clone(template.root) as THREE.Group;
    root.name = "patrol-alarm";
    root.position.set(sx, sy, sz);
    const coneMat = template.coneMat.clone();
    coneMat.color.setHex(0xd9534f);
    coneMat.opacity = 0.24;
    let coneMesh = template.coneMesh;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry === template.coneMesh.geometry) {
        obj.material = coneMat;
        coneMesh = obj;
      }
      if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
      }
    });
    this.group.add(root);
    let mixer: THREE.AnimationMixer | undefined;
    let walkAction: THREE.AnimationAction | undefined;
    let idleAction: THREE.AnimationAction | undefined;
    if (template.walkAction) {
      mixer = new THREE.AnimationMixer(root);
      const walkClip = template.walkAction.getClip();
      walkAction = mixer.clipAction(walkClip);
      walkAction.setLoop(THREE.LoopRepeat, Infinity);
      walkAction.setEffectiveTimeScale(1.05);
      walkAction.play();
      if (template.idleAction) {
        idleAction = mixer.clipAction(template.idleAction.getClip());
        idleAction.setLoop(THREE.LoopRepeat, Infinity);
      }
    }
    this.patrols.push({
      id: "patrol-alarm",
      label: "Alarm Patrol",
      waypoints,
      wpIndex: 1,
      waitTimer: 0,
      speed: 2.35,
      pos: new THREE.Vector3(sx, sy, sz),
      yaw: 0,
      root,
      coneMesh,
      coneMat,
      mixer,
      walkAction,
      idleAction,
      activeState: "walk",
    });
    return true;
  }
}
