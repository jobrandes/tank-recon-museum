import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getTerrainHeight, type CircleCollider } from "./openWorld";
import { makeContactShadow } from "./contactShadow";

function makeRng(seedStart: number): () => number {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeTiledPBR(
  texLoader: THREE.TextureLoader,
  folder: string,
  repeatX: number,
  repeatY: number,
  roughness = 0.9,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  const load = (file: string, isColor: boolean) => {
    const t = texLoader.load(`/assets/textures/${folder}/${file}`);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: load("diff.jpg", true),
    roughnessMap: load("rough.jpg", false),
    normalMap: load("nor_gl.jpg", false),
    roughness,
    metalness,
  });
}

/**
 * Generates weathered Normandy enamel/painted wood stencil signs that auto-fit
 * text cleanly inside generous padding margins so long titles never clip.
 */
function makeStencilSign(
  top: string,
  bottom: string,
  bg = "#b8aa8d",
  widthPx = 768,
  heightPx = 192
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = widthPx;
  c.height = heightPx;
  const ctx = c.getContext("2d")!;

  // Base aged paint gradient
  const grad = ctx.createLinearGradient(0, 0, 0, heightPx);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, "#9a8d73");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Subtle grime & weathering speckles
  const rng = makeRng(top.length * 131 + bottom.length * 37);
  for (let i = 0; i < 420; i++) {
    const px = rng() * widthPx;
    const py = rng() * heightPx;
    const r = 1 + rng() * 3.5;
    ctx.fillStyle = rng() > 0.45 ? "rgba(46,38,26,0.08)" : "rgba(255,248,230,0.07)";
    ctx.fillRect(px, py, r, r);
  }
  // Slight edge darkening around frame
  ctx.strokeStyle = "rgba(38,31,22,0.28)";
  ctx.lineWidth = 22;
  ctx.strokeRect(0, 0, widthPx, heightPx);

  // Crisp double painted border
  ctx.strokeStyle = "#2b2923";
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, widthPx - 20, heightPx - 20);
  ctx.strokeStyle = "rgba(43,41,35,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, widthPx - 48, heightPx - 48);

  // Corner mounting bolt heads
  for (const [bx, by] of [
    [36, 36],
    [widthPx - 36, 36],
    [36, heightPx - 36],
    [widthPx - 36, heightPx - 36],
  ]) {
    ctx.fillStyle = "#3c372f";
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Auto-fit main heading with comfortable horizontal margins
  const maxTextW = widthPx - 96;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#1d1b16";
  let mainSize = bottom ? 54 : Math.round(heightPx * 0.44);
  ctx.font = `800 ${mainSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
  while (ctx.measureText(top).width > maxTextW && mainSize > 22) {
    mainSize -= 2;
    ctx.font = `800 ${mainSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
  }
  ctx.fillText(top, widthPx / 2, bottom ? heightPx * 0.43 : heightPx * 0.52, maxTextW);

  if (bottom) {
    let subSize = 26;
    ctx.font = `700 ${subSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
    while (ctx.measureText(bottom).width > maxTextW && subSize > 16) {
      subSize -= 1;
      ctx.font = `700 ${subSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
    }
    ctx.fillStyle = "#3c3528";
    ctx.fillText(bottom, widthPx / 2, heightPx * 0.74, maxTextW);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Generates wooden military supply crate PBR materials (planks, wood grain,
 * darker corner bracing, diagonal cross-brace, nail heads & stencil marks)
 * with plank-by-plank roughness variation.
 */
export function makeMilitaryCrateMaterial(seed = 101, stencil = "U.S. ORD"): THREE.MeshStandardMaterial {
  const size = 512;
  const col = document.createElement("canvas");
  col.width = size;
  col.height = size;
  const ctx = col.getContext("2d")!;

  const rgh = document.createElement("canvas");
  rgh.width = size;
  rgh.height = size;
  const rctx = rgh.getContext("2d")!;

  const rng = makeRng(seed);

  // Horizontal wooden slats with distinct plank variation
  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const shade = 122 + Math.floor((rng() - 0.5) * 34);
    const r = shade + 12;
    const g = shade - 4;
    const b = shade - 28;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, p * ph, size, ph);

    // Matching roughness per slat (wood matte 0.78..0.95)
    const rVal = 198 + Math.floor(rng() * 44);
    rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rctx.fillRect(0, p * ph, size, ph);

    // Wood grain streaks
    for (let s = 0; s < 26; s++) {
      const gy = p * ph + rng() * ph;
      ctx.fillStyle = rng() > 0.5 ? "rgba(55,38,20,0.12)" : "rgba(210,185,140,0.09)";
      ctx.fillRect(0, gy, size, 1 + rng() * 2.5);
    }

    // Dark recessed plank seam
    ctx.fillStyle = "rgba(32,24,14,0.82)";
    ctx.fillRect(0, p * ph, size, 4);
    rctx.fillStyle = "rgb(250,250,250)";
    rctx.fillRect(0, p * ph, size, 4);
  }

  // Darker wooden corner bracing frame & diagonal cross brace
  const frameW = 46;
  ctx.fillStyle = "rgba(72,53,32,0.86)";
  ctx.fillRect(0, 0, size, frameW);
  ctx.fillRect(0, size - frameW, size, frameW);
  ctx.fillRect(0, 0, frameW, size);
  ctx.fillRect(size - frameW, 0, frameW, size);

  rctx.fillStyle = "rgb(228,228,228)";
  rctx.fillRect(0, 0, size, frameW);
  rctx.fillRect(0, size - frameW, size, frameW);
  rctx.fillRect(0, 0, frameW, size);
  rctx.fillRect(size - frameW, 0, frameW, size);

  // Diagonal bracing strap
  ctx.save();
  ctx.strokeStyle = "rgba(68,50,30,0.82)";
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.moveTo(frameW * 0.6, size - frameW * 0.6);
  ctx.lineTo(size - frameW * 0.6, frameW * 0.6);
  ctx.stroke();
  // Highlight edge along diagonal plank
  ctx.strokeStyle = "rgba(182,150,104,0.22)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(frameW * 0.6, size - frameW * 0.6 - 16);
  ctx.lineTo(size - frameW * 0.6 - 16, frameW * 0.6);
  ctx.stroke();
  ctx.restore();

  // Inner frame dark outline shadow
  ctx.strokeStyle = "rgba(28,20,11,0.58)";
  ctx.lineWidth = 5;
  ctx.strokeRect(frameW, frameW, size - frameW * 2, size - frameW * 2);

  // Subtle grime around lower edge
  const dirt = ctx.createLinearGradient(0, size * 0.65, 0, size);
  dirt.addColorStop(0, "rgba(42,32,20,0)");
  dirt.addColorStop(1, "rgba(38,29,18,0.42)");
  ctx.fillStyle = dirt;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  // Nail heads along corner bracing
  ctx.fillStyle = "#2b251d";
  for (let n = 0; n < 4; n++) {
    const pos = 22 + n * 156;
    ctx.beginPath();
    ctx.arc(pos, 22, 4, 0, Math.PI * 2);
    ctx.arc(pos, size - 22, 4, 0, Math.PI * 2);
    ctx.arc(22, pos, 4, 0, Math.PI * 2);
    ctx.arc(size - 22, pos, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint military stencil marking
  ctx.fillStyle = "rgba(28,24,18,0.55)";
  ctx.font = "bold 46px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stencil, size * 0.5, size * 0.3);
  ctx.font = "bold 24px monospace";
  ctx.fillText("FRAGILE • 1944", size * 0.5, size * 0.72);

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap: roughnessMap,
    bumpScale: 0.028,
    roughness: 0.94,
    metalness: 0.04,
  });
}

