import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { getTerrainHeight, VILLAGE_CROSSROADS, type CircleCollider } from "./openWorld";
import { makeContactShadow } from "./contactShadow";
import { FRYE_CLEARING_POS } from "../data/phase3Dialogue";

export interface NpcDialogueSpec {
  id: string;
  name: string;
  role: string;
  locationLabel: string;
  modelUrl: string;
  greeting: string;
  historicalNote: string;
  scoutTip: string;
  unlockManualId?: string;
  x: number;
  z: number;
  facingDeg: number;
  heightScale?: number;
  /** Optional August 1944 WWII period weapon GLB slung diagonally across the back. */
  weaponUrl?: string;
  /** Gentle idle look-around yaw sway amplitude in radians (0 = steady watch). */
  lookSwayRad?: number;
  /** Idle cycle speed multiplier for natural variety across the staging area. */
  idleRate?: number;
}

export interface SpawnedNpc {
  spec: NpcDialogueSpec;
  root: THREE.Group;
  inner: THREE.Group;
  mixer?: THREE.AnimationMixer;
  baseYaw: number;
  phase: number;
  talked: boolean;
}

const RIGGED_SOLDIER_GLB = "/assets/characters/player_soldier.glb?v=17";
const OFFICER_GLB = "/assets/characters/ww2_soldier_officer.glb";
const HELMET_GLB = "/assets/characters/ww2_soldier_helmet.glb";
const M1_GARAND_GLB = "/assets/weapons/m1_garand.glb";
const M1_CARBINE_GLB = "/assets/weapons/m1_carbine.glb";
const THOMPSON_GLB = "/assets/weapons/thompson_m1a1.glb";
const VX = VILLAGE_CROSSROADS.x;
const VZ = VILLAGE_CROSSROADS.z;

/**
 * 10 real CC-BY-4.0 Sketchfab WWII soldiers (normalized in Blender with lowered arms)
 * staged naturally across Farmhouse HQ, OP-4 Bunker, Village Crossroads / Motor Pool No. 2,
 * and East Timber Bridge.
 */
