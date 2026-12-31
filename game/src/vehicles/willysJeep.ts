import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Drop a real Sketchfab Willys MB .glb at this path to auto-upgrade the placeholder Jeep. */
export const WILLYS_JEEP_GLB_URL = "/assets/vehicles/willys_jeep.glb";

/**
 * Auto-upgrade hook for `assets/vehicles/willys_jeep.glb`.
 * Keeps the temporary procedural placeholder Jeep intact unless a real binary `.glb`
 * is present (ignoring Vite SPA HTML 404 fallbacks) and finishes loading cleanly.
 */
export async function tryUpgradeWillysJeep(
  holder: THREE.Group,
  loader = new GLTFLoader()
): Promise<boolean> {
  try {
    const head = await fetch(WILLYS_JEEP_GLB_URL, { method: "HEAD" });
    const contentType = (head.headers.get("content-type") ?? "").toLowerCase();
    if (!head.ok || contentType.includes("text/html")) {
      return false;
    }

    const gltf = await loader.loadAsync(WILLYS_JEEP_GLB_URL);
    const raw = gltf.scene;
    let meshCount = 0;
    raw.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshCount++;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    if (meshCount === 0) return false;

    // Remove temporary placeholder box Jeep only once the real .glb is loaded
    holder.clear();
    holder.add(raw);
    return true;
  } catch {
    return false;
  }
}

/**
 * Procedural WWII Willys MB 1/4-ton Jeep (scaled to ~3.36m long x 1.58m wide).
 * Forward direction is +Z to match the game's vehicle heading convention.
 * Bottom of tires sit cleanly at y = 0.
 */
