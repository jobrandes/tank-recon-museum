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
    surface: "bridge" | "mud" | "road" | "stream" | "meadow"
  ): void {
    if (speedAbs < 0.7 || surface === "bridge") return;

    const rate = THREE.MathUtils.lerp(4, 24, THREE.MathUtils.clamp(speedAbs / 11, 0, 1));
    this.spawnAccum += dt * rate;

    const tint =
      surface === "road"
        ? 0xc8b28d
        : surface === "mud"
        ? 0x6f5a43
        : surface === "stream"
        ? 0xc9dbe0
        : 0x9ca186;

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
        puff.maxAge = 0.85 + Math.random() * 0.75;
        puff.startScale = 0.7 + Math.min(1.0, speedAbs / 10) * 0.9;
        puff.pos.set(
          tankPos.x - fx * 3.1 + rx * side * 1.38 + (Math.random() - 0.5) * 0.4,
          tankPos.y + 0.35 + Math.random() * 0.25,
          tankPos.z - fz * 3.1 + rz * side * 1.38 + (Math.random() - 0.5) * 0.4
        );
        puff.vel.set(
          -fx * (0.6 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.9,
          0.65 + Math.random() * 0.75,
          -fz * (0.6 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.9
        );
        puff.color.setHex(tint);
        puff.sprite.material.color.copy(puff.color);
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
      const scale = p.startScale + t * 2.9;
      p.sprite.scale.set(scale, scale, 1);
      p.sprite.material.opacity = (1 - t) * (1 - t) * 0.42;
    }
  }

  clear(): void {
    for (const p of this.puffs) {
      p.active = false;
      p.sprite.visible = false;
    }
  }
}