export const SKETCHFAB_NPCS: NpcDialogueSpec[] = [
  // --- Farmhouse HQ (2 soldiers) ---
  {
    id: "npc-farmhouse-lt",
    name: "Lt. Arthur Miller",
    role: "Recon Officer • Farmhouse HQ",
    locationLabel: "Normandy Farmhouse",
    modelUrl: OFFICER_GLB,
    weaponUrl: M1_CARBINE_GLB,
    greeting: "Field HQ is open inside the stone doors—check the aerial map and SCR-300 radio.",
    historicalNote: "Thick stone farmhouses kept topographic maps dry and field radios working through overcast Normandy weather.",
    scoutTip: "Tap the farmhouse doors to enter Field HQ.",
    unlockManualId: "farmhouse",
    x: -10.8,
    z: -68.8,
    facingDeg: 22,
    heightScale: 1.01,
    lookSwayRad: 0.14,
    idleRate: 0.95,
  },
  {
    id: "npc-farmhouse-guard",
    name: "Pfc. Sam Callahan",
    role: "HQ Sentry • Farmhouse Yard",
    locationLabel: "Normandy Farmhouse",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_GARAND_GLB,
    greeting: "Morning, Scout! Willys Jeep is fueled up right outside the stone yard.",
    historicalNote: "Field headquarters kept a 24-hour perimeter watch and painted unit codes faintly on yard gates to guide couriers.",
    scoutTip: "Follow the dirt road southwest to reach Village Crossroads.",
    unlockManualId: "farmhouse",
    x: -16.2,
    z: -68.4,
    facingDeg: 48,
    heightScale: 0.98,
    lookSwayRad: 0.18,
    idleRate: 1.08,
  },

  // --- OP-4 Bunker (2 spotters) ---
  {
    id: "npc-op4-spotter-w",
    name: "Sgt. Mateo Reyes",
    role: "Forward Observer • OP-4 Bunker",
    locationLabel: "OP-4 Observation Bunker",
    modelUrl: HELMET_GLB,
    weaponUrl: THOMPSON_GLB,
    greeting: "Look south through the bunker slit with your 6×30 binoculars and tag the Sherman and bridge.",
    historicalNote: "US paratroopers and rangers wore netted M1 helmets stuffed with burlap strips to break up their outline in hedgerows.",
    scoutTip: "Use the Binoculars shutter to snap targets onto the HQ map!",
    unlockManualId: "history-easy8",
    x: 13.3,
    z: -97.6,
    facingDeg: 14,
    heightScale: 1.0,
    lookSwayRad: 0.22,
    idleRate: 0.88,
  },
  {
    id: "npc-op4-spotter-e",
    name: "Cpl. Ben Delgado",
    role: "Rangefinder • OP-4 Bunker",
    locationLabel: "OP-4 Observation Bunker",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_GARAND_GLB,
    greeting: "Convoy dust coming up from the east valley—visibility is crystal clear today.",
    historicalNote: "Forward observers logged convoy timing, bridge weight limits, and weather changes using waterproof grease pencils.",
    scoutTip: "Try spotting the East Timber Bridge through OP-4’s rangefinder.",
    x: 19.4,
    z: -97.2,
    facingDeg: -18,
    heightScale: 1.03,
    lookSwayRad: 0.2,
    idleRate: 1.02,
  },

  // --- Village Crossroads & Motor Pool No. 2 (4 soldiers) ---
  {
    id: "npc-village-cafe",
    name: "Lt. Paul Laurent",
    role: "Liaison • Café du Carrefour",
    locationLabel: "Village Crossroads",
    modelUrl: OFFICER_GLB,
    weaponUrl: M1_CARBINE_GLB,
    greeting: "Welcome to the Carrefour! This corner café still keeps hot coffee for passing dispatch riders.",
    historicalNote: "After liberation, Normandy cafés quickly became unofficial bulletin boards where locals shared bridge and road conditions.",
    scoutTip: "Follow the yellow directional signpost for HQ, OP-4, and the Depot.",
    unlockManualId: "village-crossroads",
    x: VX - 11.4,
    z: VZ - 10.6,
    facingDeg: 35,
    heightScale: 1.02,
    lookSwayRad: 0.16,
    idleRate: 0.92,
  },
  {
    id: "npc-motorpool-fuel",
    name: "Cpl. Hank Kowalski",
    role: "Fuel Crew • Motor Pool No. 2",
    locationLabel: "Motor Pool No. 2",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_CARBINE_GLB,
    greeting: "80-octane drums are topped off and the supply trucks loop right past the garage bay.",
    historicalNote: "Every armored column depended on motor pool crews servicing VVSS bogies, tracks, and 5-gallon jerry cans daily.",
    scoutTip: "Drive the Sherman through the mud pit to feel the tracks grip.",
    unlockManualId: "hvss",
    x: VX + 7.6,
    z: VZ + 11.8,
    facingDeg: -58,
    heightScale: 0.99,
    lookSwayRad: 0.15,
    idleRate: 1.12,
  },
  {
    id: "npc-village-signpost",
    name: "Pvt. Eddie Novak",
    role: "Traffic MP • Village Crossroads",
    locationLabel: "Village Crossroads",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_GARAND_GLB,
    greeting: "Convoys have right-of-way across the cobbles—watch the dust plume before pulling out!",
    historicalNote: "Military Police painted and nailed temporary wooden route arrows at every key French crossroads to keep armor moving.",
    scoutTip: "Stand in front of a convoy truck to watch it gently yield for you.",
    unlockManualId: "village-crossroads",
    x: VX - 10.6,
    z: VZ + 10.8,
    facingDeg: 122,
    heightScale: 0.97,
    lookSwayRad: 0.24,
    idleRate: 0.97,
  },
  {
    id: "npc-village-barn",
    name: "Pfc. Leo Morales",
    role: "Supply Clerk • Village Barn",
    locationLabel: "Village Crossroads",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_GARAND_GLB,
    greeting: "Spare canvas tarps and ordnance crates are stacked dry beside the stone barn doors.",
    historicalNote: "Stenciled wooden crates carried everything from field rations and radio batteries to spare Sherman track links.",
    scoutTip: "Check behind the barn for hay bales and sheltered staging cover.",
    x: VX + 10.2,
    z: VZ - 5.8,
    facingDeg: -125,
    heightScale: 1.04,
    lookSwayRad: 0.12,
    idleRate: 0.85,
  },

  // --- East Timber Bridge / Road (2 sentries) ---
  {
    id: "npc-bridge-west",
    name: "Pfc. Walt Mercer",
    role: "Bridge Sentry • West Crossing",
    locationLabel: "East Timber Bridge",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_GARAND_GLB,
    greeting: "Bridge planks are inspected and rated for 40 tonnes—take her slow across the timber.",
    historicalNote: "Engineers checked stringers and abutments after every heavy armored crossing to catch shifted planks early.",
    scoutTip: "Cross the bridge east to reach the outer Normandy countryside loop.",
    x: 72.6,
    z: 15.0,
    facingDeg: -72,
    heightScale: 1.01,
    lookSwayRad: 0.2,
    idleRate: 1.05,
  },
  {
    id: "npc-bridge-east",
    name: "Sgt. Ray Bennett",
    role: "Road Guard • East Crossing",
    locationLabel: "East Timber Bridge",
    modelUrl: OFFICER_GLB,
    weaponUrl: THOMPSON_GLB,
    greeting: "East road is wide open and climbs up toward the outer ridge overlook.",
    historicalNote: "Senior NCOs directed staging traffic at single-lane bridges so heavy cargo trucks never met head-on mid-span.",
    scoutTip: "Follow the outer loop road south or north for sweeping valley views.",
    x: 106.2,
    z: 27.0,
    facingDeg: 102,
    heightScale: 1.0,
    lookSwayRad: 0.17,
    idleRate: 0.9,
  },

  // --- Maintenance Clearing (Missing Dispatch Courier) ---
  {
    id: "npc-frye",
    name: "T/5 Daniel Frye",
    role: "Missing Courier • Maintenance Clearing",
    locationLabel: "Maintenance Clearing",
    modelUrl: HELMET_GLB,
    weaponUrl: M1_CARBINE_GLB,
    greeting: "Easy — wrist snapped when the jeep went off the bank. I still have the sealed pouch.",
    historicalNote: "Motorcycle and jeep couriers drove night blackout runs along narrow Normandy lanes, carrying sealed engineer routing updates.",
    scoutTip: "Return to Lt. Arthur Miller at Farmhouse HQ to file your report.",
    unlockManualId: "jrn-motor-messengers",
    x: FRYE_CLEARING_POS.x,
    z: FRYE_CLEARING_POS.z,
    facingDeg: 162,
    heightScale: 0.94, // slightly hunched/weary posture
    lookSwayRad: 0.2,
    idleRate: 0.72,
  },
];

