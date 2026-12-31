import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { makeContactShadow } from "./contactShadow";

export interface InteriorInteractable {
  id: string;
  promptLabel: string;
  tag: string;
  title: string;
  summary: string;
  funFact: string;
  unlockManualId?: string;
  localPos: THREE.Vector3;
  radius: number;
  discovered: boolean;
  isExit?: boolean;
}

/**
 * Authentic August 1944 Normandy Farmhouse Field HQ Interior built in an isolated room space
 * (centered at world Y = -45) so outdoor grass/trees never clip through the floor.
 * Features hand-crafted oak/olive-drab field command table, folding radio bench with vintage
 * transceiver & EE-8 field phone, aged parchment HQ Operations Board, warm tungsten lantern
 * lighting, timber rafters, oak floorboards, jerry cans, bedroll, and stacked supply crates.
 */
export class FieldHqInterior {
  readonly group = new THREE.Group();
  readonly origin = new THREE.Vector3(0, -45, 0);
  readonly roomHalfW = 4.6;
  readonly roomHalfD = 3.8;
  readonly interactables: InteriorInteractable[] = [];
  private lanternLight: THREE.PointLight;
  private markerRings: THREE.Mesh[] = [];
  private exitDoorLeftHinge = new THREE.Group();
  private exitDoorRightHinge = new THREE.Group();
  private exitDoorOpen = false;
  private exitDoorBlend = 0;
  readonly exitDoorLocalPos: THREE.Vector3;

