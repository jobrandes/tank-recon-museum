/**
 * Blocks accidental pinch-zoom, iOS gesture zoom, and multi-touch browser panning
 * across the canvas and non-scrollable HUD elements while keeping modal scrolling intact.
 */
export function installPinchZoomLock(): void {
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };

  document.addEventListener("gesturestart", preventGesture, { passive: false });
  document.addEventListener("gesturechange", preventGesture, { passive: false });
  document.addEventListener("gestureend", preventGesture, { passive: false });

  document.addEventListener(
    "touchstart",
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  document.addEventListener(
    "touchmove",
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest(".modal-card") || target.closest('input[type="range"]')) {
        return;
      }
      if (
        target.closest("#scene-canvas") ||
        target.closest("#touch-layer") ||
        target.closest("#hud-corner") ||
        target.closest("#story-tracker") ||
        target.closest("#compass-bar") ||
        target.closest("#prompt-stack") ||
        target.closest("#world-hud") ||
        target.closest("#bino-overlay") ||
        target.closest("#portrait-guard") ||
        target.closest("#title-screen")
      ) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Prevent trackpad / browser Ctrl+wheel zoom on the game viewport
  document.addEventListener(
    "wheel",
    (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

/**
 * Floating dynamic virtual thumbstick for mobile touchscreens.
 * - Covers the bottom-left 45% touch zone.
 * - Faint translucent ring at rest, snaps centered wherever the thumb touches down.
 * - Small neutral deadzone (~10%), smooth proportional analog curve (walk -> jog -> sprint).
 * - Independent pointerId tracking so it never interrupts the right-side look pad.
 */
export class VirtualThumbstick {
  x = 0;
  y = 0;
  magnitude = 0;
  active = false;

  private activePointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private readonly maxRadius = 52;
  private readonly deadzone = 0.1;

  constructor(
    private zone: HTMLElement,
    private base: HTMLElement,
    private knob: HTMLElement
  ) {
    zone.addEventListener("pointerdown", (e) => {
      if (this.activePointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      this.active = true;
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }

      const rect = zone.getBoundingClientRect();
      this.originX = e.clientX;
      this.originY = e.clientY;
      this.base.style.left = `${e.clientX - rect.left}px`;
      this.base.style.top = `${e.clientY - rect.top}px`;
      this.base.style.bottom = "auto";
      this.base.style.transform = "translate(-50%, -50%)";
      this.base.classList.add("is-active");
      this.updateFromEvent(e);
    });

    zone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.updateFromEvent(e);
    });

    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      try {
        if (zone.hasPointerCapture?.(e.pointerId)) {
          zone.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      this.reset();
    };
    zone.addEventListener("pointerup", release);
    zone.addEventListener("pointercancel", release);
    zone.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length > 1 || this.activePointerId !== null) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }

  private updateFromEvent(e: PointerEvent): void {
    let dx = e.clientX - this.originX;
    let dy = e.clientY - this.originY;
    const dist = Math.hypot(dx, dy);

    let nx = 0;
    let ny = 0;
    if (dist > 0.0001) {
      nx = dx / dist;
      ny = dy / dist;
    }

    const clampedDist = Math.min(dist, this.maxRadius);
    if (dist > this.maxRadius) {
      dx = nx * this.maxRadius;
      dy = ny * this.maxRadius;
    }

    const rawMag = clampedDist / this.maxRadius;
    if (rawMag <= this.deadzone) {
      this.x = 0;
      this.y = 0;
      this.magnitude = 0;
    } else {
      // Smooth proportional analog curve after ~10% deadzone
      const remapped = (rawMag - this.deadzone) / (1 - this.deadzone);
      const curved = Math.pow(remapped, 1.35);
      this.x = nx * curved;
      this.y = -ny * curved; // pushing up = +1 forward
      this.magnitude = curved;
    }

    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  reset(): void {
    this.activePointerId = null;
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.magnitude = 0;
    this.knob.style.transform = "translate(0px, 0px)";
    this.base.classList.remove("is-active");
    // Return faint translucent ring to resting spot in CSS
    this.base.style.left = "";
    this.base.style.top = "";
    this.base.style.bottom = "";
    this.base.style.transform = "";
  }
}

/**
 * Unobstructed right-side drag-to-look pad with smooth velocity acceleration
 * and independent pointerId tracking so left-thumb movement never interrupts looking.
 */
export class VirtualLookPad {
  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private lastTime = 0;
  private movedDist = 0;

  constructor(
    private pad: HTMLElement,
    private onLookDelta: (dx: number, dy: number, speedFactor: number) => void,
    private onTap?: (clientX: number, clientY: number) => void
  ) {
    pad.addEventListener("pointerdown", (e) => {
      if (this.activePointerId !== null) return;
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.lastTime = performance.now();
      this.movedDist = 0;
      try {
        pad.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
    });

    pad.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      const dtMs = Math.max(4, now - this.lastTime);
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.lastTime = now;
      this.movedDist += Math.hypot(dx, dy);

      // Smooth velocity-based acceleration for crisp small adjustments and fast turns
      const pxPerMs = Math.hypot(dx, dy) / dtMs;
      const speedFactor = 1 + Math.min(pxPerMs * 0.85, 1.15);
      this.onLookDelta(dx, dy, speedFactor);
    });

    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      try {
        if (pad.hasPointerCapture?.(e.pointerId)) {
          pad.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      const wasTap = this.movedDist <= 10 && Math.hypot(e.clientX - this.startX, e.clientY - this.startY) <= 10;
      const cx = e.clientX;
      const cy = e.clientY;
      this.activePointerId = null;
      if (wasTap && this.onTap) {
        this.onTap(cx, cy);
      }
    };
    pad.addEventListener("pointerup", release);
    pad.addEventListener("pointercancel", release);
    pad.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length > 1 || this.activePointerId !== null) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }
}