/**
 * Generates weathered olive-drab or rusted-oxide steel fuel drum PBR material
 * with chipped paint, rust streaks, stencil band, and realistic roughness contrast.
 */
function makeFuelBarrelMaterial(variant: "olive" | "rust", seed: number): THREE.MeshStandardMaterial {
  const w = 512;
  const h = 512;
  const col = document.createElement("canvas");
  col.width = w;
  col.height = h;
  const ctx = col.getContext("2d")!;

  const rgh = document.createElement("canvas");
  rgh.width = w;
  rgh.height = h;
  const rctx = rgh.getContext("2d")!;

  const rng = makeRng(seed);

  // Base painted steel tone
  ctx.fillStyle = variant === "olive" ? "#4e5a3d" : "#6c4835";
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = variant === "olive" ? "rgb(142,142,142)" : "rgb(190,190,190)";
  rctx.fillRect(0, 0, w, h);

  // Subtle vertical grime & oil gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(255,248,225,0.08)");
  grad.addColorStop(0.5, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(28,20,14,0.42)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stencil band across middle of drum
  ctx.fillStyle = variant === "olive" ? "rgba(224,205,152,0.72)" : "rgba(218,188,136,0.5)";
  ctx.fillRect(0, h * 0.41, w, h * 0.085);
  ctx.fillStyle = "rgba(30,26,20,0.78)";
  ctx.font = "bold 28px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(variant === "olive" ? "GASOLINE • 80 OCT" : "DIESEL • FUEL", w * 0.25, h * 0.453);
  ctx.fillText(variant === "olive" ? "US ARMY • ORD" : "FLAMMABLE", w * 0.75, h * 0.453);

  // Rust patches & paint chipping (rough matte rust vs bare steel scratches)
  const rustCount = variant === "olive" ? 95 : 185;
  for (let i = 0; i < rustCount; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const rx = 4 + rng() * 18;
    const ry = 3 + rng() * 14;
    ctx.fillStyle =
      rng() > 0.35
        ? `rgba(${96 + Math.floor(rng() * 44)},${52 + Math.floor(rng() * 26)},${30 + Math.floor(rng() * 18)},${0.28 + rng() * 0.42})`
        : "rgba(130,132,126,0.34)"; // chipped bare steel glint
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    // Rust is much rougher (white), chipped metal slightly shinier (dark grey)
    rctx.fillStyle = rng() > 0.25 ? "rgb(235,235,235)" : "rgb(92,92,92)";
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  // Vertical rain/rust drip streaks down from the rolling ribs
  for (const ry of [h * 0.25, h * 0.75, 18]) {
    for (let s = 0; s < 34; s++) {
      const sx = rng() * w;
      const len = 18 + rng() * 68;
      ctx.fillStyle = "rgba(64,38,22,0.28)";
      ctx.fillRect(sx, ry, 2 + rng() * 3.5, len);
      rctx.fillStyle = "rgb(225,225,225)";
      rctx.fillRect(sx, ry, 3, len);
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap: roughnessMap,
    bumpScale: 0.018,
    roughness: 0.85,
    metalness: variant === "olive" ? 0.44 : 0.34,
  });
}

function makeWeatheredBarrel(
  x: number,
  y: number,
  z: number,
  bodyMat: THREE.Material,
  bandMat: THREE.Material
): THREE.Group {
  const b = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 16), bodyMat);
  drum.position.y = 0.44;
  drum.castShadow = true;
  drum.receiveShadow = true;
  b.add(drum);

  // Stamped steel rolling hoops + top/bottom lip chimes
  for (const by of [0.03, 0.26, 0.62, 0.85]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.336, 0.336, by === 0.03 || by === 0.85 ? 0.045 : 0.052, 16),
      bandMat
    );
    band.position.y = by;
    band.castShadow = true;
    b.add(band);
  }
  // Small bung filler cap on drum lid
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), bandMat);
  cap.position.set(0.14, 0.89, 0.06);
  b.add(cap);

  b.position.set(x, y, z);
  return b;
}

/**
 * Natural weathered Normandy dirt & fine irregular cobblestone courtyard texture.
 * Eliminates repeating rectangular tile grids by scattering organic fieldstone
 * clusters across packed Normandy earth, wheel ruts, fine gravel noise, and a
 * strictly matte roughness finish (0.90..0.99) with soft feathered outer edges.
 */
function makeCobblePlazaTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const col = document.createElement("canvas");
  col.width = size;
  col.height = size;
  const ctx = col.getContext("2d")!;

  const rgh = document.createElement("canvas");
  rgh.width = size;
  rgh.height = size;
  const rctx = rgh.getContext("2d")!;

  const rng = makeRng(44129);

  // 1. Warm packed Normandy earth / crushed gravel base
  ctx.fillStyle = "#5f533f";
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "rgb(242,242,242)";
  rctx.fillRect(0, 0, size, size);

  // Broad multi-octave soil tone variation (no flat uniform background)
  for (let i = 0; i < 160; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rad = 32 + rng() * 165;
    const pick = rng();
    const tone =
      pick > 0.66 ? "112,98,74" : pick > 0.33 ? "88,77,57" : "72,63,46";
    const grad = ctx.createRadialGradient(px, py, rad * 0.1, px, py, rad);
    grad.addColorStop(0, `rgba(${tone},${0.22 + rng() * 0.28})`);
    grad.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Organic fine irregular limestone/granite fieldstones (NO uniform grid/rows!)
  // Stones emerge naturally in patches; ~60% remains packed earth & gravel.
  const clusterCount = 46;
  const clusters: Array<{ x: number; y: number; r: number }> = [];
  for (let c = 0; c < clusterCount; c++) {
    clusters.push({
      x: size * (0.14 + rng() * 0.72),
      y: size * (0.14 + rng() * 0.72),
      r: 42 + rng() * 110,
    });
  }

  const drawStone = (sx: number, sy: number, r: number, alpha: number) => {
    const sides = 5 + Math.floor(rng() * 3);
    const base = 98 + Math.floor(rng() * 34);
    const tint = rng();
    const cr = base + (tint > 0.6 ? 12 : tint < 0.25 ? 4 : 8);
    const cg = base + (tint < 0.25 ? 6 : 2);
    const cb = base - (tint > 0.6 ? 9 : 7);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rng() * Math.PI * 2);
    ctx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const rr = r * (0.72 + rng() * 0.42);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr * (0.76 + rng() * 0.36);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(58,49,36,${alpha * 0.48})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    const rv = 228 + Math.floor(rng() * 22);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
  };

  for (const cl of clusters) {
    const stoneCount = 45 + Math.floor(rng() * 55);
    for (let s = 0; s < stoneCount; s++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * cl.r;
      const sx = cl.x + Math.cos(a) * d;
      const sy = cl.y + Math.sin(a) * d;
      const falloff = 1 - d / cl.r;
      const rad = 3.2 + rng() * 5.8;
      drawStone(sx, sy, rad, 0.25 + falloff * 0.58);
    }
  }

  // Scattered loose fine cobbles & gravel pebbles across the packed earth
  for (let i = 0; i < 1600; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const rad = 2.0 + rng() * 3.8;
    drawStone(sx, sy, rad, 0.22 + rng() * 0.36);
  }

  // 3. Soft packed dirt overlays & subtle crossroads wheel wear paths
  const roadFade = (x0: number, y0: number, x1: number, y1: number, width: number, alpha: number) => {
    ctx.save();
    ctx.strokeStyle = `rgba(116,99,72,${alpha})`;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  };
  roadFade(size * 0.5, 0, size * 0.5, size, 175, 0.28);
  roadFade(0, size * 0.5, size, size * 0.5, 175, 0.28);
  // Subtle wheel ruts
  roadFade(size * 0.44, 0, size * 0.44, size, 28, 0.22);
  roadFade(size * 0.56, 0, size * 0.56, size, 28, 0.22);
  roadFade(0, size * 0.44, size, size * 0.44, 28, 0.22);
  roadFade(0, size * 0.56, size, size * 0.56, 28, 0.22);

  // Subtle dusty ash / battle-wear drift along outer rubble corners (non-graphic)
  for (const [ax, ay, ar] of [
    [size * 0.24, size * 0.76, 130],
    [size * 0.76, size * 0.24, 115],
  ] as Array<[number, number, number]>) {
    const ash = ctx.createRadialGradient(ax, ay, 8, ax, ay, ar);
    ash.addColorStop(0, "rgba(42,38,32,0.34)");
    ash.addColorStop(1, "rgba(42,38,32,0)");
    ctx.fillStyle = ash;
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Ultra-fine sand / grit / pebble noise across entire courtyard to kill any repeating feel
  for (let i = 0; i < 16000; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const s = 0.8 + rng() * 2.2;
    if (rng() > 0.46) {
      ctx.fillStyle = `rgba(54,46,34,${0.12 + rng() * 0.2})`;
    } else {
      ctx.fillStyle = `rgba(154,142,118,${0.10 + rng() * 0.16})`;
    }
    ctx.fillRect(px, py, s, s);
  }

  // Subtle moss flecks along quiet outer courtyard edges
  for (let i = 0; i < 110; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = size * (0.24 + rng() * 0.24);
    const px = size * 0.5 + Math.cos(angle) * dist;
    const py = size * 0.5 + Math.sin(angle) * dist;
    const rad = 12 + rng() * 48;
    const mossGrad = ctx.createRadialGradient(px, py, 2, px, py, rad);
    mossGrad.addColorStop(0, `rgba(72,82,46,${0.22 + rng() * 0.22})`);
    mossGrad.addColorStop(1, "rgba(72,82,46,0)");
    ctx.fillStyle = mossGrad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft radial dirt rim blending into surrounding Normandy terrain
  const cx = size / 2;
  const cy = size / 2;
  const mudRim = ctx.createRadialGradient(cx, cy, size * 0.28, cx, cy, size * 0.5);
  mudRim.addColorStop(0, "rgba(112,96,68,0)");
  mudRim.addColorStop(0.72, "rgba(108,92,66,0.52)");
  mudRim.addColorStop(1, "rgba(102,86,62,0.94)");
  ctx.fillStyle = mudRim;
  ctx.fillRect(0, 0, size, size);

  // Fade alpha cleanly along outer rim for organic feathered edges
  ctx.globalCompositeOperation = "destination-in";
  const alphaMask = ctx.createRadialGradient(cx, cy, size * 0.34, cx, cy, size * 0.495);
  alphaMask.addColorStop(0, "rgba(0,0,0,1)");
  alphaMask.addColorStop(0.60, "rgba(0,0,0,0.82)");
  alphaMask.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = alphaMask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

/** Soft translucent mud/gravel apron decal placed beneath Café, Garage & crates to ground them. */
function makeGroundDecal(radius: number, colorHex: string, opacity: number): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, colorHex);
  grad.addColorStop(0.6, colorHex);
  grad.addColorStop(1, "rgba(96,82,58,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.CircleGeometry(radius, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity,
    roughness: 0.98,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/**
 * WWII Concrete Observation Bunker ("OP-4") built with real Poly Haven rough_concrete PBR maps.
 */
export function buildObservationBunker(
  x: number,
  z: number,
  y: number,
  colliders: CircleCollider[]
): THREE.Group {
  const texLoader = new THREE.TextureLoader();
  const concreteMat = makeTiledPBR(texLoader, "concrete", 2.2, 1.4, 0.94, 0.03);
  const darkInteriorMat = new THREE.MeshStandardMaterial({ color: 0x151715, roughness: 0.98 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x383a36, roughness: 0.55, metalness: 0.65 });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x8f8266, roughness: 0.96 });

  const g = new THREE.Group();
  g.name = "ConcreteBunker_OP4";
  g.position.set(x, y - 0.18, z);
  g.rotation.y = 0.25;

  const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 6.4), concreteMat);
  base.position.y = 1.1;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 0.35), darkInteriorMat);
  slit.position.set(0, 1.95, 3.12);
  g.add(slit);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.85, 7.2), concreteMat);
  roof.position.y = 2.65;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.45, 5.6), concreteMat);
  topCap.position.y = 3.25;
  topCap.castShadow = true;
  g.add(topCap);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.15), steelMat);
  door.position.set(4.78, 1.0, 0.3);
  g.add(door);

  const signTex = makeStencilSign("OP-4", "OBSERVATION BUNKER", "#b6b1a5", 640, 192);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.96),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.86 })
  );
  sign.position.set(0, 2.68, 3.62);
  g.add(sign);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 6.5, 8), steelMat);
  mast.position.set(-3.2, 6.4, -1.6);
  mast.castShadow = true;
  g.add(mast);

  for (let i = -4; i <= 4; i++) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.46, 0.56), sandbagMat);
    bag.position.set(i * 1.12, 0.25, 4.9 - Math.abs(i) * 0.14);
    bag.rotation.y = -i * 0.08;
    bag.castShadow = true;
    bag.receiveShadow = true;
    g.add(bag);
  }

  colliders.push({ x, z, radius: 5.2, kind: "prop" });
  return g;
}

/**
 * 1944 European Normandy Stone Farmhouse & Barn using real Poly Haven stone & plank PBR maps.
 */
