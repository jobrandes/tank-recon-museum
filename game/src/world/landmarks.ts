import * as THREE from "three";
import type { CircleCollider } from "./openWorld";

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

function makeStencilSign(top: string, bottom: string, bg = "#b8aa8d"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = "#2b2923";
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = "#1d1b16";
  ctx.font = "bold 54px monospace";
  ctx.textAlign = "center";
  ctx.fillText(top, 256, 86);
  ctx.font = "bold 28px sans-serif";
  ctx.fillStyle = "#3a3529";
  ctx.fillText(bottom, 256, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

  // Lower poured concrete foundation & thick walls
  const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 6.4), concreteMat);
  base.position.y = 1.1;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Dark horizontal armored observation slit facing south toward road
  const slit = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 0.35), darkInteriorMat);
  slit.position.set(0, 1.95, 3.12);
  g.add(slit);

  // Heavy overhanging concrete blast roof slab
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.85, 7.2), concreteMat);
  roof.position.y = 2.65;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Sloped earth-berm cap on top edge for realism
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.45, 5.6), concreteMat);
  topCap.position.y = 3.25;
  topCap.castShadow = true;
  g.add(topCap);

  // Side recessed entry steel door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.15), steelMat);
  door.position.set(4.78, 1.0, 0.3);
  g.add(door);

  // Painted bunker stencil sign "OP-4"
  const signTex = makeStencilSign("OP-4", "OBSERVATION BUNKER", "#b6b1a5");
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.95),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85 })
  );
  sign.position.set(0, 2.68, 3.62);
  g.add(sign);

  // Vertical field radio antenna mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 6.5, 8), steelMat);
  mast.position.set(-3.2, 6.4, -1.6);
  mast.castShadow = true;
  g.add(mast);

  // Sandbag parapet arc in front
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

  // Main thick stone farmhouse body
  const body = new THREE.Mesh(new THREE.BoxGeometry(12.4, 5.6, 8.2), stoneMat);
  body.position.y = 2.8;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Pitched slate/timber gable roof (two angled slabs + gable triangle fills)
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.36, 5.6), roofMat);
    slab.position.set(0, 7.1, side * 2.15);
    slab.rotation.x = side * 0.62;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
  }

  // Stone gable triangles on ends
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

  // Tall stone chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.8, 1.2), stoneMat);
  chimney.position.set(-4.1, 7.6, -1.2);
  chimney.castShadow = true;
  g.add(chimney);

  // Double timber barn doors on front face
  const doors = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 0.24), plankMat);
  doors.position.set(2.4, 1.7, 4.14);
  doors.castShadow = true;
  g.add(doors);

  // Farmhouse windows with painted green shutters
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

  // Stacked hay bales beside the barn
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

  colliders.push({ x, z, radius: 7.4, kind: "prop" });
  return g;
}

function makeCobbleTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#5f584c";
  ctx.fillRect(0, 0, 512, 512);

  let s = 4412;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const rows = 14;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 === 0 ? 0 : -18;
    while (x < 520) {
      const w = 30 + Math.floor(rng() * 18);
      const h = rowH - 4;
      const shade = 112 + Math.floor(rng() * 34);
      const warm = Math.floor(rng() * 14);
      ctx.fillStyle = `rgb(${shade + warm},${shade + 4},${shade - 10})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, r * rowH + 2, w - 4, h, 5);
      ctx.fill();
      ctx.strokeStyle = "rgba(42,38,30,0.55)";
      ctx.lineWidth = 2;
      ctx.stroke();
      x += w;
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeWoodBarrel(x: number, y: number, z: number, mat: THREE.Material, bandMat: THREE.Material): THREE.Group {
  const b = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 12), mat);
  drum.position.y = 0.44;
  drum.castShadow = true;
  drum.receiveShadow = true;
  b.add(drum);
  for (const by of [0.22, 0.66]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.05, 12), bandMat);
    band.position.y = by;
    b.add(band);
  }
  b.position.set(x, y, z);
  return b;
}

/**
 * Sprint 6: Normandy "Village Crossroads" landmark zone.
 * Clusters 3 weathered buildings (Stone Corner House, Timber/Stone Barn, Field Motor Pool)
 * around a cobblestone crossroads apron with supply crates, barrels, courtyard walls & signpost.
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
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x7c6242, roughness: 0.88 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xbfa15c, roughness: 0.96 });
  const barrelOliveMat = new THREE.MeshStandardMaterial({ color: 0x465138, roughness: 0.56, metalness: 0.35 });
  const barrelRustMat = new THREE.MeshStandardMaterial({ color: 0x6c4636, roughness: 0.72, metalness: 0.28 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2f312c, roughness: 0.55, metalness: 0.65 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4b37, roughness: 0.92 });

  const root = new THREE.Group();
  root.name = "VillageCrossroads";
  root.position.set(cx, cy, cz);

  // Helper to register collider in world coordinates
  const addCollider = (lx: number, lz: number, radius: number) => {
    colliders.push({ x: cx + lx, z: cz + lz, radius, kind: "prop" });
  };

  // 1. Cobblestone Crossroads Plaza Apron (sits flush above leveled ground)
  const plazaGeo = new THREE.CircleGeometry(19.5, 40);
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: makeCobbleTexture(),
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.045;
  plaza.receiveShadow = true;
  root.add(plaza);

  // Slight stone curb border on the 4 corners (wide road openings on N, S, E, W)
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
      const seg = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.92, 0.68), stoneWallMat);
      seg.position.set(wx, 0.42, wz);
      seg.rotation.y = -a + Math.PI / 2;
      seg.castShadow = true;
      seg.receiveShadow = true;
      root.add(seg);
      addCollider(wx, wz, 1.3);
    }
  }

  // 2. Building A: Two-Story Normandy Stone Café / Corner House (NW corner)
  const cafe = new THREE.Group();
  cafe.position.set(-16.5, -0.2, -16.5);
  cafe.rotation.y = 0.45;
  const cafeBody = new THREE.Mesh(new THREE.BoxGeometry(10.8, 6.8, 8.2), stoneMat);
  cafeBody.position.y = 3.4;
  cafeBody.castShadow = true;
  cafeBody.receiveShadow = true;
  cafe.add(cafeBody);

  // Pitched slate roof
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

  // Twin stone chimneys
  for (const chx of [-3.6, 3.6]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 1.1), stoneMat);
    ch.position.set(chx, 9.1, -0.9);
    ch.castShadow = true;
    cafe.add(ch);
  }

  // Front doorway & awning + stencil sign facing crossroads
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.24), plankMat);
  door.position.set(0, 1.28, 4.12);
  cafe.add(door);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 1.9), shutterBlueMat);
  awning.position.set(0, 3.05, 4.95);
  awning.rotation.x = 0.26;
  awning.castShadow = true;
  cafe.add(awning);
  const cafeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.05),
    new THREE.MeshStandardMaterial({
      map: makeStencilSign("CAFÉ DU CARREFOUR", "NORMANDY • 1944", "#d6c8a8"),
      roughness: 0.85,
    })
  );
  cafeSign.position.set(0, 3.72, 4.14);
  cafe.add(cafeSign);

  // Windows with blue shutters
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
  const barn = new THREE.Group();
  barn.position.set(17.5, -0.2, -14.5);
  barn.rotation.y = -0.35;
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

  // Double barn doors facing plaza
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.8, 0.22), shutterGreenMat);
  doorL.position.set(-1.1, 1.9, 4.35);
  doorL.rotation.y = 0.25;
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.8, 0.22), shutterGreenMat);
  doorR.position.set(1.2, 1.9, 4.35);
  doorR.rotation.y = -0.35;
  const darkBay = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.7, 0.25), winMat);
  darkBay.position.set(0, 1.85, 4.22);
  barn.add(darkBay, doorL, doorR);

  // Hay bales stacked outside barn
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

  // 4. Building C: Field Motor Pool / Repair Garage (SE corner)
  const garage = new THREE.Group();
  garage.position.set(16.8, -0.2, 17.5);
  garage.rotation.y = Math.PI - 0.35;

  // Rear & side concrete/stone walls (open vehicle bay front)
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
  // Support posts framing the open service bay
  const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.1, 0.32), steelMat);
  midPost.position.set(0, 2.05, 3.8);
  midPost.castShadow = true;
  garage.add(midPost);
  // Slanted corrugated metal/timber roof
  const gRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.28, 9.2), metalRoofMat);
  gRoof.position.set(0, 4.35, 0.15);
  gRoof.rotation.x = 0.08;
  gRoof.castShadow = true;
  gRoof.receiveShadow = true;
  garage.add(gRoof);
  // Concrete service pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.12, 11.4), concreteMat);
  pad.position.set(0, 0.08, 1.4);
  pad.receiveShadow = true;
  garage.add(pad);
  // Sign above open bay
  const mpSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.05),
    new THREE.MeshStandardMaterial({
      map: makeStencilSign("MOTOR POOL NO. 2", "REPAIR & FUEL DEPOT", "#b8aa8d"),
      roughness: 0.85,
    })
  );
  mpSign.position.set(0, 4.1, 4.82);
  garage.add(mpSign);

  root.add(garage);
  // Register collider on rear/side mass so player can still pull near the apron
  addCollider(18.6, 19.6, 5.4);

  // 5. Parked Supply Crates, Fuel Barrels & Sandbags tucked around the apron perimeter
  const crateSpecs: Array<[number, number, number, number, number, number]> = [
    [-9.8, 0.55, 11.4, 1.7, 1.1, 1.2],
    [-8.1, 0.45, 12.1, 1.3, 0.9, 1.0],
    [-9.3, 1.5, 11.5, 1.1, 0.8, 0.9],
    [11.2, 0.55, -8.2, 1.6, 1.1, 1.1],
    [-11.8, 0.48, -9.2, 1.4, 0.95, 1.0],
  ];
  for (const [bx, by, bz, w, h, d] of crateSpecs) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
    c.position.set(bx, by, bz);
    c.rotation.y = bx * 0.18;
    c.castShadow = true;
    c.receiveShadow = true;
    root.add(c);
  }
  addCollider(-9.2, 11.6, 1.7);

  // Steel fuel barrels near Motor Pool & Cafe
  root.add(makeWoodBarrel(9.6, 0, 12.4, barrelOliveMat, steelMat));
  root.add(makeWoodBarrel(10.35, 0, 12.1, barrelRustMat, steelMat));
  root.add(makeWoodBarrel(9.9, 0, 13.15, barrelOliveMat, steelMat));
  root.add(makeWoodBarrel(-10.8, 0, 12.6, barrelRustMat, steelMat));
  root.add(makeWoodBarrel(-10.1, 0, 13.2, barrelOliveMat, steelMat));

  // 6. Classic French Crossroads Directional Signpost on SW grass corner
  const signGroup = new THREE.Group();
  signGroup.position.set(-12.5, 0, 12.5);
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
    const tex = makeStencilSign(al.text, "", "#e0d3b3");
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.36, 0.08),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })
    );
    board.position.set(0.75 * Math.cos(al.rot), al.y, -0.75 * Math.sin(al.rot));
    board.rotation.y = al.rot;
    board.castShadow = true;
    signGroup.add(board);
  }
  root.add(signGroup);
  addCollider(-12.5, 12.5, 0.45);

  return root;
}
