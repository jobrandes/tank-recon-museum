import * as THREE from "three";
import {
  createLeafClusterTexture,
  buildBranchingTrunkGeometry,
  buildLeafCanopyGeometry,
  buildJaggedBoulderGeometry,
  attachWindSwayShader,
  type WindUniformRef,
} from "./foliageFactory";
import { buildObservationBunker, buildStoneFarmhouse } from "./landmarks";
import { loadScannedScenery, type InstancePlacement } from "./scannedScenery";

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  kind: "tree" | "rock" | "prop" | "bridge-rail";
}

export interface DiscoveryMarker {
  id: string;
  label: string;
  tag: string;
  title: string;
  summary: string;
  funFact: string;
  x: number;
  z: number;
  radius: number;
  discovered: boolean;
  beaconGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  diamondMesh: THREE.Mesh;
}

export const WORLD_SIZE = 400;
export const WORLD_HALF = WORLD_SIZE / 2;
export const PLAY_RADIUS = 162;

/** Deterministic seeded RNG so countryside layout is identical on every visit. */
function makeRng(seedStart: number): () => number {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Distance from (x,z) to the curved dirt road loop centerline. */
export function getRoadDistance(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  // Scenic looping oval radius (meters) with organic bends
  const targetR = 78 + 14 * Math.sin(angle * 2 + 0.5) + 9 * Math.cos(angle * 3 - 0.8);
  const r = Math.hypot(x, z);
  return Math.abs(r - targetR);
}

/** Returns 0..1 mask where 1 = center of packed dirt road loop. */
export function getRoadFactor(x: number, z: number): number {
  const d = getRoadDistance(x, z);
  const spurd = Math.abs(x) < 6 && z > 10 && z < 84 ? Math.abs(x) : 99;
  const dist = Math.min(d, spurd);
  if (dist <= 3.6) return 1.0;
  if (dist >= 7.8) return 0.0;
  const t = (dist - 3.6) / (7.8 - 3.6);
  return 1 - t * t * (3 - 2 * t);
}

/** Stream centerline X position as a smooth function of Z. */
export function getStreamCenterX(z: number): number {
  return 88 + Math.sin(z * 0.025) * 20 + Math.cos(z * 0.013) * 8;
}

/** True when on top of the timber bridge spanning the stream on the East loop. */
export function isOnBridge(x: number, z: number): boolean {
  return x > 74 && x < 104 && z > 14 && z < 28;
}

/** Returns 0..1 mask for the Mud Test Pit bowl (SW sector). */
export function getMudPitFactor(x: number, z: number): number {
  const dx = x - -52;
  const dz = z - 46;
  const d = Math.hypot(dx * 0.88, dz);
  if (d >= 24) return 0;
  if (d <= 12) return 1;
  const t = (d - 12) / 12;
  return 1 - t * t * (3 - 2 * t);
}

/** Analytic height function shared by terrain mesh, physics, props, and minimap. */
export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);

  // Flat starting clearing near (0, 0) blended out smoothly
  const startBlend = THREE.MathUtils.smoothstep(r, 14, 34);

  // Gentle European countryside rolling waves
  let h =
    Math.sin(x * 0.022 + 0.4) * Math.cos(z * 0.024 - 0.2) * 3.1 +
    Math.sin(x * 0.055 - z * 0.04) * 1.15 +
    Math.cos(x * 0.011 + z * 0.015) * 2.2;

  // Climbable Ridge Overlook in the NW sector
  const ridgeDist = Math.hypot((x + 86) * 0.78, z + 72);
  const ridge = Math.exp(-(ridgeDist * ridgeDist) / (46 * 46)) * 12.8;
  h += ridge;

  // Secondary gentle hill NE sector
  const hillDist = Math.hypot(x - 62, z + 88);
  h += Math.exp(-(hillDist * hillDist) / (42 * 42)) * 7.2;

  // Outer perimeter framing hills so horizon looks vast and natural
  if (r > 142) {
    const rim = THREE.MathUtils.smoothstep(r, 142, 200);
    h += rim * (11.5 + Math.sin(Math.atan2(z, x) * 6) * 3.8);
  }

  h *= startBlend;

  // Shallow stream bed channel on East side
  const sx = getStreamCenterX(z);
  const sd = Math.abs(x - sx);
  if (sd < 15) {
    const cut = 1 - THREE.MathUtils.smoothstep(sd, 3.5, 15);
    h -= cut * 2.15;
  }

  // Mud Test Pit slight flat depression
  const mud = getMudPitFactor(x, z);
  if (mud > 0) {
    h = THREE.MathUtils.lerp(h, -0.45, mud * 0.75);
  }

  // Smooth road leveling subtly so driving feels awesome
  const road = getRoadFactor(x, z);
  if (road > 0 && !isOnBridge(x, z)) {
    // Soften high-frequency bumps slightly under road without flattening hills
    const smoothH = h * 0.88 + 0.12 * THREE.MathUtils.clamp(h, -0.2, 8);
    h = THREE.MathUtils.lerp(h, smoothH, road * 0.5);
  }

  // Timber bridge deck surface override (flat span over stream)
  if (isOnBridge(x, z)) {
    const deckH = 1.15;
    const edgeBlend = Math.min(
      THREE.MathUtils.smoothstep(x, 74, 79),
      1 - THREE.MathUtils.smoothstep(x, 99, 104)
    );
    return THREE.MathUtils.lerp(h, deckH, edgeBlend);
  }

  return h;
}