/**
 * Loads our real CC-BY-4.0 Sketchfab WWII soldiers normalized in Blender
 * (lowered arms, ~1.78 m, feet at Z = 0, 1K WebP PBR). Adds varied subtle idle
 * breathing, gentle head/torso scanning turns, slight height variation, and
 * friendly turn-to-look-at-player motion.
 */
export class WW2PeopleManager {
  readonly npcGroup = new THREE.Group();
  readonly npcs: SpawnedNpc[] = [];
  playerAvatar: null = null;

  constructor(private colliders: CircleCollider[]) {
    this.npcGroup.name = "SketchfabWW2Soldiers";
  }

  private pinsVisible = true;

  getNpcWorldPos(id: string): THREE.Vector3 | null {
    const found = this.npcs.find((n) => n.spec.id === id);
    if (!found) return null;
    const out = new THREE.Vector3();
    found.root.getWorldPosition(out);
    return out;
  }

  getNpcRoot(id: string): THREE.Object3D | null {
    const found = this.npcs.find((n) => n.spec.id === id);
    return found ? found.root : null;
  }

  /** Hide floating NPC diamonds on the cinematic Title Screen. */
  setPinsVisible(visible: boolean): void {
    this.pinsVisible = visible;
    for (const npc of this.npcs) {
      const pin = npc.root.getObjectByName("NpcIndicator");
      if (pin) pin.visible = visible;
    }
  }

