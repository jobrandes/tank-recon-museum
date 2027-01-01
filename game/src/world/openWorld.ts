import * as THREE from "three";
import {
  createLeafClusterTexture,
  buildBranchingTrunkGeometry,
  buildLeafCanopyGeometry,
  buildJaggedBoulderGeometry,
  attachWindSwayShader,
  type WindUniformRef,
} from "./foliageFactory";
import {
  buildObservationBunker,
  buildStoneFarmhouse,
  buildVillageCrossroads,
  makeMilitaryCrateMaterial,
} from "./landmarks";
import type { LodInstances } from "./lodInstances";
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

export const WORLD_SIZE = 700;
export const WORLD_HALF = WORLD_SIZE / 2;
export const PLAY_RADIUS = 334;
export const MINIMAP_EXTENT = WORLD_HALF * 0.94;
export const VILLAGE_CROSSROADS = { x: -148, z: 24 };

/** Deterministic seeded RNG so countryside layout is identical on every visit. */
function makeRng(seedStart: number): () => number {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Distance from (x, z) to a single line segment (ax, az) -> (bx, bz). */
function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 0.0001) return Math.hypot(px - ax, pz - az);
  const t = THREE.MathUtils.clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

/** Distance from (x,z) to the curved inner dirt road loop centerline (used by convoy truck). */
export function getRoadDistance(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  // Scenic looping oval radius (meters) with organic bends
  const targetR = 78 + 14 * Math.sin(angle * 2 + 0.5) + 9 * Math.cos(angle * 3 - 0.8);
  const r = Math.hypot(x, z);
  return Math.abs(r - targetR);
}

/** Distance from (x, z) to the outer panoramic Normandy loop road. */
export function getOuterRoadDistance(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const targetR = 205 + 22 * Math.sin(angle * 2 - 0.4) + 14 * Math.cos(angle * 3 + 0.6);
  const r = Math.hypot(x, z);
  return Math.abs(r - targetR);
}

/** Minimum distance from (x, z) to any road centerline in the connected network. */
export function getAnyRoadDistance(x: number, z: number): number {
  let d = Math.min(getRoadDistance(x, z), getOuterRoadDistance(x, z));

  // Connector roads linking Farmhouse HQ, OP-4, Depot, Bridge, Clearing, Village Crossroads & Outer Loop
  const vx = VILLAGE_CROSSROADS.x;
  const vz = VILLAGE_CROSSROADS.z;

  // 1. Origin -> South Inner Loop
  d = Math.min(d, distToSegment(x, z, 0, 0, -8, 94));
  // 2. South Inner Loop -> Outer South Loop
  d = Math.min(d, distToSegment(x, z, -8, 94, -8, 224));
  // 3. Origin -> Farmhouse HQ / OP-4 -> Outer North Loop
  d = Math.min(d, distToSegment(x, z, 0, 0, -2, -72));
  d = Math.min(d, distToSegment(x, z, -2, -72, 16, -98));
  d = Math.min(d, distToSegment(x, z, 16, -98, 2, -220));
  // 4. Farmhouse / NW Loop -> Village Crossroads -> Outer West Loop
  d = Math.min(d, distToSegment(x, z, -14, -62, -74, -22));
  d = Math.min(d, distToSegment(x, z, -74, -22, vx, vz));
  d = Math.min(d, distToSegment(x, z, vx, vz, -225, 24));
  // 5. Village Crossroads North-South Avenue -> Ridge Overlook & Outer Loop
  d = Math.min(d, distToSegment(x, z, vx, vz, -138, -68));
  d = Math.min(d, distToSegment(x, z, -138, -68, -88, -74));
  d = Math.min(d, distToSegment(x, z, -138, -68, -132, -168));
  d = Math.min(d, distToSegment(x, z, vx, vz, -146, 178));
  // 6. Village Crossroads -> East across central valley -> Supply Depot / Timber Bridge
  d = Math.min(d, distToSegment(x, z, vx, vz, -56, 22));
  d = Math.min(d, distToSegment(x, z, -56, 22, 0, 12));
  d = Math.min(d, distToSegment(x, z, 0, 12, 48, -32));
  d = Math.min(d, distToSegment(x, z, 48, -32, 78, 21));
  // 7. East Timber Bridge straight out into East Normandy & Outer East Loop
  d = Math.min(d, distToSegment(x, z, 102, 21, 225, 21));
  // 8. East Bridge SE spur to Outer SE Loop
  d = Math.min(d, distToSegment(x, z, 130, 21, 165, 132));
  // 9. Supply Depot NE spur to Outer NE Loop
  d = Math.min(d, distToSegment(x, z, 48, -32, 152, -136));

  return d;
}

/** Returns 0..1 mask where 1 = center of any packed dirt road in the network. */
export function getRoadFactor(x: number, z: number): number {
  const dist = getAnyRoadDistance(x, z);
  if (dist <= 4.0) return 1.0;
  if (dist >= 8.6) return 0.0;
  const t = (dist - 4.0) / (8.6 - 4.0);
  return 1 - t * t * (3 - 2 * t);
}

