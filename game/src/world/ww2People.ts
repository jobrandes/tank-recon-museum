import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getTerrainHeight, type CircleCollider } from "./openWorld";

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
}

export interface SpawnedNpc {
  spec: NpcDialogueSpec;
  root: THREE.Group;
  inner: THREE.Group;
  baseYaw: number;
  talked: boolean;
}

export const SKETCHFAB_NPCS: NpcDialogueSpec[] = [
  {
    id: "npc-farmhouse",
    name: "Lt. Arthur Miller",
    role: "Recon Officer • Farmhouse Outpost",
    locationLabel: "Normandy Farmhouse",
    modelUrl: "/assets/characters/ww2_soldier_officer.glb",
    greeting: "Field HQ is open inside the stone doors—check the aerial map and SCR-300 radio.",
    historicalNote: "Thick stone farmhouses kept topographic maps dry and field radios working through overcast Normandy weather.",
    scoutTip: "Tap the farmhouse doors to enter Field HQ.",
    unlockManualId: "farmhouse",
    x: -10.8,
    z: -68.8,
    facingDeg: 22,
  },
  {
    id: "npc-op4",
    name: "Sgt. Mateo Reyes",
    role: "Forward Observer • OP-4 Bunker",
    locationLabel: "OP-4 Observation Bunker",
    modelUrl: "/assets/characters/ww2_soldier_helmet.glb",
    greeting: "Look south through the bunker slit with your 6×30 binoculars and tag the Sherman and bridge.",
    historicalNote: "US paratroopers and rangers wore netted M1 helmets stuffed with burlap strips to break up their outline in hedgerows.",
    scoutTip: "Use the Binoculars shutter to snap targets onto the HQ map!",
    unlockManualId: "history-easy8",
    x: 13.3,
    z: -97.6,
    facingDeg: 14,
  },
  {
    id: "npc-depot",
    name: "Cpl. Hank Kowalski",
    role: "Motor Pool • Old Supply Depot",
    locationLabel: "Old Supply Depot",
    modelUrl: "/assets/characters/ww2_soldier_helmet.glb",
    greeting: "Fuel cans are topped off and the supply truck yields whenever you roll past on the loop.",
    historicalNote: "Every armored column depended on motor pool crews servicing HVSS bogies, tracks, and V8 filters daily.",
    scoutTip: "Drive the Easy Eight through the mud pit to feel the wide tracks grip.",
    unlockManualId: "hvss",
    x: 44.2,
    z: -31.8,
    facingDeg: -42,
  },
];

/**
 * Loads the real CC-BY-4.0 Sketchfab WWII soldiers normalized in Blender 5.3.1
 * (`1.78 m`, feet at `Z = 0`, 1K WebP PBR). Adds subtle grounded breathing and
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
    const cache = new Map<string, THREE.Group>();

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
          cache.set(url, gltf.scene);
        } catch (err) {
          console.warn("Failed to load soldier:", url, err);
        }
      })
    );

    for (const spec of SKETCHFAB_NPCS) {
      const proto = cache.get(spec.modelUrl);
      if (!proto) continue;

      const inner = proto.clone(true);
      const root = new THREE.Group();
      root.userData.npcId = spec.id;
      const y = getTerrainHeight(spec.x, spec.z) - 0.02; // seat boot soles flush into terrain
      root.position.set(spec.x, y, spec.z);
      const baseYaw = THREE.MathUtils.degToRad(spec.facingDeg);
      root.rotation.y = baseYaw;
      root.add(inner);

      // Subtle overhead brass diamond so players can spot and tap the soldier in 3D when playing
      const pin = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.075, 0),
        new THREE.MeshBasicMaterial({ color: 0xf1c764, transparent: true, opacity: 0.45 })
      );
      pin.position.y = 2.04;
      pin.name = "NpcIndicator";
      pin.userData.npcId = spec.id;
      pin.visible = this.pinsVisible;
      root.add(pin);

      this.npcGroup.add(root);
      this.colliders.push({ x: spec.x, z: spec.z, radius: 0.62, kind: "prop" });
      this.npcs.push({ spec, root, inner, baseYaw, talked: false });
    }
  }

  update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      // Subtle natural breathing rise/expansion (static high-detail mesh feels alive)
      const breath = Math.sin(elapsed * 1.9 + i * 1.4) * 0.008;
      npc.inner.scale.set(1 + breath * 0.4, 1 + breath, 1 + breath * 0.4);

      const pin = npc.root.getObjectByName("NpcIndicator") as THREE.Mesh | undefined;
      if (pin) {
        pin.rotation.y = elapsed * 1.6;
        pin.position.y = 2.08 + Math.sin(elapsed * 2.4 + i) * 0.05;
      }

      // Friendly turn toward player when nearby
      if (playerPos) {
        const dx = playerPos.x - npc.spec.x;
        const dz = playerPos.z - npc.spec.z;
        const dist = Math.hypot(dx, dz);
        const targetYaw = dist < 7.5 ? Math.atan2(dx, dz) : npc.baseYaw;
        let diff = targetYaw - npc.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.root.rotation.y += diff * Math.min(1, dt * 3.8);
      }
    }
  }
}