/** Surface label for HUD/dust tinting. */
export function getSurfaceKind(x: number, z: number): "bridge" | "mud" | "road" | "stream" | "meadow" {
  if (isOnBridge(x, z)) return "bridge";
  if (getMudPitFactor(x, z) > 0.45) return "mud";
  if (Math.abs(x - getStreamCenterX(z)) < 5.5) return "stream";
  if (getRoadFactor(x, z) > 0.42) return "road";
  return "meadow";
}

export class OpenWorld {
  readonly group = new THREE.Group();
  readonly colliders: CircleCollider[] = [];
  readonly markers: DiscoveryMarker[] = [];

  private waterMesh: THREE.Mesh;
  private windUniform: WindUniformRef = { uTime: { value: 0 } };
  private fallbackSceneryGroup = new THREE.Group();
  private scannedSceneryGroup = new THREE.Group();
  private treePlacements: InstancePlacement[] = [];
  private shrubPlacements: InstancePlacement[] = [];
  private boulderPlacements: InstancePlacement[] = [];
  private grassPlacements: InstancePlacement[] = [];

  constructor() {
    this.group.name = "OpenWorldTerrain";

    this.group.add(this.fallbackSceneryGroup, this.scannedSceneryGroup);
    this.buildTerrain();
    this.waterMesh = this.buildStreamWater();
    this.buildBridge();
    this.buildEnvironmentInstances();
    this.buildDiscoveryDepots();
    this.buildMarkers();
    this.upgradeWithScannedAssets();
  }

  private buildTerrain(): void {
    const segs = 148;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const tmpColor = new THREE.Color();

    const meadowA = new THREE.Color("#4f5d38");
    const meadowB = new THREE.Color("#626d3f");
    const roadColor = new THREE.Color("#8b7454");
    const mudColor = new THREE.Color("#493b2d");
    const rockColor = new THREE.Color("#6d6a62");
    const bankColor = new THREE.Color("#7f7259");

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      // Estimate local slope from height neighbors
      const hx = getTerrainHeight(x + 2, z) - y;
      const hz = getTerrainHeight(x, z + 2) - y;
      const slope = Math.hypot(hx, hz) / 2;

      const noise = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.06) * Math.cos(x * 0.04 - z * 0.09);
      tmpColor.copy(meadowA).lerp(meadowB, noise);

      // Slope rock blending
      if (slope > 0.22) {
        tmpColor.lerp(rockColor, THREE.MathUtils.clamp((slope - 0.22) * 2.2, 0, 0.78));
      }

      // Stream sandy bank
      const sd = Math.abs(x - getStreamCenterX(z));
      if (sd < 12) {
        tmpColor.lerp(bankColor, 1 - THREE.MathUtils.smoothstep(sd, 4, 12));
      }

      // Mud pit darker wet tone
      const mud = getMudPitFactor(x, z);
      if (mud > 0) {
        tmpColor.lerp(mudColor, mud * 0.88);
      }

