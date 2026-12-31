/**
 * Multi-touch virtual thumbstick controller for iPhone/iPad & desktop touch preview.
 * Returns normalized analog steering/movement vectors: x in [-1,1], y in [-1,1] (+y = forward).
 */
export class VirtualThumbstick {
  x = 0;
  y = 0;
  private activePointerId: number | null = null;
  private maxRadius = 42;

  constructor(private zone: HTMLElement, private knob: HTMLElement) {
    zone.addEventListener("pointerdown", (e) => {
      if (this.activePointerId !== null) return;
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      this.updateFromEvent(e);
    });

    zone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.stopPropagation();
      this.updateFromEvent(e);
    });

    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.x = 0;
      this.y = 0;
      knob.style.transform = `translate(0px, 0px)`;
    };
    zone.addEventListener("pointerup", release);
    zone.addEventListener("pointercancel", release);
  }

  private updateFromEvent(e: PointerEvent): void {
    const rect = this.zone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(36, Math.min(rect.width, rect.height) * 0.36);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.x = dx / maxR;
    this.y = -dy / maxR; // pushing up = +1 forward
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  reset(): void {
    this.activePointerId = null;
    this.x = 0;
    this.y = 0;
    this.knob.style.transform = `translate(0px, 0px)`;
  }
}
