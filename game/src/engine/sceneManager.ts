import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { buildProvingGroundProps } from "./provingGround";

export type LightingPreset = "overcast" | "golden" | "hangar" | "dawn";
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
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uZenithColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: number };
    uCloudOpacity: { value: number };
  };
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
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.25, 1450);
    this.camera.position.set(7.8, 3.8, 8.2);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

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
    this.sunLight.shadow.camera.far = 90;
    const d = 24;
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

    // Rich procedural sky dome (deep blue-slate zenith -> warm golden sunset horizon)
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color("#1c3f6e") },
      uMidColor: { value: new THREE.Color("#4f7ca8") },
      uHorizonColor: { value: new THREE.Color("#f3cc90") },
      uGroundColor: { value: new THREE.Color("#736853") },
      uSunDir: { value: new THREE.Vector3(0.86, 0.26, 0.42).normalize() },
      uSunColor: { value: new THREE.Color("#ffe2a8") },
      uSunGlow: { value: 1.0 },
      uCloudOpacity: { value: 0.34 },
    };
    const skyGeo = new THREE.SphereGeometry(980, 48, 24);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenithColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunGlow;
        uniform float uCloudOpacity;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;

          // Smooth multi-band atmospheric gradient (horizon -> mid-sky -> zenith)
          vec3 col;
          if (h >= 0.0) {
            float tMid = pow(clamp(h, 0.0, 1.0), 0.42);
            float tZen = pow(clamp(h, 0.0, 1.0), 0.85);
            vec3 lower = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.48, tMid));
            col = mix(lower, uZenithColor, smoothstep(0.18, 0.92, tZen));
          } else {
            col = mix(uHorizonColor * 0.92, uGroundColor, smoothstep(0.0, -0.35, h));
          }

          // Directional golden Mie scatter glow & crisp sun disc near horizon
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float wideGlow = pow(sunDot, 5.0) * 0.42 * uSunGlow;
          float innerGlow = pow(sunDot, 48.0) * 0.55 * uSunGlow;
          float sunDisc = smoothstep(0.9985, 0.9994, sunDot) * 1.6 * uSunGlow;
          col += uSunColor * (wideGlow + innerGlow + sunDisc) * smoothstep(-0.08, 0.06, h);

          // Soft wispy high-altitude clouds catching sunset gold
          if (h > 0.03 && uCloudOpacity > 0.01) {
            vec2 uv = dir.xz / (h + 0.16) * 1.45 + vec2(0.8, -0.4);
            float c = fbm(uv);
            float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.75, 1.0, h));
            vec3 cloudCol = mix(vec3(0.92, 0.93, 0.96), uSunColor * 1.08, pow(sunDot, 2.0) * 0.65 + 0.25);
            col = mix(col, cloudCol, cloudMask * uCloudOpacity);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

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
      this.skyDome.visible = true;
      this.skyUniforms.uZenithColor.value.set("#495d72");
      this.skyUniforms.uMidColor.value.set("#7c92a6");
      this.skyUniforms.uHorizonColor.value.set("#c7cfd4");
      this.skyUniforms.uGroundColor.value.set("#6b736c");
      this.skyUniforms.uSunColor.value.set("#eef2f6");
      this.skyUniforms.uSunGlow.value = 0.28;
      this.skyUniforms.uCloudOpacity.value = 0.55;
      this.sunOffset.set(32, 46, 26);
      this.skyUniforms.uSunDir.value.copy(this.sunOffset).normalize();

      this.scene.environment = this.hdriEnv;
      this.scene.environmentIntensity = 1.0;
      this.scene.background = new THREE.Color("#b4c0c7");
      this.scene.fog = new THREE.FogExp2("#b8c3c4", 0.0019);
      this.sunLight.color.set("#f6f2e8");
      this.sunLight.intensity = 2.0;
      this.sunLight.position.copy(this.sunOffset);
      this.hemiLight.color.set("#dbe8f2");
      this.hemiLight.groundColor.set("#6b5c49");
      this.hemiLight.intensity = 0.98;
      this.fillLight.color.set("#b9cbe0");
      this.fillLight.intensity = 0.72;
      this.renderer.toneMappingExposure = 1.02;
    } else if (preset === "golden") {
      this.skyDome.visible = true;
      this.skyUniforms.uZenithColor.value.set("#1d4172");
      this.skyUniforms.uMidColor.value.set("#5280ac");
      this.skyUniforms.uHorizonColor.value.set("#f3ce94");
      this.skyUniforms.uGroundColor.value.set("#73664f");
      this.skyUniforms.uSunColor.value.set("#ffe1a6");
      this.skyUniforms.uSunGlow.value = 1.0;
      this.skyUniforms.uCloudOpacity.value = 0.36;
      this.sunOffset.set(68, 22, 34);
      this.skyUniforms.uSunDir.value.copy(this.sunOffset).normalize();

      this.scene.environment = this.hdriEnv;
      this.scene.environmentIntensity = 0.84;
      this.scene.background = new THREE.Color("#a8b4be");
      // Soft atmospheric golden-blue horizon haze across the expanded 700 m Normandy world
      this.scene.fog = new THREE.FogExp2("#c8bba4", 0.00168);
      this.sunLight.color.set("#ffd59e");
      this.sunLight.intensity = 3.15;
      this.sunLight.position.copy(this.sunOffset);
      this.hemiLight.color.set("#92b7e0");
      this.hemiLight.groundColor.set("#5e5139");
      this.hemiLight.intensity = 0.9;
      this.fillLight.color.set("#7aa3d1");
      this.fillLight.intensity = 0.78;
      this.renderer.toneMappingExposure = 1.08;
    } else if (preset === "dawn") {
      this.skyDome.visible = true;
      this.skyUniforms.uZenithColor.value.set("#365985");
      this.skyUniforms.uMidColor.value.set("#7f9db9");
      this.skyUniforms.uHorizonColor.value.set("#f6ceb2");
      this.skyUniforms.uGroundColor.value.set("#6d6254");
      this.skyUniforms.uSunColor.value.set("#ffd9b8");
      this.skyUniforms.uSunGlow.value = 1.15;
      this.skyUniforms.uCloudOpacity.value = 0.28;
      this.sunOffset.set(82, 16, -24);
      this.skyUniforms.uSunDir.value.copy(this.sunOffset).normalize();

      this.scene.environment = this.hdriEnv;
      this.scene.environmentIntensity = 0.72;
      this.scene.background = new THREE.Color("#b8b5b9");
      this.scene.fog = new THREE.FogExp2("#d6c7bc", 0.0019);
      this.sunLight.color.set("#ffd8b5");
      this.sunLight.intensity = 2.65;
      this.sunLight.position.copy(this.sunOffset);
      this.hemiLight.color.set("#aac2dc");
      this.hemiLight.groundColor.set("#4f463a");
      this.hemiLight.intensity = 0.88;
      this.fillLight.color.set("#8ea8c7");
      this.fillLight.intensity = 0.82;
      this.renderer.toneMappingExposure = 1.04;
    } else {
      // Museum Hangar
      this.skyDome.visible = false;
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
    this.skyDome.position.copy(this.camera.position);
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
    this.skyDome.position.copy(this.camera.position);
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