      // Packed dirt road loop with subtle parallel twin wheel/track ruts!
      const road = getRoadFactor(x, z);
      if (road > 0) {
        const rd = getRoadDistance(x, z);
        const rut = Math.exp(-Math.pow(rd - 1.55, 2) / 0.65);
        tmpColor.lerp(roadColor, road * 0.9);
        if (rut > 0.2) {
          tmpColor.lerp(new THREE.Color("#5c4b34"), rut * road * 0.55);
        }
      }

      // Slight gravel pad tint at origin spawn
      const originR = Math.hypot(x, z);
      if (originR < 15) {
        tmpColor.lerp(new THREE.Color("#7f7058"), 1 - THREE.MathUtils.smoothstep(originR, 8, 15));
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Blend Poly Haven aerial_grass_rock PBR maps (diffuse + roughness + normal) with vertex splatting!
    const texLoader = new THREE.TextureLoader();
    const loadMap = (url: string, isColor: boolean) => {
      const t = texLoader.load(url);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(48, 48);
      t.anisotropy = 4;
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const diff = loadMap("/assets/textures/meadow/diff.jpg", true);
    const rough = loadMap("/assets/textures/meadow/rough.jpg", false);
    const normal = loadMap("/assets/textures/meadow/nor_gl.jpg", false);

    // Brighten vertex colors slightly so multiplying by real meadow diffuse map hits natural exposure
    for (let i = 0; i < colors.length; i++) {
      colors[i] = Math.min(1.0, colors[i] * 1.48);
    }
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: diff,
      vertexColors: true,
      roughnessMap: rough,
      normalMap: normal,
      normalScale: new THREE.Vector2(1.12, 1.12),
      roughness: 0.94,
      metalness: 0.02,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildStreamWater(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(32, WORLD_SIZE, 1, 64);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      pos.setX(i, pos.getX(i) + getStreamCenterX(z));
      pos.setY(i, -0.55);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b6770,
      roughness: 0.16,
      metalness: 0.35,
      transparent: true,
      opacity: 0.78,
    });
    const water = new THREE.Mesh(geo, mat);
    water.receiveShadow = true;
    this.group.add(water);
    return water;
  }