export function buildStoneFarmhouse(
  x: number,
  z: number,
  y: number,
  colliders: CircleCollider[]
): THREE.Group {
  const texLoader = new THREE.TextureLoader();
  const stoneMat = makeTiledPBR(texLoader, "stone", 3.5, 1.8, 0.92, 0.03);
  const plankMat = makeTiledPBR(texLoader, "planks", 1.8, 1.8, 0.88, 0.04);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b423c, roughness: 0.88, metalness: 0.08 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x42503e, roughness: 0.8 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1e2526, roughness: 0.3, metalness: 0.4 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xbfa05c, roughness: 0.96 });

  const g = new THREE.Group();
  g.name = "NormandyStoneFarmhouse";
  g.position.set(x, y - 0.25, z);
  g.rotation.y = -0.32;

  const body = new THREE.Mesh(new THREE.BoxGeometry(12.4, 5.6, 8.2), stoneMat);
  body.position.y = 2.8;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.36, 5.6), roofMat);
    slab.position.set(0, 7.1, side * 2.15);
    slab.rotation.x = side * 0.62;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
  }

  const triShape = new THREE.Shape();
  triShape.moveTo(-4.1, 0);
  triShape.lineTo(4.1, 0);
  triShape.lineTo(0, 2.95);
  triShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(triShape, { depth: 12.38, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  const gable = new THREE.Mesh(gableGeo, stoneMat);
  gable.position.set(-6.19, 5.55, 0);
  gable.castShadow = true;
  g.add(gable);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.8, 1.2), stoneMat);
  chimney.position.set(-4.1, 7.6, -1.2);
  chimney.castShadow = true;
  g.add(chimney);

  const doors = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 0.24), plankMat);
  doors.position.set(2.4, 1.7, 4.14);
  doors.castShadow = true;
  g.add(doors);

  for (const wx of [-3.6, -1.2]) {
    for (const wy of [2.1, 4.25]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.25, 0.14), winMat);
      win.position.set(wx, wy, 4.12);
      g.add(win);
      for (const sx of [-0.74, 0.74]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.28, 0.18), shutterMat);
        sh.position.set(wx + sx, wy, 4.14);
        g.add(sh);
      }
    }
  }

  const baleSpecs: Array<[number, number, number]> = [
    [-7.4, 0.55, 2.2],
    [-7.5, 0.55, 0.8],
    [-7.45, 1.65, 1.5],
    [7.2, 0.55, 1.6],
  ];
  for (const [bx, by, bz] of baleSpecs) {
    const bale = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.05, 1.85), hayMat);
    bale.position.set(bx, by, bz);
    bale.rotation.y = bx * 0.15;
    bale.castShadow = true;
    bale.receiveShadow = true;
    g.add(bale);
  }

  // Sprint 20.2: Solid perimeter wall colliders around the entire Farmhouse HQ footprint
  // leaving ONLY the front oak doorway opening (local x: -0.9..+0.9, z: +3.85) walkable.
  const rot = -0.32;
  const addLocalCollider = (lx: number, lz: number, radius: number) => {
    const wx = x + lx * Math.cos(rot) + lz * Math.sin(rot);
    const wz = z - lx * Math.sin(rot) + lz * Math.cos(rot);
    colliders.push({ x: wx, z: wz, radius, kind: "prop" });
  };
  // Back wall (North)
  for (const bx of [-4.2, -1.4, 1.4, 4.2]) addLocalCollider(bx, -3.1, 1.9);
  // Side walls (West & East)
  for (const sz of [-1.2, 1.6]) {
    addLocalCollider(-5.1, sz, 1.85);
    addLocalCollider(5.1, sz, 1.85);
  }
  // Front wall left & right of the open doorway (doorway sits cleanly between x = -1.15 and +1.15)
  addLocalCollider(-4.1, 3.0, 1.45);
  addLocalCollider(-2.45, 3.0, 1.25);
  addLocalCollider(2.45, 3.0, 1.25);
  addLocalCollider(4.1, 3.0, 1.45);
  // Interior solid core behind the doorway alcove
  addLocalCollider(-2.2, -0.4, 2.0);
  addLocalCollider(0.0, -0.4, 2.0);
  addLocalCollider(2.2, -0.4, 2.0);
  return g;
}

/**
 * Sprint 6 & 7: Normandy "Village Crossroads" landmark zone.
 * Clusters 3 weathered buildings (Stone Corner Café, Timber/Stone Barn, Field Motor Pool)
 * around a blended cobblestone plaza with auto-fitted 3D framed signage, PBR wooden supply crates,
 * weathered olive-drab & rusted fuel drums, and dirt/moss wear decals.
 */
