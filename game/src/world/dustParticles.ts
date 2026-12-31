import * as THREE from "three";

interface Puff {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  growScale: number;
  color: THREE.Color;
  sprite: THREE.Sprite;
}

/**
 * Lightweight pooled dust plume system behind left & right vehicle wheels/treads.
 */
export class DustParticles {
  readonly group = new THREE.Group();
  private puffs: Puff[] = [];
  private spawnAccumByKey = new Map<string, number>();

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
        startScale: 0.6,
        growScale: 1.8,
        color: new THREE.Color(0xb7a588),
        sprite,
      });
    }
  }

  emitFromTracks(
    dt: number,
    vehiclePos: THREE.Vector3,
    headingRad: number,
    signedSpeed: number,
    surface: "bridge" | "mud" | "road" | "stream" | "meadow",
    wheelHalfWidth = 1.38,
    rearOffset = 3.4,
    plumeScale = 1.0,
    emitterKey = "default"
  ): void {
    // Only emit trailing rear dust while driving forward so plumes never bloom across the hood/windshield
    if (signedSpeed < 0.7 || surface === "bridge") return;

    const speedAbs = signedSpeed;
    const speedFactor = THREE.MathUtils.clamp(speedAbs / 12, 0, 1.35);
    const surfaceRate =
      surface === "mud" ? 1.2 : surface === "road" ? 0.92 : surface === "stream" ? 1.1 : 1.0;
    const rate = THREE.MathUtils.lerp(4.2, 24, Math.min(1, speedFactor)) * surfaceRate;
    const accum = (this.spawnAccumByKey.get(emitterKey) ?? 0) + dt * rate;

    const tint =
      surface === "road"
        ? 0xcab591
        : surface === "mud"
        ? 0x67523b
        : surface === "stream"
        ? 0xd2e2e8
        : 0x9aa07f;

    const baseOpacity =
      surface === "mud" ? 0.46 : surface === "road" ? 0.34 : surface === "stream" ? 0.3 : 0.38;

    // Vehicle forward is +Z rotated by headingRad -> rear vector is (-fx, -fz)
    const fx = Math.sin(headingRad);
    const fz = Math.cos(headingRad);
    const rx = Math.cos(headingRad);
    const rz = -Math.sin(headingRad);

    let remaining = accum;
    while (remaining >= 1) {
      remaining -= 1;
      for (const side of [-1, 1]) {
        const puff = this.puffs.find((p) => !p.active);
        if (!puff) break;
        puff.active = true;
        puff.age = 0;
        puff.maxAge = 0.75 + Math.random() * 0.75;
        puff.startScale = (0.48 + Math.min(0.85, speedAbs / 14) * 0.48) * plumeScale;
        puff.growScale = 1.85 * plumeScale;
        const lateralJitter = (Math.random() - 0.5) * 0.22 * plumeScale;
        const rearJitter = Math.random() * 0.35 * plumeScale;
        puff.pos.set(
          vehiclePos.x - fx * (rearOffset + rearJitter) + rx * (side * wheelHalfWidth + lateralJitter),
          vehiclePos.y + 0.22 + Math.random() * 0.16 * plumeScale,
          vehiclePos.z - fz * (rearOffset + rearJitter) + rz * (side * wheelHalfWidth + lateralJitter)
        );
        const kickBack = (1.6 + speedAbs * 0.24 + Math.random() * 0.9) * Math.max(0.65, plumeScale);
        const splay = side * (0.18 + Math.random() * 0.32) * plumeScale;
        puff.vel.set(
          -fx * kickBack + rx * splay,
          (0.24 + Math.random() * 0.34) * Math.max(0.6, plumeScale),
          -fz * kickBack + rz * splay
        );
        puff.color.setHex(tint);
        puff.sprite.material.color.copy(puff.color);
        puff.sprite.userData.baseOpacity = baseOpacity;
        // Immediately sync transform & reset opacity so recycled sprites never flash at a stale position
        puff.sprite.position.copy(puff.pos);
        puff.sprite.scale.set(puff.startScale, puff.startScale, 1);
        puff.sprite.material.opacity = 0;
        puff.sprite.visible = true;
      }
    }
    this.spawnAccumByKey.set(emitterKey, remaining);
  }

  /** Emit crisp water spray & side-wake droplets when vehicles ford through the stream. */
  emitWaterSplash(
    dt: number,
    vehiclePos: THREE.Vector3,
    headingRad: number,
    speedAbs: number,
    wheelHalfWidth = 1.15,
    frontOffset = 1.4,
    splashScale = 1.0,
    emitterKey = "splash_default"
  ): void {
    if (speedAbs < 0.55) return;
    const speedFactor = THREE.MathUtils.clamp(speedAbs / 8.5, 0.15, 1.4);
    const rate = THREE.MathUtils.lerp(8, 30, Math.min(1, speedFactor));
    const key = `splash:${emitterKey}`;
    let remaining = (this.spawnAccumByKey.get(key) ?? 0) + dt * rate;

    const fx = Math.sin(headingRad);
    const fz = Math.cos(headingRad);
    const rx = Math.cos(headingRad);
    const rz = -Math.sin(headingRad);

    while (remaining >= 1) {
      remaining -= 1;
      for (const side of [-1, 1]) {
        const puff = this.puffs.find((p) => !p.active);
        if (!puff) break;
        puff.active = true;
        puff.age = 0;
        puff.maxAge = 0.42 + Math.random() * 0.34;
        puff.startScale = (0.34 + speedFactor * 0.32) * splashScale;
        puff.growScale = 1.25 * splashScale;
        const along = frontOffset * (0.25 + Math.random() * 0.75) - Math.random() * 0.8;
        puff.pos.set(
          vehiclePos.x + fx * along + rx * side * (wheelHalfWidth + 0.18),
          vehiclePos.y + 0.18 + Math.random() * 0.15,
          vehiclePos.z + fz * along + rz * side * (wheelHalfWidth + 0.18)
        );
        const outSpeed = (1.6 + speedFactor * 2.1 + Math.random() * 0.9) * Math.max(0.65, splashScale);
        const upSpeed = (1.55 + speedFactor * 1.65 + Math.random() * 0.7) * Math.max(0.65, splashScale);
        puff.vel.set(
          rx * side * outSpeed - fx * (speedAbs * 0.14),
          upSpeed,
          rz * side * outSpeed - fz * (speedAbs * 0.14)
        );
        puff.color.setHex(Math.random() > 0.35 ? 0xd5e3df : 0xaec2bf);
        puff.sprite.material.color.copy(puff.color);
        puff.sprite.userData.baseOpacity = 0.5;
        puff.sprite.position.copy(puff.pos);
        puff.sprite.scale.set(puff.startScale, puff.startScale, 1);
        puff.sprite.material.opacity = 0;
        puff.sprite.visible = true;
      }
    }
    this.spawnAccumByKey.set(key, remaining);
  }

  update(dt: number): void {
    const horizDrag = Math.exp(-1.2 * dt);
    const vertDrag = Math.exp(-0.9 * dt);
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
      p.vel.x *= horizDrag;
      p.vel.z *= horizDrag;
      p.vel.y *= vertDrag;
      p.sprite.position.copy(p.pos);
      const scale = p.startScale + t * p.growScale;
      p.sprite.scale.set(scale, scale, 1);
      const baseOp = (p.sprite.userData.baseOpacity as number | undefined) ?? 0.36;
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = (1 - t) * (1 - t);
      p.sprite.material.opacity = fadeIn * fadeOut * baseOp;
    }
  }

  clear(): void {
    this.spawnAccumByKey.clear();
    for (const p of this.puffs) {
      p.active = false;
      p.sprite.visible = false;
      p.sprite.material.opacity = 0;
    }
  }
}