/** Returns 0..1 mask for the Village Crossroads leveled cobblestone plaza. */
export function getVillagePlazaFactor(x: number, z: number): number {
  const d = Math.hypot(x - VILLAGE_CROSSROADS.x, z - VILLAGE_CROSSROADS.z);
  if (d <= 36) return 1.0;
  if (d >= 58) return 0.0;
  const t = (d - 36) / 22;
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

/** Analytic terrain height without the timber bridge deck override (used for creek bed & water ribbon). */
function getRawTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);

  // Flat starting clearing near (0, 0) blended out smoothly
  const startBlend = THREE.MathUtils.smoothstep(r, 14, 34);

  // Gentle European countryside rolling waves across the expanded 700x700 m map
  let h =
    Math.sin(x * 0.022 + 0.4) * Math.cos(z * 0.024 - 0.2) * 3.1 +
    Math.sin(x * 0.055 - z * 0.04) * 1.15 +
    Math.cos(x * 0.011 + z * 0.015) * 2.8 +
    Math.sin(x * 0.008 - z * 0.009) * 3.4;

  // Climbable Ridge Overlook in the NW sector
  const ridgeDist = Math.hypot((x + 86) * 0.78, z + 72);
  const ridge = Math.exp(-(ridgeDist * ridgeDist) / (46 * 46)) * 12.8;
  h += ridge;

  // Secondary gentle hill NE sector
  const hillDist = Math.hypot(x - 62, z + 88);
  h += Math.exp(-(hillDist * hillDist) / (42 * 42)) * 7.2;

  // Expanded outer countryside rolling hills (all driveable!)
  const seHill = Math.hypot(x - 195, z - 165);
  h += Math.exp(-(seHill * seHill) / (75 * 75)) * 15.5;

  const neHill = Math.hypot(x - 185, z + 175);
  h += Math.exp(-(neHill * neHill) / (70 * 70)) * 13.5;

  const swHill = Math.hypot(x + 215, z - 190);
  h += Math.exp(-(swHill * swHill) / (68 * 68)) * 12.0;

  const nwHill = Math.hypot(x + 225, z + 150);
  h += Math.exp(-(nwHill * nwHill) / (78 * 78)) * 14.5;

  // Outer horizon framing ridges near the very edge of the 700x700 m world (gentle climbable slopes)
  if (r > 265) {
    const rim = THREE.MathUtils.smoothstep(r, 265, 355);
    h += rim * (14.0 + Math.sin(Math.atan2(z, x) * 5) * 4.5);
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

  // Subtle Normandy roadside dirt berms (low enough to drive right over!)
  const roadDist = getAnyRoadDistance(x, z);
  if (roadDist > 9.0 && roadDist < 15.5 && !isOnBridge(x, z) && sd > 14 && getVillagePlazaFactor(x, z) < 0.1) {
    const bermWave = Math.sin((roadDist - 9.0) * (Math.PI / 6.5));
    const bermMask = Math.max(0, Math.sin(x * 0.04 + z * 0.03));
    if (bermWave > 0 && bermMask > 0.35) {
      h += bermWave * bermMask * 0.85;
    }
  }

  // Smooth road leveling subtly so driving feels awesome
  const road = getRoadFactor(x, z);
  if (road > 0 && !isOnBridge(x, z)) {
    const smoothH = h * 0.88 + 0.12 * THREE.MathUtils.clamp(h, -0.2, 8);
    h = THREE.MathUtils.lerp(h, smoothH, road * 0.55);
  }

  // Level the Village Crossroads plaza cleanly so stone buildings & cobble apron sit dead flush
  const plaza = getVillagePlazaFactor(x, z);
  if (plaza > 0) {
    h = THREE.MathUtils.lerp(h, 1.4, plaza);
  }

  return h;
}

/** Analytic height function shared by terrain mesh, physics, props, and minimap. */
interface BocageBankSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfW: number;
  crestH: number;
}

const bocageSegments: BocageBankSegment[] = [];

/** Base terrain height including timber bridge deck override, before bocage embankment height. */
function getBaseTerrainHeight(x: number, z: number): number {
  const h = getRawTerrainHeight(x, z);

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

/** Smooth height contribution of nearby Normandy bocage embankments so players/NPCs never sink inside banks. */
function getBocageHeightOffset(x: number, z: number): number {
  let maxOff = 0;
  for (let i = 0; i < bocageSegments.length; i++) {
    const s = bocageSegments[i];
    const vx = s.bx - s.ax;
    const vz = s.bz - s.az;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 0.001) continue;
    const tRaw = ((x - s.ax) * vx + (z - s.az) * vz) / lenSq;
    if (tRaw <= 0 || tRaw >= 1) continue;
    const px = s.ax + tRaw * vx;
    const pz = s.az + tRaw * vz;
    const lat = Math.hypot(x - px, z - pz);
    if (lat >= s.halfW) continue;

    const endTaper = THREE.MathUtils.smoothstep(tRaw, 0, 0.14) * THREE.MathUtils.smoothstep(1 - tRaw, 0, 0.14);
    const u = lat / s.halfW; // 0 at center crest, 1 at skirt
    let cross = 1.0;
    if (u > 0.24) {
      const k = (u - 0.24) / 0.76;
      cross = Math.max(0, 1 - k * k * (3 - 2 * k));
    }
    const off = s.crestH * cross * endTaper;
    if (off > maxOff) maxOff = off;
  }
  return maxOff;
}

export function getTerrainHeight(x: number, z: number): number {
  return getBaseTerrainHeight(x, z) + getBocageHeightOffset(x, z);
}

/** Surface label for HUD/dust tinting. */
export function getSurfaceKind(x: number, z: number): "bridge" | "mud" | "road" | "stream" | "meadow" {
  if (isOnBridge(x, z)) return "bridge";
  if (getVillagePlazaFactor(x, z) > 0.55) return "road";
  if (getMudPitFactor(x, z) > 0.45) return "mud";
  if (Math.abs(x - getStreamCenterX(z)) < 5.5) return "stream";
  if (getRoadFactor(x, z) > 0.42) return "road";
  return "meadow";
}

export class OpenWorld {
  readonly group = new THREE.Group();
  readonly colliders: CircleCollider[] = [];
  readonly markers: DiscoveryMarker[] = [];
  hqDoorLeft: THREE.Object3D | null = null;
  hqDoorRight: THREE.Object3D | null = null;
  hqDoorWorldPos: THREE.Vector3 | null = null;

