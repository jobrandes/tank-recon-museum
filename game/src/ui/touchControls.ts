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
  private activeTouchId: number | null = null;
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
        // Ignore if capture is unsupported (iOS Safari edge cases)
      }

      const rect = zone.getBoundingClientRect();
      this.originX = e.clientX;
      this.originY = e.clientY;
      this.base.style.left = `${e.clientX - rect.left}px`;
      this.base.style.top = `${e.clientY - rect.top}px`;
      this.base.style.bottom = "auto";
      this.base.style.transform = "translate(-50%, -50%)";
      this.base.classList.add("is-active");
      this.updateFromClientPos(e.clientX, e.clientY);
    });

    // Track touch identifier for bulletproof iOS gesture cancellation cleanup
    zone.addEventListener(
      "touchstart",
      (e: TouchEvent) => {
        if (this.activeTouchId === null && e.changedTouches.length > 0) {
          this.activeTouchId = e.changedTouches[0].identifier;
        }
      },
      { passive: true }
    );

    // Listen on window so dragging outside the thumbstick ring keeps updating & releasing cleanly
    const onPointerMove = (e: PointerEvent) => {
      if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      this.updateFromClientPos(e.clientX, e.clientY);
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
      this.reset();
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!this.active && this.activePointerId === null && this.activeTouchId === null) return;
      if (e.touches.length === 0) {
        this.reset();
        return;
      }
      if (this.activeTouchId !== null) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.activeTouchId) {
            this.reset();
            return;
          }
        }
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    zone.addEventListener("lostpointercapture", onPointerEnd);
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("blur", () => this.reset());
    window.addEventListener("pagehide", () => this.reset());
    window.addEventListener("resize", () => this.reset());
    window.addEventListener("orientationchange", () => this.reset());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.reset();
    });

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

  private updateFromClientPos(clientX: number, clientY: number): void {
    let dx = clientX - this.originX;
    let dy = clientY - this.originY;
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
    const pid = this.activePointerId;
    this.activePointerId = null;
    this.activeTouchId = null;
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
    if (pid !== null) {
      try {
        if (this.zone.hasPointerCapture?.(pid)) {
          this.zone.releasePointerCapture(pid);
        }
      } catch {
        // Ignore
      }
    }
  }
}

/**
 * Unobstructed right-side drag-to-look pad with smooth velocity acceleration
 * and independent pointerId tracking so left-thumb movement never interrupts looking.
 */
export class VirtualLookPad {
  sensitivity = 1.0;
  invertY = false;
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

    const onPointerMove = (e: PointerEvent) => {
      if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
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
      const speedFactor = (1 + Math.min(pxPerMs * 0.85, 1.15)) * this.sensitivity;
      this.onLookDelta(dx, this.invertY ? -dy : dy, speedFactor);
    };

    const release = (e: PointerEvent) => {
      if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
      const pid = this.activePointerId;
      const wasTap = this.movedDist <= 10 && Math.hypot(e.clientX - this.startX, e.clientY - this.startY) <= 10;
      const cx = e.clientX;
      const cy = e.clientY;
      this.activePointerId = null;
      try {
        if (pad.hasPointerCapture?.(pid)) {
          pad.releasePointerCapture(pid);
        }
      } catch {
        // Ignore
      }
      if (wasTap && this.onTap) {
        this.onTap(cx, cy);
      }
    };

    const clearStale = () => {
      const pid = this.activePointerId;
      this.activePointerId = null;
      if (pid !== null) {
        try {
          if (pad.hasPointerCapture?.(pid)) {
            pad.releasePointerCapture(pid);
          }
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    pad.addEventListener("lostpointercapture", release);
    window.addEventListener("touchend", (e) => {
      if (e.touches.length === 0) clearStale();
    }, { passive: true });
    window.addEventListener("touchcancel", clearStale, { passive: true });
    window.addEventListener("blur", clearStale);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearStale();
    });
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
