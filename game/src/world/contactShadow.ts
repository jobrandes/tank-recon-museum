import * as THREE from "three";

let sharedShadowTex: THREE.CanvasTexture | null = null;

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, "rgba(10, 12, 8, 0.78)");
  grad.addColorStop(0.45, "rgba(12, 14, 10, 0.42)");
  grad.addColorStop(0.78, "rgba(12, 14, 10, 0.14)");
  grad.addColorStop(1, "rgba(12, 14, 10, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(c);
  return sharedShadowTex;
}

/**
 * Creates a soft oval contact-shadow plane placed flush under vehicles,
 * soldiers, crates, or barrels so nothing ever appears to float.
 */
export function makeContactShadow(
  radiusX: number,
  radiusZ: number,
  opacity = 0.56,
  yOffset = 0.032
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = yOffset;
  mesh.renderOrder = 1;
  mesh.name = "ContactShadow";
  return mesh;
}

export interface WheelRig {
  spinNodes: THREE.Object3D[];
  steerNodes: THREE.Object3D[];
}

/**
 * Discovers separate rotatable wheel / bogie / tire / sprocket child nodes
 * (either procedurally tagged via `userData.wheelSpin` / `userData.wheelSteer`
 * or named in a split Blender GLB export). Safely returns empty arrays for
 * single-mesh merged GLBs so vehicles never crash.
 */
export function collectWheelNodes(root: THREE.Object3D): WheelRig {
  const spinNodes: THREE.Object3D[] = [];
  const steerNodes: THREE.Object3D[] = [];
  const wheelNameRe = /(wheel|tire|tyre|bogie|sprocket|idler)/i;
  const ignoreNameRe = /spare/i;
  const steerNameRe = /^(steer_|front.*steer)/i;

  root.traverse((obj) => {
    if (ignoreNameRe.test(obj.name)) return;
    if (obj.userData?.wheelSteer || steerNameRe.test(obj.name)) {
      steerNodes.push(obj);
    } else if (obj.userData?.wheelSpin) {
      spinNodes.push(obj);
    } else if (obj instanceof THREE.Mesh && wheelNameRe.test(obj.name)) {
      spinNodes.push(obj);
    }
  });

  return { spinNodes, steerNodes };
}
