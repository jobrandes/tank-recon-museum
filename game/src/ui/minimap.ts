import { OpenWorld, WORLD_HALF } from "../world/openWorld";

/**
 * Circular tactical/park-ranger minimap & compass rendered on a 2D canvas.
 */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private baseMap: HTMLCanvasElement;
  private size: number;

  constructor(private canvas: HTMLCanvasElement, private world: OpenWorld) {
    this.size = canvas.width;
    this.ctx = canvas.getContext("2d")!;
    this.baseMap = world.bakeMinimapCanvas(this.size);
  }

  private worldToMap(wx: number, wz: number): [number, number] {
    const scale = WORLD_HALF * 0.88;
    const x = ((wx / scale) * 0.5 + 0.5) * this.size;
    const y = ((wz / scale) * 0.5 + 0.5) * this.size;
    return [x, y];
  }

  render(tankX: number, tankZ: number, headingRad: number): void {
    const ctx = this.ctx;
    const s = this.size;
    const r = s * 0.5;

    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.clip();

    // Base pre-baked countryside terrain, stream & dirt road
    ctx.drawImage(this.baseMap, 0, 0);

    // Subtle concentric range rings
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.arc(r, r, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Discovery markers
    for (const m of this.world.markers) {
      const [mx, my] = this.worldToMap(m.x, m.z);
      ctx.beginPath();
      ctx.arc(mx, my, m.discovered ? 4.2 : 5.2, 0, Math.PI * 2);
      ctx.fillStyle = m.discovered ? "#6ad48b" : "#f1c764";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#141814";
      ctx.stroke();
    }

    // Tank directional arrow
    const [tx, ty] = this.worldToMap(tankX, tankZ);
    ctx.save();
    ctx.translate(tx, ty);
    // In canvas, +Y is down (+Z world), so heading=0 points straight down!
    ctx.rotate(-headingRad);
    ctx.beginPath();
    ctx.moveTo(0, 8.5);
    ctx.lineTo(-5.5, -6.5);
    ctx.lineTo(0, -3.5);
    ctx.lineTo(5.5, -6.5);
    ctx.closePath();
    ctx.fillStyle = "#fff6de";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#181a14";
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Outer brass compass ring + cardinal labels
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(216,180,108,0.62)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#f3efe6";
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", r, 11);
    ctx.fillText("S", r, s - 11);
    ctx.fillText("W", 11, r);
    ctx.fillText("E", s - 11, r);
  }
}