  private buildBridge(): void {
    const bridge = new THREE.Group();
    const texLoader = new THREE.TextureLoader();
    const loadPlank = (file: string, isColor: boolean) => {
      const t = texLoader.load(`/assets/textures/planks/${file}`);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(4, 2);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const deckMat = new THREE.MeshStandardMaterial({
      map: loadPlank("diff.jpg", true),
      roughnessMap: loadPlank("rough.jpg", false),
      normalMap: loadPlank("nor_gl.jpg", false),
      roughness: 0.9,
      metalness: 0.02,
    });
    const loadStone = (file: string, isColor: boolean) => {
      const t = texLoader.load(`/assets/textures/stone/${file}`);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2, 1.5);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const stoneMat = new THREE.MeshStandardMaterial({
      map: loadStone("diff.jpg", true),
      roughnessMap: loadStone("rough.jpg", false),
      normalMap: loadStone("nor_gl.jpg", false),
      roughness: 0.92,
      metalness: 0.04,
    });

    const centerX = 89;
    const centerZ = 21;
    const lengthX = 24;
    const widthZ = 10.5;
    const deckY = 1.02;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(lengthX, 0.36, widthZ), deckMat);
    deck.position.set(centerX, deckY, centerZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);

    // Side guard timbers + posts
    for (const side of [-1, 1]) {
      const z = centerZ + side * (widthZ * 0.5 - 0.3);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(lengthX, 0.22, 0.28), deckMat);
      rail.position.set(centerX, deckY + 0.85, z);
      rail.castShadow = true;
      bridge.add(rail);

      for (let px = -10; px <= 10; px += 4) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), deckMat);
        post.position.set(centerX + px, deckY + 0.52, z);
        post.castShadow = true;
        bridge.add(post);
      }

      // Register simple rail colliders so tank stays safely on bridge
      for (let px = -9; px <= 9; px += 6) {
        this.colliders.push({ x: centerX + px, z: z + side * 0.9, radius: 1.1, kind: "bridge-rail" });
      }
    }

    // Stone abutments
    for (const sideX of [-1, 1]) {
      const abut = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, widthZ + 0.8), stoneMat);
      abut.position.set(centerX + sideX * 11.2, deckY - 0.95, centerZ);
      abut.receiveShadow = true;
      abut.castShadow = true;
      bridge.add(abut);
    }

    this.group.add(bridge);
  }

  private buildEnvironmentInstances(): void {
    const rng = makeRng(202604);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Helper: avoid spawning obstacles on road, start pad, bridge, stream, or mud pit
    const isClearForTree = (x: number, z: number): boolean => {
      if (Math.hypot(x, z) < 22) return false;
      if (getRoadFactor(x, z) > 0.08) return false;
      if (isOnBridge(x, z)) return false;
      if (Math.abs(x - getStreamCenterX(z)) < 11) return false;
      if (getMudPitFactor(x, z) > 0.15) return false;
      // Keep discovery clearings readable (including farmhouse & bunker)
      const clearings: Array<[number, number, number]> = [
        [48, -32, 13],
        [88, 21, 17],
        [-52, 46, 17],
        [-88, -74, 15],
        [16, -98, 16],
        [-14, -76, 19],
        [-8, 94, 13],
      ];
      for (const [cx, cz, cr] of clearings) {
        if (Math.hypot(x - cx, z - cz) < cr) return false;
      }
      return true;
    };

    const texLoader = new THREE.TextureLoader();
    const loadTex = (folder: string, file: string, isColor: boolean, rx = 2, ry = 2) => {
      const t = texLoader.load(`/assets/textures/${folder}/${file}`);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    // 1. Trees (110 placements for 60 FPS with 31k-tri scanned Poly Haven trees!)
    const maxTrees = 110;
    const treePositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
    let guard = 0;
    while (treePositions.length < maxTrees && guard < 2600) {
      guard++;
      const angle = rng() * Math.PI * 2;
      const dist = 28 + Math.sqrt(rng()) * 155;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (!isClearForTree(x, z)) continue;
      if (treePositions.some((t) => Math.hypot(t.x - x, t.z - z) < 9.2)) continue;
      const y = getTerrainHeight(x, z);
      const s = 0.82 + rng() * 0.68;
      treePositions.push({ x, y, z, s, rot: rng() * Math.PI * 2 });
    }

    const trunkGeo = buildBranchingTrunkGeometry();
    const trunkMat = new THREE.MeshStandardMaterial({
      map: loadTex("bark", "diff.jpg", true, 1.5, 3.0),
      roughnessMap: loadTex("bark", "rough.jpg", false, 1.5, 3.0),
      normalMap: loadTex("bark", "nor_gl.jpg", false, 1.5, 3.0),
      roughness: 0.94,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    trunks.castShadow = true;
    trunks.receiveShadow = true;

    const canopyGeo = buildLeafCanopyGeometry();
    const leafTex = createLeafClusterTexture();
    const canopyMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    });
    attachWindSwayShader(canopyMat, this.windUniform, 0.22, 3.2, 5.2);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    treePositions.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.12, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);

      // Subtle natural olive/forest/early-autumn crown tinting
      const autumn = rng() > 0.88;
      if (autumn) {
        color.setHSL(0.11 + rng() * 0.04, 0.35, 0.68);
      } else {
        color.setHSL(0.24 + (rng() - 0.5) * 0.05, 0.16 + rng() * 0.12, 0.72 + rng() * 0.24);
      }
      canopies.setColorAt(i, color);
      this.treePlacements.push({
        x: t.x,
        y: t.y - 0.12,
        z: t.z,
        scale: t.s * 1.15,
        rotY: t.rot,
        tint: color.clone(),
      });

      if (Math.hypot(t.x, t.z) < PLAY_RADIUS) {
        this.colliders.push({ x: t.x, z: t.z, radius: 0.95 * t.s, kind: "tree" });
      }
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    this.fallbackSceneryGroup.add(trunks, canopies);

    // 2. Normandy Hedgerow & Scrub Bushes
    const bushGeo = new THREE.IcosahedronGeometry(1.05, 1);
    bushGeo.scale(1.45, 0.78, 1.15);
    bushGeo.translate(0, 0.52, 0);
    const bushMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.32,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    attachWindSwayShader(bushMat, this.windUniform, 0.08, 0.1, 1.2);
    const bushCount = 210;
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    let bi = 0;
    guard = 0;
    while (bi < bushCount && guard < 2000) {
      guard++;
      const angle = rng() * Math.PI * 2;
      // Bias half the bushes along outer road edges to create authentic Normandy hedgerows!
      const alongRoad = bi < 85;
      const roadR = 78 + 14 * Math.sin(angle * 2 + 0.5) + 9 * Math.cos(angle * 3 - 0.8);
      const dist = alongRoad ? roadR + (rng() > 0.5 ? 1 : -1) * (8.2 + rng() * 2.2) : 16 + rng() * 145;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (getRoadFactor(x, z) > 0.1 || isOnBridge(x, z)) continue;
      if (Math.abs(x - getStreamCenterX(z)) < 8.5) continue;
      const s = 0.65 + rng() * 0.75;
      dummy.position.set(x, getTerrainHeight(x, z) - 0.12, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      bushes.setMatrixAt(bi, dummy.matrix);
      color.setHSL(0.22 + (rng() - 0.5) * 0.05, 0.24 + rng() * 0.1, 0.66 + rng() * 0.2);
      bushes.setColorAt(bi, color);
      this.shrubPlacements.push({
        x,
        y: getTerrainHeight(x, z) - 0.08,
        z,
        scale: s * 1.1,
        rotY: dummy.rotation.y,
        tint: color.clone(),
      });
      bi++;
    }
    bushes.count = bi;
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    this.fallbackSceneryGroup.add(bushes);

    // 3. Jagged Textured Limestone/Granite Boulders (NO smooth white shapes!)
    const rockGeo = buildJaggedBoulderGeometry();
    const rockMat = new THREE.MeshStandardMaterial({
      map: loadTex("rock", "diff.jpg", true, 1.4, 1.4),
      roughnessMap: loadTex("rock", "rough.jpg", false, 1.4, 1.4),
      normalMap: loadTex("rock", "nor_gl.jpg", false, 1.4, 1.4),
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.94,
      metalness: 0.04,
    });
    const rockCount = 72;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    let ri = 0;
    guard = 0;
    while (ri < rockCount && guard < 1000) {
      guard++;
      const angle = rng() * Math.PI * 2;
      const dist = 24 + rng() * 135;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (getRoadFactor(x, z) > 0.12 || isOnBridge(x, z) || Math.hypot(x, z) < 20) continue;
      if (Math.hypot(x + 14, z + 76) < 16 || Math.hypot(x - 16, z + 98) < 14) continue;
      const s = 0.65 + rng() * 1.45;
      dummy.position.set(x, getTerrainHeight(x, z) + s * 0.14, z);
      dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
      dummy.scale.set(s * (0.95 + rng() * 0.35), s * (0.65 + rng() * 0.35), s * (0.9 + rng() * 0.3));
      dummy.updateMatrix();
      rocks.setMatrixAt(ri, dummy.matrix);
      this.boulderPlacements.push({
        x,
        y: getTerrainHeight(x, z) - 0.06,
        z,
        scale: s * 0.95,
        rotY: dummy.rotation.y,
      });
      if (s > 1.0 && Math.hypot(x, z) < PLAY_RADIUS) {
        this.colliders.push({ x, z, radius: s * 0.95, kind: "rock" });
      }
      ri++;
    }
    rocks.count = ri;
    rocks.instanceMatrix.needsUpdate = true;
    this.fallbackSceneryGroup.add(rocks);

    // 4. Instanced Meadow Grass Tufts with GPU Wind Sway
    const bladeGeo = new THREE.PlaneGeometry(0.32, 0.78, 1, 2);
    bladeGeo.translate(0, 0.39, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    attachWindSwayShader(grassMat, this.windUniform, 0.16, 0.0, 0.78);
    const grassCount = 1200;
    const grass = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
    let gi = 0;
    guard = 0;
    while (gi < grassCount && guard < 3600) {
      guard++;
      const angle = rng() * Math.PI * 2;
      const dist = 10 + Math.sqrt(rng()) * 130;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (getRoadFactor(x, z) > 0.55 || isOnBridge(x, z) || getMudPitFactor(x, z) > 0.4) continue;
      if (Math.abs(x - getStreamCenterX(z)) < 6) continue;
      // Clear grass stalks directly in front of the OP-4 bunker observation slit for a crisp binocular view!
      if (x > 9 && x < 23 && z > -104 && z < -82) continue;
      dummy.position.set(x, getTerrainHeight(x, z) - 0.04, z);
      dummy.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI, (rng() - 0.5) * 0.15);
      const s = 0.65 + rng() * 0.95;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      grass.setMatrixAt(gi, dummy.matrix);
      color.setHSL(0.21 + (rng() - 0.5) * 0.04, 0.26 + rng() * 0.1, 0.3 + rng() * 0.13);
      grass.setColorAt(gi, color);
      this.grassPlacements.push({
        x,
        y: getTerrainHeight(x, z) - 0.03,
        z,
        scale: s * 1.15,
        rotY: dummy.rotation.y,
        tint: new THREE.Color().setHSL(0.22 + (rng() - 0.5) * 0.04, 0.14, 0.78 + rng() * 0.2),
      });
      gi++;
    }
    grass.count = gi;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.fallbackSceneryGroup.add(grass);

    // 5. Wooden Perimeter Fence Posts + Cross Rails
    const postGeo = new THREE.BoxGeometry(0.24, 1.5, 0.24);
    postGeo.translate(0, 0.75, 0);
    const postMat = new THREE.MeshStandardMaterial({
      map: loadTex("planks", "diff.jpg", true, 1, 2),
      roughness: 0.93,
    });
    const postCount = 72;
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
    posts.castShadow = true;
    for (let i = 0; i < postCount; i++) {
      const a = (i / postCount) * Math.PI * 2;
      const x = Math.cos(a) * PLAY_RADIUS;
      const z = Math.sin(a) * PLAY_RADIUS;
      dummy.position.set(x, getTerrainHeight(x, z) - 0.1, z);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
    }
    posts.instanceMatrix.needsUpdate = true;
    this.group.add(posts);
  }

  private buildDiscoveryDepots(): void {
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x7b6143, roughness: 0.88 });
    const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x8f8368, roughness: 0.95 });
    const jerryMat = new THREE.MeshStandardMaterial({ color: 0x455038, roughness: 0.55, metalness: 0.25 });

    // Old Supply Depot (48, -32)
    const depot = new THREE.Group();
    const dx = 48, dz = -32;
    const dy = getTerrainHeight(dx, dz);
    depot.position.set(dx, dy, dz);
    const crateSpecs: Array<[number, number, number, number, number, number]> = [
      [-4.2, 0.65, -2.5, 1.8, 1.3, 1.2],
      [-2.1, 0.5, -2.9, 1.4, 1.0, 1.0],
      [-3.7, 1.75, -2.6, 1.2, 0.9, 0.9],
      [4.1, 0.55, 2.2, 1.5, 1.1, 1.2],
    ];
    for (const [cx, cy, cz, w, h, d] of crateSpecs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
      m.position.set(cx, cy, cz);
      m.castShadow = true;
      m.receiveShadow = true;
      depot.add(m);
    }
    for (let i = 0; i < 4; i++) {
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.2), jerryMat);
      can.position.set(3.4 + i * 0.45, 0.26, 3.2);
      can.castShadow = true;
      depot.add(can);
    }
    this.group.add(depot);
    this.colliders.push({ x: dx - 3.2, z: dz - 2.6, radius: 2.1, kind: "prop" });

    // Forward Observation Post sandbag ring (16, -98)
    const obs = new THREE.Group();
    const ox = 16, oz = -98;
    obs.position.set(ox, getTerrainHeight(ox, oz), oz);
    for (let i = 0; i < 7; i++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.55), sandbagMat);
      const a = -0.9 + i * 0.3;
      bag.position.set(Math.sin(a) * 4.5, 0.24, Math.cos(a) * 4.5);
      bag.rotation.y = a;
      bag.castShadow = true;
      obs.add(bag);
    }
    this.fallbackSceneryGroup.add(obs);

    // WWII Concrete Observation Bunker ("OP-4") at (16, -104) behind the Observation Post marker
    this.fallbackSceneryGroup.add(buildObservationBunker(16, -104, getTerrainHeight(16, -104), this.colliders));

    // 1944 Normandy Stone Farmhouse & Barn at (-14, -76)
    this.fallbackSceneryGroup.add(buildStoneFarmhouse(-14, -76, getTerrainHeight(-14, -76), this.colliders));

    // Ridge Overlook wooden sign post (-88, -74)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.8, 0.26), crateMat);
    post.position.set(-93, getTerrainHeight(-93, -74) + 1.3, -74);
    post.castShadow = true;
    this.group.add(post);
  }

  private buildMarkers(): void {
    const specs: Array<{
      id: string;
      label: string;
      tag: string;
      title: string;
      summary: string;
      funFact: string;
      x: number;
      z: number;
    }> = [
      {
        id: "depot",
        label: "Old Supply Depot",
        tag: "LOGISTICS & SUPPLY",
        title: "Old Supply Depot",
        summary:
          "Crews stopped at field depots like this to refuel, check oil levels, pick up spare track links, and restock maps and rations.",
        funFact:
          "A single Sherman could hold about 168 gallons of gasoline—enough for roughly 100 miles of cross-country travel!",
        x: 48,
        z: -32,
      },
      {
        id: "bridge",
        label: "Bridge Crossing",
        tag: "ENGINEERING & MOBILITY",
        title: "Timber Stream Bridge",
        summary:
          "Crossing bridges safely required checking weight limits first. At 33.6 tonnes, the M4A3E8 relied on reinforced timber or Bailey bridges built by Army engineers.",
        funFact:
          "Before rolling over a bridge, commanders often walked ahead on foot to inspect the planks and guide the driver slowly across.",
        x: 88,
        z: 21,
      },
      {
        id: "mud-pit",
        label: "Mud Test Pit",
        tag: "HVSS TESTING",
        title: "HVSS Mud Test Pit",
        summary:
          "Notice how your Sherman slows slightly in soft mud! Proving grounds dug muddy bowls specifically to test wider tracks and coil-spring suspensions.",
        funFact:
          "The Easy Eight’s wider 23-inch tracks spread its weight so well it could cross soft mud that trapped narrower-tracked tanks.",
        x: -52,
        z: 46,
      },
      {
        id: "overlook",
        label: "Hilltop Overlook",
        tag: "TERRAIN & NAVIGATION",
        title: "Ridge Hilltop Overlook",
        summary:
          "You made it up the ridge! High ground gave recon crews a sweeping view of roads, valleys, streams, and landmarks miles away.",
        funFact:
          "Shermans could climb surprisingly steep slopes—up to a 60% grade—thanks to strong low-gear torque.",
        x: -88,
        z: -74,
      },
      {
        id: "obs-post",
        label: "Observation Post",
        tag: "RECON & SIGNALS",
        title: "Forward Observation Post",
        summary:
          "Sandbagged lookouts let scouts share weather updates, road conditions, and map coordinates by radio without leaving tracks everywhere.",
        funFact:
          "Sherman radios used coded callsigns and phonetic words like “Easy,” “Able,” and “Baker” so messages stayed clear over static.",
        x: 16,
        z: -98,
      },
      {
        id: "meadow-camp",
        label: "Maintenance Clearing",
        tag: "FIELD MECHANICS",
        title: "Rest & Maintenance Clearing",
        summary:
          "Crews spent as much time caring for their tank as driving it—greasing bogie wheels, cleaning filters, tightening track tension, and checking lights.",
        funFact:
          "A Sherman’s reputation for reliability made it one of the easiest WWII vehicles to repair quickly in the field.",
        x: -8,
        z: 94,
      },
      {
        id: "farmhouse",
        label: "Normandy Farmhouse",
        tag: "1944 ARCHITECTURE",
        title: "Stone Farmhouse & Barn",
        summary:
          "Thick fieldstone farmhouses with pitched slate roofs and timber shutters dotted the European countryside. Crews often sheltered supplies and parked inside farmyards.",
        funFact:
          "Tall hedgerows around Normandy farms created natural corridors—and inspired engineers to weld steel teeth onto Sherman bows!",
        x: -14,
        z: -62,
      },
    ];

    for (const s of specs) {
      const group = new THREE.Group();
      const y = getTerrainHeight(s.x, s.z);
      group.position.set(s.x, y, s.z);

      const ringGeo = new THREE.RingGeometry(4.2, 4.95, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe6bf67,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.22;
      group.add(ringMesh);

      const diamondGeo = new THREE.OctahedronGeometry(1.05, 0);
      const diamondMat = new THREE.MeshStandardMaterial({
        color: 0xf1c764,
        emissive: 0x8f6b18,
        emissiveIntensity: 0.8,
        roughness: 0.25,
        metalness: 0.6,
      });
      const diamondMesh = new THREE.Mesh(diamondGeo, diamondMat);
      diamondMesh.position.y = 5.4;
      group.add(diamondMesh);

      // Vertical beacon pole
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 4.6, 8),
        new THREE.MeshBasicMaterial({ color: 0xe6bf67, transparent: true, opacity: 0.35 })
      );
      pole.position.y = 2.3;
      group.add(pole);

      this.group.add(group);
      this.markers.push({
        ...s,
        radius: 6.2,
        discovered: false,
        beaconGroup: group,
        ringMesh,
        diamondMesh,
      });
    }
  }

  private upgradeWithScannedAssets(): void {
    loadScannedScenery({
      targetGroup: this.scannedSceneryGroup,
      fallbackGroup: this.fallbackSceneryGroup,
      windUniform: this.windUniform,
      trees: this.treePlacements,
      shrubs: this.shrubPlacements,
      boulders: this.boulderPlacements,
      grass: this.grassPlacements,
      bunkerPos: { x: 16, y: getTerrainHeight(16, -104) - 0.15, z: -104, rotY: 0.25 },
      farmhousePos: { x: -14, y: getTerrainHeight(-14, -76) - 0.15, z: -76, rotY: -0.32 },
      depotPos: { x: 48, y: getTerrainHeight(48, -32), z: -32 },
      obsPos: { x: 16, y: getTerrainHeight(16, -98), z: -98 },
    }).catch((err) => {
      console.warn("Using procedural scenery fallback:", err);
    });
  }

  markDiscovered(id: string): void {
    const m = this.markers.find((x) => x.id === id);
    if (!m || m.discovered) return;
    m.discovered = true;
    (m.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x6ad48b);
    (m.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.38;
    const dm = m.diamondMesh.material as THREE.MeshStandardMaterial;
    dm.color.setHex(0x6ad48b);
    dm.emissive.setHex(0x1f6b3a);
  }

  update(_dt: number, time: number): void {
    // Update GPU ambient wind sway shader uniform
    this.windUniform.uTime.value = time;

    // Gentle stream shimmer
    this.waterMesh.position.y = Math.sin(time * 1.4) * 0.03;

    // Animate discovery beacons
    for (const m of this.markers) {
      m.diamondMesh.rotation.y = time * 1.3;
      m.diamondMesh.position.y = 5.4 + Math.sin(time * 2.2 + m.x) * 0.45;
      const pulse = m.discovered ? 1.0 : 1.0 + Math.sin(time * 3.0 + m.z) * 0.08;
      m.ringMesh.scale.setScalar(pulse);
    }
  }

  /** Pre-bake terrain, stream, and dirt road onto a crisp 2D canvas for the minimap. */
  bakeMinimapCanvas(size: number): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(size, size);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = ((px / size) * 2 - 1) * WORLD_HALF * 0.88;
        const wz = ((py / size) * 2 - 1) * WORLD_HALF * 0.88;
        const r = Math.hypot(wx, wz);

        let cr = 68, cg = 82, cb = 52; // meadow
        const h = getTerrainHeight(wx, wz);
        cr += Math.round(h * 1.6);
        cg += Math.round(h * 1.4);
        cb += Math.round(h * 1.1);

        if (getMudPitFactor(wx, wz) > 0.35) {
          cr = 86; cg = 68; cb = 50;
        }
        if (Math.abs(wx - getStreamCenterX(wz)) < 5.5) {
          cr = 62; cg = 114; cb = 128;
        }
        if (getRoadFactor(wx, wz) > 0.38 || isOnBridge(wx, wz)) {
          cr = 152; cg = 128; cb = 92;
        }
        if (r > PLAY_RADIUS) {
          cr = Math.round(cr * 0.55);
          cg = Math.round(cg * 0.55);
          cb = Math.round(cb * 0.55);
        }

        const idx = (py * size + px) * 4;
        img.data[idx] = THREE.MathUtils.clamp(cr, 0, 255);
        img.data[idx + 1] = THREE.MathUtils.clamp(cg, 0, 255);
        img.data[idx + 2] = THREE.MathUtils.clamp(cb, 0, 255);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
}
