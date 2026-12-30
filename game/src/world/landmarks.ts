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
