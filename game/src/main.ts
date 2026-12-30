import "./style.css";
import * as THREE from "three";
import { SceneManager, type LightingPreset } from "./engine/sceneManager";
import { TankController } from "./tank/tankController";
import { DriveController } from "./tank/driveController";
import { OpenWorld, getTerrainHeight } from "./world/openWorld";
import { DustParticles } from "./world/dustParticles";
import { TrackMarks } from "./world/trackMarks";
import { loadAssetCatalog, tryLoadOptionalAsset, type LoadedCatalogObject } from "./engine/assetCatalog";
import { Minimap } from "./ui/minimap";
import { SHERMAN_HOTSPOTS, type HotspotSpec } from "./data/shermanData";
import { RECON_MISSIONS, FIELD_MANUAL_ENTRIES, type ReconMission } from "./data/reconMissions";
import { SoundEngine } from "./audio/soundEngine";

const STORAGE_KEY = "sherman_recon_progress_v1";

interface SavedProgress {
  unlockedIds: string[];
  badgeEarned: boolean;
  bestScore: number;
  discoveredLandmarks: string[];
}

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      return {
        unlockedIds: parsed.unlockedIds ?? [],
        badgeEarned: Boolean(parsed.badgeEarned),
        bestScore: parsed.bestScore ?? 0,
        discoveredLandmarks: parsed.discoveredLandmarks ?? [],
      };
    }
  } catch {
    // Ignore storage issues
  }
  return { unlockedIds: [], badgeEarned: false, bestScore: 0, discoveredLandmarks: [] };
}

