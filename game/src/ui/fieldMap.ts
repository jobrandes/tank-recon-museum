import { MINIMAP_EXTENT, type OpenWorld } from "../world/openWorld";

export interface FieldMapState {
  player: { x: number; z: number; yaw: number };
  vehicles: Array<{ x: number; z: number; label: string }>;
  target: { x: number; z: number; label: string; areaRadius?: number } | null;
  title: string;
  how: string;
}

/** Everything in the story sits inside this half-width, so the map crops to it and stays readable. */
const VIEW_HALF = 185;
const BASE_SIZE = 720;

const PLACES: ReadonlyArray<{ x: number; z: number; label: string }> = [
  { x: -14, z: -62, label: "Farmhouse HQ" },
  { x: 16, z: -98, label: "OP-4 lookout" },
  { x: 48, z: -32, label: "Supply depot" },
  { x: 88, z: 21, label: "East Timber Bridge" },
  { x: -148, z: 24, label: "Village" },
  { x: -88, z: -74, label: "Ridge" },
  { x: -52, z: 46, label: "Mud pit" },
  { x: -8, z: 94, label: "South clearing" },
  { x: -110, z: -20, label: "North Lane" },
];

/** Full-size map of the sector: where you are, where to go next, and the name of every place. */
export function createFieldMap(world: OpenWorld, getState: () => FieldMapState, onClose: () => void) {
  const backdrop = document.createElement("div");
  backdrop.id = "field-map-modal";
  backdrop.className = "modal-backdrop hidden";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", "Sector map");
  backdrop.innerHTML = `
    <div class="modal-card field-map-card">
      <div class="modal-header">
        <div>
          <span class="eyebrow">NEXT STEP</span>
          <h2 id="field-map-title"></h2>
          <p id="field-map-how" class="field-map-how"></p>
        </div>
        <button id="field-map-close" class="icon-btn large" title="Close map" aria-label="Close map">✕</button>
      </div>
      <canvas id="field-map-canvas" width="${BASE_SIZE}" height="${BASE_SIZE}"></canvas>
      <div class="field-map-key">
        <span><i class="key-you"></i>You</span>
        <span><i class="key-next"></i>Next step</span>
        <span><i class="key-vehicle"></i>Vehicle</span>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  const canvas = backdrop.querySelector("#field-map-canvas") as HTMLCanvasElement;
  const titleEl = backdrop.querySelector("#field-map-title") as HTMLHeadingElement;
  const howEl = backdrop.querySelector("#field-map-how") as HTMLParagraphElement;
  const ctx = canvas.getContext("2d")!;
  let base: HTMLCanvasElement | null = null;

  const toMap = (x: number, z: number): [number, number] => [
    ((x / VIEW_HALF) * 0.5 + 0.5) * BASE_SIZE,
    ((z / VIEW_HALF) * 0.5 + 0.5) * BASE_SIZE,
  ];

  const text = (s: string, x: number, y: number, color: string, size: number) => {
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(16,20,14,0.85)";
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  };

  const draw = () => {
    base ??= world.bakeMinimapCanvas(420);
    const st = getState();
    titleEl.textContent = st.title;
    howEl.textContent = st.how;
    const srcHalf = (VIEW_HALF / MINIMAP_EXTENT) * 0.5 * base.width;
    const c = base.width / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(base, c - srcHalf, c - srcHalf, srcHalf * 2, srcHalf * 2, 0, 0, BASE_SIZE, BASE_SIZE);

    const pxPerM = BASE_SIZE / (VIEW_HALF * 2);
    if (st.target) {
      const [tx, ty] = toMap(st.target.x, st.target.z);
      const [px, py] = toMap(st.player.x, st.player.z);
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = "rgba(255,214,110,0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(tx, ty, st.target.areaRadius ? st.target.areaRadius * pxPerM : 13, 0, Math.PI * 2);
      ctx.fillStyle = st.target.areaRadius ? "rgba(255,207,92,0.3)" : "#ffcf5c";
      ctx.fill();
      ctx.strokeStyle = "#1b1f16";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    for (const v of st.vehicles) {
      const [vx, vy] = toMap(v.x, v.z);
      ctx.fillStyle = "#8fc7d6";
      ctx.strokeStyle = "#1b1f16";
      ctx.lineWidth = 2;
      ctx.fillRect(vx - 6, vy - 6, 12, 12);
      ctx.strokeRect(vx - 6, vy - 6, 12, 12);
      text(v.label, vx, vy + 22, "#c9e8f0", 14);
    }
    for (const p of PLACES) {
      const [x, y] = toMap(p.x, p.z);
      const isTarget = st.target && Math.hypot(st.target.x - p.x, st.target.z - p.z) < 22;
      text(p.label, x, y - 18, isTarget ? "#ffcf5c" : "#f4eedc", isTarget ? 21 : 18);
    }
    text("N", BASE_SIZE / 2, 24, "#f4eedc", 20);

    const [px, py] = toMap(st.player.x, st.player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI - st.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 12);
    ctx.lineTo(0, 6);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#1b1f16";
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  const close = () => {
    if (backdrop.classList.contains("hidden")) return;
    backdrop.classList.add("hidden");
    onClose();
  };
  backdrop.querySelector("#field-map-close")!.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  return {
    open(): void {
      draw();
      backdrop.classList.remove("hidden");
    },
    close,
    isOpen: () => !backdrop.classList.contains("hidden"),
  };
}