  private waterMesh: THREE.Mesh;
  private waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.58, 0.42, -0.69).normalize() },
    uFogColor: { value: new THREE.Color("#c8c1a8") },
    uFogDensity: { value: 0.0022 },
  };
  private windUniform: WindUniformRef = { uTime: { value: 0 } };
  private fallbackSceneryGroup = new THREE.Group();
  private scannedSceneryGroup = new THREE.Group();
  private lodSets: LodInstances[] = [];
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
    this.buildBocageHedgerows();
    this.buildDiscoveryDepots();
    this.buildMilitarySignposts();
    this.buildMarkers();
    this.upgradeWithScannedAssets();
  }

  private buildTerrain(): void {
    const segs = 192;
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

      // Stream wet muddy bank transition (darker near waterline, earthy sand higher up)
      const sd = Math.abs(x - getStreamCenterX(z));
      if (sd < 12.5) {
        const bankBlend = 1 - THREE.MathUtils.smoothstep(sd, 5.2, 12.5);
        tmpColor.lerp(bankColor, bankBlend);
        if (sd < 8.4) {
          const wetBlend = 1 - THREE.MathUtils.smoothstep(sd, 3.8, 8.4);
          tmpColor.lerp(new THREE.Color("#363125"), wetBlend * 0.72);
        }
      }

      // Mud pit darker wet tone
      const mud = getMudPitFactor(x, z);
      if (mud > 0) {
        tmpColor.lerp(mudColor, mud * 0.88);
      }

      // Packed dirt road network with subtle parallel twin wheel/track ruts!
      const road = getRoadFactor(x, z);
      if (road > 0) {
        const rd = getAnyRoadDistance(x, z);
        const rut = Math.exp(-Math.pow(rd - 1.75, 2) / 0.72);
        tmpColor.lerp(roadColor, road * 0.9);
        if (rut > 0.2) {
          tmpColor.lerp(new THREE.Color("#5c4b34"), rut * road * 0.5);
        }
      }

      // Dirt apron blend around Village Crossroads plaza
      const plaza = getVillagePlazaFactor(x, z);
      if (plaza > 0) {
        tmpColor.lerp(new THREE.Color("#7f745e"), plaza * 0.85);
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
      t.repeat.set(84, 84);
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
    // Multi-segment Normandy creek ribbon recessed cleanly inside the carved channel
    const ribbonW = 14.0;
    const geo = new THREE.PlaneGeometry(ribbonW, WORLD_SIZE, 12, 180);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const localX = pos.getX(i);
      const z = pos.getZ(i);
      const sx = getStreamCenterX(z);
      const bedH = getRawTerrainHeight(sx, z);
      const leftBank = getRawTerrainHeight(sx - 7.5, z);
      const rightBank = getRawTerrainHeight(sx + 7.5, z);
      const lowerBank = Math.min(leftBank, rightBank);
      // Keep water slightly recessed in the terrain channel so it reads as a sunken creek, not a road
      let waterY = Math.min(bedH + 0.24, lowerBank - 0.24);
      if (z > 10 && z < 32) {
        // Keep creek surface cleanly underneath the 1.15m timber bridge deck
        waterY = Math.min(waterY, 0.30);
      }
      // Tuck outer edges firmly down into the muddy bank so no straight edge floats on slopes
      const edgeT = Math.min(1, Math.abs(localX) / (ribbonW * 0.5));
      waterY -= edgeT * edgeT * 0.22;
      pos.setX(i, localX + sx);
      pos.setY(i, waterY);
    }
    geo.computeVertexNormals();

    // Custom Normandy creek shader: elongated flow-aligned ripples, earthy olive-blue tint,
    // muted warm sky reflection (no polka-dot specular bumps), and soft feathered bank alpha.
    const mat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vCamDist;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vCamDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vCamDist;

        // Soft, elongated flow-aligned ripple height in channel coordinates (u = across, v = along stream)
        float flowWave(vec2 flowPos, float t) {
          float w = 0.0;
          // Primary downstream elongated swells
          vec2 p1 = vec2(flowPos.x * 1.15, flowPos.y * 0.24 - t * 0.36);
          w += sin(p1.x * 2.2 + sin(p1.y * 1.6) * 0.85) * 0.42;
          w += cos(p1.y * 2.5 + p1.x * 0.45) * 0.26;
          // Secondary slower cross-channel drift (still elongated along flow)
          vec2 p2 = vec2(flowPos.x * 1.85 + 1.3, flowPos.y * 0.42 - t * 0.22);
          w += sin(p2.x * 1.9 + cos(p2.y * 1.8) * 0.7) * 0.18;
          return w;
        }

        void main() {
          // Cross-channel meters (approx -7..+7) & downstream meters
          vec2 flowPos = vec2((vUv.x - 0.5) * 14.0, vWorldPos.z);
          float epsX = 0.32;
          float epsZ = 0.65;
          float h0 = flowWave(flowPos, uTime);
          float hx = flowWave(flowPos + vec2(epsX, 0.0), uTime);
          float hz = flowWave(flowPos + vec2(0.0, epsZ), uTime);

          // Gentle satin normal perturbation (no sharp polka-dot bumps!)
          vec3 N = normalize(vec3((h0 - hx) * 0.52, 1.0, (h0 - hz) * 0.52));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float NdotV = max(dot(N, V), 0.0);

          // Organic feathered bank transition (0 at edge, 1 at creek center)
          float edgeDist = 1.0 - abs(vUv.x * 2.0 - 1.0);
          float bankMeander =
            0.095 * sin(vWorldPos.z * 0.21 + 0.6) +
            0.055 * cos(vWorldPos.z * 0.49 - 1.2) +
            0.032 * sin(vWorldPos.z * 0.87 + h0 * 0.4);
          float shore = clamp(edgeDist + bankMeander, 0.0, 1.0);

          // Deep earthy olive-blue Normandy creek blending smoothly into dark wet mud
          vec3 deepCol = vec3(0.068, 0.118, 0.106);
          vec3 mudEdgeCol = vec3(0.155, 0.142, 0.096);
          float streak = 0.5 + 0.5 * sin(flowPos.x * 0.72 + sin(vWorldPos.z * 0.08 - uTime * 0.14) * 1.4);
          vec3 baseCol = mix(mudEdgeCol, deepCol, smoothstep(0.16, 0.68, shore));
          baseCol *= 0.88 + 0.18 * streak;

          // Subtle warm overcast-golden Fresnel reflection (muted so it never reads as glossy road)
          float fresnel = pow(1.0 - NdotV, 3.8);
          vec3 skyRefl = mix(vec3(0.20, 0.23, 0.21), vec3(0.40, 0.39, 0.32), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));
          vec3 col = mix(baseCol, skyRefl, fresnel * 0.38);

          // Soft elongated golden-hour sheen (no spotted polka dots)
          vec3 H = normalize(uSunDir + V);
          float softGlint = pow(max(dot(N, H), 0.0), 26.0);
          float fineSheen = pow(max(dot(N, H), 0.0), 58.0);
          col += vec3(0.88, 0.80, 0.62) * (softGlint * 0.18 + fineSheen * 0.20);

          // Soft atmospheric distance fog matching the golden-hour countryside
          float fogFactor = 1.0 - exp(-pow(vCamDist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.85));

          // Wide smoothstep alpha feathering along both left & right edges into dark wet mud
          float alpha = smoothstep(0.06, 0.48, shore) * mix(0.60, 0.88, smoothstep(0.22, 0.78, shore));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const water = new THREE.Mesh(geo, mat);
    water.renderOrder = 2;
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
      // Keep discovery clearings readable (including farmhouse, bunker & Village Crossroads)
      if (getVillagePlazaFactor(x, z) > 0.12) return false;
      const clearings: Array<[number, number, number]> = [
        [48, -32, 13],
        [88, 21, 17],
        [-52, 46, 17],
        [-88, -74, 15],
        [16, -98, 16],
        [-14, -76, 19],
        [-8, 94, 13],
        [-6.2, -56.5, 11],
        [VILLAGE_CROSSROADS.x, VILLAGE_CROSSROADS.z, 50],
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

    // 1. Trees (210 placements across expanded 700x700 m Normandy countryside!)
    const maxTrees = 210;
    const treePositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
    let guard = 0;
    while (treePositions.length < maxTrees && guard < 6200) {
      guard++;
      const angle = rng() * Math.PI * 2;
      const dist = 28 + Math.sqrt(rng()) * 295;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (!isClearForTree(x, z)) continue;
      if (treePositions.some((t) => Math.hypot(t.x - x, t.z - z) < 11.5)) continue;
      const y = getTerrainHeight(x, z);
      const s = 0.88 + rng() * 0.72;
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
      const tScaleXZ = t.s * 1.15;
      this.treePlacements.push({
        x: t.x,
        y: t.y - 0.28, // seat root collar cleanly into soil
        z: t.z,
        scale: tScaleXZ * (0.88 + rng() * 0.24),
        scaleY: tScaleXZ * (0.84 + rng() * 0.34),
        rotY: t.rot + (rng() > 0.5 ? Math.PI : 0),
        tiltX: (rng() - 0.5) * 0.14,
        tiltZ: (rng() - 0.5) * 0.14,
        tint: color.clone(),
      });

      if (Math.hypot(t.x, t.z) < PLAY_RADIUS) {
        this.colliders.push({ x: t.x, z: t.z, radius: THREE.MathUtils.clamp(0.68 * t.s, 0.54, 0.92), kind: "tree" });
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
    const bushCount = 340;
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    let bi = 0;
    guard = 0;
    while (bi < bushCount && guard < 4200) {
      guard++;
      const angle = rng() * Math.PI * 2;
      // Bias hedgerow bushes along both inner & outer road loops for authentic Normandy bocage!
      let x = 0;
      let z = 0;
      if (bi < 95) {
        const roadR = 78 + 14 * Math.sin(angle * 2 + 0.5) + 9 * Math.cos(angle * 3 - 0.8);
        const dist = roadR + (rng() > 0.5 ? 1 : -1) * (9.2 + rng() * 2.5);
        x = Math.cos(angle) * dist;
        z = Math.sin(angle) * dist;
      } else if (bi < 185) {
        const outerR = 205 + 22 * Math.sin(angle * 2 - 0.4) + 14 * Math.cos(angle * 3 + 0.6);
        const dist = outerR + (rng() > 0.5 ? 1 : -1) * (9.5 + rng() * 3.0);
        x = Math.cos(angle) * dist;
        z = Math.sin(angle) * dist;
      } else {
        const dist = 18 + Math.sqrt(rng()) * 290;
        x = Math.cos(angle) * dist;
        z = Math.sin(angle) * dist;
      }
      if (getRoadFactor(x, z) > 0.08 || isOnBridge(x, z)) continue;
      if (getVillagePlazaFactor(x, z) > 0.25) continue;
      if (Math.abs(x - getStreamCenterX(z)) < 8.5) continue;
      if (Math.hypot(x + 11.5, z + 61.5) < 6.5 || Math.hypot(x + 6.2, z + 56.5) < 8) continue;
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
    const rockCount = 110;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    let ri = 0;
    guard = 0;
    while (ri < rockCount && guard < 2200) {
      guard++;
      const angle = rng() * Math.PI * 2;
      const dist = 24 + Math.sqrt(rng()) * 285;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (getRoadFactor(x, z) > 0.08 || isOnBridge(x, z) || Math.hypot(x, z) < 20) continue;
      if (getVillagePlazaFactor(x, z) > 0.15) continue;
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

    // 4. Instanced Meadow Grass Tufts with GPU Wind Sway (kept clear of spawn, Jeep, Sherman, roads & plazas!)
    const bladeGeo = new THREE.PlaneGeometry(0.28, 0.56, 1, 2);
    bladeGeo.translate(0, 0.28, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    attachWindSwayShader(grassMat, this.windUniform, 0.12, 0.0, 0.56);
    const grassCount = 1700;
    const grass = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
    let gi = 0;
    guard = 0;
    const grassExclusions: Array<[number, number, number]> = [
      [-6.2, -56.5, 9.5],  // Player spawn / Title screen hero sightline
      [-11.5, -61.5, 6.2], // Willys Jeep parking pad
      [1.5, -50.5, 7.2],   // M4A3(76)W Sherman parking pad
      [41.5, -35.5, 7.2],  // Supply Truck parking pad
      [-14, -76, 14.5],    // Farmhouse yard
      [-12.8, -70.6, 7.5], // Farmhouse front doorway apron
      [VILLAGE_CROSSROADS.x, VILLAGE_CROSSROADS.z, 32], // Cobblestone crossroads plaza
    ];
    while (gi < grassCount && guard < 6400) {
      guard++;
      const angle = rng() * Math.PI * 2;
      const dist = 12 + Math.sqrt(rng()) * 245;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (getRoadFactor(x, z) > 0.22 || isOnBridge(x, z) || getMudPitFactor(x, z) > 0.35) continue;
      if (Math.abs(x - getStreamCenterX(z)) < 6.5) continue;
      // Clear grass stalks directly in front of the OP-4 bunker observation slit for a crisp binocular view!
      if (x > 9 && x < 23 && z > -104 && z < -82) continue;
      let blocked = false;
      for (const [ex, ez, er] of grassExclusions) {
        if (Math.hypot(x - ex, z - ez) < er) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      dummy.position.set(x, getTerrainHeight(x, z) - 0.04, z);
      dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI, (rng() - 0.5) * 0.12);
      const s = 0.42 + rng() * 0.48;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      grass.setMatrixAt(gi, dummy.matrix);
      color.setHSL(0.21 + (rng() - 0.5) * 0.04, 0.26 + rng() * 0.1, 0.32 + rng() * 0.13);
      grass.setColorAt(gi, color);
      this.grassPlacements.push({
        x,
        y: getTerrainHeight(x, z) - 0.04,
        z,
        scale: s * 0.72,
        rotY: dummy.rotation.y,
        tint: new THREE.Color().setHSL(0.22 + (rng() - 0.5) * 0.04, 0.14, 0.78 + rng() * 0.2),
      });
      gi++;
    }
    grass.count = gi;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.fallbackSceneryGroup.add(grass);
  }

  /**
   * Sprint 19: Raised earthen Normandy bocage hedgerow banks topped with dense scanned
   * shrubs framing the approaches between Farmhouse HQ, the crossroads, and the village edge.
   * Uses a single shared PBR earthen embankment geometry seated deeply into the hillside.
   */
  private buildBocageHedgerows(): void {
    const rng = makeRng(194419);
    const texLoader = new THREE.TextureLoader();
    const loadTex = (file: string, isColor: boolean) => {
      const t = texLoader.load(`/assets/textures/meadow/${file}`);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3.2, 1.2);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: loadTex("diff.jpg", true),
      roughnessMap: loadTex("rough.jpg", false),
      normalMap: loadTex("nor_gl.jpg", false),
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.97,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    bocageSegments.length = 0;

    // Soft, wide mossy-earth hedgerow bank profile clothed in dense overlapping scanned shrubs
    const makeBankSection = (ax: number, az: number, bx: number, bz: number, halfW: number, crestH: number) => {
      bocageSegments.push({ ax, az, bx, bz, halfW, crestH });

      const len = Math.hypot(bx - ax, bz - az);
      const segs = Math.max(3, Math.round(len / 3.0));
      const dx = (bx - ax) / len;
      const dz = (bz - az) / len;
      const nx = -dz;
      const nz = dx;

      // Cross-section offsets: wide, gentle grassy skirts feathered softly into the Normandy meadow
      const profile: Array<[number, number, number]> = [
        [-halfW, -0.35, 0.0],
        [-halfW * 0.65, crestH * 0.48, 0.25],
        [-halfW * 0.26, crestH, 0.42],
        [halfW * 0.26, crestH, 0.58],
        [halfW * 0.65, crestH * 0.48, 0.75],
        [halfW, -0.35, 1.0],
      ];

      const positions: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];
      const cols = profile.length;
      const soilCol = new THREE.Color("#5a603f");
      const mossCol = new THREE.Color("#495830");
      const tmpCol = new THREE.Color();

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const cx = THREE.MathUtils.lerp(ax, bx, t);
        const cz = THREE.MathUtils.lerp(az, bz, t);
        const endTaper = THREE.MathUtils.smoothstep(t, 0, 0.18) * THREE.MathUtils.smoothstep(1 - t, 0, 0.18);
        const jitter = (rng() - 0.5) * 0.14;

        for (let j = 0; j < cols; j++) {
          const [lat, hOff, vCoord] = profile[j];
          const px = cx + nx * lat;
          const pz = cz + nz * lat;
          // Use base terrain height (without bocage) so banks never double-stack
          const gy = getBaseTerrainHeight(px, pz);
          const py = hOff > 0 ? gy + (hOff + jitter) * endTaper - 0.06 * (1 - endTaper) : gy + hOff;
          positions.push(px, py, pz);
          uvs.push(t * (len / 4.8), vCoord);

          // Softly blend skirt into surrounding Normandy meadow grass so berm doesn't read as a rigid rail
          const isCrest = j === 2 || j === 3;
          const isSlope = j === 1 || j === 4;
          const patch = 0.88 + rng() * 0.24;
          tmpCol.copy(soilCol).lerp(mossCol, isCrest ? 0.82 : isSlope ? 0.55 : 0.35).multiplyScalar(patch);
          colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
        }

        // Sprint 21.5: Pure wild Normandy hedgerow mix — airy scanned_shrub understory + real deciduous trees
        // (`ww2_hedge_bush.glb` spherical topiary completely removed).
        if (i > 0 && i < segs) {
          // 1) Airy wild woody brush understory (`scanned_shrub.glb`), 2–3 per node along both flanks (1.3–2.2×)
          const scrubCount = 2 + (rng() > 0.45 ? 1 : 0);
          for (let k = 0; k < scrubCount; k++) {
            const side = k % 2 === 0 ? -1 : 1;
            const latFrac = side * (0.18 + rng() * 0.72);
            const ox = nx * latFrac * halfW * 0.74 + dx * (rng() - 0.5) * 2.8;
            const oz = nz * latFrac * halfW * 0.74 + dz * (rng() - 0.5) * 2.8;
            const sx = cx + ox;
            const sz = cz + oz;
            const s = 1.3 + rng() * 0.9;
            const tint = new THREE.Color().setHSL(0.22 + (rng() - 0.5) * 0.05, 0.20 + rng() * 0.12, 0.44 + rng() * 0.22);
            this.shrubPlacements.push({
              x: sx,
              y: getTerrainHeight(sx, sz) - 0.16,
              z: sz,
              scale: s,
              rotY: rng() * Math.PI * 2,
              tint,
            });
          }

          // 2) Expanded real deciduous hedgerow trees (~1.5× denser, non-uniform scale, tilt, darkened tint & solid trunk collider)
          if (rng() > 0.54) {
            const tx = cx + nx * (rng() - 0.5) * halfW * 0.55 + dx * (rng() - 0.5) * 2.4;
            const tz = cz + nz * (rng() - 0.5) * halfW * 0.55 + dz * (rng() - 0.5) * 2.4;
            if (
              Math.hypot(tx + 14, tz + 76) > 16 &&
              Math.hypot(tx + 6.2, tz + 56.5) > 14 &&
              // Keep at least 2.2 m clear of North Lane Roadblock sandbags/Czech hedgehog center (-118, -6)
              Math.hypot(tx + 118, tz + 6) > 4.6 &&
              !this.treePlacements.some((tp) => Math.hypot(tp.x - tx, tp.z - tz) < 5.6)
            ) {
              const s = 0.75 + rng() * 0.60;
              const autumn = rng() > 0.86;
              const tTint = autumn
                ? new THREE.Color().setHSL(0.11 + rng() * 0.03, 0.28, 0.52)
                : new THREE.Color().setHSL(0.24 + (rng() - 0.5) * 0.05, 0.16 + rng() * 0.10, 0.48 + rng() * 0.28);
              this.treePlacements.push({
                x: tx,
                y: getTerrainHeight(tx, tz) - (0.26 + rng() * 0.09), // deeper root seating into embankment dirt
                z: tz,
                scale: s * (0.86 + rng() * 0.28),
                scaleY: s * (0.82 + rng() * 0.36),
                rotY: rng() * Math.PI * 2 + (rng() > 0.5 ? Math.PI : 0),
                tiltX: (rng() - 0.5) * 0.16,
                tiltZ: (rng() - 0.5) * 0.16,
                tint: tTint,
              });
              // Register solid trunk collider so players, patrols, and vehicles cannot pass through hedgerow trunks
              this.colliders.push({
                x: tx,
                z: tz,
                radius: THREE.MathUtils.clamp(0.64 * s, 0.55, 0.75),
                kind: "tree",
              });
            }
          }
        }
      }

      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < cols - 1; j++) {
          const a = i * cols + j;
          const b = a + 1;
          const c = (i + 1) * cols + j;
          const d = c + 1;
          indices.push(a, b, c, b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, bankMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = "BocageBank";
      return mesh;
    };

    const bocageGroup = new THREE.Group();
    bocageGroup.name = "NormandyBocageHedgerows";

    // Offset a line segment laterally by `offset` meters to hug either side of a sunken lane
    const addFlankedLane = (
      ax: number,
      az: number,
      bx: number,
      bz: number,
      offset: number,
      sides: Array<1 | -1> = [1, -1],
      halfW = 2.65,
      crestH = 1.52
    ) => {
      const len = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      for (const s of sides) {
        const sx0 = ax + nx * offset * s;
        const sz0 = az + nz * offset * s;
        const sx1 = bx + nx * offset * s;
        const sz1 = bz + nz * offset * s;
        // Skip any accidental overlap with spawn pad or Farmhouse yard
        const midX = (sx0 + sx1) * 0.5;
        const midZ = (sz0 + sz1) * 0.5;
        if (Math.hypot(midX + 6.2, midZ + 56.5) < 12) continue;
        if (Math.hypot(midX + 14, midZ + 76) < 14) continue;
        bocageGroup.add(makeBankSection(sx0, sz0, sx1, sz1, halfW, crestH));
      }
    };

    // 1. Sunken lane connecting Farmhouse HQ <-> Village Crossroads (low, wide feathered earth banks)
    addFlankedLane(-30, -51, -74, -22, 10.6, [1, -1], 4.6, 0.42);
    addFlankedLane(-78, -20, -116, 4, 10.8, [1, -1], 4.8, 0.45);

    // 2. Village Crossroads East approach (framing village edge sightlines)
    addFlankedLane(-114, 23, -58, 22, 10.6, [1, -1], 4.6, 0.42);

    // 3. Village Crossroads North Avenue (along patrol/hedge edge)
    addFlankedLane(-146, -18, -140, -56, 10.8, [1, -1], 4.4, 0.38);

    // 4. Village Crossroads South Edge framing
    addFlankedLane(-148, 56, -147, 94, 10.8, [1, -1], 4.4, 0.40);

    // 5. Farmhouse HQ South entry lane (open towards spawn for clean title sightline)
    addFlankedLane(-18, -42, -13, -16, 11.0, [1], 4.2, 0.34);
    addFlankedLane(10, -40, 12, -14, 11.2, [-1], 4.2, 0.34);

    // 6. Central valley approach leading toward the East timber bridge
    addFlankedLane(-44, 19, -16, 14, 10.8, [1], 4.4, 0.38);
    addFlankedLane(18, -5, 40, -24, 10.8, [-1], 4.2, 0.32);

    this.group.add(bocageGroup);
  }

  /**
   * Sprint 19: Subtle hand-painted WWII wooden directional signposts (`HQ`, `MP`, `BRIDGE 40T`)
   * grounded at key Normandy road forks.
   */
  private buildMilitarySignposts(): void {
    const group = new THREE.Group();
    group.name = "MilitaryDirectionalSignposts";

    const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3d2d, roughness: 0.94 });
    const makeArrowTex = (text: string, pointsLeft: boolean, tint = "#d4c8a6") => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext("2d")!;

      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, c.width, c.height);

      // Hand-brushed weathered timber streaks & dirt speckles
      const rng = makeRng(text.length * 91 + (pointsLeft ? 7 : 3));
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(70,56,36,0.08)" : "rgba(255,248,228,0.07)";
        ctx.fillRect(0, rng() * 128, 512, 2 + rng() * 5);
      }
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = "rgba(42,34,22,0.12)";
        ctx.fillRect(rng() * 512, rng() * 128, 2 + rng() * 3, 2 + rng() * 3);
      }

      // Dark painted edge border
      ctx.strokeStyle = "#26221b";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 120);

      // Hand-painted military stencil label + directional chevron
      ctx.fillStyle = "#1d1b16";
      ctx.font = "bold 54px 'Trebuchet MS', 'Courier New', monospace";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      const display = pointsLeft ? `◀  ${text}` : `${text}  ▶`;
      ctx.fillText(display, 256, 66, 460);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    };

    const placeSignpost = (
      x: number,
      z: number,
      blades: Array<{ text: string; rotY: number; y: number; pointsLeft?: boolean; tint?: string }>
    ) => {
      const sg = new THREE.Group();
      const gy = getTerrainHeight(x, z);
      sg.position.set(x, gy - 0.16, z);

      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.14), postMat);
      pole.position.y = 1.32;
      pole.castShadow = true;
      pole.receiveShadow = true;
      sg.add(pole);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.18), postMat);
      cap.position.y = 2.70;
      sg.add(cap);

      for (const b of blades) {
        const tex = makeArrowTex(b.text, Boolean(b.pointsLeft), b.tint ?? "#d4c8a6");
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 });
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 0.045), [
          postMat,
          postMat,
          postMat,
          postMat,
          mat,
          mat,
        ]);
        const dir = b.pointsLeft ? -1 : 1;
        board.position.set(dir * 0.52 * Math.cos(b.rotY), b.y, -dir * 0.52 * Math.sin(b.rotY));
        board.rotation.y = b.rotY;
        board.castShadow = true;
        sg.add(board);
      }

      group.add(sg);
      this.colliders.push({ x, z, radius: 0.32, kind: "prop" });
    };

    // Key Normandy road forks
    placeSignpost(-21.5, -52.5, [
      { text: "HQ", rotY: 0.42, y: 2.38, tint: "#d8cda8" },
      { text: "MP", rotY: -0.58, y: 2.02, pointsLeft: true, tint: "#c8bfa0" },
      { text: "BRIDGE 40T", rotY: -0.25, y: 1.66, tint: "#d9c282" },
    ]);

    placeSignpost(10.5, -8.5, [
      { text: "HQ", rotY: 1.15, y: 2.38, pointsLeft: true, tint: "#d8cda8" },
      { text: "BRIDGE 40T", rotY: -0.35, y: 2.02, tint: "#d9c282" },
      { text: "MP", rotY: 0.22, y: 1.66, pointsLeft: true, tint: "#c8bfa0" },
    ]);

    placeSignpost(-108.5, 13.5, [
      { text: "MP", rotY: 0.15, y: 2.38, pointsLeft: true, tint: "#c8bfa0" },
      { text: "HQ", rotY: 0.62, y: 2.02, tint: "#d8cda8" },
      { text: "BRIDGE 40T", rotY: -0.10, y: 1.66, tint: "#d9c282" },
    ]);

    placeSignpost(54.0, -14.5, [
      { text: "BRIDGE 40T", rotY: -0.78, y: 2.34, tint: "#d9c282" },
      { text: "HQ", rotY: -0.52, y: 1.98, pointsLeft: true, tint: "#d8cda8" },
    ]);

    this.group.add(group);
  }

  private buildDiscoveryDepots(): void {
    const crateMat = makeMilitaryCrateMaterial(733, "U.S. ORD");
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
    // Place procedural supply depot crates in fallbackSceneryGroup so scanned_crate.glb replaces them without z-fighting
    this.fallbackSceneryGroup.add(depot);
    // Individual colliders matching the grounded scanned_crate.glb stack & depot sandbag barricade
    this.colliders.push({ x: dx - 4.0, z: dz - 2.4, radius: 0.92, kind: "prop" });
    this.colliders.push({ x: dx - 2.4, z: dz - 2.7, radius: 0.88, kind: "prop" });
    this.colliders.push({ x: dx + 3.8, z: dz + 2.6, radius: 1.05, kind: "prop" });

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

    // Sprint 6: Village Crossroads landmark cluster (always visible — uses real Poly Haven PBR maps!)
    this.group.add(
      buildVillageCrossroads(
        VILLAGE_CROSSROADS.x,
        VILLAGE_CROSSROADS.z,
        getTerrainHeight(VILLAGE_CROSSROADS.x, VILLAGE_CROSSROADS.z),
        this.colliders
      )
    );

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
          "Crossing bridges safely required checking weight limits first. At 32.3 tonnes, the M4A3(76)W relied on reinforced timber or Bailey bridges built by Army engineers.",
        funFact:
          "Before rolling over a bridge, commanders often walked ahead on foot to inspect the planks and guide the driver slowly across.",
        x: 88,
        z: 21,
      },
      {
        id: "mud-pit",
        label: "Mud Test Pit",
        tag: "MOBILITY TESTING",
        title: "Mud Test Pit",
        summary:
          "Notice how your Sherman slows slightly in soft mud! Proving grounds dug muddy bowls specifically to test track grip and bogie suspension.",
        funFact:
          "August 1944 Normandy M4A3(76)W Shermans used VVSS tracks; wider 23-inch HVSS tracks arrived later in December 1944 on the M4A3E8 “Easy Eight.”",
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
      {
        id: "village-crossroads",
        label: "Village Crossroads",
        tag: "NEW SECTOR",
        title: "Village Crossroads",
        summary:
          "A weathered Normandy junction with a stone corner café, timber barn, and field motor pool where convoys refueled and checked route signs.",
        funFact:
          "French crossroads towns often sat at the hub of five or six sunken hedgerow lanes—making them essential navigation landmarks for armored scouts!",
        x: VILLAGE_CROSSROADS.x,
        z: VILLAGE_CROSSROADS.z,
      },
    ];

    for (const s of specs) {
      const group = new THREE.Group();
      const y = getTerrainHeight(s.x, s.z);
      group.position.set(s.x, y, s.z);

      const ringGeo = new THREE.RingGeometry(3.2, 3.65, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe6bf67,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.16;
      group.add(ringMesh);

      const diamondGeo = new THREE.OctahedronGeometry(0.46, 0);
      const diamondMat = new THREE.MeshStandardMaterial({
        color: 0xf1c764,
        emissive: 0x705312,
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.55,
        transparent: true,
        opacity: 0.62,
      });
      const diamondMesh = new THREE.Mesh(diamondGeo, diamondMat);
      diamondMesh.position.y = 4.1;
      group.add(diamondMesh);

      // Subtle thin brass beacon pole
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 3.6, 6),
        new THREE.MeshBasicMaterial({ color: 0xe6bf67, transparent: true, opacity: 0.18 })
      );
      pole.position.y = 1.8;
      group.add(pole);

      this.group.add(group);
      this.markers.push({
        ...s,
        radius: s.id === "village-crossroads" ? 19 : 6.8,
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
      onFarmhouseDoorsLoaded: (left, right) => {
        this.hqDoorLeft = left;
        this.hqDoorRight = right;
        if (left && right) {
          left.updateWorldMatrix(true, false);
          right.updateWorldMatrix(true, false);
          const lp = new THREE.Vector3();
          const rp = new THREE.Vector3();
          left.getWorldPosition(lp);
          right.getWorldPosition(rp);
          this.hqDoorWorldPos = lp.add(rp).multiplyScalar(0.5);
        }
      },
    }).then((sets) => {
      this.lodSets = sets;
    }).catch((err) => {
      console.warn("Using procedural scenery fallback:", err);
    });
  }

  /** Swap distant trees & boulders to lighter versions. Call after the camera has moved. */
  updateLod(camera: THREE.PerspectiveCamera): void {
    for (const set of this.lodSets) set.update(camera);
  }

  private markersEnabled = true;

  /** Toggle world discovery beacons (hidden on Title Screen for clean cinematography). */
  setMarkersVisible(visible: boolean): void {
    this.markersEnabled = visible;
    for (const m of this.markers) {
      m.beaconGroup.visible = visible && !m.discovered;
    }
  }

  markDiscovered(id: string): void {
    const m = this.markers.find((x) => x.id === id);
    if (!m || m.discovered) return;
    m.discovered = true;
    // Hide the floating diamond & pole once discovered to keep the world clean and grounded
    m.beaconGroup.visible = false;
  }

  update(_dt: number, time: number): void {
    // Update GPU ambient wind sway shader uniform
    this.windUniform.uTime.value = time;

    // Drive dual counter-scrolling Normandy creek ripple shader
    this.waterUniforms.uTime.value = time;
    this.waterMesh.position.y = Math.sin(time * 1.15) * 0.01;

    // Animate subtle undiscovered discovery beacons when playing
    if (!this.markersEnabled) return;
    for (const m of this.markers) {
      if (m.discovered) continue;
      m.diamondMesh.rotation.y = time * 1.1;
      m.diamondMesh.position.y = 4.1 + Math.sin(time * 1.9 + m.x) * 0.28;
      const pulse = 1.0 + Math.sin(time * 2.4 + m.z) * 0.06;
      m.ringMesh.scale.setScalar(pulse);
    }
  }

  /** Pre-bake expanded terrain, stream, village plaza, and road network onto a crisp 2D minimap canvas. */
  bakeMinimapCanvas(size: number): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(size, size);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = ((px / size) * 2 - 1) * MINIMAP_EXTENT;
        const wz = ((py / size) * 2 - 1) * MINIMAP_EXTENT;

        let cr = 68, cg = 84, cb = 52; // meadow
        const h = getTerrainHeight(wx, wz);
        cr += Math.round(h * 1.25);
        cg += Math.round(h * 1.12);
        cb += Math.round(h * 0.9);

        if (getMudPitFactor(wx, wz) > 0.35) {
          cr = 86; cg = 68; cb = 50;
        }
        if (Math.abs(wx - getStreamCenterX(wz)) < 6.0) {
          cr = 62; cg = 114; cb = 128;
        }
        if (getRoadFactor(wx, wz) > 0.32 || isOnBridge(wx, wz)) {
          cr = 158; cg = 136; cb = 98;
        }
        if (getVillagePlazaFactor(wx, wz) > 0.5) {
          cr = 148; cg = 140; cb = 124;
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