function saveProgress(p: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Ignore storage issues
  }
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById("scene-canvas") as HTMLCanvasElement;
  const hotspotLayer = document.getElementById("hotspot-layer")!;
  const loadingOverlay = document.getElementById("loading-overlay")!;
  const loadingStatus = document.getElementById("loading-status")!;
  const pivotBadge = document.getElementById("pivot-badge")!;
  const turretSlider = document.getElementById("turret-slider") as HTMLInputElement;
  const barrelSlider = document.getElementById("barrel-slider") as HTMLInputElement;
  const turretLabel = document.getElementById("turret-label")!;
  const turretVal = document.getElementById("turret-val")!;
  const barrelVal = document.getElementById("barrel-val")!;

  const specsCard = document.getElementById("specs-card")!;
  const specsBody = document.getElementById("specs-body")!;
  const toggleSpecsBtn = document.getElementById("toggle-specs")!;
  const museumFooter = document.getElementById("museum-footer")!;
  const detailCard = document.getElementById("detail-card")!;
  const detailTag = document.getElementById("detail-tag")!;
  const detailTitle = document.getElementById("detail-title")!;
  const detailSummary = document.getElementById("detail-summary")!;
  const detailFact = document.getElementById("detail-fact")!;
  const hotspotButtonsEl = document.getElementById("hotspot-buttons")!;

  // Mode & Mission elements
  const btnExploreMode = document.getElementById("btn-explore-mode")!;
  const btnDriveMode = document.getElementById("btn-drive-mode")!;
  const btnPlayMission = document.getElementById("btn-play-mission")!;
  const btnFieldManual = document.getElementById("btn-field-manual")!;
  const manualCountEl = document.getElementById("manual-count")!;
  const missionCard = document.getElementById("mission-card")!;
  const missionCode = document.getElementById("mission-code")!;
  const missionScoreEl = document.getElementById("mission-score")!;
  const missionProgressBar = document.getElementById("mission-progress-bar")!;
  const missionStepLabel = document.getElementById("mission-step-label")!;
  const missionPrompt = document.getElementById("mission-prompt")!;
  const missionQuizOptions = document.getElementById("mission-quiz-options")!;
  const missionLocateTip = document.getElementById("mission-locate-tip")!;
  const missionFeedback = document.getElementById("mission-feedback")!;
  const missionHintBtn = document.getElementById("mission-hint-btn")!;
  const missionHintText = document.getElementById("mission-hint-text")!;
  const missionNextBtn = document.getElementById("mission-next-btn")!;
  const missionExitBtn = document.getElementById("mission-exit-btn")!;

  // Drive Mode elements
  const driveHud = document.getElementById("drive-hud")!;
  const driveSpeedEl = document.getElementById("drive-speed")!;
  const driveSurfaceEl = document.getElementById("drive-surface")!;
  const driveDiscoveriesEl = document.getElementById("drive-discoveries")!;
  const driveCamBtn = document.getElementById("drive-cam-btn")!;
  const driveEngineBtn = document.getElementById("drive-engine-btn")!;
  const driveRespawnBtn = document.getElementById("drive-respawn-btn")!;
  const minimapCanvas = document.getElementById("minimap-canvas") as HTMLCanvasElement;
  const discoveryToast = document.getElementById("discovery-toast")!;
  const toastTag = document.getElementById("toast-tag")!;
  const toastTitle = document.getElementById("toast-title")!;
  const toastSummary = document.getElementById("toast-summary")!;
  const toastFact = document.getElementById("toast-fact")!;
  const closeToastBtn = document.getElementById("close-toast")!;

  // Manual & Badge modals
  const manualModal = document.getElementById("manual-modal")!;
  const closeManualBtn = document.getElementById("close-manual")!;
  const manualGrid = document.getElementById("manual-grid")!;
  const manualSummaryText = document.getElementById("manual-summary-text")!;
  const manualBadgeChip = document.getElementById("manual-badge-chip")!;
  const manualUnlockAllBtn = document.getElementById("manual-unlock-all")!;

  const badgeModal = document.getElementById("badge-modal")!;
  const badgeFinalScore = document.getElementById("badge-final-score")!;
  const badgeEntries = document.getElementById("badge-entries")!;
  const badgeAccuracy = document.getElementById("badge-accuracy")!;
  const badgeOpenManualBtn = document.getElementById("badge-open-manual")!;
  const badgePlayAgainBtn = document.getElementById("badge-play-again")!;

  // Audio controls
  const sound = new SoundEngine();
  const toggleWindBtn = document.getElementById("toggle-wind")!;
  const toggleEngineBtn = document.getElementById("toggle-engine")!;
  const toggleMuteBtn = document.getElementById("toggle-mute")!;
  let isMuted = false;

  const syncEngineButtons = () => {
    toggleEngineBtn.classList.toggle("active", sound.isEngineOn);
    driveEngineBtn.classList.toggle("active", sound.isEngineOn);
    driveEngineBtn.textContent = sound.isEngineOn ? "Engine: ON" : "Engine Audio";
  };

  toggleWindBtn.addEventListener("click", () => {
    const next = !sound.isWindOn;
    sound.setWind(next);
    toggleWindBtn.classList.toggle("active", next);
    sound.click();
  });

  toggleEngineBtn.addEventListener("click", () => {
    sound.setEngine(!sound.isEngineOn);
    syncEngineButtons();
    sound.click();
  });

  driveEngineBtn.addEventListener("click", () => {
    sound.setEngine(!sound.isEngineOn);
    syncEngineButtons();
    sound.click();
  });

  toggleMuteBtn.addEventListener("click", () => {
    isMuted = !isMuted;
    sound.setMuted(isMuted);
    toggleMuteBtn.textContent = isMuted ? "🔇" : "🔊";
    toggleMuteBtn.classList.toggle("active", isMuted);
  });

  // 3D Scene, Tank, Open World & Driving Systems
  const manager = new SceneManager(canvas);
  const tank = new TankController();
  manager.scene.add(tank.group);

  loadingStatus.textContent = "Generating 400m countryside proving ground…";
  const openWorld = new OpenWorld();
  openWorld.group.visible = false;
  manager.scene.add(openWorld.group);

  const dust = new DustParticles(90);
  dust.group.visible = false;
  manager.scene.add(dust.group);

  const trackMarks = new TrackMarks(200);
  trackMarks.group.visible = false;
  manager.scene.add(trackMarks.group);

  const driver = new DriveController(tank.group, openWorld, dust, trackMarks);
  const minimap = new Minimap(minimapCanvas, openWorld);

  // Sprint 2 plug-and-play optional asset loader (silently skips unpopulated slots)
  const optionalActors: LoadedCatalogObject[] = [];
  loadAssetCatalog().then(async (catalog) => {
    if (!catalog) return;
    for (const entry of catalog.assets) {
      const loaded = await tryLoadOptionalAsset(entry);
      if (!loaded) continue;
      if (entry.spawn) {
        const y = getTerrainHeight(entry.spawn.x, entry.spawn.z);
        loaded.object.position.set(entry.spawn.x, y, entry.spawn.z);
        loaded.object.rotation.y = THREE.MathUtils.degToRad(entry.spawn.headingDeg);
      }
      openWorld.group.add(loaded.object);
      optionalActors.push(loaded);
    }
  });

  loadingStatus.textContent = "Loading overcast HDRI environment…";
  const hdriPromise = manager.loadHDRI("/assets/hdris/field_overcast.hdr").catch((err) => {
    console.warn("HDRI fallback:", err);
  });

  loadingStatus.textContent = "Loading M4A3E8 Sherman (.glb)…";
  const tankMeta = await tank.load(
    "/assets/tanks/m4_sherman.glb",
    "/assets/tanks/m4_sherman.meta.json"
  );
  await hdriPromise;
  manager.setDefaultCameraFromBox(tank.box);

  if (tank.canControlTurret && tank.canControlBarrel) {
    pivotBadge.className = "pivot-badge ok";
    pivotBadge.textContent = "✓ Independent turret & barrel pivots active.";
  } else {
    pivotBadge.className = "pivot-badge warn";
    pivotBadge.textContent =
      "Single fused mesh — A/D rotates display turntable. Swap in a separated-parts .glb to unlock independent turret/barrel motion.";
    turretLabel.textContent = "Turntable Yaw";
    barrelSlider.disabled = true;
  }

  barrelSlider.min = String(tank.minPitch);
  barrelSlider.max = String(tank.maxPitch);
  if (tankMeta?.display_name) {
    document.getElementById("tank-name")!.textContent = tankMeta.display_name;
  }

  // Persistent Progress / Field Manual / Discovered Landmarks
  const progress = loadProgress();
  const unlockedSet = new Set<string>(progress.unlockedIds);
  for (const id of progress.discoveredLandmarks) {
    openWorld.markDiscovered(id);
  }

  function syncProgressUI(): void {
    const count = FIELD_MANUAL_ENTRIES.filter((e) => unlockedSet.has(e.id)).length;
    manualCountEl.textContent = `${count}/${FIELD_MANUAL_ENTRIES.length}`;
    manualSummaryText.textContent = `${count} of ${FIELD_MANUAL_ENTRIES.length} entries discovered`;
    manualBadgeChip.classList.toggle("hidden", !progress.badgeEarned);
    const lmCount = openWorld.markers.filter((m) => m.discovered).length;
    driveDiscoveriesEl.textContent = `${lmCount}/${openWorld.markers.length}`;
    progress.unlockedIds = Array.from(unlockedSet);
    progress.discoveredLandmarks = openWorld.markers.filter((m) => m.discovered).map((m) => m.id);
    saveProgress(progress);
  }

  function unlockEntries(ids: string[]): void {
    for (const id of ids) unlockedSet.add(id);
    syncProgressUI();
  }

  function renderFieldManual(): void {
    manualGrid.innerHTML = "";
    for (const entry of FIELD_MANUAL_ENTRIES) {
      const unlocked = unlockedSet.has(entry.id);
      const card = document.createElement("article");
      card.className = `manual-entry ${unlocked ? "unlocked" : "locked"}`;
      if (unlocked) {
        card.innerHTML = `
          <span class="card-kicker">${entry.category}</span>
          <h3>${entry.title}</h3>
          <p class="manual-spec">${entry.specLine}</p>
          <p>${entry.summary}</p>
          <div class="manual-fact"><strong>Did you know?</strong> ${entry.funFact}</div>
        `;
      } else {
        card.innerHTML = `
          <span class="card-kicker">🔒 LOCKED • ${entry.category}</span>
          <h3>Field Entry Undiscovered</h3>
          <p>Complete Recon Mission challenges or inspect this area in Free Explore to unlock its specs.</p>
        `;
      }
      manualGrid.appendChild(card);
    }
  }

  btnFieldManual.addEventListener("click", () => {
    sound.click();
    renderFieldManual();
    manualModal.classList.remove("hidden");
  });
  closeManualBtn.addEventListener("click", () => {
    sound.click();
    manualModal.classList.add("hidden");
  });
  manualUnlockAllBtn.addEventListener("click", () => {
    sound.success();
    unlockEntries(FIELD_MANUAL_ENTRIES.map((e) => e.id));
    renderFieldManual();
  });

  // App Mode
  type AppMode = "explore" | "mission" | "drive";
  let mode: AppMode = "explore";
  let missionIdx = 0;
  let score = 0;
  let attempts = 0;
  let correctFirstTry = 0;
  let stepSolved = false;
  let stepMissed = false;

  // Hotspots setup
  let activeHotspotId: string | null = null;
  const pinMap = new Map<string, HTMLButtonElement>();
  const listBtnMap = new Map<string, HTMLButtonElement>();

  function focusHotspot(hs: HotspotSpec): void {
    const worldPos = tank.getHotspotWorldPos(hs.anchorNorm);
    const offset = new THREE.Vector3(...hs.cameraOffset);
    if (!tank.canControlTurret) {
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(tank.yawDeg));
    }
    manager.focusOn(worldPos, offset);
  }

  function showHotspotDetail(hs: HotspotSpec): void {
    activeHotspotId = hs.id;
    detailTag.textContent = hs.tag;
    detailTitle.textContent = hs.title;
    detailSummary.textContent = hs.summary;
    detailFact.textContent = hs.funFact;
    detailCard.classList.remove("hidden");

    for (const [id, el] of pinMap) el.classList.toggle("active", id === hs.id);
    for (const [id, el] of listBtnMap) el.classList.toggle("active", id === hs.id);

    unlockEntries([hs.id]);
    focusHotspot(hs);
  }

  function clearHotspot(): void {
    activeHotspotId = null;
    detailCard.classList.add("hidden");
    for (const el of pinMap.values()) el.classList.remove("active");
    for (const el of listBtnMap.values()) el.classList.remove("active");
    manager.resetCamera();
  }

  function showMissionFeedback(isOk: boolean, msg: string): void {
    missionFeedback.className = `mission-feedback ${isOk ? "ok" : "retry"}`;
    missionFeedback.textContent = msg;
    missionFeedback.classList.remove("hidden");
  }

  function setPinPulse(active: boolean): void {
    for (const el of pinMap.values()) el.classList.toggle("pulse", active);
  }

  function renderMissionStep(): void {
    const m: ReconMission = RECON_MISSIONS[missionIdx];
    stepSolved = false;
    stepMissed = false;

    missionCode.textContent = m.code;
    missionScoreEl.textContent = String(score);
    missionStepLabel.textContent = `Challenge ${missionIdx + 1} of ${RECON_MISSIONS.length}`;
    missionProgressBar.style.width = `${(missionIdx / RECON_MISSIONS.length) * 100}%`;
    missionPrompt.textContent = m.prompt;
    missionHintText.textContent = `Hint: ${m.hint}`;
    missionHintText.classList.add("hidden");
    missionFeedback.classList.add("hidden");
    missionNextBtn.classList.add("hidden");
    detailCard.classList.add("hidden");

    if (m.type === "quiz" && m.options) {
      setPinPulse(false);
      missionLocateTip.classList.add("hidden");
      missionQuizOptions.classList.remove("hidden");
      missionQuizOptions.innerHTML = "";
      for (const opt of m.options) {
        const b = document.createElement("button");
        b.className = "quiz-btn";
        b.textContent = opt.text;
        b.addEventListener("click", () => handleQuizAnswer(m, opt.id, b));
        missionQuizOptions.appendChild(b);
      }
    } else {
      setPinPulse(true);
      missionQuizOptions.classList.add("hidden");
      missionLocateTip.classList.remove("hidden");
    }

    missionNextBtn.textContent =
      missionIdx === RECON_MISSIONS.length - 1 ? "Claim Badge ★" : "Next Challenge →";
    manager.resetCamera();
    sound.radioChirp();
  }

  function markStepCorrect(m: ReconMission, focusId?: string): void {
    stepSolved = true;
    attempts++;
    if (!stepMissed) {
      correctFirstTry++;
      score += m.points;
    } else {
      score += Math.round(m.points * 0.6);
    }
    missionScoreEl.textContent = String(score);
    missionProgressBar.style.width = `${((missionIdx + 1) / RECON_MISSIONS.length) * 100}%`;
    unlockEntries(m.unlocks);
    setPinPulse(false);
    showMissionFeedback(true, m.explanation);
    missionNextBtn.classList.remove("hidden");
    sound.success();

    if (focusId) {
      const hs = SHERMAN_HOTSPOTS.find((h) => h.id === focusId);
      if (hs) focusHotspot(hs);
    }
  }

  function handleQuizAnswer(m: ReconMission, optId: string, btn: HTMLButtonElement): void {
    if (stepSolved) return;
    if (optId === m.correctOptionId) {
      btn.classList.add("correct");
      missionQuizOptions.querySelectorAll("button").forEach((el) => {
        (el as HTMLButtonElement).disabled = true;
      });
      markStepCorrect(m);
    } else {
      stepMissed = true;
      btn.classList.add("wrong");
      btn.disabled = true;
      showMissionFeedback(false, "Good guess! Try another option—or tap “Need a Hint?”");
      sound.tryAgain();
    }
  }

  function handleMissionHotspotClick(hs: HotspotSpec): void {
    const m = RECON_MISSIONS[missionIdx];
    if (stepSolved || m.type !== "locate") return;

    if (hs.id === m.targetHotspotId) {
      for (const [id, el] of pinMap) el.classList.toggle("active", id === hs.id);
      markStepCorrect(m, hs.id);
    } else {
      stepMissed = true;
      showMissionFeedback(
        false,
        `That’s the ${hs.label}. Keep searching—tap “Need a Hint?” if you want a clue!`
      );
      focusHotspot(hs);
      sound.tryAgain();
    }
  }

  function finishMission(): void {
    progress.badgeEarned = true;
    progress.bestScore = Math.max(progress.bestScore, score);
    unlockEntries(FIELD_MANUAL_ENTRIES.map((e) => e.id));
    saveProgress(progress);

    const accuracy = attempts > 0 ? Math.round((correctFirstTry / attempts) * 100) : 100;
    badgeFinalScore.textContent = `${score} pts`;
    badgeEntries.textContent = `${FIELD_MANUAL_ENTRIES.length} / ${FIELD_MANUAL_ENTRIES.length}`;
    badgeAccuracy.textContent = `${accuracy}%`;
    badgeModal.classList.remove("hidden");
    sound.badgeUnlock();
  }

  function updateCamBtnLabel(): void {
    const labels = { chase: "Chase", hatch: "Commander Hatch", orbit: "Free Orbit" };
    driveCamBtn.innerHTML = `Cam: ${labels[driver.cameraMode]} <kbd>C</kbd>`;
  }

  function resetTankToMuseumOrigin(): void {
    tank.group.position.set(0, 0, 0);
    tank.group.rotation.order = "XYZ";
    tank.group.rotation.set(0, 0, 0);
    manager.followShadowTarget(new THREE.Vector3(0, 0, 0));
    manager.controls.enabled = true;
    manager.setDefaultCameraFromBox(tank.box);
    sound.setEngineSpeed(0);
  }

  function setMode(next: AppMode): void {
    mode = next;
    btnExploreMode.classList.toggle("active", next === "explore");
    btnDriveMode.classList.toggle("active", next === "drive");
    btnPlayMission.classList.toggle("active", next === "mission");

    const isDrive = next === "drive";
    manager.museumGroup.visible = !isDrive;
    openWorld.group.visible = isDrive;
    dust.group.visible = isDrive;
    trackMarks.group.visible = isDrive;
    hotspotLayer.style.display = isDrive ? "none" : "block";
    museumFooter.classList.toggle("hidden", isDrive);
    driveHud.classList.toggle("hidden", !isDrive);
    discoveryToast.classList.add("hidden");
    detailCard.classList.add("hidden");
    badgeModal.classList.add("hidden");

    if (next === "explore") {
      setPinPulse(false);
      specsCard.classList.remove("hidden");
      missionCard.classList.add("hidden");
      resetTankToMuseumOrigin();
      clearHotspot();
    } else if (next === "mission") {
      missionIdx = 0;
      score = 0;
      attempts = 0;
      correctFirstTry = 0;
      specsCard.classList.add("hidden");
      missionCard.classList.remove("hidden");
      resetTankToMuseumOrigin();
      renderMissionStep();
    } else {
      // Drive & Explore
      setPinPulse(false);
      specsCard.classList.add("hidden");
      missionCard.classList.add("hidden");
      tank.setYaw(0);
      driver.resetToSpawn();
      driver.cameraMode = "chase";
      updateCamBtnLabel();
      sound.radioChirp();
    }
  }

  btnExploreMode.addEventListener("click", () => {
    sound.click();
    setMode("explore");
  });
  btnDriveMode.addEventListener("click", () => {
    sound.click();
    setMode("drive");
  });
  btnPlayMission.addEventListener("click", () => {
    sound.click();
    setMode("mission");
  });
  missionExitBtn.addEventListener("click", () => {
    sound.click();
    setMode("explore");
  });
  missionHintBtn.addEventListener("click", () => {
    sound.click();
    missionHintText.classList.toggle("hidden");
  });
  missionNextBtn.addEventListener("click", () => {
    sound.click();
    if (missionIdx < RECON_MISSIONS.length - 1) {
      missionIdx++;
      renderMissionStep();
    } else {
      finishMission();
    }
  });

  driveCamBtn.addEventListener("click", () => {
    sound.click();
    driver.cycleCameraMode();
    updateCamBtnLabel();
  });
  driveRespawnBtn.addEventListener("click", () => {
    sound.click();
    driver.resetToSpawn();
  });
  closeToastBtn.addEventListener("click", () => {
    sound.click();
    discoveryToast.classList.add("hidden");
  });

  badgeOpenManualBtn.addEventListener("click", () => {
    sound.click();
    badgeModal.classList.add("hidden");
    setMode("explore");
    renderFieldManual();
    manualModal.classList.remove("hidden");
  });
  badgePlayAgainBtn.addEventListener("click", () => {
    sound.click();
    setMode("mission");
  });

  // Wire up hotspot pins & sidebar buttons
  for (const hs of SHERMAN_HOTSPOTS) {
    const pin = document.createElement("button");
    pin.className = "hotspot-pin";
    pin.innerHTML = `<span class="hotspot-dot">${hs.number}</span><span>${hs.label}</span>`;
    pin.addEventListener("click", () => {
      if (mode === "mission") {
        handleMissionHotspotClick(hs);
      } else {
        sound.click();
        showHotspotDetail(hs);
      }
    });
    hotspotLayer.appendChild(pin);
    pinMap.set(hs.id, pin);

    const item = document.createElement("button");
    item.className = "hotspot-list-btn";
    item.textContent = `${hs.number}. ${hs.label}`;
    item.addEventListener("click", () => {
      sound.click();
      showHotspotDetail(hs);
    });
    hotspotButtonsEl.appendChild(item);
    listBtnMap.set(hs.id, item);
  }

  document.getElementById("close-detail")!.addEventListener("click", () => {
    sound.click();
    clearHotspot();
  });
  document.getElementById("detail-reset-cam")!.addEventListener("click", () => {
    sound.click();
    clearHotspot();
  });
  document.getElementById("reset-view-btn")!.addEventListener("click", () => {
    sound.click();
    clearHotspot();
  });

  toggleSpecsBtn.addEventListener("click", () => {
    sound.click();
    const hidden = specsBody.classList.toggle("collapsed");
    toggleSpecsBtn.textContent = hidden ? "+" : "−";
  });

  // Lighting presets
  document.querySelectorAll<HTMLButtonElement>(".pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.click();
      const preset = btn.dataset.preset as LightingPreset;
      document.querySelectorAll(".pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      manager.applyPreset(preset);
    });
  });

  // Turret / barrel sliders
  turretSlider.addEventListener("input", () => {
    const v = Number(turretSlider.value);
    tank.setYaw(v);
    turretVal.textContent = `${Math.round(v)}°`;
  });
  barrelSlider.addEventListener("input", () => {
    const v = Number(barrelSlider.value);
    tank.setPitch(v);
    barrelVal.textContent = `${Math.round(v)}°`;
  });

  // Keyboard controls
  const keys = new Set<string>();
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (mode === "drive") {
      if (k === "c") {
        sound.click();
        driver.cycleCameraMode();
        updateCamBtnLabel();
      } else if (k === "r") {
        sound.click();
        driver.resetToSpawn();
      }
    } else if (k === "r") {
      clearHotspot();
    }
    if (k === "escape") {
      manualModal.classList.add("hidden");
      badgeModal.classList.add("hidden");
      discoveryToast.classList.add("hidden");
      if (activeHotspotId) clearHotspot();
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

  syncProgressUI();
  loadingOverlay.classList.add("done");

  // Render loop
  const projVec = new THREE.Vector3();
  let lastTime = performance.now();
  const startTime = lastTime;

  const surfaceLabels: Record<typeof driver.surface, string> = {
    road: "Dirt Road",
    mud: "Mud Test Pit",
    bridge: "Timber Bridge",
    stream: "Shallow Stream",
    meadow: "Meadow",
  };

  function animate(now: number): void {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    const elapsed = (now - startTime) / 1000;
    lastTime = now;

    if (mode === "drive") {
      driver.update(dt, keys, manager.camera, manager.controls);
      openWorld.update(dt, elapsed);
      dust.update(dt);
      trackMarks.update(dt);
      for (const actor of optionalActors) {
        actor.mixer?.update(dt);
        if (actor.entry.role === "aircraft" && actor.entry.flight) {
          const fl = actor.entry.flight;
          const a = (elapsed * fl.speedMps) / fl.radiusM;
          actor.object.position.set(Math.cos(a) * fl.radiusM, fl.altitudeM, Math.sin(a) * fl.radiusM);
          actor.object.rotation.y = -a;
          actor.object.rotation.z = 0.22;
        }
      }
      manager.followShadowTarget(driver.pos);
      sound.setEngineSpeed(driver.normalizedSpeed);

      driveSpeedEl.textContent = String(driver.speedKmh);
      driveSurfaceEl.textContent = surfaceLabels[driver.surface];
      driveSurfaceEl.className = `surface-chip ${driver.surface}`;
      minimap.render(driver.pos.x, driver.pos.z, driver.heading);

      // Check Field Discovery Marker proximity
      for (const m of openWorld.markers) {
        if (m.discovered) continue;
        const d = Math.hypot(driver.pos.x - m.x, driver.pos.z - m.z);
        if (d < m.radius) {
          openWorld.markDiscovered(m.id);
          sound.success();
          syncProgressUI();
          toastTag.textContent = `LANDMARK DISCOVERED • ${m.tag}`;
          toastTitle.textContent = m.title;
          toastSummary.textContent = m.summary;
          toastFact.textContent = m.funFact;
          discoveryToast.classList.remove("hidden");
        }
      }

      manager.renderOnly();
      return;
    }

    // Explore / Mission mode controls
    const yawSpeed = 52;
    const pitchSpeed = 24;
    if (keys.has("a") || keys.has("arrowleft")) {
      tank.setYaw(tank.yawDeg + yawSpeed * dt);
      turretSlider.value = String(Math.round(tank.yawDeg));
      turretVal.textContent = `${Math.round(tank.yawDeg)}°`;
    }
    if (keys.has("d") || keys.has("arrowright")) {
      tank.setYaw(tank.yawDeg - yawSpeed * dt);
      turretSlider.value = String(Math.round(tank.yawDeg));
      turretVal.textContent = `${Math.round(tank.yawDeg)}°`;
    }
    if (tank.canControlBarrel) {
      if (keys.has("w") || keys.has("arrowup")) {
        tank.setPitch(tank.pitchDeg + pitchSpeed * dt);
        barrelSlider.value = String(Math.round(tank.pitchDeg));
        barrelVal.textContent = `${Math.round(tank.pitchDeg)}°`;
      }
      if (keys.has("s") || keys.has("arrowdown")) {
        tank.setPitch(tank.pitchDeg - pitchSpeed * dt);
        barrelSlider.value = String(Math.round(tank.pitchDeg));
        barrelVal.textContent = `${Math.round(tank.pitchDeg)}°`;
      }
    }

    manager.update(dt);

    const rect = canvas.getBoundingClientRect();
    for (const hs of SHERMAN_HOTSPOTS) {
      const pin = pinMap.get(hs.id)!;
      tank.getHotspotWorldPos(hs.anchorNorm, projVec);
      projVec.project(manager.camera);
      const visible = projVec.z >= -1 && projVec.z <= 1;
      pin.style.display = visible ? "inline-flex" : "none";
      if (visible) {
        pin.style.left = `${(projVec.x * 0.5 + 0.5) * rect.width}px`;
        pin.style.top = `${(-projVec.y * 0.5 + 0.5) * rect.height}px`;
      }
    }
  }

  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error(err);
  const status = document.getElementById("loading-status");
  if (status) status.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
});