export function buildWillysJeep(): THREE.Group {
  const jeep = new THREE.Group();
  jeep.name = "WillysMBJeep";

  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x555c3c,
    roughness: 0.78,
    metalness: 0.16,
  });
  const oliveDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3b412a,
    roughness: 0.82,
    metalness: 0.22,
  });
  const canvasMat = new THREE.MeshStandardMaterial({
    color: 0x70684f,
    roughness: 0.94,
    metalness: 0.02,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1d1d1b,
    roughness: 0.92,
    metalness: 0.04,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x2e312b,
    roughness: 0.55,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xaec3cf,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.48,
  });
  const lightLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: 0x6b582e,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.1,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x992620,
    emissive: 0x420e0b,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });

  // White Allied hood star canvas texture
  const starCanvas = document.createElement("canvas");
  starCanvas.width = 128;
  starCanvas.height = 128;
  const sctx = starCanvas.getContext("2d")!;
  sctx.clearRect(0, 0, 128, 128);
  sctx.fillStyle = "rgba(240, 236, 224, 0.9)";
  sctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 44 : 18;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = 64 + Math.cos(a) * r;
    const py = 64 + Math.sin(a) * r;
    if (i === 0) sctx.moveTo(px, py);
    else sctx.lineTo(px, py);
  }
  sctx.closePath();
  sctx.fill();
  const starTex = new THREE.CanvasTexture(starCanvas);
  starTex.colorSpace = THREE.SRGBColorSpace;
  const starMat = new THREE.MeshBasicMaterial({ map: starTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    jeep.add(m);
    return m;
  };

  // Chassis frame & floor tub
  addBox(1.36, 0.16, 3.05, 0, 0.44, 0, oliveDarkMat);
  // Lower body side sills (left & right)
  addBox(0.14, 0.42, 1.56, 0.65, 0.72, -0.45, oliveMat);
  addBox(0.14, 0.42, 1.56, -0.65, 0.72, -0.45, oliveMat);
  // Rear tailgate panel
  addBox(1.44, 0.5, 0.12, 0, 0.76, -1.46, oliveMat);
  // Rear wheel arches / fenders
  addBox(0.28, 0.28, 0.88, 0.64, 0.78, -0.84, oliveMat);
  addBox(0.28, 0.28, 0.88, -0.64, 0.78, -0.84, oliveMat);

  // Hood & engine bay (+Z front)
  addBox(0.96, 0.48, 1.24, 0, 0.82, 0.86, oliveMat);
  // Slightly rounded top hood plate
  addBox(0.98, 0.08, 1.2, 0, 1.07, 0.84, oliveMat);
  // White Allied star on hood
  const star = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), starMat);
  star.rotation.x = -Math.PI / 2;
  star.position.set(0, 1.116, 0.88);
  jeep.add(star);

  // Signature 9-slot vertical Willys grille
  addBox(0.94, 0.44, 0.08, 0, 0.82, 1.5, oliveDarkMat);
  for (let i = -3; i <= 3; i++) {
    addBox(0.055, 0.34, 0.09, i * 0.1, 0.81, 1.515, steelMat, false);
  }
  // Recessed round headlights
  for (const sx of [-0.31, 0.31]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), steelMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, 0.86, 1.5);
    jeep.add(rim);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 16), lightLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx, 0.86, 1.51);
    jeep.add(lens);
  }

  // Front flat fenders
  for (const sx of [-0.62, 0.62]) {
    addBox(0.32, 0.09, 0.86, sx, 0.86, 0.98, oliveMat);
    const lip = addBox(0.32, 0.18, 0.08, sx, 0.77, 1.38, oliveMat);
    lip.rotation.x = 0.28;
  }

  // Front & rear steel bumpers
  addBox(1.52, 0.12, 0.14, 0, 0.5, 1.62, oliveDarkMat);
  addBox(1.48, 0.11, 0.1, 0, 0.5, -1.55, oliveDarkMat);
  // Small red taillights
  addBox(0.11, 0.07, 0.04, 0.52, 0.74, -1.53, tailLightMat, false);
  addBox(0.11, 0.07, 0.04, -0.52, 0.74, -1.53, tailLightMat, false);

  // Dashboard cowling
  addBox(1.36, 0.34, 0.24, 0, 0.92, 0.22, oliveMat);

  // Windshield frame + split panes (slightly raked backward)
  const wsGroup = new THREE.Group();
  wsGroup.position.set(0, 1.08, 0.22);
  wsGroup.rotation.x = -0.22;
  const frameMat = oliveDarkMat;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.07), frameMat);
  topBar.position.set(0, 0.56, 0);
  topBar.castShadow = true;
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.07), frameMat);
  botBar.position.set(0, 0.04, 0);
  const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.07), frameMat);
  leftP.position.set(-0.68, 0.3, 0);
  const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.07), frameMat);
  rightP.position.set(0.68, 0.3, 0);
  const midP = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.06), frameMat);
  midP.position.set(0, 0.3, 0);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.46), glassMat);
  pane.position.set(0, 0.3, 0);
  pane.material = glassMat.clone();
  (pane.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  wsGroup.add(topBar, botBar, leftP, rightP, midP, pane);
  jeep.add(wsGroup);

  // Canvas seats (2 front buckets + 1 rear bench)
  for (const sx of [-0.34, 0.34]) {
    addBox(0.46, 0.12, 0.46, sx, 0.65, -0.18, canvasMat);
    const back = addBox(0.46, 0.48, 0.1, sx, 0.9, -0.39, canvasMat);
    back.rotation.x = -0.12;
  }
  addBox(1.06, 0.12, 0.44, 0, 0.68, -0.96, canvasMat);
  addBox(1.06, 0.42, 0.1, 0, 0.9, -1.16, canvasMat);

  // Steering column & wheel (driver sits left side = +X in +Z forward frame)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8), steelMat);
  col.position.set(0.34, 0.96, 0.04);
  col.rotation.x = 0.72;
  jeep.add(col);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 20), steelMat);
  wheel.position.set(0.34, 1.15, -0.14);
  wheel.rotation.x = 0.72;
  jeep.add(wheel);

  // Rear mounted spare tire & jerry can
  const buildWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.2, 22), rubberMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    tire.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.215, 16), oliveDarkMat);
    rim.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 12), steelMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(tire, rim, hub);
    return wg;
  };

  // 4 grounded road wheels (front 2 have steering pivots; all 4 spin around local X)
  const wheelCoords: Array<[number, number, boolean]> = [
    [0.72, 1.04, true],
    [-0.72, 1.04, true],
    [0.72, -1.04, false],
    [-0.72, -1.04, false],
  ];
  for (const [wx, wz, isFront] of wheelCoords) {
    const w = buildWheel();
    w.userData.wheelSpin = true;
    w.userData.wheelRadius = 0.37;
    if (isFront) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, 0.37, wz);
      steerPivot.userData.wheelSteer = true;
      steerPivot.add(w);
      jeep.add(steerPivot);
    } else {
      w.position.set(wx, 0.37, wz);
      jeep.add(w);
    }
  }

  // Rear spare wheel
  const spare = buildWheel();
  spare.rotation.y = Math.PI / 2;
  spare.scale.setScalar(0.92);
  spare.position.set(-0.22, 0.88, -1.61);
  jeep.add(spare);

  // Rear jerry can
  addBox(0.32, 0.42, 0.16, 0.36, 0.86, -1.58, oliveDarkMat);

  // Exhaust muffler tube & radio whip antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 1.7, 6), steelMat);
  antenna.position.set(-0.66, 1.65, -1.4);
  antenna.rotation.x = -0.14;
  jeep.add(antenna);

  // Subtle folded canvas top bows behind rear seat
  const bowL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), steelMat);
  bowL.position.set(0.65, 1.24, -1.16);
  bowL.rotation.x = -0.35;
  const bowR = bowL.clone();
  bowR.position.x = -0.65;
  const bowTop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.32, 6), steelMat);
  bowTop.rotation.z = Math.PI / 2;
  bowTop.position.set(0, 1.56, -1.28);
  jeep.add(bowL, bowR, bowTop);

  // Subtle side axe/shovel mounting bar (iconic Willys detail)
  addBox(0.06, 0.06, 0.88, -0.74, 0.88, -0.12, oliveDarkMat, false);

  return jeep;
}
