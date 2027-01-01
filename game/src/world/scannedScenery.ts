import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { attachWindSwayShader, type WindUniformRef } from "./foliageFactory";
import { LodInstances } from "./lodInstances";
import { getContactShadowTexture } from "./contactShadow";

export interface InstancePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint?: THREE.Color;
}

interface MeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

function extractMeshParts(root: THREE.Object3D): MeshPart[] {
  const parts: MeshPart[] = [];
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry.clone();
      geo.applyMatrix4(obj.matrixWorld);
      const mat = Array.isArray(obj.material) ? obj.material[0].clone() : obj.material.clone();
      parts.push({ geometry: geo, material: mat });
    }
  });
  return parts;
}

/**
 * Loads real scanned Poly Haven & WWII PBR `.glb` assets and builds GPU-instanced
 * scenery + placed architectural landmarks, seamlessly replacing procedural fallbacks.
 */
export async function loadScannedScenery(opts: {
  targetGroup: THREE.Group;
  fallbackGroup: THREE.Group;
  windUniform: WindUniformRef;
  trees: InstancePlacement[];
  shrubs: InstancePlacement[];
  bocageHedges: InstancePlacement[];
  boulders: InstancePlacement[];
  grass: InstancePlacement[];
  bunkerPos: { x: number; y: number; z: number; rotY: number };
  farmhousePos: { x: number; y: number; z: number; rotY: number };
  depotPos: { x: number; y: number; z: number };
  obsPos: { x: number; y: number; z: number };
  onFarmhouseDoorsLoaded?: (left: THREE.Object3D | null, right: THREE.Object3D | null) => void;
}): Promise<LodInstances[]> {
  const loader = new GLTFLoader();
  const dummy = new THREE.Object3D();
  const lodSets: LodInstances[] = [];
  // Light stand-ins for distant trees & boulders. If missing, full detail is used everywhere.
  const lodGeometry = new Map<string, THREE.BufferGeometry>();
  const lodsReady = loader
    .loadAsync("/assets/models/scenery_lods.glb")
    .then((gltf) => {
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) lodGeometry.set(o.name, o.geometry);
      });
    })
    .catch((err) => console.warn("Scenery LODs unavailable, using full detail:", err));

  const buildInstancedFromGlb = async (
    url: string,
    placements: InstancePlacement[],
    castShadow: boolean,
    wind?: { amp: number; hStart: number; hSpan: number; onlyAlpha?: boolean },
    alphaCutoff?: number,
    lod?: { name: string; near: number; mid: number },
    materialTweak?: (mat: THREE.MeshStandardMaterial) => void
  ) => {
    const gltf = await loader.loadAsync(url);
    const parts = extractMeshParts(gltf.scene);
    for (const part of parts) {
      const mat = part.material as THREE.MeshStandardMaterial;
      if (materialTweak && mat instanceof THREE.MeshStandardMaterial) {
        materialTweak(mat);
      }
      if (alphaCutoff !== undefined && (mat.map || mat.alphaMap || mat.transparent)) {
        mat.alphaTest = alphaCutoff;
        mat.transparent = false;
        mat.depthWrite = true;
        mat.side = THREE.DoubleSide;
      }
      if (wind && mat instanceof THREE.MeshStandardMaterial) {
        const isLeafLike = !wind.onlyAlpha || mat.alphaTest > 0 || mat.name.toLowerCase().includes("leav");
        if (isLeafLike) {
          attachWindSwayShader(mat, opts.windUniform, wind.amp, wind.hStart, wind.hSpan);
        }
      }
      if (lod) continue;

      const inst = new THREE.InstancedMesh(part.geometry, mat, placements.length);
      inst.castShadow = castShadow;
      inst.receiveShadow = true;

      placements.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        if (p.tint) {
          inst.setColorAt(idx, p.tint);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      opts.targetGroup.add(inst);
    }

    if (lod) {
      await lodsReady;
      const atLevel = (n: number) =>
        parts.map((part, i) => ({
          geometry: lodGeometry.get(`${lod.name}__${i}__lod${n}`) ?? part.geometry,
          material: part.material,
        }));
      const matrices = placements.map((p) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });
      lodSets.push(
        new LodInstances(
          opts.targetGroup,
          [
            { maxDist: lod.near, castShadow, parts },
            { maxDist: lod.mid, castShadow, parts: atLevel(1) },
            // The sun's shadow map only covers the area around the player, so far scenery never needs to cast
            { maxDist: Infinity, castShadow: false, parts: atLevel(2) },
          ],
          matrices,
          placements.map((p) => p.tint)
        )
      );
    }
  };

  const placeStaticGlb = async (
    url: string,
    pos: { x: number; y: number; z: number },
    rotY: number,
    scale = 1.0
  ): Promise<THREE.Group> => {
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    model.position.set(pos.x, pos.y, pos.z);
    model.rotation.y = rotY;
    model.scale.setScalar(scale);
    opts.targetGroup.add(model);
    return model;
  };

  await Promise.all([
    // 1. Photorealistic scanned trees (Poly Haven island_tree_02)
    buildInstancedFromGlb(
      "/assets/models/scanned_tree.glb",
      opts.trees,
      true,
      { amp: 0.18, hStart: 2.2, hSpan: 5.0, onlyAlpha: true },
      0.38,
      { name: "scanned_tree", near: 26, mid: 85 }
    ),
    // 2. Photorealistic scanned hedgerow shrubs (Poly Haven shrub_01)
    buildInstancedFromGlb(
      "/assets/models/scanned_shrub.glb",
      opts.shrubs,
      true,
      { amp: 0.07, hStart: 0.1, hSpan: 1.4 },
      0.35
    ),
    // 2b. Sprint 21.4 sparse, darkened dark-olive foliage pockets along bocage embankments (no topiary wall)
    opts.bocageHedges.length > 0
      ? buildInstancedFromGlb(
          "/assets/models/ww2_hedge_bush.glb?v=21.4",
          opts.bocageHedges,
          true,
          { amp: 0.08, hStart: 0.2, hSpan: 2.0 },
          0.35,
          undefined,
          (mat) => {
            mat.color.setHex(0x3d4a2d);
            mat.roughness = 0.92;
            mat.metalness = 0.0;
            mat.side = THREE.DoubleSide;
          }
        )
      : Promise.resolve(),
    // 3. Clean low-poly Normandy field boulder (smooth-shaded, Poly Haven CC0 rock_boulder_cracked PBR)
    //    Tinted cooler/darker mossy-slate to blend naturally into twilight hills + single-draw contact shadows
    (async () => {
      const boulderPlacements: InstancePlacement[] = opts.boulders.map((p, idx) => {
        // Subtle deterministic slate-to-moss variation per boulder without allocations in frame loop
        const h = Math.sin((idx + 1) * 12.9898) * 43758.5453;
        const t = h - Math.floor(h);
        const shade = 0.84 + t * 0.24;
        const moss = t > 0.55 ? 0.04 : 0;
        return {
          ...p,
          tint: new THREE.Color(shade - moss * 0.5, shade + moss * 0.4, shade - moss * 0.7),
        };
      });
      await buildInstancedFromGlb(
        "/assets/models/scanned_boulder.glb?v=16",
        boulderPlacements,
        true,
        undefined,
        undefined,
        undefined,
        (mat) => {
          mat.color.setHex(0x5e6760);
          mat.roughness = 0.94;
          mat.metalness = 0.0;
        }
      );

      if (boulderPlacements.length > 0) {
        // Bounds of scanned_boulder.glb are X=[-0.77, 0.77], Z=[-1.09, 1.09] (in Y-up glTF)
        const shadowGeo = new THREE.PlaneGeometry(1.92, 2.58);
        shadowGeo.rotateX(-Math.PI / 2);
        const shadowMat = new THREE.MeshBasicMaterial({
          map: getContactShadowTexture(),
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, boulderPlacements.length);
        shadowInst.name = "BoulderContactShadows";
        shadowInst.renderOrder = 1;
        shadowInst.castShadow = false;
        shadowInst.receiveShadow = false;
        boulderPlacements.forEach((p, idx) => {
          // Boulder y is placed at getTerrainHeight(x, z) - 0.06; sit shadow slightly above terrain
          dummy.position.set(p.x, p.y + 0.095, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          shadowInst.setMatrixAt(idx, dummy.matrix);
        });
        shadowInst.instanceMatrix.needsUpdate = true;
        opts.targetGroup.add(shadowInst);
      }
    })(),
    // 4. Photorealistic scanned alpha-masked grass clusters (Poly Haven grass_medium_01, 290 tris!)
    buildInstancedFromGlb(
      "/assets/models/scanned_grass.glb",
      opts.grass,
      false,
      { amp: 0.1, hStart: 0.0, hSpan: 0.55 },
      0.48
    ),
    // 5. Concrete WWII Bunker ("OP-4")
    placeStaticGlb("/assets/models/bunker.glb", opts.bunkerPos, opts.bunkerPos.rotY, 1.0),
    // 6. 1944 Normandy Stone Farmhouse Field HQ (Sprint 19.4 clean 3D recessed doorway alcove)
    placeStaticGlb("/assets/models/farmhouse.glb?v=19.4", opts.farmhousePos, opts.farmhousePos.rotY, 1.04).then(
      (model) => {
        const left = model.getObjectByName("HQDoorLeft") ?? null;
        const right = model.getObjectByName("HQDoorRight") ?? null;
        opts.onFarmhouseDoorsLoaded?.(left, right);
      }
    ),
    // 7. Scanned military crates + sandbag barricades at Supply Depot & Observation Post
    (async () => {
      const crateGltf = await loader.loadAsync("/assets/models/scanned_crate.glb");
      const crateSpots: Array<[number, number, number, number]> = [
        [opts.depotPos.x - 4.0, opts.depotPos.y, opts.depotPos.z - 2.4, 0.3],
        [opts.depotPos.x - 2.4, opts.depotPos.y, opts.depotPos.z - 2.7, -0.2],
        [opts.depotPos.x - 3.3, opts.depotPos.y + 0.62, opts.depotPos.z - 2.5, 0.1],
      ];
      for (const [cx, cy, cz, ry] of crateSpots) {
        const c = crateGltf.scene.clone(true);
        c.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        c.position.set(cx, cy, cz);
        c.rotation.y = ry;
        opts.targetGroup.add(c);
      }

      const sbGltf = await loader.loadAsync("/assets/models/sandbag.glb");
      const sbSpots: Array<[number, number, number, number]> = [
        [opts.obsPos.x - 2.1, opts.obsPos.y, opts.obsPos.z + 4.4, 0.18],
        [opts.obsPos.x + 2.1, opts.obsPos.y, opts.obsPos.z + 4.4, -0.18],
        [opts.depotPos.x + 3.8, opts.depotPos.y, opts.depotPos.z + 2.6, 0.85],
      ];
      for (const [sx, sy, sz, ry] of sbSpots) {
        const sb = sbGltf.scene.clone(true);
        sb.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        sb.position.set(sx, sy, sz);
        sb.rotation.y = ry;
        opts.targetGroup.add(sb);
      }
    })(),
  ]);

  // Hide and dispose procedural fallback meshes once real scanned GLBs are live!
  opts.fallbackGroup.visible = false;
  return lodSets;
}
