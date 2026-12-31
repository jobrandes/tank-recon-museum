import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { buildProvingGroundProps } from "./provingGround";

export type LightingPreset = "overcast" | "golden" | "hangar";
export type GraphicsQuality = "low" | "medium" | "high";

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export class SceneManager {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly museumGroup = new THREE.Group();

  private sunLight: THREE.DirectionalLight;
  private sunOffset = new THREE.Vector3(10, 14, 9);
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private pmrem: THREE.PMREMGenerator;
  private hdriEnv: THREE.Texture | null = null;
  private defaultGoal: CameraGoal;
  private activeGoal: CameraGoal | null = null;
  private resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#2a2f2a");
    this.scene.fog = new THREE.FogExp2("#3b3f37", 0.018);

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.15, 420);
    this.camera.position.set(7.8, 3.8, 8.2);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 28;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.target.set(0, 1.85, 0);
    this.controls.update();

    this.defaultGoal = {
      position: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };

    // Cancel camera tween if the user starts dragging manually
    this.controls.addEventListener("start", () => {
      this.activeGoal = null;
    });

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();

    this.hemiLight = new THREE.HemisphereLight(0xd9e4ec, 0x5c5040, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 18;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight(0x9fb8d4, 0.65);
    this.fillLight.position.set(-9, 6, -8);
    this.scene.add(this.fillLight);

    this.buildDioramaPad();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(canvas);
  }

  private buildDioramaPad(): void {
    const texLoader = new THREE.TextureLoader();
    const repeat = 7.5;

    const loadTex = (url: string, isColor: boolean) => {
      const t = texLoader.load(url);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const diff = loadTex("/assets/textures/gravel_dirt/diff.jpg", true);
    const rough = loadTex("/assets/textures/gravel_dirt/rough.jpg", false);
    const normal = loadTex("/assets/textures/gravel_dirt/nor_gl.jpg", false);

    // Expanded Mini Proving Ground dirt/gravel pad
    const padGeo = new THREE.CylinderGeometry(11.8, 12.2, 0.36, 96);
    const topMat = new THREE.MeshStandardMaterial({
      map: diff,
      roughnessMap: rough,
      normalMap: normal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.94,
      metalness: 0.02,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x2b2926,
      roughness: 0.85,
      metalness: 0.08,
    });
    const pad = new THREE.Mesh(padGeo, [sideMat, topMat, sideMat]);
    pad.position.y = -0.18;
    pad.receiveShadow = true;
    this.museumGroup.add(pad);

    // Subtle center inspection circle etched on ground pad
    const centerRingGeo = new THREE.RingGeometry(4.55, 4.68, 96);
    centerRingGeo.rotateX(-Math.PI / 2);
    const centerRingMat = new THREE.MeshStandardMaterial({
      color: 0x9b8c6d,
      roughness: 0.9,
      metalness: 0.05,
      transparent: true,
      opacity: 0.28,
    });
    const centerRing = new THREE.Mesh(centerRingGeo, centerRingMat);
    centerRing.position.y = 0.004;
    centerRing.receiveShadow = true;
    this.museumGroup.add(centerRing);

    // Outer proving ground plinth border
    const ringGeo = new THREE.TorusGeometry(11.95, 0.11, 16, 128);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x4b473e,
      roughness: 0.56,
      metalness: 0.34,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -0.02;
    ring.receiveShadow = true;
    this.museumGroup.add(ring);

    // Distant muted field surrounding the proving ground pad
    const floorGeo = new THREE.CircleGeometry(110, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x292d25,
      roughness: 1.0,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    this.museumGroup.add(floor);

    // Add grounded supply crates, jerry cans, marker post, rocks, and grass tufts
    this.museumGroup.add(buildProvingGroundProps(this.scene));
    this.scene.add(this.museumGroup);
  }

  /** Adjust rendering quality dynamically from Settings. */
  applyQuality(quality: GraphicsQuality): void {
    const dpr = window.devicePixelRatio || 1;
    if (quality === "low") {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (quality === "medium") {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.handleResize();
  }

  async loadHDRI(url: string): Promise<void> {
    const loader = new RGBELoader();
    const hdr = await loader.loadAsync(url);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    this.hdriEnv = this.pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    this.applyPreset("golden");
  }

  applyPreset(preset: LightingPreset): void {
    if (preset === "overcast") {
      this.scene.environment = this.hdriEnv;
      this.scene.environmentIntensity = 1.0;
      this.scene.background = this.hdriEnv ?? new THREE.Color("#4d534a");
      this.scene.backgroundBlurriness = 0.28;
      this.scene.backgroundIntensity = 0.85;
      this.scene.fog = new THREE.FogExp2("#7b8473", 0.0052);
      this.sunLight.color.set("#f6f2e8");
      this.sunLight.intensity = 2.0;
      this.sunOffset.set(16, 22, 14);
      this.sunLight.position.copy(this.sunOffset);
      this.hemiLight.color.set("#e2ebf2");
      this.hemiLight.groundColor.set("#6b5c49");
      this.hemiLight.intensity = 0.92;
      this.fillLight.color.set("#b9cbe0");
      this.fillLight.intensity = 0.65;
      this.renderer.toneMappingExposure = 1.02;
    } else if (preset === "golden") {
      this.scene.environment = this.hdriEnv;
      this.scene.environmentIntensity = 0.8;
      this.scene.background = new THREE.Color("#6b543b");
      this.scene.fog = new THREE.FogExp2("#8a6642", 0.0058);
      this.sunLight.color.set("#ffbe73");
      this.sunLight.intensity = 3.8;
      this.sunOffset.set(26, 7.8, 12);
      this.sunLight.position.copy(this.sunOffset);
      this.hemiLight.color.set("#ffd19c");
      this.hemiLight.groundColor.set("#3a2f22");
      this.hemiLight.intensity = 0.72;
      this.fillLight.color.set("#779bc4");
      this.fillLight.intensity = 0.9;
      this.renderer.toneMappingExposure = 1.1;
    } else {
      // Museum Hangar
      this.scene.environment = this.hdriEnv;
      this.scene.environmentIntensity = 0.48;
      this.scene.background = new THREE.Color("#171918");
      this.scene.fog = new THREE.FogExp2("#171918", 0.008);
      this.sunLight.color.set("#fff6e9");
      this.sunLight.intensity = 2.6;
      this.sunOffset.set(9, 24, 11);
      this.sunLight.position.copy(this.sunOffset);
      this.hemiLight.color.set("#dfe4e6");
      this.hemiLight.groundColor.set("#262420");
      this.hemiLight.intensity = 0.45;
      this.fillLight.color.set("#d8c298");
      this.fillLight.intensity = 0.95;
      this.renderer.toneMappingExposure = 1.1;
    }
  }

  setDefaultCameraFromBox(box: THREE.Box3): void {
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const radius = size.length() * 0.5;
    const dist = Math.max(9.8, radius * 2.4);
    this.defaultGoal = {
      position: new THREE.Vector3(center.x + dist * 0.68, center.y + dist * 0.34, center.z + dist * 0.72),
      target: new THREE.Vector3(center.x, center.y * 0.92, center.z),
    };
    this.camera.position.copy(this.defaultGoal.position);
    this.controls.target.copy(this.defaultGoal.target);
    this.controls.update();
  }

  focusOn(target: THREE.Vector3, offset: THREE.Vector3): void {
    this.activeGoal = {
      position: target.clone().add(offset),
      target: target.clone(),
    };
  }

  resetCamera(): void {
    this.activeGoal = {
      position: this.defaultGoal.position.clone(),
      target: this.defaultGoal.target.clone(),
    };
  }

  /** Follow the driving tank with the shadow-casting directional sun so shadows stay crisp anywhere. */
  followShadowTarget(pos: THREE.Vector3): void {
    this.sunLight.target.position.copy(pos);
    this.sunLight.position.copy(pos).add(this.sunOffset);
  }

  renderOnly(): void {
    this.renderer.render(this.scene, this.camera);
  }

  update(dt: number): void {
    if (this.activeGoal) {
      const alpha = 1 - Math.exp(-5.2 * dt);
      this.camera.position.lerp(this.activeGoal.position, alpha);
      this.controls.target.lerp(this.activeGoal.target, alpha);
      if (
        this.camera.position.distanceTo(this.activeGoal.position) < 0.03 &&
        this.controls.target.distanceTo(this.activeGoal.target) < 0.03
      ) {
        this.activeGoal = null;
      }
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize(): void {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