export function buildVillageCrossroads(
  cx: number,
  cz: number,
  cy: number,
  colliders: CircleCollider[]
): THREE.Group {
  const texLoader = new THREE.TextureLoader();
  const stoneMat = makeTiledPBR(texLoader, "stone", 3.2, 1.8, 0.92, 0.03);
  const stoneWallMat = makeTiledPBR(texLoader, "stone", 2.0, 0.7, 0.94, 0.03);
  const plankMat = makeTiledPBR(texLoader, "planks", 2.0, 1.8, 0.9, 0.03);
  const concreteMat = makeTiledPBR(texLoader, "concrete", 2.6, 1.4, 0.94, 0.03);
  const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0x45494e, roughness: 0.82, metalness: 0.14 });
  const clayRoofMat = new THREE.MeshStandardMaterial({ color: 0x6f4a36, roughness: 0.88, metalness: 0.05 });
  const metalRoofMat = new THREE.MeshStandardMaterial({ color: 0x4d4a43, roughness: 0.62, metalness: 0.45 });
  const shutterBlueMat = new THREE.MeshStandardMaterial({ color: 0x49616e, roughness: 0.8 });
  const shutterGreenMat = new THREE.MeshStandardMaterial({ color: 0x44533c, roughness: 0.82 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1d2326, roughness: 0.28, metalness: 0.45 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xbfa15c, roughness: 0.96 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2f312c, roughness: 0.55, metalness: 0.68 });
  const signFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b3328, roughness: 0.88, metalness: 0.08 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4b37, roughness: 0.92 });

  // Upgraded PBR materials for crates and fuel barrels
  const crateMatA = makeMilitaryCrateMaterial(211, "U.S. ORD");
  const crateMatB = makeMilitaryCrateMaterial(307, "RATIONS");
  const barrelOliveMat = makeFuelBarrelMaterial("olive", 509);
  const barrelRustMat = makeFuelBarrelMaterial("rust", 613);

  const root = new THREE.Group();
  root.name = "VillageCrossroads";
  root.position.set(cx, cy, cz);

  const addCollider = (lx: number, lz: number, radius: number) => {
    colliders.push({ x: cx + lx, z: cz + lz, radius, kind: "prop" });
  };

  // Helper: local Y offset relative to plaza center so every building/prop grounds cleanly on slopes
  const localGroundY = (lx: number, lz: number) => getTerrainHeight(cx + lx, cz + lz) - cy;
  const minCornerGroundY = (lx: number, lz: number, hw: number, hd: number) =>
    Math.min(
      localGroundY(lx, lz),
      localGroundY(lx - hw, lz - hd),
      localGroundY(lx + hw, lz - hd),
      localGroundY(lx - hw, lz + hd),
      localGroundY(lx + hw, lz + hd)
    );
  const makeFoundationSkirt = (w: number, d: number, mat: THREE.Material, skirtH = 1.6) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w, skirtH, d), mat);
    skirt.position.y = -skirtH * 0.5 + 0.04;
    skirt.receiveShadow = true;
    skirt.castShadow = true;
    return skirt;
  };

  // 1. Blended Weathered Dirt & Fine Cobblestone Plaza Apron (non-grid organic stone + dirt blend)
  const plazaTex = makeCobblePlazaTextures();
  const plazaGeo = new THREE.CircleGeometry(24.5, 48);
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: plazaTex.map,
    roughnessMap: plazaTex.roughnessMap,
    bumpMap: plazaTex.roughnessMap,
    bumpScale: 0.012,
    transparent: true,
    roughness: 0.98,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.045;
  plaza.receiveShadow = true;
  root.add(plaza);

  // Subtle dirt/moss ground blending decals around the Café apron, Barn yard & Motor Pool edge
  const decalSpecs: Array<[number, number, number, string, number]> = [
    [-11.8, -11.4, 7.6, "#655842", 0.5], // Café apron wear
    [12.0, -9.8, 7.2, "#5c533c", 0.44],  // Barn muddy threshold
    [11.2, 12.6, 8.2, "#524938", 0.54],  // Motor Pool oil/mud apron
    [-10.2, 11.8, 5.5, "#60543f", 0.46], // Signpost / crate corner mud
    [0.5, 0.2, 6.8, "#6f5d44", 0.28],    // Center wheel-worn dirt patch
  ];
  for (const [dx, dz, rad, colHex, op] of decalSpecs) {
    const decal = makeGroundDecal(rad, colHex, op);
    decal.position.set(dx, 0.056, dz);
    root.add(decal);
  }

  // Low weathered stone courtyard walls on the 4 corners (wide road openings on N, S, E, W)
  const cornerArcs = [
    { start: 0.26, len: 1.05 },
    { start: 1.83, len: 1.05 },
    { start: 3.4, len: 1.05 },
    { start: 4.97, len: 1.05 },
  ];
  for (const arc of cornerArcs) {
    const wallPts = 4;
    for (let i = 0; i < wallPts; i++) {
      const a = arc.start + (i / (wallPts - 1)) * arc.len;
      const wx = Math.cos(a) * 19.2;
      const wz = Math.sin(a) * 19.2;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.32, 0.68), stoneWallMat);
      seg.position.set(wx, localGroundY(wx, wz) + 0.24, wz);
      seg.rotation.y = -a + Math.PI / 2;
      seg.castShadow = true;
      seg.receiveShadow = true;
      root.add(seg);
      addCollider(wx, wz, 1.3);
    }
  }

  // 2. Building A: Two-Story Normandy Stone Café / Corner House (NW corner)
  const cafeGroundY = minCornerGroundY(-16.5, -16.5, 5.4, 5.0);
  const cafe = new THREE.Group();
  cafe.position.set(-16.5, cafeGroundY - 0.14, -16.5);
  cafe.rotation.y = 0.45;
  cafe.add(makeFoundationSkirt(10.6, 8.0, stoneWallMat));
  const cafeBody = new THREE.Mesh(new THREE.BoxGeometry(10.8, 6.8, 8.2), stoneMat);
  cafeBody.position.y = 3.4;
  cafeBody.castShadow = true;
  cafeBody.receiveShadow = true;
  cafe.add(cafeBody);

  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.34, 5.4), slateRoofMat);
    slab.position.set(0, 8.15, side * 2.15);
    slab.rotation.x = side * 0.62;
    slab.castShadow = true;
    slab.receiveShadow = true;
    cafe.add(slab);
  }
  const triA = new THREE.Shape();
  triA.moveTo(-4.1, 0);
  triA.lineTo(4.1, 0);
  triA.lineTo(0, 2.9);
  triA.closePath();
  const gableA = new THREE.Mesh(
    new THREE.ExtrudeGeometry(triA, { depth: 10.76, bevelEnabled: false }).rotateY(Math.PI / 2),
    stoneMat
  );
  gableA.position.set(-5.38, 6.75, 0);
  gableA.castShadow = true;
  cafe.add(gableA);

  for (const chx of [-3.6, 3.6]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 1.1), stoneMat);
    ch.position.set(chx, 9.1, -0.9);
    ch.castShadow = true;
    cafe.add(ch);
  }

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.24), plankMat);
  door.position.set(0, 1.28, 4.12);
  cafe.add(door);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 1.9), shutterBlueMat);
  awning.position.set(0, 3.05, 4.95);
  awning.rotation.x = 0.26;
  awning.castShadow = true;
  cafe.add(awning);

  // Widened, framed signboard so "CAFÉ DU CARREFOUR" fits cleanly with generous margins
  const cafeFrame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.18, 0.12), signFrameMat);
  cafeFrame.position.set(0, 3.74, 4.12);
  cafeFrame.castShadow = true;
  cafe.add(cafeFrame);
  const cafeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 1.04),
    new THREE.MeshStandardMaterial({
      map: makeStencilSign("CAFÉ DU CARREFOUR", "NORMANDY • 1944", "#d6c8a8", 896, 192),
      roughness: 0.84,
    })
  );
  cafeSign.position.set(0, 3.74, 4.19);
  cafe.add(cafeSign);

  for (const wx of [-3.2, 3.2]) {
    for (const wy of [2.05, 4.95]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.16), winMat);
      w.position.set(wx, wy, 4.12);
      cafe.add(w);
      for (const sx of [-0.78, 0.78]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.44, 0.18), shutterBlueMat);
        sh.position.set(wx + sx, wy, 4.15);
        cafe.add(sh);
      }
    }
  }
  const midWin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.16), winMat);
  midWin.position.set(0, 5.1, 4.12);
  cafe.add(midWin);
  root.add(cafe);
  addCollider(-16.5, -16.5, 6.2);

  // 3. Building B: Weathered Stone & Timber Barn (NE corner)
  const barnGroundY = minCornerGroundY(17.5, -14.5, 5.8, 6.2);
  const barn = new THREE.Group();
  barn.position.set(17.5, barnGroundY - 0.14, -14.5);
  barn.rotation.y = -0.35;
  barn.add(makeFoundationSkirt(13.0, 8.4, stoneWallMat));
  const barnBase = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.8, 8.6), stoneMat);
  barnBase.position.y = 1.4;
  barnBase.castShadow = true;
  barnBase.receiveShadow = true;
  barn.add(barnBase);
  const barnUpper = new THREE.Mesh(new THREE.BoxGeometry(13.0, 3.2, 8.4), plankMat);
  barnUpper.position.y = 4.35;
  barnUpper.castShadow = true;
  barnUpper.receiveShadow = true;
  barn.add(barnUpper);
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.34, 5.8), clayRoofMat);
    slab.position.set(0, 7.25, side * 2.25);
    slab.rotation.x = side * 0.58;
    slab.castShadow = true;
    slab.receiveShadow = true;
    barn.add(slab);
  }
  const barnTri = new THREE.Shape();
  barnTri.moveTo(-4.2, 0);
  barnTri.lineTo(4.2, 0);
  barnTri.lineTo(0, 2.75);
  barnTri.closePath();
  const barnGable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(barnTri, { depth: 12.96, bevelEnabled: false }).rotateY(Math.PI / 2),
    plankMat
  );
  barnGable.position.set(-6.48, 5.9, 0);
  barnGable.castShadow = true;
  barn.add(barnGable);

  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.8, 0.22), shutterGreenMat);
  doorL.position.set(-1.1, 1.9, 4.35);
  doorL.rotation.y = 0.25;
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.8, 0.22), shutterGreenMat);
  doorR.position.set(1.2, 1.9, 4.35);
  doorR.rotation.y = -0.35;
  const darkBay = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.7, 0.25), winMat);
  darkBay.position.set(0, 1.85, 4.22);
  barn.add(darkBay, doorL, doorR);

  for (const [hx, hy, hz, ry] of [
    [-7.6, 0.52, 2.1, 0.2],
    [-7.5, 0.52, 0.6, -0.1],
    [-7.55, 1.56, 1.35, 0.08],
    [7.4, 0.52, 2.8, 0.4],
  ] as Array<[number, number, number, number]>) {
    const bale = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.04, 1.85), hayMat);
    bale.position.set(hx, hy, hz);
    bale.rotation.y = ry;
    bale.castShadow = true;
    bale.receiveShadow = true;
    barn.add(bale);
  }
  root.add(barn);
  addCollider(17.5, -14.5, 6.8);

  const addBuildingGroundCollar = (lx: number, lz: number, rotY: number, halfW: number, halfD: number) => {
    const gy = localGroundY(lx, lz);
    const ao = makeContactShadow(halfW * 1.24, halfD * 1.24, 0.64, 0.056);
    ao.position.set(lx, gy + 0.054, lz);
    ao.rotation.y = rotY;
    root.add(ao);
    const dirt = makeGroundDecal(Math.max(halfW, halfD) * 1.22, "#4f4635", 0.52);
    dirt.position.set(lx, gy + 0.058, lz);
    root.add(dirt);
  };

  // Swap flat placeholder Café & Barn with real normalized Sketchfab Normandy `.glb` models + stone skirts & AO collars.
  // Sprint 13.2: Removed shredded photogrammetry ruins to keep the crossroads clean, intact, and fast.
  const gltfLoader = new GLTFLoader();
  gltfLoader
    .loadAsync("/assets/models/normandy_stone_house.glb")
    .then((gltf) => {
      const realCafe = gltf.scene;
      realCafe.name = "NormandyStoneHouse_Cafe";
      realCafe.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      realCafe.position.set(-16.5, cafeGroundY - 0.32, -16.5);
      realCafe.rotation.y = 0.45;
      realCafe.add(makeFoundationSkirt(9.4, 10.6, stoneWallMat, 2.0));
      root.add(realCafe);
      addBuildingGroundCollar(-16.5, -16.5, 0.45, 5.4, 6.0);
      cafe.visible = false;

      // Sprint 13: Two more intact Normandy stone houses framing the North & South street approaches
      const extraHouses: Array<[string, number, number, number]> = [
        ["NormandyStoneHouse_North", -16.2, -35.5, Math.PI / 2 - 0.12],
        ["NormandyStoneHouse_South", 16.5, 35.5, -Math.PI / 2 - 0.06],
      ];
      for (const [name, hx, hz, rotY] of extraHouses) {
        const house = gltf.scene.clone(true);
        house.name = name;
        const gy = minCornerGroundY(hx, hz, 5.2, 5.6);
        house.position.set(hx, gy - 0.32, hz);
        house.rotation.y = rotY;
        house.add(makeFoundationSkirt(9.4, 10.6, stoneWallMat, 2.4));
        root.add(house);
        addBuildingGroundCollar(hx, hz, rotY, 5.4, 6.0);
        addCollider(hx, hz, 5.8);
      }
    })
    .catch((err) => console.warn("Using procedural Café fallback:", err));

  gltfLoader
    .loadAsync("/assets/models/normandy_barn.glb")
    .then((gltf) => {
      const realBarn = gltf.scene;
      realBarn.name = "NormandyRuralBarn";

      // Procedural PBR weathered Normandy brick texture (zero stretching via box-projected UVs)
      const makeBrickTextures = () => {
        const c = document.createElement("canvas");
        c.width = 512;
        c.height = 512;
        const ctx = c.getContext("2d")!;
        const b = document.createElement("canvas");
        b.width = 512;
        b.height = 512;
        const bctx = b.getContext("2d")!;

        // Mortar bed
        ctx.fillStyle = "#8a8272";
        ctx.fillRect(0, 0, 512, 512);
        bctx.fillStyle = "#2d2d2d";
        bctx.fillRect(0, 0, 512, 512);

        const rows = 16;
        const cols = 6;
        const rowH = 512 / rows;
        const colW = 512 / cols;
        const palette = ["#8d553f", "#7e4c3a", "#995e45", "#764838", "#855240", "#6f4437"];
        let seed = 1944;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (colW * 0.5);
          for (let col = -1; col <= cols; col++) {
            const x = col * colW + offset + 3;
            const y = r * rowH + 3;
            const w = colW - 6;
            const h = rowH - 6;
            const base = palette[Math.floor(rand() * palette.length)];
            ctx.fillStyle = base;
            ctx.fillRect(x, y, w, h);

            // Subtle dampness / weathering mottling per brick
            const shade = rand();
            ctx.fillStyle = shade > 0.55 ? "rgba(38,30,24,0.18)" : "rgba(210,185,155,0.09)";
            ctx.fillRect(x, y, w, h);

            // Faint upper edge highlight
            ctx.fillStyle = "rgba(235,212,188,0.08)";
            ctx.fillRect(x, y, w, 3);

            // Bump height per brick
            const bv = 165 + Math.floor(rand() * 55);
            bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
            bctx.fillRect(x, y, w, h);
          }
        }

        // Subtle vertical rain-stain streaks
        for (let i = 0; i < 18; i++) {
          const sx = rand() * 512;
          const sw = 12 + rand() * 28;
          const grad = ctx.createLinearGradient(0, 0, 0, 512);
          grad.addColorStop(0, "rgba(32,28,24,0.16)");
          grad.addColorStop(0.5, "rgba(32,28,24,0.04)");
          grad.addColorStop(1, "rgba(32,28,24,0.22)");
          ctx.fillStyle = grad;
          ctx.fillRect(sx, 0, sw, 512);
        }

        const map = new THREE.CanvasTexture(c);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.colorSpace = THREE.SRGBColorSpace;
        const bumpMap = new THREE.CanvasTexture(b);
        bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
        return { map, bumpMap };
      };

      // Procedural weathered Normandy plaster texture (adjacent walls / trim)
      const makePlasterTexture = () => {
        const c = document.createElement("canvas");
        c.width = 512;
        c.height = 512;
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = "#8a7863";
        ctx.fillRect(0, 0, 512, 512);
        let seed = 4408;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        for (let i = 0; i < 240; i++) {
          const px = rand() * 512;
          const py = rand() * 512;
          const pr = 10 + rand() * 44;
          ctx.fillStyle =
            rand() > 0.45 ? "rgba(58,48,38,0.06)" : "rgba(215,200,176,0.06)";
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle ground-dampness band at bottom
        const damp = ctx.createLinearGradient(0, 320, 0, 512);
        damp.addColorStop(0, "rgba(32,28,22,0)");
        damp.addColorStop(1, "rgba(28,24,18,0.34)");
        ctx.fillStyle = damp;
        ctx.fillRect(0, 320, 512, 192);

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      };

      // World-scale box UV projection eliminates stretched bricks & pinched top frieze strips
      const applyBoxUv = (mesh: THREE.Mesh, metersPerTile: number) => {
        const geo = mesh.geometry;
        const pos = geo.getAttribute("position");
        if (!pos) return;
        let norm = geo.getAttribute("normal");
        if (!norm) {
          geo.computeVertexNormals();
          norm = geo.getAttribute("normal");
        }
        const uvArr = new Float32Array(pos.count * 2);
        const s = 1 / Math.max(0.25, metersPerTile);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          const ax = Math.abs(norm.getX(i));
          const ay = Math.abs(norm.getY(i));
          const az = Math.abs(norm.getZ(i));
          if (ax >= ay && ax >= az) {
            uvArr[i * 2] = z * s;
            uvArr[i * 2 + 1] = y * s;
          } else if (az >= ax && az >= ay) {
            uvArr[i * 2] = x * s;
            uvArr[i * 2 + 1] = y * s;
          } else {
            uvArr[i * 2] = x * s;
            uvArr[i * 2 + 1] = z * s;
          }
        }
        geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
      };

      const { map: brickMap, bumpMap: brickBump } = makeBrickTextures();
      const outpostBrickMat = new THREE.MeshStandardMaterial({
        map: brickMap,
        bumpMap: brickBump,
        bumpScale: 0.035,
        roughness: 0.88,
        metalness: 0.02,
      });
      const outpostPlasterMat = new THREE.MeshStandardMaterial({
        map: makePlasterTexture(),
        roughness: 0.9,
        metalness: 0.01,
      });
      const outpostSlateRoofMat = new THREE.MeshStandardMaterial({
        color: 0x3b3d3e,
        roughness: 0.86,
        metalness: 0.06,
      });
      const outpostSlabMat = new THREE.MeshStandardMaterial({
        color: 0x7a766c,
        roughness: 0.92,
        metalness: 0.02,
      });
      const outpostTimberMat = new THREE.MeshStandardMaterial({
        color: 0x4b3b2b,
        roughness: 0.86,
        metalness: 0.02,
      });
      const outpostShutterMat = new THREE.MeshStandardMaterial({
        color: 0x3d4638,
        roughness: 0.84,
        metalness: 0.04,
      });
      const outpostRecessMat = new THREE.MeshStandardMaterial({
        color: 0x1c1814,
        roughness: 0.96,
      });

      const hasParentNamed = (obj: THREE.Object3D, prefix: string): boolean => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (cur.name && cur.name.startsWith(prefix)) return true;
          cur = cur.parent;
        }
        return false;
      };

      realBarn.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;

          // Override stretched GLB wall/frieze/roof materials with calibrated PBR textures
          if (hasParentNamed(obj, "barn_76")) {
            applyBoxUv(obj, 1.55);
            obj.material = outpostBrickMat;
          } else if (hasParentNamed(obj, "Base_73")) {
            obj.material = outpostSlabMat;
          } else if (
            hasParentNamed(obj, "roof_74") ||
            hasParentNamed(obj, "roof 2_75") ||
            hasParentNamed(obj, "roof 3_77")
          ) {
            obj.material = outpostSlateRoofMat;
          } else if (hasParentNamed(obj, "Plane.")) {
            applyBoxUv(obj, 2.2);
            obj.material = outpostPlasterMat;
          } else if (obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material.roughness = Math.max(obj.material.roughness, 0.78);
          }
        }
      });

      realBarn.position.set(17.5, barnGroundY - 0.52, -14.5);
      realBarn.rotation.y = -0.35;
      realBarn.updateMatrixWorld(true);

      // Compute exact barn/slab footprint & terrain height at all corners so zero air gap shows underneath
      const barnBox = new THREE.Box3().setFromObject(realBarn);
      const bW = Math.max(9.6, barnBox.max.x - barnBox.min.x);
      const bD = Math.max(12.6, barnBox.max.z - barnBox.min.z);
      const bCX = (barnBox.min.x + barnBox.max.x) * 0.5;
      const bCZ = (barnBox.min.z + barnBox.max.z) * 0.5;
      const samplePts: Array<[number, number]> = [
        [bCX, bCZ],
        [bCX - bW * 0.48, bCZ - bD * 0.48],
        [bCX + bW * 0.48, bCZ - bD * 0.48],
        [bCX - bW * 0.48, bCZ + bD * 0.48],
        [bCX + bW * 0.48, bCZ + bD * 0.48],
        [bCX, bCZ - bD * 0.48],
        [bCX, bCZ + bD * 0.48],
        [bCX - bW * 0.48, bCZ],
        [bCX + bW * 0.48, bCZ],
      ];
      let minCornerY = Infinity;
      for (const [sx, sz] of samplePts) {
        const ty = getTerrainHeight(cx + sx, cz + sz) - cy;
        if (ty < minCornerY) minCornerY = ty;
      }

      // Solid concrete foundation skirt extending cleanly from the slab bottom deep below the lowest slope corner
      const baseNode = realBarn.getObjectByName("Base_73");
      const baseBox = baseNode ? new THREE.Box3().setFromObject(baseNode) : barnBox;
      const slabTopY = baseNode ? baseBox.max.y : barnBox.min.y + 0.55;
      const skirtW = baseNode ? Math.max(8.8, baseBox.max.x - baseBox.min.x + 0.25) : bW * 0.94;
      const skirtD = baseNode ? Math.max(11.4, baseBox.max.z - baseBox.min.z + 0.25) : bD * 0.94;
      const skirtCX = baseNode ? (baseBox.min.x + baseBox.max.x) * 0.5 : bCX;
      const skirtCZ = baseNode ? (baseBox.min.z + baseBox.max.z) * 0.5 : bCZ;
      const skirtBottomY = minCornerY - 1.6;
      const skirtTopY = baseNode ? baseBox.min.y + 0.22 : barnBox.min.y + 0.28;
      const skirtH = Math.max(2.6, skirtTopY - skirtBottomY);
      const foundationSkirt = new THREE.Mesh(
        new THREE.BoxGeometry(skirtW, skirtH, skirtD),
        outpostSlabMat
      );
      foundationSkirt.position.set(skirtCX, skirtBottomY + skirtH * 0.5, skirtCZ);
      foundationSkirt.rotation.y = -0.35;
      foundationSkirt.castShadow = true;
      foundationSkirt.receiveShadow = true;
      root.add(foundationSkirt);

      // Subtle ground-level AO dampness collar where the wall meets the Base_73 concrete slab
      const aoCollar = new THREE.Mesh(
        new THREE.BoxGeometry(skirtW * 0.96, 0.36, skirtD * 0.96),
        new THREE.MeshBasicMaterial({
          color: 0x181511,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      );
      aoCollar.position.set(skirtCX, slabTopY + 0.14, skirtCZ);
      aoCollar.rotation.y = -0.35;
      root.add(aoCollar);

      // Clean recessed timber doorway & shuttered upper loft window trim on the main barn wall
      const barnShellNode = realBarn.getObjectByName("barn_76");
      if (barnShellNode) {
        const localBox = new THREE.Box3().setFromObject(barnShellNode);
        const sSize = localBox.getSize(new THREE.Vector3());
        const sCenter = localBox.getCenter(new THREE.Vector3());
        const trimGroup = new THREE.Group();
        trimGroup.name = "OutpostArchitecturalTrim";
        trimGroup.position.set(sCenter.x, localBox.min.y, localBox.max.z + 0.04);
        trimGroup.rotation.y = -0.35;

        // Recessed doorway frame + timber lintel
        const doorW = Math.min(1.45, sSize.x * 0.2);
        const doorH = Math.min(2.28, sSize.y * 0.42);
        const doorRecess = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, doorH, 0.12),
          outpostRecessMat
        );
        doorRecess.position.set(0, doorH * 0.5 + 0.04, -0.02);
        trimGroup.add(doorRecess);

        const doorPanel = new THREE.Mesh(
          new THREE.BoxGeometry(doorW - 0.16, doorH - 0.12, 0.06),
          outpostTimberMat
        );
        doorPanel.position.set(0, doorH * 0.5 + 0.04, 0.02);
        doorPanel.castShadow = true;
        trimGroup.add(doorPanel);

        // Side jambs + top lintel
        for (const sx of [-doorW * 0.5, doorW * 0.5]) {
          const jamb = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, doorH + 0.14, 0.18),
            outpostTimberMat
          );
          jamb.position.set(sx, doorH * 0.5 + 0.07, 0.05);
          jamb.castShadow = true;
          trimGroup.add(jamb);
        }
        const lintel = new THREE.Mesh(
          new THREE.BoxGeometry(doorW + 0.36, 0.18, 0.22),
          outpostTimberMat
        );
        lintel.position.set(0, doorH + 0.16, 0.06);
        lintel.castShadow = true;
        trimGroup.add(lintel);

        // Inset upper loft window + weathered dark-olive shutters
        const winY = doorH + Math.min(1.65, sSize.y * 0.3);
        const winW = 1.05;
        const winH = 1.1;
        const winBack = new THREE.Mesh(
          new THREE.BoxGeometry(winW, winH, 0.1),
          outpostRecessMat
        );
        winBack.position.set(0, winY, 0.0);
        trimGroup.add(winBack);
        const winSill = new THREE.Mesh(
          new THREE.BoxGeometry(winW + 0.24, 0.12, 0.22),
          outpostSlabMat
        );
        winSill.position.set(0, winY - winH * 0.5 - 0.04, 0.06);
        trimGroup.add(winSill);
        for (const side of [-1, 1]) {
          const shutter = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, winH, 0.06),
            outpostShutterMat
          );
          shutter.position.set(side * (winW * 0.5 + 0.24), winY, 0.08);
          shutter.castShadow = true;
          trimGroup.add(shutter);
        }

        root.add(trimGroup);
      }

      // Seat any wooden lookout ladder nodes flush onto the concrete porch/slab surface (slabTopY)
      const porchY = Math.max(minCornerY, baseNode ? baseBox.min.y + 0.08 : slabTopY);
      for (const ladderName of ["ladder_49", "ladder2_56", "ladder3_57", "ladder4_58"]) {
        const lad = realBarn.getObjectByName(ladderName);
        if (!lad) continue;
        lad.updateMatrixWorld(true);
        const lBox = new THREE.Box3().setFromObject(lad);
        const gap = lBox.min.y - porchY;
        if (gap > 0.02) {
          // Extend vertically slightly from the top anchor so bottom rails touch the slab cleanly without detaching above
          const lH = Math.max(0.2, lBox.max.y - lBox.min.y);
          const stretchY = Math.min(1.45, (lH + gap) / lH);
          lad.scale.y *= stretchY;
          lad.updateMatrixWorld(true);
          const stretchedBox = new THREE.Box3().setFromObject(lad);
          const shiftWorldY = lBox.max.y - stretchedBox.max.y;
          const worldScaleY = realBarn.scale.y || 1;
          lad.position.y += shiftWorldY / worldScaleY;
        }
      }

      root.add(realBarn);
      addBuildingGroundCollar(17.5, -14.5, -0.35, skirtW * 0.62, skirtD * 0.62);
      barn.visible = false;
    })
    .catch((err) => console.warn("Using procedural Barn fallback:", err));

  // 4. Building C: Field Motor Pool / Repair Garage (SE corner)
  const garageGroundY = minCornerGroundY(16.8, 17.5, 5.8, 5.2);
  const garage = new THREE.Group();
  garage.position.set(16.8, garageGroundY - 0.28, 17.5);
  garage.rotation.y = Math.PI - 0.35;
  garage.add(makeFoundationSkirt(11.6, 11.4, concreteMat, 1.8));
  addBuildingGroundCollar(16.8, 17.5, Math.PI - 0.35, 6.3, 6.2);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(11.4, 4.1, 0.65), concreteMat);
  rearWall.position.set(0, 2.05, -3.9);
  rearWall.castShadow = true;
  rearWall.receiveShadow = true;
  garage.add(rearWall);
  for (const sx of [-5.4, 5.4]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.1, 8.2), concreteMat);
    sideW.position.set(sx, 2.05, 0);
    sideW.castShadow = true;
    sideW.receiveShadow = true;
    garage.add(sideW);
  }
  const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.1, 0.32), steelMat);
  midPost.position.set(0, 2.05, 3.8);
  midPost.castShadow = true;
  garage.add(midPost);
  const gRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.28, 9.2), metalRoofMat);
  gRoof.position.set(0, 4.35, 0.15);
  gRoof.rotation.x = 0.08;
  gRoof.castShadow = true;
  gRoof.receiveShadow = true;
  garage.add(gRoof);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.12, 11.4), concreteMat);
  pad.position.set(0, 0.08, 1.4);
  pad.receiveShadow = true;
  garage.add(pad);

  // Widened, framed Motor Pool sign so "MOTOR POOL NO. 2" has clean breathing room
  const mpFrame = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.24, 0.14), signFrameMat);
  mpFrame.position.set(0, 4.12, 4.78);
  mpFrame.castShadow = true;
  garage.add(mpFrame);
  const mpSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 1.08),
    new THREE.MeshStandardMaterial({
      map: makeStencilSign("MOTOR POOL NO. 2", "REPAIR & FUEL DEPOT", "#c4b699", 896, 192),
      roughness: 0.85,
    })
  );
  mpSign.position.set(0, 4.12, 4.86);
  garage.add(mpSign);

  root.add(garage);
  addCollider(18.6, 19.6, 5.4);

  // 5. Upgraded Wooden Supply Crates & Weathered Fuel Drums
  const crateSpecs: Array<[number, number, number, number, number, number, boolean]> = [
    [-9.8, 0.55, 11.4, 1.7, 1.1, 1.2, true],
    [-8.1, 0.45, 12.1, 1.3, 0.9, 1.0, false],
    [-9.3, 1.5, 11.5, 1.1, 0.8, 0.9, false],
    [11.2, 0.55, -8.2, 1.6, 1.1, 1.1, true],
    [-11.8, 0.48, -9.2, 1.4, 0.95, 1.0, false],
  ];
  for (const [bx, by, bz, w, h, d, isOrd] of crateSpecs) {
    const gy = localGroundY(bx, bz);
    const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), isOrd ? crateMatA : crateMatB);
    c.position.set(bx, gy + by - 0.04, bz);
    c.rotation.y = bx * 0.18;
    c.castShadow = true;
    c.receiveShadow = true;
    root.add(c);
    if (by < 0.7) {
      const sh = makeContactShadow(w * 0.78, d * 0.78, 0.45, 0.052);
      sh.position.set(bx, gy + 0.042, bz);
      root.add(sh);
    }
  }
  addCollider(-9.2, 11.6, 1.7);

  // Weathered olive-drab & rusted steel fuel drums with rolling hoops, bung caps & contact shadows
  const barrelPositions: Array<[number, number, boolean]> = [
    [9.6, 12.4, true],
    [10.35, 12.1, false],
    [9.9, 13.15, true],
    [-10.8, 12.6, false],
    [-10.1, 13.2, true],
  ];
  for (const [bx, bz, isOlive] of barrelPositions) {
    const gy = localGroundY(bx, bz);
    root.add(makeWeatheredBarrel(bx, gy - 0.03, bz, isOlive ? barrelOliveMat : barrelRustMat, steelMat));
    const sh = makeContactShadow(0.48, 0.48, 0.48, 0.052);
    sh.position.set(bx, gy + 0.042, bz);
    root.add(sh);
  }

  // 6. Classic French Crossroads Directional Signpost on SW grass corner
  const signGroup = new THREE.Group();
  signGroup.position.set(-12.5, localGroundY(-12.5, 12.5) - 0.06, 12.5);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), postMat);
  pole.position.y = 1.8;
  pole.castShadow = true;
  signGroup.add(pole);

  const arrowLabels = [
    { text: "FARMHOUSE HQ  →", rot: 0.45, y: 3.15 },
    { text: "OP-4 BUNKER   →", rot: 0.85, y: 2.75 },
    { text: "SUPPLY DEPOT  →", rot: -0.22, y: 2.35 },
    { text: "←  COAST ROAD", rot: Math.PI + 0.25, y: 1.95 },
  ];
  for (const al of arrowLabels) {
    const tex = makeStencilSign(al.text, "", "#e0d3b3", 640, 128);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.4, 0.08),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })
    );
    board.position.set(0.95 * Math.cos(al.rot), al.y, -0.95 * Math.sin(al.rot));
    board.rotation.y = al.rot;
    board.castShadow = true;
    signGroup.add(board);
  }
  root.add(signGroup);
  addCollider(-12.5, 12.5, 0.45);

  return root;
}
