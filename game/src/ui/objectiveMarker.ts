import * as THREE from "three";

export interface ObjectiveMarkerInput {
  visible: boolean;
  label: string;
  x: number;
  y: number;
  z: number;
  distance: number;
  insideArea: boolean;
}

/** Floating marker over the next step. Slides to the screen edge with an arrow when it is off-screen. */
export function createObjectiveMarker() {
  const el = document.createElement("div");
  el.id = "objective-marker";
  el.className = "objective-marker hidden";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML =
    '<span class="objective-marker-arrow"></span><span class="objective-marker-dot"></span><span class="objective-marker-label"></span>';
  document.body.appendChild(el);
  const arrow = el.querySelector(".objective-marker-arrow") as HTMLSpanElement;
  const label = el.querySelector(".objective-marker-label") as HTMLSpanElement;
  const v = new THREE.Vector3();
  let lastText = "";

  return {
    update(camera: THREE.Camera, input: ObjectiveMarkerInput, width: number, height: number): void {
      if (!input.visible) {
        el.classList.add("hidden");
        return;
      }
      el.classList.remove("hidden");

      v.set(input.x, input.y, input.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > 0;
      v.set(input.x, input.y, input.z).project(camera);
      const nx = behind ? -v.x : v.x;
      const ny = behind ? -v.y : v.y;

      const compact = height < 480;
      const padX = compact ? 84 : 96;
      const padTop = compact ? 92 : 120;
      const padBottom = compact ? 92 : 236;
      // The compact minimap sits mid-right, so stop short of it
      const padRight = compact ? 236 : padX;
      let px = (nx * 0.5 + 0.5) * width;
      let py = (-ny * 0.5 + 0.5) * height;
      const off =
        behind || px < padX || px > width - padRight || py < padTop || py > height - padBottom;

      if (off) {
        const cx = (padX + width - padRight) / 2;
        const cy = (padTop + height - padBottom) / 2;
        let dx = px - cx;
        let dy = py - cy;
        if (behind && Math.abs(dx) < 40) dx = dx < 0 ? -40 : 40;
        const sx = (width - padX - padRight) / 2 / Math.max(1, Math.abs(dx));
        const sy = (height - padTop - padBottom) / 2 / Math.max(1, Math.abs(dy));
        const s = behind ? Math.min(sx, sy) : Math.min(1, sx, sy);
        dx *= s;
        dy *= s;
        px = cx + dx;
        py = cy + dy;
        arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      }
      el.classList.toggle("offscreen", off);
      el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;

      const text = input.insideArea
        ? "Search this area"
        : `${input.label} · ${Math.round(input.distance)} m`;
      if (text !== lastText) {
        label.textContent = text;
        lastText = text;
      }
    },
  };
}