  constructor() {
    this.group.name = "FarmhouseFieldHQInterior";
    this.group.position.copy(this.origin);
    this.group.visible = false;

    const texLoader = new THREE.TextureLoader();
    const makePBR = (folder: string, rx: number, ry: number, rough = 0.9, tint = 0xffffff) => {
      const load = (f: string, col: boolean) => {
        const t = texLoader.load(`/assets/textures/${folder}/${f}`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        if (col) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
      return new THREE.MeshStandardMaterial({
        color: tint,
        map: load("diff.jpg", true),
        roughnessMap: load("rough.jpg", false),
        normalMap: load("nor_gl.jpg", false),
        roughness: rough,
      });
    };

    // Darker worn oak floorboards & aged fieldstone walls for authentic 1944 atmosphere
    const plankMat = makePBR("planks", 4.5, 4.5, 0.84, 0x806a54);
    const ceilingMat = makePBR("planks", 4, 4, 0.92, 0x614f3d);
    const stoneMat = makePBR("stone", 4, 2, 0.93, 0x9c9588);
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x35271a, roughness: 0.92 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x453423, roughness: 0.88 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x222320, metalness: 0.72, roughness: 0.55 });

    const W = this.roomHalfW * 2 + 0.6;
    const D = this.roomHalfD * 2 + 0.6;
    const H = 3.55;

    // Floor & ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), plankMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H;
    this.group.add(ceiling);

    // Timber ceiling rafters + wall knee braces
    for (let z = -3.0; z <= 3.0; z += 1.5) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, 0.26), beamMat);
      beam.position.set(0, H - 0.12, z);
      beam.castShadow = true;
      this.group.add(beam);

      for (const sx of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.16), beamMat);
        brace.position.set(sx * (W * 0.5 - 0.28), H - 0.42, z);
        brace.rotation.z = sx * Math.PI * 0.26;
        this.group.add(brace);
      }
    }

    // 4 Stone masonry walls + timber baseboards
    const makeWall = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stoneMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      this.group.add(m);

      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.08), trimMat);
      base.position.set(x, 0.07, z);
      base.rotation.y = ry;
      this.group.add(base);
    };
    makeWall(W, H, 0, H * 0.5, -D * 0.5, 0); // North wall
    makeWall(W, H, 0, H * 0.5, D * 0.5, Math.PI); // South exit wall
    makeWall(D, H, -W * 0.5, H * 0.5, 0, Math.PI / 2); // West wall
    makeWall(D, H, W * 0.5, H * 0.5, 0, -Math.PI / 2); // East wall

    // Framed hinged double oak exit door on South wall (z = +D*0.5 - 0.06) with iron strap hinges
    const doorZ = D * 0.5 - 0.06;
    this.exitDoorLocalPos = new THREE.Vector3(0, 0, doorZ);

    // Subtle overcast daylight backing behind the double doors (visible as doors swing open!)
    const daylightBacking = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 2.28),
      new THREE.MeshBasicMaterial({ color: 0x8ea2b2, side: THREE.DoubleSide })
    );
    daylightBacking.position.set(0, 1.14, doorZ + 0.03);
    this.group.add(daylightBacking);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b3623, roughness: 0.85 });
    const seamMat = new THREE.MeshStandardMaterial({ color: 0x261a10, roughness: 0.95 });

    // Left leaf hinge pivoted at outer edge x = -0.74 (local +X points toward center seam)
    this.exitDoorLeftHinge.position.set(-0.74, 0, doorZ);
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.73, 2.28, 0.09), leafMat);
    leftLeaf.position.set(0.365, 1.14, 0);
    leftLeaf.castShadow = true;
    this.exitDoorLeftHinge.add(leftLeaf);
    for (const px of [0.24, 0.48]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 2.24, 0.102), seamMat);
      seam.position.set(px, 1.14, 0);
      this.exitDoorLeftHinge.add(seam);
    }
    for (const hy of [0.55, 1.72]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.028), ironMat);
      strap.position.set(0.22, hy, -0.052);
      this.exitDoorLeftHinge.add(strap);
    }
    const leftHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.055), ironMat);
    leftHandle.position.set(0.62, 1.06, -0.062);
    this.exitDoorLeftHinge.add(leftHandle);
    this.group.add(this.exitDoorLeftHinge);

    // Right leaf hinge pivoted at outer edge x = +0.74 (local -X points toward center seam)
    this.exitDoorRightHinge.position.set(0.74, 0, doorZ);
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.73, 2.28, 0.09), leafMat);
    rightLeaf.position.set(-0.365, 1.14, 0);
    rightLeaf.castShadow = true;
    this.exitDoorRightHinge.add(rightLeaf);
    for (const px of [-0.24, -0.48]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 2.24, 0.102), seamMat);
      seam.position.set(px, 1.14, 0);
      this.exitDoorRightHinge.add(seam);
    }
    for (const hy of [0.55, 1.72]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.028), ironMat);
      strap.position.set(-0.22, hy, -0.052);
      this.exitDoorRightHinge.add(strap);
    }
    const rightHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.055), ironMat);
    rightHandle.position.set(-0.62, 1.06, -0.062);
    this.exitDoorRightHinge.add(rightHandle);
    this.group.add(this.exitDoorRightHinge);

    for (const sx of [-0.79, 0.79]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.42, 0.18), trimMat);
      jamb.position.set(sx, 1.21, doorZ);
      this.group.add(jamb);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.20, 0.22), trimMat);
    lintel.position.set(0, 2.38, doorZ);
    this.group.add(lintel);

    // Subtle shuttered window frame on West wall letting in cool August overcast daylight bounce
    const winGroup = new THREE.Group();
    winGroup.position.set(-W * 0.5 + 0.06, 1.88, 0.65);
    winGroup.rotation.y = Math.PI / 2;
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.28),
      new THREE.MeshBasicMaterial({ color: 0x7e94a8 })
    );
    winGroup.add(glass);
    for (const [bx, by, bw, bh] of [
      [-0.60, 0, 0.10, 1.44],
      [0.60, 0, 0.10, 1.44],
      [0, 0.67, 1.32, 0.10],
      [0, -0.67, 1.32, 0.10],
      [0, 0, 0.05, 1.28],
      [0, 0.08, 1.15, 0.05],
    ] as Array<[number, number, number, number]>) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.08), trimMat);
      bar.position.set(bx, by, 0.03);
      winGroup.add(bar);
    }
    this.group.add(winGroup);

    // Hanging overhead tungsten bulb fixture above the command table
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 6), ironMat);
    cord.position.set(0, H - 0.52, -0.3);
    this.group.add(cord);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.14, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x2c342b, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide })
    );
    shade.position.set(0, H - 1.02, -0.3);
    this.group.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe4b0 })
    );
    bulb.position.set(0, H - 1.10, -0.3);
    this.group.add(bulb);

    // Warm indoor lantern/tungsten lighting + soft cool overcast bounce from West window
    this.lanternLight = new THREE.PointLight(0xffc97d, 15.5, 15.5, 1.35);
    this.lanternLight.position.set(0.05, 2.28, -0.3);
    this.lanternLight.castShadow = true;
    this.group.add(this.lanternLight);

    const fill = new THREE.PointLight(0xa4bed6, 4.2, 13, 1.25);
    fill.position.set(-3.4, 2.1, 0.7);
    this.group.add(fill);

    const ambient = new THREE.AmbientLight(0xffdfb0, 0.42);
    this.group.add(ambient);

    this.buildFurnitureAndProps(D);
    this.buildReconMapAndCorkboard(D);
    this.loadScannedProps();
    this.registerInteractables(D);
  }

  /** Builds a clean planked timber field table with apron rails, tapered legs & stretcher (no bare boxes!). */
  private makeFieldTable(
    width: number,
    height: number,
    depth: number,
    topColor: number,
    frameColor: number,
    withCornerPlates = false
  ): THREE.Group {
    const g = new THREE.Group();
    const topMat = new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.80 });
    const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.86 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0x9c8248, metalness: 0.65, roughness: 0.42 });

    const topThick = 0.055;
    const top = new THREE.Mesh(new THREE.BoxGeometry(width, topThick, depth), topMat);
    top.position.y = height - topThick * 0.5;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    // Subtle tabletop plank seam lines
    for (let i = -1; i <= 1; i++) {
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.02, 0.008, 0.012),
        new THREE.MeshStandardMaterial({ color: 0x2f2317, roughness: 0.95 })
      );
      seam.position.set(0, height - 0.002, i * (depth * 0.24));
      g.add(seam);
    }

    // Apron rails
    const apronH = 0.11;
    const apronY = height - topThick - apronH * 0.5;
    const insetX = width * 0.5 - 0.11;
    const insetZ = depth * 0.5 - 0.11;
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.20, apronH, 0.04), frameMat);
      rail.position.set(0, apronY, sz * insetZ);
      rail.castShadow = true;
      g.add(rail);
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, apronH, depth - 0.20), frameMat);
      rail.position.set(sx * insetX, apronY, 0);
      rail.castShadow = true;
      g.add(rail);
    }

    // 4 square timber legs
    const legH = height - topThick;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.075, legH, 0.075), frameMat);
        leg.position.set(sx * insetX, legH * 0.5, sz * insetZ);
        leg.castShadow = true;
        leg.receiveShadow = true;
        g.add(leg);

        if (withCornerPlates) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), brassMat);
          cap.position.set(sx * (width * 0.5 - 0.045), height - topThick * 0.5, sz * (depth * 0.5 - 0.045));
          g.add(cap);
        }
      }
    }

    // Lower cross stretcher for structural realism
    const stretchLong = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 0.045, 0.055), frameMat);
    stretchLong.position.set(0, 0.22, 0);
    stretchLong.castShadow = true;
    g.add(stretchLong);
    for (const sx of [-1, 1]) {
      const stretchSide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, depth - 0.22), frameMat);
      stretchSide.position.set(sx * insetX, 0.22, 0);
      stretchSide.castShadow = true;
      g.add(stretchSide);
    }

    return g;
  }

  private buildFurnitureAndProps(roomD: number): void {
    // 1. Central 1944 olive-drab & dark oak Field Command Table (top exactly at y = 0.78, zero clipping rod!)
    const commandTable = this.makeFieldTable(2.16, 0.78, 1.32, 0x5c4732, 0x414838, true);
    commandTable.position.set(0, 0, -0.3);
    commandTable.add(makeContactShadow(1.32, 0.90, 0.52, 0.015));
    this.group.add(commandTable);

    // 2. Folding wooden radio table along East wall (replaces bare brown box!)
    const radioTable = this.makeFieldTable(1.48, 0.78, 0.76, 0x624c35, 0x463626, false);
    radioTable.position.set(3.38, 0, -1.25);
    radioTable.rotation.y = -Math.PI / 2;
    radioTable.add(makeContactShadow(0.95, 0.58, 0.48, 0.015));
    this.group.add(radioTable);

    // 3. Compact EE-8 field telephone box next to the transceiver on the radio table
    const phoneGroup = new THREE.Group();
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1d, roughness: 0.78 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x262825, metalness: 0.65, roughness: 0.5 });
    const phoneCase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.14), leatherMat);
    phoneCase.position.y = 0.11;
    phoneCase.castShadow = true;
    phoneGroup.add(phoneCase);
    const handset = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), metalMat);
    handset.rotation.z = Math.PI / 2;
    handset.position.set(0, 0.235, 0.02);
    phoneGroup.add(handset);
    phoneGroup.position.set(3.36, 0.78, -0.76);
    phoneGroup.rotation.y = -1.25;
    this.group.add(phoneGroup);

    // 4. Pair of grounded WWII olive-drab jerry cans near SE corner
    const makeJerryCan = (x: number, z: number, ry: number, color: number) => {
      const jc = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.35 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.17), mat);
      body.position.y = 0.22;
      body.castShadow = true;
      body.receiveShadow = true;
      jc.add(body);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), mat);
      handle.position.set(-0.04, 0.46, 0);
      jc.add(handle);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.08, 8), mat);
      spout.position.set(0.10, 0.46, 0);
      spout.rotation.z = -0.35;
      jc.add(spout);
      jc.position.set(x, 0, z);
      jc.rotation.y = ry;
      jc.add(makeContactShadow(0.24, 0.16, 0.45, 0.014));
      return jc;
    };
    this.group.add(makeJerryCan(3.65, 2.55, 0.42, 0x424a38));
    this.group.add(makeJerryCan(3.98, 2.22, -0.25, 0x4b4739));

    // 5. Detailed rolled canvas field bedroll with woven texture, folded spiral ends & leather buckle straps in SW corner
    const bedroll = this.makeCanvasBedroll();
    bedroll.position.set(-3.55, 0, 2.55);
    bedroll.rotation.y = 0.35;
    bedroll.add(makeContactShadow(0.54, 0.28, 0.48, 0.014));
    this.group.add(bedroll);

    // 6. Stenciled olive-drab & steel-bound footlocker / ammo crate beneath the HQ Operations Board
    const footlocker = this.makeStenciledFootlocker();
    footlocker.position.set(-1.4, 0, -roomD * 0.5 + 0.42);
    footlocker.rotation.y = 0.04;
    footlocker.add(makeContactShadow(0.62, 0.36, 0.54, 0.014));
    this.group.add(footlocker);
  }

  /** Builds a textured canvas field bedroll with subtle wrinkles, spiral folded ends & leather buckle straps. */
  private makeCanvasBedroll(): THREE.Group {
    const g = new THREE.Group();
    const w = 512;
    const h = 256;
    const col = document.createElement("canvas");
    col.width = w;
    col.height = h;
    const ctx = col.getContext("2d")!;

    const rgh = document.createElement("canvas");
    rgh.width = w;
    rgh.height = h;
    const rctx = rgh.getContext("2d")!;

    // Base weathered olive-khaki canvas
    ctx.fillStyle = "#6c6449";
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "rgb(232,232,232)";
    rctx.fillRect(0, 0, w, h);

    // Fine woven duck-canvas crosshatch grain
    for (let x = 0; x < w; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? "rgba(38,32,22,0.10)" : "rgba(182,168,128,0.08)";
      ctx.fillRect(x, 0, 2, h);
    }
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? "rgba(38,32,22,0.08)" : "rgba(170,156,118,0.06)";
      ctx.fillRect(0, y, w, 2);
    }

    // Soft longitudinal fold/wrinkle creases
    for (const fy of [38, 92, 134, 186, 224]) {
      const grad = ctx.createLinearGradient(0, fy - 12, 0, fy + 12);
      grad.addColorStop(0, "rgba(32,26,18,0)");
      grad.addColorStop(0.45, "rgba(28,23,16,0.28)");
      grad.addColorStop(0.75, "rgba(176,162,126,0.14)");
      grad.addColorStop(1, "rgba(32,26,18,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, fy - 12, w, 24);

      const rg = rctx.createLinearGradient(0, fy - 10, 0, fy + 10);
      rg.addColorStop(0, "rgba(230,230,230,0)");
      rg.addColorStop(0.5, "rgba(255,255,255,0.45)");
      rg.addColorStop(1, "rgba(230,230,230,0)");
      rctx.fillStyle = rg;
      rctx.fillRect(0, fy - 10, w, 20);
    }

    // Subtle strap indentation shadows & faint stencil mark
    for (const sx of [w * 0.22, w * 0.78]) {
      const sg = ctx.createLinearGradient(sx - 20, 0, sx + 20, 0);
      sg.addColorStop(0, "rgba(24,20,14,0)");
      sg.addColorStop(0.5, "rgba(20,16,10,0.40)");
      sg.addColorStop(1, "rgba(24,20,14,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 20, 0, 40, h);
    }
    ctx.fillStyle = "rgba(30,26,18,0.45)";
    ctx.font = "bold 20px monospace";
    ctx.textAlign = "center";
    ctx.fillText("U.S. • M1936", w * 0.5, h * 0.54);

    // Rolled spiral end-cap texture
    const ec = document.createElement("canvas");
    ec.width = 256;
    ec.height = 256;
    const ectx = ec.getContext("2d")!;
    ectx.fillStyle = "#5c543d";
    ectx.fillRect(0, 0, 256, 256);
    // Inner blanket wool & outer canvas spiral layers
    ectx.strokeStyle = "#3f3728";
    ectx.lineWidth = 6;
    ectx.beginPath();
    for (let a = 0; a < Math.PI * 10; a += 0.14) {
      const r = 8 + a * 3.55;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      if (a === 0) ectx.moveTo(px, py);
      else ectx.lineTo(px, py);
    }
    ectx.stroke();
    ectx.strokeStyle = "#7e7657";
    ectx.lineWidth = 3;
    ectx.beginPath();
    for (let a = 0.2; a < Math.PI * 9.5; a += 0.14) {
      const r = 10 + a * 3.5;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      if (a === 0.2) ectx.moveTo(px, py);
      else ectx.lineTo(px, py);
    }
    ectx.stroke();

    const canvasTex = new THREE.CanvasTexture(col);
    canvasTex.colorSpace = THREE.SRGBColorSpace;
    const canvasRgh = new THREE.CanvasTexture(rgh);
    const endTex = new THREE.CanvasTexture(ec);
    endTex.colorSpace = THREE.SRGBColorSpace;

    const sideMat = new THREE.MeshStandardMaterial({
      map: canvasTex,
      roughnessMap: canvasRgh,
      bumpMap: canvasRgh,
      bumpScale: 0.015,
      roughness: 0.96,
    });
    const endMat = new THREE.MeshStandardMaterial({
      map: endTex,
      bumpMap: endTex,
      bumpScale: 0.02,
      roughness: 0.97,
    });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x3b2717, roughness: 0.78 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb0924e, metalness: 0.78, roughness: 0.36 });

    // Subtle organic pinched waist where the two leather straps cinch the canvas roll
    const rollGeo = new THREE.CylinderGeometry(0.162, 0.162, 0.84, 20, 12);
    const pos = rollGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const pinchA = Math.exp(-Math.pow((vy + 0.23) / 0.065, 2));
      const pinchB = Math.exp(-Math.pow((vy - 0.23) / 0.065, 2));
      const wrinkle = 1 + 0.028 * Math.sin(Math.atan2(vz, vx) * 5 + vy * 14);
      const scaleR = (1 - 0.085 * (pinchA + pinchB)) * wrinkle;
      pos.setX(i, vx * scaleR);
      pos.setZ(i, vz * scaleR * 0.92); // Slightly flattened bottom settle
    }
    rollGeo.computeVertexNormals();

    const roll = new THREE.Mesh(rollGeo, [sideMat, endMat, endMat]);
    roll.rotation.z = Math.PI / 2;
    roll.position.y = 0.148;
    roll.castShadow = true;
    roll.receiveShadow = true;
    g.add(roll);

    // Two dark leather cinch straps with brass buckles
    for (const sx of [-0.23, 0.23]) {
      const strapGeo = new THREE.CylinderGeometry(0.156, 0.156, 0.042, 20);
      strapGeo.scale(1, 1, 0.92);
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.rotation.z = Math.PI / 2;
      strap.position.set(sx, 0.148, 0);
      strap.castShadow = true;
      g.add(strap);

      // Brass buckle frame + prong on front-upper face
      const buckleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.054, 0.022), brassMat);
      buckleFrame.position.set(sx, 0.235, 0.128);
      buckleFrame.rotation.x = -0.62;
      g.add(buckleFrame);

      const buckleInner = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.026), strapMat);
      buckleInner.position.set(sx, 0.235, 0.128);
      buckleInner.rotation.x = -0.62;
      g.add(buckleInner);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.09, 0.012), strapMat);
      tail.position.set(sx, 0.195, 0.152);
      tail.rotation.x = -0.25;
      g.add(tail);
    }

    return g;
  }

  /** Builds a weathered olive-drab & steel-bound WWII HQ footlocker / ammo crate with stenciled lettering. */
  private makeStenciledFootlocker(): THREE.Group {
    const g = new THREE.Group();
    const w = 512;
    const h = 256;
    const col = document.createElement("canvas");
    col.width = w;
    col.height = h;
    const ctx = col.getContext("2d")!;

    const rgh = document.createElement("canvas");
    rgh.width = w;
    rgh.height = h;
    const rctx = rgh.getContext("2d")!;

    // Olive-drab painted plywood/timber base with subtle plank seams
    ctx.fillStyle = "#464b36";
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "rgb(208,208,208)";
    rctx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? "rgba(255,248,225,0.04)" : "rgba(18,16,10,0.07)";
      ctx.fillRect(0, y, w, 64);
      ctx.fillStyle = "rgba(22,20,14,0.45)";
      ctx.fillRect(0, y, w, 3);
    }

    // Fine wood grain & chipped edge wear
    for (let i = 0; i < 180; i++) {
      const px = (i * 89) % w;
      const py = (i * 47) % h;
      ctx.fillStyle = i % 3 === 0 ? "rgba(128,118,92,0.12)" : "rgba(28,24,18,0.12)";
      ctx.fillRect(px, py, 16 + (i % 24), 2);
    }

    // Darker border frame around panel
    ctx.strokeStyle = "#2d3023";
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);

    // Cream stenciled US Army HQ marking
    ctx.fillStyle = "rgba(224,212,172,0.82)";
    ctx.font = "bold 36px monospace";
    ctx.textAlign = "center";
    ctx.fillText("U.S. HQ  •  AUG 1944", w * 0.5, h * 0.44);
    ctx.font = "bold 20px monospace";
    ctx.fillStyle = "rgba(218,206,166,0.68)";
    ctx.fillText("FIELD RECORDS / ORD.", w * 0.5, h * 0.68);

    // Dust & scuff along lower rim
    const dust = ctx.createLinearGradient(0, h * 0.72, 0, h);
    dust.addColorStop(0, "rgba(60,50,36,0)");
    dust.addColorStop(1, "rgba(42,36,26,0.45)");
    ctx.fillStyle = dust;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    const map = new THREE.CanvasTexture(col);
    map.colorSpace = THREE.SRGBColorSpace;
    const roughnessMap = new THREE.CanvasTexture(rgh);

    const bodyMat = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      bumpMap: roughnessMap,
      bumpScale: 0.014,
      roughness: 0.86,
    });
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0x4b513b,
      roughness: 0.84,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x222420,
      metalness: 0.76,
      roughness: 0.46,
    });

    const W = 0.94;
    const H = 0.36;
    const D = 0.48;
    const box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), bodyMat);
    box.position.y = H * 0.5;
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);

    // Slightly overhanging hinged lid
    const lid = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, 0.068, D + 0.03), lidMat);
    lid.position.y = H + 0.034;
    lid.castShadow = true;
    lid.receiveShadow = true;
    g.add(lid);

    // Dark iron corner brackets (4 vertical edges)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.055, H + 0.075, 0.055), ironMat);
        corner.position.set(sx * (W * 0.5 - 0.012), (H + 0.065) * 0.5, sz * (D * 0.5 - 0.012));
        g.add(corner);
      }
      // Side steel carrying handles
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.16), ironMat);
      handle.position.set(sx * (W * 0.5 + 0.025), H * 0.62, 0);
      g.add(handle);
    }

    // Two front draw-latches + central padlock hasp
    for (const lx of [-0.28, 0.28]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.025), ironMat);
      latch.position.set(lx, H + 0.012, D * 0.5 + 0.018);
      g.add(latch);
    }
    const hasp = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.03), ironMat);
    hasp.position.set(0, H + 0.01, D * 0.5 + 0.02);
    g.add(hasp);

    return g;
  }

  private buildReconMapAndCorkboard(roomD: number): void {
    // 1. Aged 1944 Normandy Topographic Contour Map spread flat atop the command table (y = 0.786)
    const mc = document.createElement("canvas");
    mc.width = 512;
    mc.height = 384;
    const ctx = mc.getContext("2d")!;
    ctx.fillStyle = "#d9c9a6";
    ctx.fillRect(0, 0, 512, 384);

    // Subtle paper creases & wear
    ctx.strokeStyle = "rgba(85,68,46,0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(256, 0); ctx.lineTo(256, 384); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 192); ctx.lineTo(512, 192); ctx.stroke();

    // Grid lines
    ctx.strokeStyle = "rgba(65,56,42,0.28)";
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 384); ctx.stroke();
    }
    for (let y = 0; y < 384; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }

    // Contour rings
    ctx.strokeStyle = "rgba(110,82,50,0.5)";
    ctx.lineWidth = 1.5;
    for (const r of [28, 52, 78, 104]) {
      ctx.beginPath(); ctx.ellipse(135, 122, r * 1.2, r * 0.82, 0.3, 0, Math.PI * 2); ctx.stroke();
    }

    // Stream + bridge + road loop matching Normandy sector
    ctx.strokeStyle = "#48707c";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(392, 0);
    ctx.bezierCurveTo(366, 120, 414, 240, 382, 384);
    ctx.stroke();

    ctx.strokeStyle = "#7d5d3a";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(256, 196, 142, 116, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Tactical survey pins
    const pins: Array<[number, number, string]> = [
      [232, 92, "HQ"],
      [295, 56, "OP-4"],
      [392, 210, "BRIDGE 40T"],
      [130, 122, "VILLAGE"],
    ];
    ctx.font = "bold 13px monospace";
    for (const [px, py, lbl] of pins) {
      ctx.fillStyle = "#943225";
      ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#221c14";
      ctx.fillText(lbl, px + 9, py + 4);
    }

    ctx.strokeStyle = "#332a1d";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 364);
    ctx.fillStyle = "#231d15";
    ctx.font = "bold 16px monospace";
    ctx.fillText("NORMANDY • AUG 1944 • 1:25,000", 24, 355);

    const mapTex = new THREE.CanvasTexture(mc);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    const mapSheet = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.04),
      new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.82 })
    );
    mapSheet.rotation.x = -Math.PI / 2;
    mapSheet.position.set(-0.08, 0.786, -0.3);
    this.group.add(mapSheet);

    // Brass map weights pinning the 4 corners
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xa6894a, metalness: 0.72, roughness: 0.38 });
    for (const [mx, mz] of [
      [-0.76, -0.76],
      [0.60, -0.76],
      [-0.76, 0.16],
      [0.60, 0.16],
    ] as Array<[number, number]>) {
      const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.025, 10), brassMat);
      weight.position.set(mx, 0.798, mz);
      this.group.add(weight);
    }

    // 2. Aged 1944 HQ Operations & Field Orders Corkboard on North stone wall
    const cc = document.createElement("canvas");
    cc.width = 512;
    cc.height = 320;
    const cctx = cc.getContext("2d")!;
    cctx.fillStyle = "#6b4f32";
    cctx.fillRect(0, 0, 512, 320);
    // Subtle cork grain speckles
    for (let i = 0; i < 420; i++) {
      cctx.fillStyle = i % 2 === 0 ? "rgba(40,26,14,0.22)" : "rgba(155,120,76,0.14)";
      cctx.fillRect((i * 73) % 512, (i * 41) % 320, 3, 2);
    }
    cctx.strokeStyle = "#342416";
    cctx.lineWidth = 20;
    cctx.strokeRect(10, 10, 492, 300);

    const drawAgedOrder = (
      x: number,
      y: number,
      w: number,
      h: number,
      angle: number,
      header: string,
      lines: string[],
      stamp?: string
    ) => {
      cctx.save();
      cctx.translate(x + w * 0.5, y + h * 0.5);
      cctx.rotate(angle);
      cctx.fillStyle = "rgba(18,12,6,0.28)";
      cctx.fillRect(-w * 0.5 + 4, -h * 0.5 + 4, w, h);
      cctx.fillStyle = "#d9cba8";
      cctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      cctx.strokeStyle = "#8a7856";
      cctx.lineWidth = 1.5;
      cctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      // Rusted pushpin
      cctx.fillStyle = "#8d2f22";
      cctx.beginPath(); cctx.arc(0, -h * 0.5 + 10, 5, 0, Math.PI * 2); cctx.fill();
      // Typewritten text
      cctx.fillStyle = "#241e16";
      cctx.font = "bold 13px monospace";
      cctx.fillText(header, -w * 0.5 + 10, -h * 0.5 + 30);
      cctx.strokeStyle = "rgba(36,30,22,0.45)";
      cctx.beginPath(); cctx.moveTo(-w * 0.5 + 10, -h * 0.5 + 36); cctx.lineTo(w * 0.5 - 10, -h * 0.5 + 36); cctx.stroke();
      cctx.font = "11.5px monospace";
      lines.forEach((ln, idx) => cctx.fillText(ln, -w * 0.5 + 10, -h * 0.5 + 54 + idx * 19));
      if (stamp) {
        cctx.strokeStyle = "rgba(148, 42, 32, 0.72)";
        cctx.fillStyle = "rgba(148, 42, 32, 0.72)";
        cctx.lineWidth = 2;
        cctx.rotate(-0.14);
        cctx.strokeRect(w * 0.5 - 118, h * 0.5 - 32, 108, 22);
        cctx.font = "bold 10px monospace";
        cctx.fillText(stamp, w * 0.5 - 112, h * 0.5 - 17);
      }
      cctx.restore();
    };

    drawAgedOrder(28, 30, 214, 126, -0.025, "WEATHER & TERRAIN", [
      "AUG 1944 — NORMANDY",
      "Sky: Overcast 2,400 ft",
      "Hedgerow lanes: Damp",
      "Visibility: Good",
    ]);
    drawAgedOrder(266, 32, 218, 126, 0.022, "ARMOR & BRIDGE CLASS", [
      "East Stream Span: 40T",
      "M4A3(76)W Weight: 32.3T",
      "Convoy: HOLD FOR INTEL",
    ], "CLEARED 40T");
    drawAgedOrder(48, 174, 416, 114, -0.008, "HQ FIELD ORDERS — OP CROSSROADS", [
      "• Tag 3 opposing recon posts w/ 6x30 binoculars",
      "• Avoid village-edge patrols (Alpha / Bravo)",
      "• Debrief Lt. Arthur Miller for convoy clearance",
    ], "AUG 1944 HQ");

    const corkTex = new THREE.CanvasTexture(cc);
    corkTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 1.34, 0.08),
      new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    board.position.set(-1.4, 1.92, -roomD * 0.5 + 0.16);
    this.group.add(board);
  }

  private async loadScannedProps(): Promise<void> {
    const loader = new GLTFLoader();
    const spawn = async (url: string, x: number, y: number, z: number, ry = 0, scale = 1) => {
      try {
        const gltf = await loader.loadAsync(url);
        const m = gltf.scene;
        m.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.scale.setScalar(scale);
        this.group.add(m);
      } catch (err) {
        console.warn("HQ prop fallback:", url, err);
      }
    };

    await Promise.all([
      // Properly scaled hurricane oil lamp (0.8m native -> 0.54 = ~43cm realistic tabletop lantern)
      spawn("/assets/interior/oil_lamp.glb", 0.78, 0.78, -0.58, 0.4, 0.54),
      // Vintage field radio seated squarely atop the folding wooden radio table
      spawn("/assets/interior/field_radio.glb", 3.36, 0.78, -1.35, -Math.PI / 2, 1.0),
      // Wooden camp stools flanking the command table
      spawn("/assets/interior/camp_stool.glb", -0.82, 0, 0.56, 0.42, 1.0),
      spawn("/assets/interior/camp_stool.glb", 0.86, 0, 0.52, -0.35, 1.0),
      // Stacked supply crates in NW corner
      spawn("/assets/models/scanned_crate.glb", -3.65, 0, -2.75, 0.22, 0.96),
      spawn("/assets/models/scanned_crate.glb", -3.58, 0.54, -2.80, -0.18, 0.86),
    ]);
  }

  private registerInteractables(roomD: number): void {
    const items: Omit<InteriorInteractable, "discovered">[] = [
      {
        id: "hq-map",
        promptLabel: "Inspect 1944 Normandy Recon Map",
        tag: "FIELD HQ • CARTOGRAPHY",
        title: "August 1944 Normandy Contour Map",
        summary:
          "Spread across the olive-drab field table is a 1:25,000 grid survey showing the crossroads village, stream bridge, hedgerow approaches, and OP-4 sightlines.",
        funFact:
          "Photo-recon pilots flew unarmed P-51 and Spitfire sorties with large-format cameras so HQ cartographers could print updated contour maps overnight!",
        unlockManualId: "hq-recon-map",
        localPos: new THREE.Vector3(0, 0.92, -0.3),
        radius: 2.35,
      },
      {
        id: "hq-radio",
        promptLabel: "Inspect Field Radio & Telephone",
        tag: "FIELD HQ • SIGNALS",
        title: "WWII Vacuum-Tube Field Transceiver",
        summary:
          "Tuned to OP-4 and our roving M4A3(76)W Sherman, paired with an EE-8 field telephone to relay bridge ratings and recon updates back to battalion HQ.",
        funFact:
          "Because vacuum tubes needed a moment to warm up, operators flipped the standby switch a few seconds before speaking.",
        unlockManualId: "hq-field-radio",
        localPos: new THREE.Vector3(3.25, 0.98, -1.25),
        radius: 2.2,
      },
      {
        id: "hq-board",
        promptLabel: "Read HQ Operations Board",
        tag: "FIELD HQ • OPERATIONS",
        title: "HQ Operations & Field Orders Board",
        summary:
          "Typewritten August 1944 dispatches detailing hedgerow terrain conditions, the 40-tonne bridge rating, and orders to tag all 3 opposing recon posts before moving the convoy.",
        funFact:
          "Allied engineers stamped every temporary bridge with a yellow weight-class circle so Sherman drivers knew immediately if a span could hold 32.3 tonnes.",
        unlockManualId: "hq-dispatch-board",
        localPos: new THREE.Vector3(-1.4, 1.4, -roomD * 0.5 + 0.35),
        radius: 2.3,
      },
      {
        id: "hq-exit",
        promptLabel: "Step Outside to Normandy Farmyard",
        tag: "EXIT",
        title: "Farmyard",
        summary: "",
        funFact: "",
        localPos: new THREE.Vector3(0, 1.0, roomD * 0.5 - 0.35),
        radius: 2.1,
        isExit: true,
      },
    ];

    for (const item of items) {
      this.interactables.push({ ...item, discovered: false });
      if (!item.isExit) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.20, 0.27, 24),
          new THREE.MeshBasicMaterial({ color: 0xf1c764, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(item.localPos).setY(item.localPos.y + 0.06);
        this.group.add(ring);
        this.markerRings.push(ring);
      }
    }
  }

  /** Smoothly swings the interior double exit doors open (<=2.2m) / shut (>3.2m) with hysteresis. */
  updateDoorHinges(playerDistToDoor: number, dt: number): void {
    if (playerDistToDoor <= 2.2) {
      this.exitDoorOpen = true;
    } else if (playerDistToDoor > 3.2) {
      this.exitDoorOpen = false;
    }
    const target = this.exitDoorOpen ? 1 : 0;
    this.exitDoorBlend = THREE.MathUtils.lerp(this.exitDoorBlend, target, 1 - Math.exp(-6.5 * dt));
    if (Math.abs(this.exitDoorBlend - target) < 0.002) {
      this.exitDoorBlend = target;
    }
    // Swing inward toward the room (-Z) so leaves stay clearly visible and never clip the South wall backing
    const openRad = this.exitDoorBlend * 1.54; // ~88°
    this.exitDoorLeftHinge.rotation.y = openRad;
    this.exitDoorRightHinge.rotation.y = -openRad;
  }

  resetDoorHinges(): void {
    this.exitDoorOpen = false;
    this.exitDoorBlend = 0;
    this.exitDoorLeftHinge.rotation.y = 0;
    this.exitDoorRightHinge.rotation.y = 0;
  }

  update(elapsed: number): void {
    // Subtle warm tungsten/lantern flicker
    this.lanternLight.intensity = 15.0 + Math.sin(elapsed * 7.2) * 0.45 + Math.cos(elapsed * 12.6) * 0.22;
    this.markerRings.forEach((r, idx) => {
      const item = this.interactables[idx];
      if (item?.discovered) {
        (r.material as THREE.MeshBasicMaterial).color.setHex(0x6ad48b);
      }
      r.scale.setScalar(1 + Math.sin(elapsed * 3.2 + idx) * 0.1);
    });
  }
}
