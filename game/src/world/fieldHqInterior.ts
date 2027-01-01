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
  reconMapDataUrl = "";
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

    const leafMat = this.makeDarkOakTableMaterial(0x4a3420);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x382717, roughness: 0.90 });
    const seamMat = new THREE.MeshStandardMaterial({ color: 0x1d130a, roughness: 0.96 });
    const darkIron = new THREE.MeshStandardMaterial({ color: 0x181917, metalness: 0.82, roughness: 0.52 });

    // Left leaf hinge pivoted at outer edge x = -0.74 (local +X points toward center seam)
    this.exitDoorLeftHinge.position.set(-0.74, 0, doorZ);
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.73, 2.28, 0.095), leafMat);
    leftLeaf.position.set(0.365, 1.14, 0);
    leftLeaf.castShadow = true;
    leftLeaf.receiveShadow = true;
    this.exitDoorLeftHinge.add(leftLeaf);
    // Vertical plank seams
    for (const px of [0.18, 0.36, 0.54]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.016, 2.26, 0.106), seamMat);
      seam.position.set(px, 1.14, 0);
      this.exitDoorLeftHinge.add(seam);
    }
    // Horizontal top & bottom oak ledger rails
    for (const ry of [0.36, 1.94]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.095, 0.12), railMat);
      rail.position.set(0.365, ry, -0.008);
      rail.castShadow = true;
      this.exitDoorLeftHinge.add(rail);
    }
    // Matte wrought-iron strap hinges with hinge knuckles
    for (const hy of [0.56, 1.72]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.062, 0.032), darkIron);
      strap.position.set(0.24, hy, -0.056);
      this.exitDoorLeftHinge.add(strap);
      const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.105, 8), darkIron);
      knuckle.position.set(0.02, hy, -0.056);
      this.exitDoorLeftHinge.add(knuckle);
    }
    // Backplate escutcheon + vertical pull handle
    const leftPlate = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.28, 0.022), darkIron);
    leftPlate.position.set(0.61, 1.06, -0.056);
    this.exitDoorLeftHinge.add(leftPlate);
    const leftHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.055), darkIron);
    leftHandle.position.set(0.61, 1.06, -0.088);
    this.exitDoorLeftHinge.add(leftHandle);
    this.group.add(this.exitDoorLeftHinge);

    // Right leaf hinge pivoted at outer edge x = +0.74 (local -X points toward center seam)
    this.exitDoorRightHinge.position.set(0.74, 0, doorZ);
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.73, 2.28, 0.095), leafMat);
    rightLeaf.position.set(-0.365, 1.14, 0);
    rightLeaf.castShadow = true;
    rightLeaf.receiveShadow = true;
    this.exitDoorRightHinge.add(rightLeaf);
    for (const px of [-0.18, -0.36, -0.54]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.016, 2.26, 0.106), seamMat);
      seam.position.set(px, 1.14, 0);
      this.exitDoorRightHinge.add(seam);
    }
    for (const ry of [0.36, 1.94]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.095, 0.12), railMat);
      rail.position.set(-0.365, ry, -0.008);
      rail.castShadow = true;
      this.exitDoorRightHinge.add(rail);
    }
    for (const hy of [0.56, 1.72]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.062, 0.032), darkIron);
      strap.position.set(-0.24, hy, -0.056);
      this.exitDoorRightHinge.add(strap);
      const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.105, 8), darkIron);
      knuckle.position.set(-0.02, hy, -0.056);
      this.exitDoorRightHinge.add(knuckle);
    }
    const rightPlate = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.28, 0.022), darkIron);
    rightPlate.position.set(-0.61, 1.06, -0.056);
    this.exitDoorRightHinge.add(rightPlate);
    const rightHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.055), darkIron);
    rightHandle.position.set(-0.61, 1.06, -0.088);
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

  /** Generates a worn dark-oak wood-grain PBR material for field & radio tables. */
  private makeDarkOakTableMaterial(tintHex: number): THREE.MeshStandardMaterial {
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

    const base = new THREE.Color(tintHex);
    const br = Math.round(base.r * 255);
    const bg = Math.round(base.g * 255);
    const bb = Math.round(base.b * 255);

    ctx.fillStyle = `rgb(${br},${bg},${bb})`;
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "rgb(186,186,186)";
    rctx.fillRect(0, 0, w, h);

    // 4 joined horizontal oak planks with subtle tone shift
    const planks = 4;
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const shift = p % 2 === 0 ? 10 : -8;
      ctx.fillStyle = `rgb(${Math.max(18, Math.min(255, br + shift))},${Math.max(14, Math.min(255, bg + shift))},${Math.max(10, Math.min(255, bb + shift))})`;
      ctx.fillRect(0, p * ph, w, ph);

      // Rich organic wood grain fibers
      for (let g = 0; g < 36; g++) {
        const gy = p * ph + ((g * 19 + p * 7) % ph);
        ctx.fillStyle = g % 3 === 0 ? "rgba(22,14,8,0.22)" : g % 3 === 1 ? "rgba(155,116,74,0.12)" : "rgba(38,24,14,0.14)";
        ctx.fillRect(0, gy, w, 1 + (g % 2));
      }

      // Subtle knot oval
      const kx = 90 + ((p * 143) % 340);
      const ky = p * ph + ph * (0.35 + (p % 2) * 0.3);
      ctx.fillStyle = "rgba(24,15,9,0.30)";
      ctx.beginPath();
      ctx.ellipse(kx, ky, 14, 5, 0.08, 0, Math.PI * 2);
      ctx.fill();

      // Dark plank join seam
      ctx.fillStyle = "rgba(18,12,7,0.68)";
      ctx.fillRect(0, p * ph, w, 2);
      rctx.fillStyle = "rgb(245,245,245)";
      rctx.fillRect(0, p * ph, w, 2);
    }

    // Subtle map-edge / tool scratches & worn sheen variation
    for (let s = 0; s < 55; s++) {
      const sx = (s * 97) % w;
      const sy = (s * 53) % h;
      const len = 18 + (s % 42);
      ctx.strokeStyle = s % 2 === 0 ? "rgba(168,136,96,0.16)" : "rgba(28,18,10,0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + len, sy + ((s % 5) - 2) * 2.5);
      ctx.stroke();

      rctx.strokeStyle = "rgb(142,142,142)";
      rctx.beginPath();
      rctx.moveTo(sx, sy);
      rctx.lineTo(sx + len, sy + ((s % 5) - 2) * 2.5);
      rctx.stroke();
    }

    const map = new THREE.CanvasTexture(col);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const roughnessMap = new THREE.CanvasTexture(rgh);

    return new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      bumpMap: roughnessMap,
      bumpScale: 0.014,
      roughness: 0.80,
      metalness: 0.04,
    });
  }

  /** Builds a clean planked dark-oak field table with apron rails, tapered legs, stretcher & slim brass L-brackets. */
  private makeFieldTable(
    width: number,
    height: number,
    depth: number,
    topColor: number,
    frameColor: number,
    withCornerPlates = false
  ): THREE.Group {
    const g = new THREE.Group();
    const topMat = this.makeDarkOakTableMaterial(topColor);
    const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.86 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0x9c8248, metalness: 0.72, roughness: 0.38 });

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
        new THREE.MeshStandardMaterial({ color: 0x241910, roughness: 0.95 })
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

        // Slim, flush brass corner L-brackets (replaces chunky solid-gold blocks)
        if (withCornerPlates) {
          const armLen = 0.095;
          const plateT = 0.012;
          const edgeX = new THREE.Mesh(new THREE.BoxGeometry(armLen, topThick + 0.004, plateT), brassMat);
          edgeX.position.set(
            sx * (width * 0.5 - armLen * 0.5 + 0.003),
            height - topThick * 0.5,
            sz * (depth * 0.5 + 0.002)
          );
          g.add(edgeX);
          const edgeZ = new THREE.Mesh(new THREE.BoxGeometry(plateT, topThick + 0.004, armLen), brassMat);
          edgeZ.position.set(
            sx * (width * 0.5 + 0.002),
            height - topThick * 0.5,
            sz * (depth * 0.5 - armLen * 0.5 + 0.003)
          );
          g.add(edgeZ);
          const topLipX = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.005, 0.022), brassMat);
          topLipX.position.set(
            sx * (width * 0.5 - armLen * 0.5 + 0.003),
            height + 0.001,
            sz * (depth * 0.5 - 0.009)
          );
          g.add(topLipX);
          const topLipZ = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, armLen), brassMat);
          topLipZ.position.set(
            sx * (width * 0.5 - 0.009),
            height + 0.001,
            sz * (depth * 0.5 - armLen * 0.5 + 0.003)
          );
          g.add(topLipZ);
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

    // 3. Detailed EE-8-B field telephone with stitched leather case, brass latch, crank & handset cord
    const phoneGroup = this.makeEe8FieldPhone();
    phoneGroup.position.set(3.36, 0.78, -0.76);
    phoneGroup.rotation.y = -1.25;
    phoneGroup.add(makeContactShadow(0.14, 0.12, 0.42, 0.004));
    this.group.add(phoneGroup);

    // 4-6. Jerry cans, lantern & footlocker are loaded as real CC-BY Sketchfab GLBs in `loadScannedProps()`
    // (keeping procedural bedroll & EE-8-B field telephone which already look crisp and grounded).

    // 5. Detailed rolled canvas field bedroll with woven texture, folded spiral ends & leather buckle straps in SW corner
    const bedroll = this.makeCanvasBedroll();
    bedroll.position.set(-3.55, 0, 2.55);
    bedroll.rotation.y = 0.35;
    bedroll.add(makeContactShadow(0.54, 0.28, 0.48, 0.014));
    this.group.add(bedroll);
  }

  /** Builds a sculpted, stenciled 5-gallon WWII jerry can with X-emboss ribs, tri-bar handle & angled spout. */
  private makeWw2JerryCan(baseHex: number, label: string, subLabel: string): THREE.Group {
    const jc = new THREE.Group();
    const w = 256;
    const h = 384;
    const col = document.createElement("canvas");
    col.width = w;
    col.height = h;
    const ctx = col.getContext("2d")!;

    const rgh = document.createElement("canvas");
    rgh.width = w;
    rgh.height = h;
    const rctx = rgh.getContext("2d")!;

    const baseColor = new THREE.Color(baseHex);
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "rgb(148,148,148)";
    rctx.fillRect(0, 0, w, h);

    // Subtle edge wear & lower grime gradient
    const dirt = ctx.createLinearGradient(0, h * 0.68, 0, h);
    dirt.addColorStop(0, "rgba(28,22,16,0)");
    dirt.addColorStop(1, "rgba(24,18,12,0.44)");
    ctx.fillStyle = dirt;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Embossed X-rib depression shading & highlight bevels (classic WWII jerry can silhouette)
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(18,18,14,0.48)";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(46, 118);
    ctx.lineTo(w - 46, h - 68);
    ctx.moveTo(w - 46, 118);
    ctx.lineTo(46, h - 68);
    ctx.stroke();

    ctx.strokeStyle = "rgba(195,190,168,0.22)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(42, 112);
    ctx.lineTo(w - 50, h - 74);
    ctx.moveTo(w - 50, 112);
    ctx.lineTo(42, h - 74);
    ctx.stroke();

    // Matching roughness contrast inside the X-ribs
    rctx.strokeStyle = "rgb(215,215,215)";
    rctx.lineWidth = 20;
    rctx.beginPath();
    rctx.moveTo(46, 118);
    rctx.lineTo(w - 46, h - 68);
    rctx.moveTo(w - 46, 118);
    rctx.lineTo(46, h - 68);
    rctx.stroke();

    // Small paint chips along rim corners
    for (let i = 0; i < 42; i++) {
      const px = i % 2 === 0 ? 6 + ((i * 19) % 24) : w - 8 - ((i * 17) % 24);
      const py = (i * 29) % h;
      ctx.fillStyle = "rgba(142,140,132,0.45)";
      ctx.fillRect(px, py, 3, 5);
      rctx.fillStyle = "rgb(82,82,82)";
      rctx.fillRect(px, py, 3, 5);
    }

    // Stenciled GAS / WATER label across upper flank
    ctx.fillStyle = "rgba(228,218,184,0.82)";
    ctx.font = "bold 46px monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, w * 0.5, 62);
    ctx.font = "bold 20px monospace";
    ctx.fillStyle = "rgba(218,208,174,0.68)";
    ctx.fillText(subLabel, w * 0.5, 90);

    const map = new THREE.CanvasTexture(col);
    map.colorSpace = THREE.SRGBColorSpace;
    const roughnessMap = new THREE.CanvasTexture(rgh);

    const sideMat = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      bumpMap: roughnessMap,
      bumpScale: 0.02,
      roughness: 0.64,
      metalness: 0.42,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: baseHex,
      roughness: 0.58,
      metalness: 0.46,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x262823,
      roughness: 0.48,
      metalness: 0.72,
    });

    // Main stamped body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.175), [
      metalMat,
      metalMat,
      metalMat,
      metalMat,
      sideMat,
      sideMat,
    ]);
    body.position.y = 0.21;
    body.castShadow = true;
    body.receiveShadow = true;
    jc.add(body);

    // Subtle upper shoulder bevel block & stamped center weld seam
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.036, 0.15), metalMat);
    shoulder.position.y = 0.435;
    shoulder.castShadow = true;
    jc.add(shoulder);

    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.326, 0.425, 0.014), metalMat);
    seam.position.y = 0.21;
    jc.add(seam);

    // Classic WWII tri-bar top carrying handle (3 parallel steel bars)
    for (const sz of [-0.042, 0, 0.042]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.018), metalMat);
      bar.position.set(-0.045, 0.478, sz);
      bar.castShadow = true;
      jc.add(bar);
    }
    for (const sx of [-0.125, 0.035]) {
      const riser = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.052, 0.105), metalMat);
      riser.position.set(sx, 0.456, 0);
      jc.add(riser);
    }

    // Angled filler neck + cam-lock spout cap
    const spoutGroup = new THREE.Group();
    spoutGroup.position.set(0.105, 0.435, 0);
    spoutGroup.rotation.z = -0.38;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.068, 12), capMat);
    neck.position.y = 0.026;
    spoutGroup.add(neck);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.024, 12), capMat);
    cap.position.y = 0.062;
    spoutGroup.add(cap);
    jc.add(spoutGroup);

    jc.add(makeContactShadow(0.24, 0.16, 0.48, 0.014));
    return jc;
  }

  /** Builds a rugged brass & olive-drab WWII hurricane / Coleman field lantern with warm emissive globe. */
  private makeWw2FieldLantern(): THREE.Group {
    const g = new THREE.Group();
    const odMetal = new THREE.MeshStandardMaterial({ color: 0x3b4230, metalness: 0.56, roughness: 0.48 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xa68946, metalness: 0.78, roughness: 0.36 });
    const darkIron = new THREE.MeshStandardMaterial({ color: 0x20221e, metalness: 0.72, roughness: 0.52 });

    // Weighted cylindrical fuel fount base + rim lip
    const baseRim = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.018, 16), brassMat);
    baseRim.position.y = 0.009;
    baseRim.castShadow = true;
    g.add(baseRim);

    const fount = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.086, 0.072, 16), odMetal);
    fount.position.y = 0.054;
    fount.castShadow = true;
    fount.receiveShadow = true;
    g.add(fount);

    // Brass filler cap & valve thumb-wheel on base
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.02, 10), brassMat);
    cap.position.set(0.052, 0.082, 0.028);
    cap.rotation.z = -0.35;
    g.add(cap);
    const valveStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.036, 8), brassMat);
    valveStem.rotation.x = Math.PI / 2;
    valveStem.position.set(0, 0.095, 0.052);
    g.add(valveStem);
    const valveKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 10), darkIron);
    valveKnob.rotation.x = Math.PI / 2;
    valveKnob.position.set(0, 0.095, 0.07);
    g.add(valveKnob);

    // Collar ring beneath glass globe
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.028, 16), brassMat);
    collar.position.y = 0.104;
    g.add(collar);

    // Warm emissive glass hurricane globe (slightly bulged center profile)
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xffdf9b,
      emissive: 0xffb84a,
      emissiveIntensity: 1.55,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
    });
    const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.148, 16), globeMat);
    globe.position.y = 0.192;
    g.add(globe);

    // Inner bright mantle core
    const mantle = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff5d4 })
    );
    mantle.position.y = 0.196;
    g.add(mantle);

    // 4 vertical wire cage struts guarding the globe
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.165, 6), darkIron);
      strut.position.set(Math.cos(a) * 0.064, 0.192, Math.sin(a) * 0.064);
      g.add(strut);
    }

    // Vented olive-drab ventilator hood & brass finial nut
    const hoodLower = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.044, 16), odMetal);
    hoodLower.position.y = 0.286;
    hoodLower.castShadow = true;
    g.add(hoodLower);
    const hoodCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.088, 0.036, 16), odMetal);
    hoodCap.position.y = 0.326;
    hoodCap.castShadow = true;
    g.add(hoodCap);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.016, 10), brassMat);
    finial.position.y = 0.352;
    g.add(finial);

    // Arching wire bail carrying handle
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.0055, 8, 22, Math.PI), darkIron);
    bail.position.set(0, 0.292, 0);
    bail.rotation.x = 0.28;
    g.add(bail);

    return g;
  }

  /** Builds a detailed WWII EE-8-B field telephone with stitched leather case, brass latch, crank & cord. */
  private makeEe8FieldPhone(): THREE.Group {
    const g = new THREE.Group();
    const w = 256;
    const h = 256;
    const col = document.createElement("canvas");
    col.width = w;
    col.height = h;
    const ctx = col.getContext("2d")!;

    // Rich saddle-leather base with subtle pebbled grain
    ctx.fillStyle = "#4d3522";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(28,16,8,0.16)" : "rgba(138,98,62,0.10)";
      ctx.fillRect((i * 53) % w, (i * 37) % h, 4, 3);
    }
    // Stitched perimeter border seam
    ctx.strokeStyle = "rgba(196,172,126,0.52)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.setLineDash([]);

    // Faint Signal Corps stencil on flap
    ctx.fillStyle = "rgba(220,198,148,0.56)";
    ctx.font = "bold 24px monospace";
    ctx.textAlign = "center";
    ctx.fillText("EE-8-B", w * 0.5, h * 0.42);
    ctx.font = "bold 14px monospace";
    ctx.fillText("SIGNAL CORPS", w * 0.5, h * 0.58);

    const caseTex = new THREE.CanvasTexture(col);
    caseTex.colorSpace = THREE.SRGBColorSpace;
    const leatherMat = new THREE.MeshStandardMaterial({
      map: caseTex,
      roughness: 0.78,
      metalness: 0.04,
    });
    const strapLeather = new THREE.MeshStandardMaterial({ color: 0x3b2718, roughness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb09148, metalness: 0.76, roughness: 0.36 });
    const handsetMat = new THREE.MeshStandardMaterial({ color: 0x1e201e, metalness: 0.38, roughness: 0.42 });

    // Stitched leather case body + slightly overhanging top flap lid
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.21, 0.14), leatherMat);
    body.position.y = 0.105;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.045, 0.15), leatherMat);
    flap.position.set(0, 0.212, 0.004);
    flap.castShadow = true;
    g.add(flap);

    // Front brass clasp latch & rivet plate
    const latchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.018), brassMat);
    latchPlate.position.set(0, 0.188, 0.074);
    g.add(latchPlate);
    const rivetL = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 8), brassMat);
    rivetL.rotation.x = Math.PI / 2;
    rivetL.position.set(-0.07, 0.18, 0.074);
    g.add(rivetL);
    const rivetR = rivetL.clone();
    rivetR.position.x = 0.07;
    g.add(rivetR);

    // Side brass D-ring + draped leather carrying strap resting along side onto the tabletop
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12), brassMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * 0.106, 0.19, 0);
      g.add(ring);
    }
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.106, 0.185, 0),
      new THREE.Vector3(-0.145, 0.11, 0.04),
      new THREE.Vector3(-0.155, 0.016, 0.095),
      new THREE.Vector3(-0.06, 0.01, 0.145),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 14, 0.011, 6, false), strapLeather);
    strap.castShadow = true;
    g.add(strap);

    // Folding side hand-crank magneto handle on right flank
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.065, 0.014), brassMat);
    crankArm.position.set(0.112, 0.115, 0.012);
    g.add(crankArm);
    const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.042, 8), handsetMat);
    crankGrip.rotation.z = Math.PI / 2;
    crankGrip.position.set(0.132, 0.088, 0.012);
    g.add(crankGrip);

    // TS-9 handset resting cleanly on top cradle (bar + ear/mouth cups)
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10), handsetMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.252, 0.015);
    bar.castShadow = true;
    g.add(bar);
    for (const sx of [-0.082, 0.082]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.036, 12), handsetMat);
      cup.position.set(sx, 0.244, 0.015);
      cup.castShadow = true;
      g.add(cup);
    }

    // Braided handset cord curving from handset ear-end into front terminal of the case
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.086, 0.242, 0.015),
      new THREE.Vector3(-0.12, 0.18, 0.075),
      new THREE.Vector3(-0.085, 0.09, 0.105),
      new THREE.Vector3(-0.045, 0.165, 0.072),
    ]);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 16, 0.0055, 6, false), handsetMat);
    g.add(cord);

    return g;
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
    // 1. Rich August 1944 Normandy 1:25,000 Topographic Contour Map spread flat atop the command table (y = 0.786)
    const mc = document.createElement("canvas");
    mc.width = 1024;
    mc.height = 768;
    const ctx = mc.getContext("2d")!;
    ctx.fillStyle = "#d9c9a2";
    ctx.fillRect(0, 0, 1024, 768);

    // Subtle linen paper grain & foxing speckles
    for (let i = 0; i < 1600; i++) {
      const px = (i * 193) % 1024;
      const py = (i * 137) % 768;
      ctx.fillStyle = i % 3 === 0 ? "rgba(92,74,48,0.08)" : "rgba(255,248,225,0.08)";
      ctx.fillRect(px, py, 3 + (i % 5), 2);
    }

    // Olive-green Normandy bocage hedgerow field polygons
    ctx.fillStyle = "rgba(116, 134, 86, 0.28)";
    ctx.strokeStyle = "rgba(72, 86, 52, 0.42)";
    ctx.lineWidth = 2;
    const fields: Array<Array<[number, number]>> = [
      [[80, 90], [230, 70], [250, 180], [95, 195]],
      [[270, 80], [420, 95], [405, 210], [260, 195]],
      [[110, 225], [245, 215], [235, 345], [88, 330]],
      [[105, 420], [275, 405], [295, 560], [120, 585]],
      [[320, 480], [500, 460], [515, 620], [335, 640]],
      [[560, 120], [720, 105], [705, 260], [545, 245]],
      [[575, 420], [715, 400], [700, 565], [560, 580]],
      [[820, 140], [945, 125], [960, 310], [835, 325]],
      [[835, 430], [955, 415], [945, 610], [820, 625]],
    ];
    for (const poly of fields) {
      ctx.beginPath();
      poly.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Dense sepia topographic contour rings (4 Normandy hills/ridges)
    const drawHillContours = (hx: number, hy: number, maxR: number, rings: number, angle: number, elevs: string[]) => {
      for (let i = 0; i < rings; i++) {
        const r = maxR * ((i + 1) / rings);
        ctx.strokeStyle = i % 2 === 0 ? "rgba(112, 78, 44, 0.56)" : "rgba(128, 92, 54, 0.36)";
        ctx.lineWidth = i % 2 === 0 ? 2.0 : 1.2;
        ctx.beginPath();
        ctx.ellipse(hx, hy, r * 1.25, r * 0.86, angle, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(86, 56, 28, 0.82)";
      ctx.font = "bold 16px monospace";
      if (elevs[0]) ctx.fillText(elevs[0], hx - 12, hy + 6);
      if (elevs[1]) ctx.fillText(elevs[1], hx + maxR * 0.58, hy - 14);
    };
    drawHillContours(255, 225, 155, 6, 0.28, ["105", "84"]);
    drawHillContours(620, 180, 118, 5, -0.35, ["76", "60"]);
    drawHillContours(380, 560, 128, 5, 0.14, ["68", "52"]);
    drawHillContours(860, 510, 112, 4, -0.22, ["64", "48"]);

    // Crisp military UTM grid lines & coordinate labels
    ctx.strokeStyle = "rgba(56, 52, 42, 0.24)";
    ctx.lineWidth = 1;
    ctx.font = "bold 14px monospace";
    ctx.fillStyle = "rgba(44, 38, 28, 0.70)";
    const cols = ["41", "42", "43", "44", "45", "46", "47"];
    cols.forEach((lbl, idx) => {
      const gx = 96 + idx * 128;
      ctx.beginPath(); ctx.moveTo(gx, 24); ctx.lineTo(gx, 744); ctx.stroke();
      ctx.fillText(lbl, gx + 4, 44);
    });
    const rows = ["A", "B", "C", "D", "E"];
    rows.forEach((lbl, idx) => {
      const gy = 96 + idx * 128;
      ctx.beginPath(); ctx.moveTo(24, gy); ctx.lineTo(1000, gy); ctx.stroke();
      ctx.fillText(lbl, 34, gy - 6);
    });

    // Winding blue East Stream + tributary bend
    ctx.strokeStyle = "#3c6f82";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(780, 20);
    ctx.bezierCurveTo(735, 195, 830, 360, 765, 555);
    ctx.bezierCurveTo(745, 625, 790, 690, 770, 748);
    ctx.stroke();
    ctx.strokeStyle = "rgba(182, 212, 224, 0.45)";
    ctx.lineWidth = 4;
    ctx.stroke();

    // Tan / sienna Normandy road network matching sector layout
    const drawRoad = (pts: Array<[number, number]>, width: number, fill = "#8b6640") => {
      ctx.strokeStyle = "rgba(48, 36, 22, 0.55)";
      ctx.lineWidth = width + 4;
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      ctx.strokeStyle = fill;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.save();
    ctx.strokeStyle = "rgba(48, 36, 22, 0.52)";
    ctx.lineWidth = 16;
    ctx.beginPath(); ctx.ellipse(490, 385, 245, 192, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#916b44";
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.restore();

    drawRoad([[250, 390], [490, 360], [772, 415], [990, 415]], 12); // Crossroads -> East Bridge
    drawRoad([[465, 185], [490, 360], [475, 620]], 11);             // HQ -> South Loop
    drawRoad([[465, 185], [250, 390], [45, 390]], 11);              // HQ -> Crossroads -> West
    drawRoad([[465, 185], [600, 120], [720, 40]], 10);              // HQ -> OP-4 -> North

    // Bridge 40T crossing bars across East Stream
    ctx.strokeStyle = "#2b2218";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(748, 396); ctx.lineTo(796, 404);
    ctx.moveTo(748, 424); ctx.lineTo(796, 432);
    ctx.stroke();

    // Red grease-pencil German patrol loops & roadblock markings
    ctx.save();
    ctx.strokeStyle = "rgba(176, 38, 28, 0.80)";
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.ellipse(310, 325, 68, 44, -0.35, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(245, 470, 62, 38, 0.25, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(176, 38, 28, 0.86)";
    ctx.font = "bold 17px monospace";
    ctx.fillText("PATROL α", 274, 274);
    ctx.fillText("PATROL β", 204, 528);
    // Roadblock chevrons
    for (const [rx, ry] of [[342, 378], [588, 392]] as Array<[number, number]>) {
      ctx.beginPath();
      ctx.moveTo(rx - 10, ry - 10); ctx.lineTo(rx + 10, ry + 10);
      ctx.moveTo(rx + 10, ry - 10); ctx.lineTo(rx - 10, ry + 10);
      ctx.stroke();
    }
    ctx.restore();

    // Blue US armored convoy advance arrows from HQ toward Bridge 40T
    ctx.save();
    ctx.strokeStyle = "rgba(32, 84, 152, 0.86)";
    ctx.fillStyle = "rgba(32, 84, 152, 0.86)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(490, 210);
    ctx.quadraticCurveTo(605, 310, 725, 405);
    ctx.stroke();
    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(738, 412); ctx.lineTo(712, 414); ctx.lineTo(722, 392); ctx.closePath(); ctx.fill();
    // NATO armored unit rectangle
    ctx.lineWidth = 3;
    ctx.strokeRect(528, 260, 48, 28);
    ctx.beginPath(); ctx.ellipse(552, 274, 14, 7, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "bold 15px monospace";
    ctx.fillText("M4A3(76)W", 582, 279);
    ctx.restore();

    // Tactical red pins & crisp labels
    const pins: Array<[number, number, string]> = [
      [465, 185, "HQ"],
      [595, 120, "OP-4"],
      [772, 418, "BRIDGE 40T"],
      [250, 390, "VILLAGE"],
      [608, 308, "DEPOT"],
    ];
    ctx.font = "bold 20px monospace";
    for (const [px, py, lbl] of pins) {
      ctx.fillStyle = "#96281c";
      ctx.beginPath(); ctx.arc(px, py, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#f2e5c2";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#1f1912";
      ctx.fillText(lbl, px + 14, py + 7);
    }

    // Folded paper crease shadows/highlights (authentic folded field map!)
    for (const fx of [256, 512, 768]) {
      const fg = ctx.createLinearGradient(fx - 12, 0, fx + 12, 0);
      fg.addColorStop(0, "rgba(68,52,32,0)");
      fg.addColorStop(0.46, "rgba(58,44,26,0.20)");
      fg.addColorStop(0.54, "rgba(255,246,220,0.22)");
      fg.addColorStop(1, "rgba(68,52,32,0)");
      ctx.fillStyle = fg;
      ctx.fillRect(fx - 12, 0, 24, 768);
    }
    for (const fy of [256, 512]) {
      const fg = ctx.createLinearGradient(0, fy - 12, 0, fy + 12);
      fg.addColorStop(0, "rgba(68,52,32,0)");
      fg.addColorStop(0.46, "rgba(58,44,26,0.22)");
      fg.addColorStop(0.54, "rgba(255,246,220,0.20)");
      fg.addColorStop(1, "rgba(68,52,32,0)");
      ctx.fillStyle = fg;
      ctx.fillRect(0, fy - 12, 1024, 24);
    }

    // Compass rose & scale bar
    ctx.save();
    ctx.translate(928, 102);
    ctx.strokeStyle = "#261f16";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#261f16";
    ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(8, 0); ctx.lineTo(0, -6); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    ctx.font = "bold 18px monospace";
    ctx.fillText("N", -6, -38);
    ctx.restore();

    // Border & title legend + SECRET stamp
    ctx.strokeStyle = "#2e261b";
    ctx.lineWidth = 14;
    ctx.strokeRect(14, 14, 996, 740);
    ctx.fillStyle = "#1f1912";
    ctx.font = "bold 24px monospace";
    ctx.fillText("NORMANDY • AUG 1944 • 1:25,000", 38, 718);
    // Scale bar
    ctx.fillStyle = "#1f1912";
    ctx.fillRect(540, 704, 100, 10);
    ctx.strokeStyle = "#1f1912";
    ctx.lineWidth = 2;
    ctx.strokeRect(640, 704, 100, 10);
    ctx.font = "bold 15px monospace";
    ctx.fillText("0    250   500 m", 536, 696);

    ctx.save();
    ctx.translate(870, 698);
    ctx.rotate(-0.12);
    ctx.strokeStyle = "rgba(156, 36, 26, 0.72)";
    ctx.lineWidth = 4;
    ctx.strokeRect(-72, -20, 144, 38);
    ctx.fillStyle = "rgba(156, 36, 26, 0.78)";
    ctx.font = "bold 22px monospace";
    ctx.fillText("SECRET", -40, 8);
    ctx.restore();

    this.reconMapDataUrl = mc.toDataURL("image/png");
    const mapTex = new THREE.CanvasTexture(mc);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    const mapSheet = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.04),
      new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.82 })
    );
    mapSheet.rotation.x = -Math.PI / 2;
    mapSheet.position.set(-0.08, 0.786, -0.3);
    this.group.add(mapSheet);

    // Brass map weights pinning the corners (NW corner uses the real Sketchfab brass compass!)
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xa6894a, metalness: 0.72, roughness: 0.38 });
    for (const [mx, mz] of [
      [0.60, -0.76],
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
    const roomD = this.roomHalfD * 2 + 0.6;
    const spawn = async (
      url: string,
      x: number,
      y: number,
      z: number,
      ry = 0,
      scale = 1,
      shadowSpec?: [number, number, number, number],
      fallback?: () => THREE.Object3D,
      autoGround = true
    ) => {
      try {
        const gltf = await loader.loadAsync(url);
        const m = gltf.scene;
        m.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        m.rotation.y = ry;
        m.scale.setScalar(scale);
        m.updateMatrixWorld(true);
        if (autoGround) {
          const fitBox = new THREE.Box3().setFromObject(m);
          const center = fitBox.getCenter(new THREE.Vector3());
          // Seat the prop's exact bottom face flush on the supporting floor/tabletop Y
          m.position.set(x - center.x, y - fitBox.min.y, z - center.z);
        } else {
          m.position.set(x, y, z);
        }
        this.group.add(m);
        if (shadowSpec) {
          const sh = makeContactShadow(shadowSpec[0], shadowSpec[1], shadowSpec[2], shadowSpec[3]);
          sh.position.set(x, y + (shadowSpec[3] < 0.01 ? 0.002 : 0.012), z);
          sh.rotation.y = ry;
          this.group.add(sh);
        }
      } catch (err) {
        console.warn("HQ prop fallback:", url, err);
        if (fallback) {
          const fb = fallback();
          fb.position.set(x, y, z);
          fb.rotation.y = ry;
          this.group.add(fb);
        }
      }
    };

    await Promise.all([
      // Vintage field radio + 1940s portable typewriter cleanly Box3-seated atop the folding radio table (top y = 0.78)
      spawn("/assets/interior/field_radio.glb", 3.36, 0.78, -1.24, -Math.PI / 2, 1.0, [0.24, 0.18, 0.44, 0.003]),
      spawn("/assets/models/ww2_typewriter.glb?v=20", 3.36, 0.78, -1.72, -Math.PI / 2, 0.94, [0.22, 0.20, 0.42, 0.003]),
      // Wooden camp stools flanking the command table
      spawn("/assets/interior/camp_stool.glb", -0.82, 0, 0.56, 0.42, 1.0),
      spawn("/assets/interior/camp_stool.glb", 0.86, 0, 0.52, -0.35, 1.0),
      // Sprint 20 Sketchfab CC-BY Must-Have replacements (with procedural fallbacks if offline)
      spawn("/assets/models/ww2_jerry_can.glb?v=20", 3.65, 0, 2.55, 0.42, 1.0, [0.24, 0.16, 0.48, 0.014], () =>
        this.makeWw2JerryCan(0x455038, "GAS", "5 GAL • ORD")
      ),
      spawn("/assets/models/ww2_jerry_can.glb?v=20", 4.02, 0, 2.24, -0.25, 1.0, [0.24, 0.16, 0.48, 0.014], () =>
        this.makeWw2JerryCan(0x525245, "WATER", "US • 1944")
      ),
      spawn("/assets/models/ww2_lantern.glb?v=20", 0.84, 0.78, -0.58, 0.35, 1.0, [0.13, 0.13, 0.45, 0.003], () =>
        this.makeWw2FieldLantern()
      ),
      spawn("/assets/models/ww2_footlocker.glb?v=20", -1.4, 0, -roomD * 0.5 + 0.42, 0.04, 1.0, [0.62, 0.36, 0.54, 0.014], () =>
        this.makeStenciledFootlocker()
      ),
      // Sprint 20.2 Bonus authentic August 1944 Command Post storytelling props (explicit material + Box3 seating)
      (async () => {
        try {
          const gltf = await loader.loadAsync("/assets/models/ww2_m1_helmet.glb?v=20.2");
          const h = gltf.scene;
          h.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              o.frustumCulled = false;
              const srcMat = Array.isArray(o.material) ? o.material[0] : o.material;
              if (srcMat instanceof THREE.MeshStandardMaterial) {
                // Convert cleanly away from broken Sketchfab `ior: 1000` / specularGlossiness extensions
                o.material = new THREE.MeshStandardMaterial({
                  color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0x4b5440),
                  map: srcMat.map ?? null,
                  normalMap: srcMat.normalMap ?? null,
                  roughness: 0.72,
                  metalness: 0.18,
                  side: THREE.DoubleSide,
                  transparent: false,
                  opacity: 1.0,
                });
              }
            }
          });
          h.rotation.y = 0.58;
          h.updateMatrixWorld(true);
          const rawBox = new THREE.Box3().setFromObject(h);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const maxHoriz = Math.max(rawSize.x, rawSize.z) || 1;
          const s = 0.30 / maxHoriz;
          h.scale.setScalar(s);
          h.updateMatrixWorld(true);
          const fitBox = new THREE.Box3().setFromObject(h);
          const center = fitBox.getCenter(new THREE.Vector3());
          h.position.set(-0.78 - center.x, 0.784 - fitBox.min.y, 0.10 - center.z);
          this.group.add(h);

          const sh = makeContactShadow(0.19, 0.19, 0.48, 0.004);
          sh.position.set(-0.78, 0.786, 0.10);
          this.group.add(sh);
        } catch (err) {
          console.warn("HQ M1 helmet fallback:", err);
        }
      })(),
      (async () => {
        try {
          const gltf = await loader.loadAsync("/assets/models/ww2_compass.glb?v=20.2");
          const c = gltf.scene;
          c.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              o.frustumCulled = false;
              const srcMat = Array.isArray(o.material) ? o.material[0] : o.material;
              if (srcMat instanceof THREE.MeshStandardMaterial) {
                // Subtle warm brass sheen so the rim & face read clearly from standing height
                srcMat.metalness = Math.min(srcMat.metalness, 0.72);
                srcMat.roughness = Math.min(srcMat.roughness, 0.38);
                srcMat.emissive = new THREE.Color(0x2a200d);
                srcMat.emissiveIntensity = 0.25;
                srcMat.side = THREE.DoubleSide;
              }
            }
          });
          c.rotation.y = 0.45;
          c.updateMatrixWorld(true);
          const rawBox = new THREE.Box3().setFromObject(c);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const maxHoriz = Math.max(rawSize.x, rawSize.z) || 1;
          const s = 0.17 / maxHoriz;
          c.scale.set(s, s * 2.6, s);
          c.updateMatrixWorld(true);
          const fitBox = new THREE.Box3().setFromObject(c);
          const center = fitBox.getCenter(new THREE.Vector3());
          c.position.set(-0.66 - center.x, 0.79 - fitBox.min.y, -0.66 - center.z);
          this.group.add(c);

          const sh = makeContactShadow(0.11, 0.11, 0.42, 0.003);
          sh.position.set(-0.66, 0.791, -0.66);
          this.group.add(sh);
        } catch (err) {
          console.warn("HQ compass fallback:", err);
        }
      })(),
      spawn("/assets/models/ww2_wooden_barrel.glb?v=20", 3.88, 0, -2.95, 0.6, 1.0, [0.46, 0.46, 0.55, 0.014]),
      // Stacked supply crates in NW corner — compute exact Box3 bounds so zero float gap or overhang
      (async () => {
        try {
          const gltf = await loader.loadAsync("/assets/models/scanned_crate.glb");
          const lower = gltf.scene;
          lower.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          lower.scale.setScalar(0.96);
          lower.rotation.y = 0.22;
          lower.updateMatrixWorld(true);
          const lowerBox = new THREE.Box3().setFromObject(lower);
          const lowerH = lowerBox.max.y - lowerBox.min.y;
          lower.position.set(-3.65, -lowerBox.min.y, -2.75);
          this.group.add(lower);

          const lowerShadow = makeContactShadow(0.56, 0.42, 0.55, 0.014);
          lowerShadow.position.set(-3.65, 0.012, -2.75);
          lowerShadow.rotation.y = 0.22;
          this.group.add(lowerShadow);

          const upper = gltf.scene.clone(true);
          upper.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          upper.scale.setScalar(0.84);
          upper.rotation.y = 0.14;
          upper.updateMatrixWorld(true);
          const upperBox = new THREE.Box3().setFromObject(upper);
          upper.position.set(-3.65, lowerH - upperBox.min.y - 0.004, -2.75);
          this.group.add(upper);
        } catch (err) {
          console.warn("HQ stacked crates fallback:", err);
        }
      })(),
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
        radius: 1.30,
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
        radius: 1.75,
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
        radius: 1.75,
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
        // Subtle, grounded small brass glint diamond (replaces thick floating yellow torus rings)
        const glint = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.036, 0),
          new THREE.MeshBasicMaterial({
            color: 0xf4cf73,
            transparent: true,
            opacity: 0.58,
          })
        );
        glint.position.copy(item.localPos).setY(item.localPos.y + 0.08);
        this.group.add(glint);
        this.markerRings.push(glint);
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
      const mat = r.material as THREE.MeshBasicMaterial;
      if (item?.discovered) {
        mat.color.setHex(0x6ad48b);
        mat.opacity = 0.28;
      } else {
        mat.opacity = 0.42 + Math.sin(elapsed * 2.8 + idx * 1.4) * 0.18;
      }
      r.rotation.y = elapsed * 1.1 + idx;
      r.scale.setScalar(0.9 + Math.sin(elapsed * 2.8 + idx) * 0.14);
    });
  }
}
