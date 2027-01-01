import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getTerrainHeight, type CircleCollider } from "./openWorld";
import { makeContactShadow } from "./contactShadow";
import { UNMARKED_DISCOVERIES } from "../data/phase3Dialogue";

/**
 * Physical, Box3-grounded 3D props for the 3 Missing Dispatch lead sites:
 *  - disc-depot-swallow (md.lead.mark): Supply crate + jerry can + white chalk swallow decal
 *  - disc-bridge-jeep   (md.lead.jeep): Abandoned/tilted Willys Jeep near the creek bank
 *  - disc-north-wire    (md.lead.wire): Weathered fence posts + cleanly cut field telephone wire + flat stone
 *
 * Single source of truth: every prop anchors to UNMARKED_DISCOVERIES coordinates, and
 * getLeadWorldPos() returns the exact rendered group world position for the beacon,
 * compass, minimap, and interaction prompt.
 */
export class LeadPropsSystem {
  readonly group = new THREE.Group();
  private readonly anchors = new Map<string, THREE.Group>();
  private readonly loader = new GLTFLoader();

  constructor(private readonly colliders: CircleCollider[]) {
    this.group.name = "MissingDispatchLeadProps";
    this.initAnchors();
  }

  getLeadWorldPos(discoveryId: string): THREE.Vector3 | null {
    const g = this.anchors.get(discoveryId);
    if (!g) return null;
    const out = new THREE.Vector3();
    g.getWorldPosition(out);
    return out;
  }

  private groundObject(obj: THREE.Object3D, targetHeight: number, sink = 0.025): THREE.Box3 {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const scale = targetHeight / Math.max(0.05, size.y);
    obj.scale.multiplyScalar(scale);
    obj.updateMatrixWorld(true);
    const scaled = new THREE.Box3().setFromObject(obj);
    const center = scaled.getCenter(new THREE.Vector3());
    obj.position.set(-center.x, -scaled.min.y - sink, -center.z);
    obj.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(obj);
  }

