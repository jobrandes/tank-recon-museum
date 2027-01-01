import { OpenWorld, MINIMAP_EXTENT } from "../world/openWorld";
import type { ManagedVehicle, VehicleId } from "../vehicles/vehicleManager";

export interface MinimapMissionGuidance {
  activeTarget: { x: number; z: number } | null;
  searchAreas?: Array<{ x: number; z: number; radius: number }>;
  completedLeads?: Array<{ x: number; z: number }>;
  elapsed?: number;
}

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
    const x = ((wx / MINIMAP_EXTENT) * 0.5 + 0.5) * this.size;
    const y = ((wz / MINIMAP_EXTENT) * 0.5 + 0.5) * this.size;
    return [x, y];
  }

  render(
    vehicles: ManagedVehicle[],
    activeVehicleId: VehicleId | null,
    footState?: { x: number; z: number; yaw: number; insideHq: boolean },
    guidance?: MinimapMissionGuidance
  ): void {
    const ctx = this.ctx;
    const s = this.size;
    const r = s * 0.5;
    const t = guidance?.elapsed ?? performance.now() * 0.001;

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

    // Broad clue search areas (default non-guided mode)
    if (guidance?.searchAreas && guidance.searchAreas.length > 0) {
      const pxPerMeter = (this.size * 0.5) / MINIMAP_EXTENT;
      for (const area of guidance.searchAreas) {
        const [ax, ay] = this.worldToMap(area.x, area.z);
        const areaR = Math.max(10, area.radius * pxPerMeter);
        ctx.save();
        ctx.beginPath();
        ctx.arc(ax, ay, areaR, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 207, 92, 0.16)";
        ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(255, 207, 92, 0.78)";
        ctx.stroke();
        ctx.restore();
      }
    }

    // Completed mission leads (dimmed emerald markers so players see what's done)
    if (guidance?.completedLeads) {
      for (const cl of guidance.completedLeads) {
        const [cx, cy] = this.worldToMap(cl.x, cl.z);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(106, 212, 139, 0.42)";
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = "rgba(106, 212, 139, 0.78)";
        ctx.stroke();
        ctx.restore();
      }
    }

    // Discovery markers (distinct square house icon for Village Crossroads!)
    for (const m of this.world.markers) {
      const [mx, my] = this.worldToMap(m.x, m.z);
      if (m.id === "village-crossroads") {
        ctx.save();
        ctx.translate(mx, my);
        ctx.fillStyle = m.discovered ? "#6ad48b" : "#f5c45e";
        ctx.strokeStyle = "#141814";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -5.8);
        ctx.lineTo(5.6, -1.2);
        ctx.lineTo(5.6, 4.8);
        ctx.lineTo(-5.6, 4.8);
        ctx.lineTo(-5.6, -1.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      ctx.beginPath();
      ctx.arc(mx, my, m.discovered ? 3.4 : 4.4, 0, Math.PI * 2);
      ctx.fillStyle = m.discovered ? "#6ad48b" : "#f1c764";
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "#141814";
      ctx.stroke();
    }

    // Draw all parked vehicles with distinct silhouettes
    for (const v of vehicles) {
      if (v.profile.id === activeVehicleId) continue;
      const [vx, vy] = this.worldToMap(v.pos.x, v.pos.z);
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(-v.heading);
      ctx.fillStyle = v.profile.colorHex;
      ctx.strokeStyle = "#141814";
      ctx.lineWidth = 1.3;
      if (v.profile.id === "sherman") {
        ctx.fillRect(-4.5, -5.8, 9, 11.6);
        ctx.strokeRect(-4.5, -5.8, 9, 11.6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 9.2);
        ctx.stroke();
      } else if (v.profile.id === "jeep") {
        ctx.fillRect(-3.0, -4.0, 6.0, 8.0);
        ctx.strokeRect(-3.0, -4.0, 6.0, 8.0);
      } else {
        ctx.fillRect(-3.6, -6.4, 7.2, 12.8);
        ctx.strokeRect(-3.6, -6.4, 7.2, 12.8);
      }
      ctx.restore();
    }

    // Active mission target diamond + pulsing ring (when inside minimap circle)
    let outOfRangeAngle: number | null = null;
    if (guidance?.activeTarget) {
      const [tx, ty] = this.worldToMap(guidance.activeTarget.x, guidance.activeTarget.z);
      const dx = tx - r;
      const dy = ty - r;
      const distPx = Math.hypot(dx, dy);
      if (distPx <= r - 11) {
        const pulse = (t * 1.45) % 1;
        const ringR = 5.5 + pulse * 10.5;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 214, 102, ${(1 - pulse) * 0.85})`;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Crisp rotated diamond
        ctx.beginPath();
        ctx.moveTo(0, -6.2);
        ctx.lineTo(5.6, 0);
        ctx.lineTo(0, 6.2);
        ctx.lineTo(-5.6, 0);
        ctx.closePath();
        ctx.fillStyle = "#ffcf5c";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#161914";
        ctx.stroke();
        ctx.restore();
      } else {
        outOfRangeAngle = Math.atan2(dy, dx);
      }
    }

    if (activeVehicleId) {
      const av = vehicles.find((v) => v.profile.id === activeVehicleId);
      if (av) {
        const [tx, ty] = this.worldToMap(av.pos.x, av.pos.z);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-av.heading);
        ctx.beginPath();
        ctx.moveTo(0, 8.8);
        ctx.lineTo(-5.8, -6.5);
        ctx.lineTo(0, -3.5);
        ctx.lineTo(5.8, -6.5);
        ctx.closePath();
        ctx.fillStyle = "#fff6de";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#181a14";
        ctx.stroke();
        ctx.restore();
      }
    } else if (footState) {
      // Draw walking Scout Figure icon + heading view cone
      const [fx, fy] = footState.insideHq
        ? this.worldToMap(-14, -76)
        : this.worldToMap(footState.x, footState.z);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(-footState.yaw);
      ctx.fillStyle = "rgba(130, 224, 255, 0.28)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 15, Math.PI * 0.28, Math.PI * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "#fff6de";
      ctx.strokeStyle = "#10181c";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx, fy - 2.0, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(fx - 3.9, fy + 1.1, 7.8, 4.8, 2.2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // Outer brass compass ring + cardinal labels
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.strokeStyle = activeVehicleId ? "rgba(216,180,108,0.78)" : "rgba(243,239,230,0.42)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Edge-clamped directional chevron on the minimap rim when target is out of range
    if (outOfRangeAngle !== null) {
      const rimR = r - 4.5;
      const cx = r + Math.cos(outOfRangeAngle) * rimR;
      const cy = r + Math.sin(outOfRangeAngle) * rimR;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(outOfRangeAngle);
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-4.8, -5.2);
      ctx.lineTo(-2.4, 0);
      ctx.lineTo(-4.8, 5.2);
      ctx.closePath();
      ctx.fillStyle = "#ffcf5c";
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "#141814";
      ctx.stroke();
      ctx.restore();
    }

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
