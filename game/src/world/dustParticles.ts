import * as THREE from "three";

interface Puff {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  color: THREE.Color;
  sprite: THREE.Sprite;
}

/**
 * Lightweight pooled dust plume system behind left & right tank tracks.
 */
export class DustParticles {
  readonly group = new THREE.Group();
  private puffs: Puff[] = [];
  private spawnAccum = 0;

  constructor(poolSize = 90) {
    this.group.name = "TrackDustPlumes";

    // Soft radial canvas puff texture
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,255,255,0.68)");
    grad.addColorStop(0.55, "rgba(240,232,215,0.32)");
    grad.addColorStop(1, "rgba(240,232,215,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);

    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0xb7a588,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.puffs.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1.2,
        startScale: 0.9,
        color: new THREE.Color(0xb7a588),
        sprite,
      });
    }
  }

  emitFromTracks(
    dt: number,
    tankPos: THREE.Vector3,
    headingRad: number,
    speedAbs: number,
    surface: "bridge" | "mud" | "road" | "stream" | "meadow",
    wheelHalfWidth = 1.38,
    rearOffset = 3.1
  ): void {
    if (speedAbs < 0.7 || surface === "bridge") return;

    // Richer dust plumes at higher off-road speeds (dirt/mud/meadow vs softer cobblestone spray)
    const speedFactor = THREE.MathUtils.clamp(speedAbs / 12, 0, 1.35);
    const surfaceRate =
      surface === "mud" ? 1.25 : surface === "road" ? 0.92 : surface === "stream" ? 1.15 : 1.08;
    const rate = THREE.MathUtils.lerp(4.5, 28, Math.min(1, speedFactor)) * surfaceRate;
    this.spawnAccum += dt * rate;

    const tint =
      surface === "road"
        ? 0xcab591
        : surface === "mud"
        ? 0x67523b
        : surface === "stream"
        ? 0xd2e2e8
        : 0x9aa07f;

    const baseOpacity =
      surface === "mud" ? 0.5 : surface === "road" ? 0.38 : surface === "stream" ? 0.34 : 0.44;

    const fx = Math.sin(headingRad);
    const fz = Math.cos(headingRad);
    const rx = Math.cos(headingRad);
    const rz = -Math.sin(headingRad);

    while (this.spawnAccum >= 1) {
      this.spawnAccum -= 1;
      for (const side of [-1, 1]) {
        const puff = this.puffs.find((p) => !p.active);
        if (!puff) break;
        puff.active = true;
        puff.age = 0;
        puff.maxAge = 0.8 + Math.random() * 0.85;
        puff.startScale = 0.62 + Math.min(1.15, speedAbs / 10) * 0.95;
        puff.pos.set(
          tankPos.x - fx * rearOffset + rx * side * wheelHalfWidth + (Math.random() - 0.5) * 0.36,
          tankPos.y + 0.3 + Math.random() * 0.22,
          tankPos.z - fz * rearOffset + rz * side * wheelHalfWidth + (Math.random() - 0.5) * 0.36
        );
        puff.vel.set(
          -fx * (0.7 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.85,
          0.58 + Math.random() * 0.72,
          -fz * (0.7 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.85
        );
        puff.color.setHex(tint);
        puff.sprite.material.color.copy(puff.color);
        puff.sprite.userData.baseOpacity = baseOpacity;
        puff.sprite.visible = true;
      }
    }
  }

  update(dt: number): void {
    for (const p of this.puffs) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.y *= 0.96;
      p.sprite.position.copy(p.pos);
      const scale = p.startScale + t * 3.1;
      p.sprite.scale.set(scale, scale, 1);
      const baseOp = (p.sprite.userData.baseOpacity as number | undefined) ?? 0.42;
      p.sprite.material.opacity = (1 - t) * (1 - t) * baseOp;
    }
  }

  clear(): void {
    for (const p of this.puffs) {
      p.active = false;
      p.sprite.visible = false;
    }
  }
}