  async load(): Promise<void> {
    const loader = new GLTFLoader();
    const weaponCache = new Map<string, THREE.Group>();
    const uniqueWeapons = Array.from(
      new Set(SKETCHFAB_NPCS.map((n) => n.weaponUrl).filter((u): u is string => Boolean(u)))
    );

    // Load our rigged Mixamo soldier (Idle clip) + all 3 period-accurate August 1944 weapons in parallel
    let riggedProto: THREE.Group | null = null;
    let idleClip: THREE.AnimationClip | null = null;
    const fallbackCache = new Map<string, THREE.Group>();

    await Promise.all([
      loader
        .loadAsync(RIGGED_SOLDIER_GLB)
        .then((gltf) => {
          riggedProto = gltf.scene;
          riggedProto.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              obj.frustumCulled = false;
            }
          });
          if (gltf.animations && gltf.animations.length > 0) {
            idleClip =
              gltf.animations.find((c) => c.name === "Idle") ||
              gltf.animations.find((c) => c.name.toLowerCase().includes("idle")) ||
              gltf.animations[0];
          }
        })
        .catch((err) => {
          console.warn("Failed to load rigged player_soldier.glb for NPCs, falling back:", err);
        }),
      ...uniqueWeapons.map(async (url) => {
        try {
          const gltf = await loader.loadAsync(url);
          const raw = gltf.scene;
          raw.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          // Normalize weapon mathematically around (0,0,0) with long axis along +Y and thin axis along Z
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
          weaponCache.set(url, aligned);
        } catch (err) {
          console.warn("Failed to load weapon:", url, err);
        }
      }),
    ]);

    // If rigged soldier failed to load for any reason, load static fallbacks
    if (!riggedProto) {
      const uniqueUrls = Array.from(new Set(SKETCHFAB_NPCS.map((n) => n.modelUrl)));
      await Promise.all(
        uniqueUrls.map(async (url) => {
          try {
            const gltf = await loader.loadAsync(url);
            gltf.scene.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            fallbackCache.set(url, gltf.scene);
          } catch (err) {
            console.warn("Failed to load fallback soldier:", url, err);
          }
        })
      );
    }

    SKETCHFAB_NPCS.forEach((spec, idx) => {
      const usingRigged = riggedProto !== null;
      const cloned = usingRigged
        ? (SkeletonUtils.clone(riggedProto!) as THREE.Group)
        : fallbackCache.get(spec.modelUrl)?.clone(true);
      if (!cloned) return;

      const inner = new THREE.Group();
      inner.add(cloned);
      const hScale = spec.heightScale ?? 1.0;
      inner.scale.setScalar(hScale);

      // Attach period-accurate August 1944 weapon shifted cleanly beside the pack along the right shoulder strap
      if (spec.weaponUrl) {
        const wProto = weaponCache.get(spec.weaponUrl);
        if (wProto) {
          const weapon = wProto.clone(true);
          weapon.name = "SlungWW2Weapon";
          const spineBone = usingRigged
            ? cloned.getObjectByName("Spine1") ||
              cloned.getObjectByName("Spine2") ||
              cloned.getObjectByName("Spine") ||
              cloned.getObjectByName("Hips")
            : null;
          if (spineBone) {
            // Right shoulder strap offset beside the backpack (moves with real Mixamo Idle!)
            weapon.position.set(-0.18, 0.04, -0.22);
            weapon.rotation.set(0.06, 0, -0.44);
            spineBone.add(weapon);
          } else {
            const backZ = spec.modelUrl === OFFICER_GLB ? -0.215 : -0.275;
            weapon.position.set(0.18, 1.24, backZ);
            weapon.rotation.set(0.06, 0, 0.44);
            inner.add(weapon);
          }
        }
      }

      // Real Mixamo Idle AnimationMixer with staggered time offsets so no two soldiers move in sync
      let mixer: THREE.AnimationMixer | undefined;
      if (usingRigged && idleClip) {
        mixer = new THREE.AnimationMixer(cloned);
        const action = mixer.clipAction(idleClip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.timeScale = 0.88 + ((idx * 37) % 10) * 0.025;
        action.time = ((idx * 1.37) % Math.max(0.5, idleClip.duration));
        action.play();
        mixer.update(0);
      }

      const root = new THREE.Group();
      root.userData.npcId = spec.id;
      const y = getTerrainHeight(spec.x, spec.z) - 0.02; // seat boot soles flush into terrain
      root.position.set(spec.x, y, spec.z);
      const baseYaw = THREE.MathUtils.degToRad(spec.facingDeg);
      root.rotation.y = baseYaw;
      root.add(inner);
      root.add(makeContactShadow(0.56, 0.56, 0.52, 0.045));

      // Subtle overhead brass diamond so players can spot and tap the soldier in 3D when playing
      const pin = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        new THREE.MeshBasicMaterial({ color: 0xf1c764, transparent: true, opacity: 0.42 })
      );
      pin.position.y = 2.04 * hScale;
      pin.name = "NpcIndicator";
      pin.userData.npcId = spec.id;
      pin.visible = this.pinsVisible;
      root.add(pin);

      this.npcGroup.add(root);
      this.colliders.push({ x: spec.x, z: spec.z, radius: 0.62, kind: "prop" });
      this.npcs.push({
        spec,
        root,
        inner,
        mixer,
        baseYaw,
        phase: idx * 1.37 + 0.4,
        talked: false,
      });
    });
  }

  update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    const clampedDt = Math.min(0.05, dt);
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const hScale = npc.spec.heightScale ?? 1.0;

      if (npc.mixer) {
        // Real Mixamo skeletal Idle animation (already staggered per NPC!)
        npc.mixer.update(clampedDt);
      } else {
        // Fallback procedural idle if static GLB ever loaded
        const rate = npc.spec.idleRate ?? 1.0;
        const t = elapsed * rate + npc.phase;
        const breath = Math.sin(t * 1.45) * 0.015 + Math.sin(t * 0.62) * 0.005;
        npc.inner.scale.set(
          hScale * (1 + breath * 0.55),
          hScale * (1 + breath),
          hScale * (1 + breath * 0.55)
        );
        const shiftCycle = Math.sin(t * 0.34 + i * 0.7);
        npc.inner.position.x = shiftCycle * 0.024;
        npc.inner.position.y = Math.abs(shiftCycle) * -0.008;
        npc.inner.rotation.z = shiftCycle * -0.028;
      }

      const pin = npc.root.getObjectByName("NpcIndicator") as THREE.Mesh | undefined;
      if (pin) {
        pin.rotation.y = elapsed * 1.5 + i;
        pin.position.y = (2.06 + Math.sin(elapsed * 2.2 + i) * 0.045) * hScale;
      }

      // Natural dwell-and-turn watchful scanning + friendly look-at-player when approached
      const dwellPhase = Math.floor(elapsed * 0.2 + i * 1.73);
      const dwellTargetOffset = Math.sin(dwellPhase * 12.9898 + i * 78.233) * (npc.spec.lookSwayRad ?? 0.2);
      let targetYaw = npc.baseYaw + dwellTargetOffset;
      if (playerPos) {
        const dx = playerPos.x - npc.spec.x;
        const dz = playerPos.z - npc.spec.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 8.5) {
          targetYaw = Math.atan2(dx, dz);
        }
      }

      let diff = targetYaw - npc.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.root.rotation.y += diff * Math.min(1, dt * 2.8);
    }
  }
}
