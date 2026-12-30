import * as THREE from "three";

export interface WindUniformRef {
  uTime: { value: number };
}

/**
 * Generates a high-detail painted deciduous oak/beech leaf cluster texture
 * with alpha cutout so tree crowns look organic instead of primitive cones.
 */
export function createLeafClusterTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 512, 512);

  // Subtle branching twig base
  ctx.strokeStyle = "#3c3222";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(256, 480);
  ctx.quadraticCurveTo(252, 340, 260, 170);
  ctx.moveTo(255, 345);
  ctx.lineTo(130, 225);
  ctx.moveTo(255, 325);
  ctx.lineTo(385, 220);
  ctx.moveTo(258, 250);
  ctx.lineTo(165, 130);
  ctx.moveTo(258, 240);
  ctx.lineTo(355, 130);
  ctx.stroke();

  let s = 8913;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Paint ~165 overlapping individual leaves with darker inner core & bright sunlit rim
  for (let i = 0; i < 165; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * 195;
    const lx = 256 + Math.cos(a) * rad;
    const ly = 238 + Math.sin(a) * rad * 0.92;
    const w = 22 + rand() * 24;
    const h = 11 + rand() * 14;
    const rot = rand() * Math.PI;

    // Height & radial lighting tint for natural volume depth
    const light = 0.25 + (1 - ly / 512) * 0.45 + (rad / 200) * 0.25;
    const r = Math.round(52 + light * 62 + (rand() - 0.5) * 20);
    const g = Math.round(68 + light * 74 + (rand() - 0.5) * 22);
    const b = Math.round(32 + light * 30 + (rand() - 0.5) * 12);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft leaf midrib highlight
    ctx.strokeStyle = `rgba(${Math.min(255, r + 35)},${Math.min(255, g + 35)},${Math.min(255, b + 15)},0.45)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w * 0.72, 0);
    ctx.lineTo(w * 0.72, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a realistic branching deciduous tree trunk + primary limbs geometry
 * (tapered cylinder segments merged into one draw-call-friendly BufferGeometry).
 */
export function buildBranchingTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const pushLimb = (
    rBottom: number,
    rTop: number,
    len: number,
    pos: [number, number, number],
    rot: [number, number, number],
    radialSegs = 7
  ) => {
    const g = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegs, 1);
    g.translate(0, len * 0.5, 0);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1)
    );
    g.applyMatrix4(m);
    parts.push(g);
  };

  // Root flare + main crooked trunk
  pushLimb(0.54, 0.34, 2.8, [0, -0.1, 0], [0.03, 0, -0.02], 8);
  pushLimb(0.35, 0.2, 3.0, [0.04, 2.55, -0.02], [-0.06, 0.2, 0.05], 7);

  // 5 spreading primary limbs reaching into the leaf canopy
  pushLimb(0.22, 0.08, 3.1, [0.0, 3.2, 0.0], [0.58, 0.25, 0.42], 6);
  pushLimb(0.2, 0.07, 2.9, [0.0, 3.6, 0.0], [-0.52, 0.6, -0.45], 6);
  pushLimb(0.18, 0.07, 2.6, [0.0, 4.1, 0.0], [0.42, 1.4, -0.62], 6);
  pushLimb(0.18, 0.06, 2.7, [0.0, 4.3, 0.0], [-0.46, 2.2, 0.55], 6);
  pushLimb(0.15, 0.05, 2.2, [0.0, 5.1, 0.0], [0.18, 0.9, 0.25], 5);

  return mergeSimpleGeometries(parts);
}

/**
 * Generates multi-card foliage canopy geometry made of crossed curved leaf planes
 * positioned around the primary branch tips for dense, airy, realistic silhouettes.
 */
export function buildLeafCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const clusters: Array<{ pos: [number, number, number]; scale: number; yaw: number; tilt: number }> = [
    { pos: [0, 6.7, 0], scale: 4.1, yaw: 0.2, tilt: 0.1 },
    { pos: [1.9, 5.4, 1.2], scale: 3.3, yaw: 1.1, tilt: 0.28 },
    { pos: [-1.8, 5.6, -1.1], scale: 3.4, yaw: 2.3, tilt: -0.22 },
    { pos: [1.4, 5.5, -1.6], scale: 3.1, yaw: 0.7, tilt: -0.25 },
    { pos: [-1.5, 5.8, 1.5], scale: 3.2, yaw: 1.8, tilt: 0.22 },
    { pos: [0.3, 7.6, -0.2], scale: 2.9, yaw: 1.4, tilt: 0.15 },
    { pos: [0.1, 4.7, 0.2], scale: 3.5, yaw: 2.7, tilt: -0.18 },
  ];

  for (const cl of clusters) {
    // 3 intersecting planes per foliage cluster = lush from every angle & altitude
    for (const extraYaw of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
      const plane = new THREE.PlaneGeometry(cl.scale, cl.scale, 1, 1);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...cl.pos),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(cl.tilt, cl.yaw + extraYaw, (extraYaw - 1) * 0.14)
        ),
        new THREE.Vector3(1, 1, 1)
      );
      plane.applyMatrix4(m);
      parts.push(plane);
    }
  }

  return mergeSimpleGeometries(parts);
}

/**
 * Generates a jagged, realistic displaced limestone/granite boulder geometry
 * with a slightly flattened bottom so it seats solidly on slopes.
 */
export function buildJaggedBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.15, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;

    // Multi-frequency rocky crag displacement
    const ridge =
      0.86 +
      0.16 * Math.sin(nx * 4.3 + ny * 3.1) * Math.cos(nz * 4.7) +
      0.1 * Math.cos(nx * 7.8 - nz * 6.2 + ny * 5.0) +
      0.06 * Math.sin(ny * 9.5 + nx * 8.1);

    let y = ny * len * ridge * 0.78;
    if (y < -0.35) y = -0.35 + (y + 0.35) * 0.25; // flatten seated base

    pos.setXYZ(i, nx * len * ridge * 1.12, y, nz * len * ridge);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Lightweight GPU vertex wind sway injected into MeshStandardMaterial via onBeforeCompile. */
export function attachWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  windRef: WindUniformRef,
  amplitude = 0.14,
  heightStart = 0.0,
  heightSpan = 4.0
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windRef.uTime;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      uniform float uWindTime;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      float windWeight = clamp((position.y - ${heightStart.toFixed(2)}) / ${heightSpan.toFixed(2)}, 0.0, 1.0);
      vec4 wPos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wPos = instanceMatrix * wPos;
      #endif
      float phase = uWindTime * 1.65 + wPos.x * 0.14 + wPos.z * 0.11;
      transformed.x += sin(phase) * ${amplitude.toFixed(3)} * windWeight;
      transformed.z += cos(phase * 0.85) * ${(amplitude * 0.65).toFixed(3)} * windWeight;`
    );
  };
  mat.customProgramCacheKey = () => `wind_${amplitude}_${heightStart}_${heightSpan}`;
}

/** Merge plain indexed/non-indexed BufferGeometries sharing position/normal/uv. */
function mergeSimpleGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) totalVerts += g.attributes.position.count;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    const u = g.attributes.uv as THREE.BufferAttribute;
    positions.set(p.array as Float32Array, offset * 3);
    normals.set(n.array as Float32Array, offset * 3);
    uvs.set(u.array as Float32Array, offset * 2);
    offset += p.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return out;
}
