import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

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
 * Richly detailed 1944 Farmhouse Field HQ Interior built in an isolated room space
 * (centered at world Y = -45) so outdoor grass/trees never clip through the floor,
 * featuring real scanned Poly Haven table, vintage field radio, oil lantern, stools & crates.
 */
export class FieldHqInterior {
  readonly group = new THREE.Group();
  readonly origin = new THREE.Vector3(0, -45, 0);
  readonly roomHalfW = 4.6;
  readonly roomHalfD = 3.8;
  readonly interactables: InteriorInteractable[] = [];
  private lanternLight: THREE.PointLight;
  private markerRings: THREE.Mesh[] = [];

  constructor() {
    this.group.name = "FarmhouseFieldHQInterior";
    this.group.position.copy(this.origin);
    this.group.visible = false;

    const texLoader = new THREE.TextureLoader();
    const makePBR = (folder: string, rx: number, ry: number, rough = 0.9) => {
      const load = (f: string, col: boolean) => {
        const t = texLoader.load(`/assets/textures/${folder}/${f}`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        if (col) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
      return new THREE.MeshStandardMaterial({
        map: load("diff.jpg", true),
        roughnessMap: load("rough.jpg", false),
        normalMap: load("nor_gl.jpg", false),
        roughness: rough,
      });
    };

    const plankMat = makePBR("planks", 4, 4, 0.86);
    const stoneMat = makePBR("stone", 4, 2, 0.92);
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x3b2d20, roughness: 0.9 });

    const W = this.roomHalfW * 2 + 0.6;
    const D = this.roomHalfD * 2 + 0.6;
    const H = 3.5;

    // Plank floor & ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), plankMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), plankMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H;
    this.group.add(ceiling);

    // Timber ceiling rafters
    for (let z = -3.0; z <= 3.0; z += 1.5) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.22, 0.24), beamMat);
      beam.position.set(0, H - 0.11, z);
      this.group.add(beam);
    }

    // 4 Stone masonry walls
    const makeWall = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stoneMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      this.group.add(m);
    };
    makeWall(W, H, 0, H * 0.5, -D * 0.5, 0); // North wall
    makeWall(W, H, 0, H * 0.5, D * 0.5, Math.PI); // South exit wall
    makeWall(D, H, -W * 0.5, H * 0.5, 0, Math.PI / 2); // West wall
    makeWall(D, H, W * 0.5, H * 0.5, 0, -Math.PI / 2); // East wall

    // Exit timber door on South wall (z = +D*0.5 - 0.06)
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 2.35, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x4e3a27, roughness: 0.85 })
    );
    door.position.set(0, 1.18, D * 0.5 - 0.06);
    this.group.add(door);

    // Warm indoor hurricane lantern lighting + soft daylight window bounce
    this.lanternLight = new THREE.PointLight(0xffcb80, 14, 15, 1.4);
    this.lanternLight.position.set(0.35, 2.1, -0.2);
    this.lanternLight.castShadow = true;
    this.group.add(this.lanternLight);

    const fill = new THREE.PointLight(0xbdd3eb, 4.5, 14, 1.2);
    fill.position.set(-3.2, 2.4, 1.5);
    this.group.add(fill);

    const ambient = new THREE.AmbientLight(0xffe9c8, 0.45);
    this.group.add(ambient);

    this.buildReconMapAndCorkboard(D);
    this.loadScannedProps();
    this.registerInteractables(D);
  }

  private buildReconMapAndCorkboard(roomD: number): void {
    // 1. High-detail 1944 Aerial Recon Topographic Map sheet (placed atop command table at y = 0.785)
    const mc = document.createElement("canvas");
    mc.width = 512;
    mc.height = 384;
    const ctx = mc.getContext("2d")!;
    ctx.fillStyle = "#dfd2b5";
    ctx.fillRect(0, 0, 512, 384);

    // Grid lines
    ctx.strokeStyle = "rgba(70,62,48,0.25)";
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 384); ctx.stroke();
    }
    for (let y = 0; y < 384; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }

    // Contour lines
    ctx.strokeStyle = "rgba(110,88,56,0.45)";
    ctx.lineWidth = 1.5;
    for (const r of [35, 62, 90]) {
      ctx.beginPath(); ctx.ellipse(135, 120, r * 1.2, r * 0.8, 0.3, 0, Math.PI * 2); ctx.stroke();
    }

    // Stream + bridge + road loop matching our actual map!
    ctx.strokeStyle = "#4b7b88";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(390, 0);
    ctx.bezierCurveTo(365, 120, 415, 240, 380, 384);
    ctx.stroke();

    ctx.strokeStyle = "#8a6843";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(256, 196, 142, 118, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Red/blue tactical landmark rings (non-violent survey pins)
    const pins: Array<[number, number, string]> = [
      [235, 92, "HQ"],
      [295, 55, "OP-4"],
      [392, 210, "BRIDGE"],
      [135, 115, "RIDGE"],
    ];
    ctx.font = "bold 14px monospace";
    for (const [px, py, lbl] of pins) {
      ctx.fillStyle = "#a63e2e";
      ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#242018";
      ctx.fillText(lbl, px + 10, py + 4);
    }

    ctx.strokeStyle = "#3a3124";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 364);
    ctx.fillStyle = "#231e16";
    ctx.font = "bold 18px monospace";
    ctx.fillText("SECTOR A • 1944 AERIAL SURVEY • 1:25,000", 24, 355);

    const mapTex = new THREE.CanvasTexture(mc);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    const mapSheet = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.05),
      new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.78 })
    );
    mapSheet.rotation.x = -Math.PI / 2;
    mapSheet.position.set(0, 0.795, -0.3);
    this.group.add(mapSheet);

    // 2. Wall Tactical Corkboard on North stone wall (z = -roomD*0.5 + 0.08)
    const cc = document.createElement("canvas");
    cc.width = 512;
    cc.height = 320;
    const cctx = cc.getContext("2d")!;
    cctx.fillStyle = "#8c6743";
    cctx.fillRect(0, 0, 512, 320);
    cctx.strokeStyle = "#3f2d1c";
    cctx.lineWidth = 18;
    cctx.strokeRect(9, 9, 494, 302);

    // Pinned paper notices
    const drawNote = (x: number, y: number, w: number, h: number, title: string, lines: string[]) => {
      cctx.fillStyle = "#efe6cf";
      cctx.fillRect(x, y, w, h);
      cctx.fillStyle = "#b33c2e";
      cctx.beginPath(); cctx.arc(x + w * 0.5, y + 10, 5, 0, Math.PI * 2); cctx.fill();
      cctx.fillStyle = "#221e18";
      cctx.font = "bold 15px monospace";
      cctx.fillText(title, x + 10, y + 30);
      cctx.font = "13px sans-serif";
      lines.forEach((ln, idx) => cctx.fillText(ln, x + 10, y + 52 + idx * 20));
    };

    drawNote(28, 30, 210, 125, "WEATHER & SOIL", [
      "Sky: Overcast 2,400 ft",
      "Mud Pit: Soft / Damp",
      "VVSS Track Test: GO",
    ]);
    drawNote(262, 34, 220, 125, "BRIDGE RATING", [
      "East Stream Span: 40T",
      "M4A3(76)W Weight: 32.3T",
      "Status: CLEARED SAFE",
    ]);
    drawNote(45, 174, 420, 112, "DAILY RECON DISPATCH", [
      "• P-51D Mustang weather patrol aloft at 150 ft",
      "• Supply Truck #2 running depot road loop",
      "• OP-4 reporting clear visibility to NW Ridge",
    ]);

    const corkTex = new THREE.CanvasTexture(cc);
    corkTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.32, 0.08),
      new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    // Lift and offset slightly off the stone wall so nothing clips through the dispatch text
    board.position.set(-1.4, 1.92, -roomD * 0.5 + 0.16);
    this.group.add(board);

    // Side wooden radio bench along East wall
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.78, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x5c452f, roughness: 0.88 })
    );
    bench.position.set(3.35, 0.39, -1.3);
    bench.rotation.y = -Math.PI / 2;
    bench.castShadow = true;
    bench.receiveShadow = true;
    this.group.add(bench);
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
      spawn("/assets/interior/command_table.glb", 0, 0, -0.3, 0, 1.0),
      spawn("/assets/interior/oil_lamp.glb", 0.58, 0.79, -0.52, 0.4, 1.15),
      spawn("/assets/interior/field_radio.glb", 3.32, 0.78, -1.3, -Math.PI / 2, 1.1),
      spawn("/assets/interior/camp_stool.glb", -0.85, 0, 0.55, 0.4, 1.05),
      spawn("/assets/interior/camp_stool.glb", 0.9, 0, 0.52, -0.3, 1.05),
      spawn("/assets/models/scanned_crate.glb", -3.6, 0, -2.8, 0.25, 1.0),
      spawn("/assets/models/scanned_crate.glb", -3.5, 0.56, -2.85, -0.15, 0.88),
    ]);
  }

  private registerInteractables(roomD: number): void {
    const items: Omit<InteriorInteractable, "discovered">[] = [
      {
        id: "hq-map",
        promptLabel: "Inspect 1944 Aerial Recon Map",
        tag: "FIELD HQ • CARTOGRAPHY",
        title: "1944 Aerial Reconnaissance Map",
        summary:
          "Spread across the central oak table is a 1:25,000 grid survey showing our dirt road loop, stream bridge, ridge contours, and OP-4 sightlines.",
        funFact:
          "Unarmed P-51 and Spitfire photo-recon planes carried giant cameras instead of equipment so cartographers could print fresh maps overnight!",
        unlockManualId: "hq-recon-map",
        localPos: new THREE.Vector3(0, 0.95, -0.3),
        radius: 2.35,
      },
      {
        id: "hq-radio",
        promptLabel: "Inspect Vintage Field Radio",
        tag: "FIELD HQ • SIGNALS",
        title: "WWII Vacuum-Tube Field Transceiver",
        summary:
          "Tuned to OP-4 and our roving Sherman, this rugged portable radio let recon teams report bridge safety and road conditions across miles of hedgerows.",
        funFact:
          "Because vacuum tubes needed a moment to warm up, operators flipped the standby switch a few seconds before speaking.",
        unlockManualId: "hq-field-radio",
        localPos: new THREE.Vector3(3.2, 1.0, -1.3),
        radius: 2.2,
      },
      {
        id: "hq-board",
        promptLabel: "Read Proving Ground Dispatch Board",
        tag: "FIELD HQ • LOGISTICS",
        title: "Daily Weather & Bridge Tonnage Board",
        summary:
          "Lists today’s mud-pit test schedule, P-51 weather patrol altitude, and confirmation that the East Timber Bridge is rated for 40 tonnes (safe for our 33.6-tonne Sherman!).",
        funFact:
          "Army engineers stamped every temporary bridge with a bright yellow weight-class circle so tank drivers knew at a glance if it was safe.",
        unlockManualId: "hq-dispatch-board",
        localPos: new THREE.Vector3(-1.4, 1.4, -roomD * 0.5 + 0.3),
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
          new THREE.RingGeometry(0.22, 0.29, 24),
          new THREE.MeshBasicMaterial({ color: 0xf1c764, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(item.localPos).setY(item.localPos.y + 0.06);
        this.group.add(ring);
        this.markerRings.push(ring);
      }
    }
  }

  update(elapsed: number): void {
    // Subtle warm lantern flicker
    this.lanternLight.intensity = 13.6 + Math.sin(elapsed * 7.5) * 0.45 + Math.cos(elapsed * 13.0) * 0.25;
    this.markerRings.forEach((r, idx) => {
      const item = this.interactables[idx];
      if (item?.discovered) {
        (r.material as THREE.MeshBasicMaterial).color.setHex(0x6ad48b);
      }
      r.scale.setScalar(1 + Math.sin(elapsed * 3.2 + idx) * 0.1);
    });
  }
}
