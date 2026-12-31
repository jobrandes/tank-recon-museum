/**
 * Builds low-detail stand-ins for the scanned tree and boulder, used at a distance by
 * game/src/world/lodInstances.ts. Geometry only: textures come from the full-detail files.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions meshoptimizer
 *   node scripts/scenery/build_lods.mjs
 *
 * Output meshes are named `<model>__<part index>__lod<n>`.
 */
import { fileURLToPath } from "node:url";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptSimplifier } from "meshoptimizer";

const MODELS = fileURLToPath(new URL("../../game/public/assets/models/", import.meta.url));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;

const out = new Document();
const buffer = out.createBuffer();
const scene = out.createScene("SceneryLods");

function addMesh(name, { position, normal, uv }) {
  const acc = (type, array) => out.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = out
    .createPrimitive()
    .setAttribute("POSITION", acc("VEC3", position))
    .setAttribute("NORMAL", acc("VEC3", normal))
    .setAttribute("TEXCOORD_0", acc("VEC2", uv));
  scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim)));
  console.log(name, position.length / 9, "tris");
}

/** Loose foliage: keep an even 1-in-N spread of triangles, enlarged so overall coverage stays the same. */
function thinTriangles(prim, keep) {
  const idx = prim.getIndices().getArray();
  const [P, N, T] = ["POSITION", "NORMAL", "TEXCOORD_0"].map((s) => prim.getAttribute(s));
  const total = idx.length / 3;
  const count = Math.min(keep, total);
  const grow = Math.sqrt(total / count);
  const position = new Float32Array(count * 9);
  const normal = new Float32Array(count * 9);
  const uv = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const t = Math.floor((i * total) / count) * 3;
    const v = [0, 1, 2].map((k) => P.getElement(idx[t + k], []));
    const c = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3);
    for (let k = 0; k < 3; k++) {
      position.set(v[k].map((p, a) => c[a] + (p - c[a]) * grow), i * 9 + k * 3);
      normal.set(N.getElement(idx[t + k], []), i * 9 + k * 3);
      uv.set(T.getElement(idx[t + k], []), i * 6 + k * 2);
    }
  }
  return { position, normal, uv };
}

/**
 * Solid surface: simplify the bare shape (texture seams would block it), rebuild smooth normals,
 * then borrow texture coordinates for each new triangle from the closest original one.
 */
async function simplifySolid(file, ratio) {
  const src = (await io.read(MODELS + file)).getRoot().listMeshes()[0].listPrimitives()[0];
  const srcIdx = src.getIndices().getArray();
  const P = src.getAttribute("POSITION");
  const T = src.getAttribute("TEXCOORD_0");
  const tris = [];
  for (let i = 0; i < srcIdx.length; i += 3) {
    const v = [0, 1, 2].map((k) => P.getElement(srcIdx[i + k], []));
    const t = [0, 1, 2].map((k) => T.getElement(srcIdx[i + k], []));
    tris.push({ v, t, c: [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3), n: cross(v) });
  }

  // Merge vertices by position, then simplify
  const ids = new Map();
  const points = [];
  const merged = new Uint32Array(srcIdx.length);
  srcIdx.forEach((v, i) => {
    const q = P.getElement(v, []);
    const k = q.map((x) => x.toFixed(4)).join();
    if (!ids.has(k)) ids.set(k, points.push(q) - 1);
    merged[i] = ids.get(k);
  });
  const target = Math.floor((srcIdx.length / 3) * ratio) * 3;
  const [idx] = MeshoptSimplifier.simplifySloppy(merged, new Float32Array(points.flat()), 3, null, target, 1);

  const smooth = Array.from(points, () => [0, 0, 0]);
  for (let i = 0; i < idx.length; i += 3) {
    const n = cross([0, 1, 2].map((k) => points[idx[i + k]]));
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) smooth[idx[i + k]][a] += n[a];
  }

  const position = [], normal = [], uv = [];
  for (let i = 0; i < idx.length; i += 3) {
    const v = [0, 1, 2].map((k) => points[idx[i + k]]);
    const c = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3);
    const n = cross(v);
    let best = null, bestD = Infinity;
    for (const s of tris) {
      const d = (s.c[0] - c[0]) ** 2 + (s.c[1] - c[1]) ** 2 + (s.c[2] - c[2]) ** 2;
      if (d < bestD && dot(s.n, n) > 0 && dot(s.n, s.n) > 1e-14) [best, bestD] = [s, d];
    }
    for (let k = 0; k < 3; k++) {
      const m = smooth[idx[i + k]];
      const len = Math.hypot(...m) || 1;
      position.push(...v[k]);
      normal.push(...m.map((x) => x / len));
      uv.push(...extendUv(best, v[k]));
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv) };
}

const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
function cross([a, b, c]) {
  const [u, v] = [sub(b, a), sub(c, a)];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

/** Texture coordinate of point p on the plane of triangle s (barycentric, extended past its edges). */
function extendUv(s, p) {
  const [e0, e1, e2] = [sub(s.v[1], s.v[0]), sub(s.v[2], s.v[0]), sub(p, s.v[0])];
  const [d00, d01, d11, d20, d21] = [dot(e0, e0), dot(e0, e1), dot(e1, e1), dot(e2, e0), dot(e2, e1)];
  const den = d00 * d11 - d01 * d01;
  const b = (d11 * d20 - d01 * d21) / den;
  const c = (d00 * d21 - d01 * d20) / den;
  return [0, 1].map((a) => s.t[0][a] + b * (s.t[1][a] - s.t[0][a]) + c * (s.t[2][a] - s.t[0][a]));
}

const tree = await io.read(MODELS + "scanned_tree.glb");
const treePrims = tree.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
// Triangles kept for [leaves, branches] at each step
[[4200, 1500], [650, 220]].forEach((keeps, lod) =>
  treePrims.forEach((prim, part) => {
    if (part === 2) return; // trunk is already light: full version is used at every distance
    addMesh(`scanned_tree__${part}__lod${lod + 1}`, thinTriangles(prim, keeps[part]));
  })
);
for (const [i, ratio] of [0.06, 0.01].entries()) {
  addMesh(`scanned_boulder__0__lod${i + 1}`, await simplifySolid("scanned_boulder.glb", ratio));
}
await io.write(MODELS + "scenery_lods.glb", out);