  private createChalkSwallowTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 256, 256);

    // Subtle dusty chalk halo
    ctx.strokeStyle = "rgba(248, 245, 236, 0.95)";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Stylized chalk swallow ("Hirondelle")
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(40, 128);
    ctx.quadraticCurveTo(96, 62, 134, 122);
    ctx.quadraticCurveTo(176, 64, 218, 120);
    ctx.stroke();

    // Body + forked swallow tail
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(106, 130);
    ctx.quadraticCurveTo(132, 148, 162, 128);
    ctx.stroke();

    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(118, 142);
    ctx.lineTo(74, 198);
    ctx.moveTo(128, 146);
    ctx.lineTo(102, 206);
    ctx.stroke();

    // Small head/beak flick
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(166, 118, 8, 0, Math.PI * 2);
    ctx.stroke();

    // Chalk cross-mark ("receipt" underline)
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(242, 238, 224, 0.72)";
    ctx.beginPath();
    ctx.moveTo(76, 222);
    ctx.lineTo(186, 218);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createFallbackCrate(parent: THREE.Group): THREE.Box3 {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f573b, roughness: 0.92 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.78, metalness: 0.35 });
    const crate = new THREE.Group();
    crate.name = "LeadCrateFallback";
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.86, 0.92), woodMat);
    body.position.y = 0.43;
    body.castShadow = true;
    body.receiveShadow = true;
    crate.add(body);

    for (const sx of [-0.42, 0.42]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.94), bandMat);
      band.position.set(sx, 0.43, 0);
      crate.add(band);
    }
    parent.add(crate);
    return new THREE.Box3().setFromObject(crate);
  }

  private addChalkDecalToCrate(parent: THREE.Group, crateBox: THREE.Box3): void {
    const size = crateBox.getSize(new THREE.Vector3());
    const center = crateBox.getCenter(new THREE.Vector3());
    const tex = this.createChalkSwallowTexture();
    const decalMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const planeSize = Math.min(size.x, size.y) * 0.78;
    const geo = new THREE.PlaneGeometry(planeSize, planeSize);

    // Mount on BOTH opposing faces so the white chalk swallow is visible from every approach
    const frontDecal = new THREE.Mesh(geo, decalMat);
    frontDecal.position.set(center.x, center.y + size.y * 0.04, crateBox.max.z + 0.018);
    parent.add(frontDecal);

    const backDecal = new THREE.Mesh(geo, decalMat);
    backDecal.position.set(center.x, center.y + size.y * 0.04, crateBox.min.z - 0.018);
    backDecal.rotation.y = Math.PI;
    parent.add(backDecal);
  }

  private buildCutWireDiorama(parent: THREE.Group): void {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4732, roughness: 0.94 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7d7a72, roughness: 0.92 });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x222522, roughness: 0.65, metalness: 0.4 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xc9a75c, roughness: 0.75 });

    // Contact shadow
    parent.add(makeContactShadow(1.9, 1.0, 0.44, 0.04));

    // Two weathered wooden fence / signal posts bracketing the cut wire gap
    for (const [px, tilt] of [
      [-1.15, -0.05],
      [1.15, 0.08],
    ] as const) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.48, 8), postMat);
      post.position.set(px, 0.7, 0);
      post.rotation.z = tilt;
      post.castShadow = true;
      post.receiveShadow = true;
      parent.add(post);

      // Ceramic-style insulator ring near top
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10), tapeMat);
      ins.position.set(px + tilt * 0.4, 1.24, 0);
      parent.add(ins);
    }

    // Left dangling cleanly-cut field telephone wire end
    const leftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.12, 1.24, 0.02),
      new THREE.Vector3(-0.78, 0.92, 0.06),
      new THREE.Vector3(-0.46, 0.34, 0.08),
      new THREE.Vector3(-0.18, 0.06, 0.05),
    ]);
    const leftWire = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, 18, 0.018, 6, false), wireMat);
    leftWire.castShadow = true;
    parent.add(leftWire);

    // Right dangling cleanly-cut field telephone wire end
    const rightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.12, 1.24, -0.02),
      new THREE.Vector3(0.76, 0.88, 0.04),
      new THREE.Vector3(0.44, 0.28, 0.09),
      new THREE.Vector3(0.16, 0.06, 0.07),
    ]);
    const rightWire = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, 18, 0.018, 6, false), wireMat);
    rightWire.castShadow = true;
    parent.add(rightWire);

    // Flat stone concealing the cleanly trimmed wire ends
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), stoneMat);
    stone.scale.set(1.35, 0.42, 1.05);
    stone.position.set(0, 0.08, 0.08);
    stone.castShadow = true;
    stone.receiveShadow = true;
    parent.add(stone);

    // Small field-wire coil on the left ground for instant visual readability
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 16), wireMat);
    coil.rotation.x = Math.PI * 0.5;
    coil.position.set(-0.75, 0.05, 0.28);
    parent.add(coil);
  }

  private initAnchors(): void {
    const leadIds = ["disc-depot-swallow", "disc-bridge-jeep", "disc-north-wire"] as const;
    for (const id of leadIds) {
      const spec = UNMARKED_DISCOVERIES.find((d) => d.id === id);
      if (!spec) continue;
      const g = new THREE.Group();
      g.name = `LeadProp_${id}`;
      const gy = getTerrainHeight(spec.x, spec.z);
      g.position.set(spec.x, gy, spec.z);
      this.group.add(g);
      this.anchors.set(id, g);
    }

    // 1. md.lead.mark — Supply Crate + White Chalk Swallow Decal + Jerry Can
    const markGroup = this.anchors.get("disc-depot-swallow");
    if (markGroup) {
      markGroup.rotation.y = -0.52; // angle cleanly toward approaching player from HQ/road
      markGroup.add(makeContactShadow(1.25, 1.05, 0.52, 0.04));
      this.colliders.push({
        x: markGroup.position.x,
        z: markGroup.position.z,
        radius: 0.92,
        kind: "prop",
      });

      this.loader
        .loadAsync("/assets/models/scanned_crate.glb")
        .then((gltf) => {
          const crate = gltf.scene;
          const localBox = this.groundObject(crate, 0.94, 0.025);
          markGroup.add(crate);
          this.addChalkDecalToCrate(markGroup, localBox);
        })
        .catch(() => {
          const localBox = this.createFallbackCrate(markGroup);
          this.addChalkDecalToCrate(markGroup, localBox);
        });

      this.loader
        .loadAsync("/assets/models/ww2_jerry_can.glb?v=21")
        .then((gltf) => {
          const can = gltf.scene;
          this.groundObject(can, 0.48, 0.015);
          can.position.x += 0.88;
          can.position.z += 0.24;
          can.rotation.y = 0.6;
          markGroup.add(can);
        })
        .catch(() => {
          // Non-fatal optional companion prop
        });
    }

    // 2. md.lead.jeep — Overturned / Abandoned Willys Jeep lying on its side near the creek bank
    const jeepGroup = this.anchors.get("disc-bridge-jeep");
    if (jeepGroup) {
      jeepGroup.rotation.y = 0.85;
      jeepGroup.add(makeContactShadow(1.35, 2.35, 0.58, 0.05));
      this.colliders.push({
        x: jeepGroup.position.x,
        z: jeepGroup.position.z,
        radius: 1.7,
        kind: "prop",
      });

      // Dark mud/skid patch beneath the overturned jeep
      const skid = new THREE.Mesh(
        new THREE.PlaneGeometry(2.3, 4.8),
        new THREE.MeshBasicMaterial({
          color: 0x2c241b,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        })
      );
      skid.rotation.x = -Math.PI * 0.5;
      skid.position.set(0, 0.06, -0.75);
      jeepGroup.add(skid);

      const orientAndGroundOverturned = (jeep: THREE.Object3D) => {
        // Scale first so the rolled silhouette matches full Willys MB length/height
        this.groundObject(jeep, 1.85, 0);
        // Roll onto side (~73 deg) with slight nose-down pitch toward the creek bank
        jeep.rotation.z = 1.28;
        jeep.rotation.x = 0.12;
        jeep.updateMatrixWorld(true);
        // Re-run Box3 grounding AFTER rotation so the overturned side rests flush on terrain
        const rolledBox = new THREE.Box3().setFromObject(jeep);
        const rolledCenter = rolledBox.getCenter(new THREE.Vector3());
        jeep.position.x -= rolledCenter.x;
        jeep.position.y -= rolledBox.min.y + 0.07;
        jeep.position.z -= rolledCenter.z;
        jeep.updateMatrixWorld(true);
      };

      this.loader
        .loadAsync("/assets/vehicles/willys_jeep.glb")
        .then((gltf) => {
          const jeep = gltf.scene;
          orientAndGroundOverturned(jeep);
          jeepGroup.add(jeep);
        })
        .catch(() => {
          const fallback = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 1.1, 3.2),
            new THREE.MeshStandardMaterial({ color: 0x4b5336, roughness: 0.85 })
          );
          fallback.castShadow = true;
          fallback.receiveShadow = true;
          orientAndGroundOverturned(fallback);
          jeepGroup.add(fallback);
        });
    }

    // 3. md.lead.wire — Weathered Fence Posts + Cleanly Cut Field Telephone Wire + Flat Stone
    const wireGroup = this.anchors.get("disc-north-wire");
    if (wireGroup) {
      wireGroup.rotation.y = 0.25;
      this.buildCutWireDiorama(wireGroup);
      this.colliders.push({
        x: wireGroup.position.x - 1.1,
        z: wireGroup.position.z,
        radius: 0.28,
        kind: "prop",
      });
      this.colliders.push({
        x: wireGroup.position.x + 1.1,
        z: wireGroup.position.z,
        radius: 0.28,
        kind: "prop",
      });
    }
  }
}
