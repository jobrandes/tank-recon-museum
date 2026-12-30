import * as THREE from "three";

interface Mark {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  active: boolean;
}

/**
 * Pooled ground track/tread impressions dropped behind left & right tank tracks
 * as the Sherman drives across dirt roads, mud pits, and meadows.
 */
export class TrackMarks {
  readonly group = new THREE.Group();
  private marks: Mark[] = [];
  private lastX = 0;
  private lastZ = 0;
  private hasLast = false;

  constructor(poolSize = 180) {
    this.group.name = "TankTrackMarks";

    // Crisp dual-cleat tread stamp CanvasTexture
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 64, 128);
    ctx.fillStyle = "rgba(38, 28, 18, 0.58)";
    for (let y = 8; y < 120; y += 22) {
      ctx.fillRect(6, y, 52, 11);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(0.68, 1.35);
    geo.rotateX(-Math.PI / 2);

    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.marks.push({ mesh, age: 0, maxAge: 18, active: false });
    }
  }

  stampIfMoved(
    x: number,
    z: number,
    headingRad: number,
    pitchRad: number,
    rollRad: number,
    getHeight: (tx: number, tz: number) => number,
    surface: "bridge" | "mud" | "road" | "stream" | "meadow"
  ): void {
    if (surface === "bridge" || surface === "stream") return;
    if (!this.hasLast) {
      this.lastX = x;
      this.lastZ = z;
      this.hasLast = true;
      return;
    }
    const dist = Math.hypot(x - this.lastX, z - this.lastZ);
    if (dist < 1.15) return;
    this.lastX = x;
    this.lastZ = z;

    const rx = Math.cos(headingRad);
    const rz = -Math.sin(headingRad);
    const fx = Math.sin(headingRad);
    const fz = Math.cos(headingRad);
    const baseOpacity = surface === "mud" ? 0.72 : surface === "road" ? 0.48 : 0.34;

    for (const side of [-1, 1]) {
      // Reuse oldest slot if pool is full
      let slot = this.marks.find((m) => !m.active);
      if (!slot) {
        slot = this.marks.reduce((a, b) => (a.age > b.age ? a : b));
      }
      const mx = x - fx * 1.4 + rx * side * 1.38;
      const mz = z - fz * 1.4 + rz * side * 1.38;
      const my = getHeight(mx, mz) + 0.045;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 22;
      slot.mesh.position.set(mx, my, mz);
      slot.mesh.rotation.order = "YXZ";
      slot.mesh.rotation.set(pitchRad, headingRad, rollRad);
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = baseOpacity;
      slot.mesh.userData.baseOpacity = baseOpacity;
      slot.mesh.visible = true;
    }
  }

  update(dt: number): void {
    for (const m of this.marks) {
      if (!m.active) continue;
      m.age += dt;
      if (m.age >= m.maxAge) {
        m.active = false;
        m.mesh.visible = false;
        continue;
      }
      const fade = 1 - Math.max(0, (m.age - m.maxAge * 0.55) / (m.maxAge * 0.45));
      (m.mesh.material as THREE.MeshBasicMaterial).opacity =
        ((m.mesh.userData.baseOpacity as number) ?? 0.45) * fade;
    }
  }

  clear(): void {
    this.hasLast = false;
    for (const m of this.marks) {
      m.active = false;
      m.mesh.visible = false;
    }
  }
}
