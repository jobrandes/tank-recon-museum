import * as THREE from "three";

/**
 * Builds grounded, historically inspired non-violent proving-ground props
 * positioned safely outside the tank's 360° turntable footprint (r >= 5.2 m).
 */
export function buildProvingGroundProps(scene: THREE.Scene): THREE.Group {
  const props = new THREE.Group();
  props.name = "ProvingGroundProps";

  // Helper: crisp wood stencil canvas texture
  const makeCrateTexture = (label: string): THREE.CanvasTexture => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;

    ctx.fillStyle = "#7a6144";
    ctx.fillRect(0, 0, 256, 256);

    // Wood plank lines & grain
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.04)";
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = "rgba(35,24,14,0.45)";
      ctx.fillRect(0, y + 30, 256, 2);
    }

    // Outer frame trim
    ctx.strokeStyle = "#5c4730";
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);

    // Stenciled label
    ctx.fillStyle = "rgba(28, 26, 20, 0.72)";
    ctx.font = "bold 24px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 128, 120);
    ctx.font = "bold 15px monospace";
    ctx.fillText("ORDNANCE SUPPLY • USA", 128, 152);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 1. Wooden Supply Crates (stacked neatly near front-right rim)
  const addCrate = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    label: string
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      map: makeCrateTexture(label),
      roughness: 0.88,
      metalness: 0.04,
    });
    const crate = new THREE.Mesh(geo, mat);
    crate.position.set(x, y + h * 0.5, z);
    crate.rotation.y = rotY;
    crate.castShadow = true;
    crate.receiveShadow = true;
    props.add(crate);

    // Simple dark steel corner straps
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x2c2e2c, roughness: 0.55, metalness: 0.65 });
    for (const sx of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, h + 0.015, d + 0.015), strapMat);
      strap.position.x = sx * (w * 0.36);
      crate.add(strap);
    }
  };

  addCrate(1.15, 0.62, 0.78, 5.45, 0.0, 2.35, 0.42, "SPARE PARTS");
  addCrate(0.95, 0.52, 0.68, 5.9, 0.0, 1.48, -0.18, "FIELD TOOLS");
  addCrate(0.76, 0.44, 0.56, 5.52, 0.62, 2.26, 0.14, "MAP CASES");

  // 2. Olive-drab Jerry Cans (grouped near crates)
  const jerryMat = new THREE.MeshStandardMaterial({ color: 0x454f38, roughness: 0.52, metalness: 0.32 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x2a2c26, roughness: 0.45, metalness: 0.7 });
  const makeJerryCan = (x: number, z: number, rotY: number) => {
    const can = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.17), jerryMat);
    body.position.y = 0.23;
    body.castShadow = true;
    body.receiveShadow = true;
    can.add(body);

    // Handle bar
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.035), jerryMat);
    handle.position.set(0, 0.48, 0);
    handle.castShadow = true;
    can.add(handle);

    // Spout cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.055, 10), capMat);
    cap.position.set(0.09, 0.48, 0.0);
    can.add(cap);

    can.position.set(x, 0, z);
    can.rotation.y = rotY;
    props.add(can);
  };

  makeJerryCan(4.85, 1.65, 0.7);
  makeJerryCan(4.65, 1.98, 1.1);
  makeJerryCan(4.92, 1.32, -0.3);

  // 3. Weathered Proving Ground Distance Marker Post (left front edge)
  const postGroup = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x62503c, roughness: 0.92, metalness: 0.02 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 0.14), postMat);
  post.position.y = 0.775;
  post.castShadow = true;
  post.receiveShadow = true;
  postGroup.add(post);

  // Painted sign board
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 512;
  signCanvas.height = 192;
  const sctx = signCanvas.getContext("2d")!;
  sctx.fillStyle = "#d9c9a3";
  sctx.fillRect(0, 0, 512, 192);
  sctx.strokeStyle = "#3a3529";
  sctx.lineWidth = 14;
  sctx.strokeRect(7, 7, 498, 178);
  sctx.fillStyle = "#222019";
  sctx.font = "bold 40px sans-serif";
  sctx.textAlign = "center";
  sctx.fillText("SECTOR A • PAD 01", 256, 78);
  sctx.font = "bold 28px monospace";
  sctx.fillStyle = "#4d4534";
  sctx.fillText("M4A3(76)W  •  RANGE 00m", 256, 134);

  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.44, 0.06),
    [
      postMat,
      postMat,
      postMat,
      postMat,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.78 }),
      postMat,
    ]
  );
  signBoard.position.set(0, 1.24, 0.08);
  signBoard.castShadow = true;
  postGroup.add(signBoard);

  postGroup.position.set(-5.35, 0, 3.85);
  postGroup.rotation.y = 0.55;
  props.add(postGroup);

  // 4. Low weathered field rocks / stones around outer rim
  const rockGeo = new THREE.DodecahedronGeometry(0.28, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c584e, roughness: 0.92, metalness: 0.04 });
  const rockSpecs: Array<[number, number, number, number]> = [
    [-5.8, 0.08, 1.1, 1.1],
    [-6.3, 0.06, -1.6, 0.75],
    [-4.9, 0.09, -4.6, 1.3],
    [1.8, 0.07, -6.2, 0.95],
    [4.4, 0.08, -4.9, 1.25],
    [6.6, 0.06, -0.4, 0.85],
    [-1.4, 0.06, 6.4, 0.9],
    [3.1, 0.07, 5.7, 1.1],
    [-6.9, 0.1, 2.7, 1.4],
    [6.1, 0.09, 3.8, 0.95],
  ];
  for (const [rx, ry, rz, s] of rockSpecs) {
    const r = new THREE.Mesh(rockGeo, rockMat);
    r.position.set(rx, ry, rz);
    r.scale.set(s * 1.25, s * 0.62, s);
    r.rotation.set(rx * 0.4, rz * 0.7, 0.2);
    r.castShadow = true;
    r.receiveShadow = true;
    props.add(r);
  }

  // 5. Subtle Instanced Grass Tufts scattered naturally around perimeter & props
  const bladeGeo = new THREE.PlaneGeometry(0.16, 0.42, 1, 2);
  // Taper top vertex slightly and shift bottom to Y = 0
  const posAttr = bladeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i) + 0.21;
    posAttr.setY(i, y);
    if (y > 0.35) {
      posAttr.setX(i, posAttr.getX(i) * 0.25 + 0.04);
    }
  }
  bladeGeo.computeVertexNormals();

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x5c6642,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const tuftCount = 190;
  const bladesPerTuft = 3;
  const inst = new THREE.InstancedMesh(bladeGeo, grassMat, tuftCount * bladesPerTuft);
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let idx = 0;
  // Deterministic pseudo-random generator so diorama looks consistent on every load
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < tuftCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 5.4 + rand() * 5.8;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const baseScale = 0.65 + rand() * 0.85;

    for (let b = 0; b < bladesPerTuft; b++) {
      dummy.position.set(tx + (rand() - 0.5) * 0.18, 0, tz + (rand() - 0.5) * 0.18);
      dummy.rotation.set((rand() - 0.5) * 0.28, (b / bladesPerTuft) * Math.PI + rand() * 0.5, (rand() - 0.5) * 0.22);
      dummy.scale.set(baseScale, baseScale * (0.8 + rand() * 0.45), 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);

      // Natural dry meadow olive-green variation
      color.setHSL(0.21 + (rand() - 0.5) * 0.04, 0.22 + rand() * 0.1, 0.27 + rand() * 0.1);
      inst.setColorAt(idx, color);
      idx++;
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  props.add(inst);

  scene.add(props);
  return props;
}
