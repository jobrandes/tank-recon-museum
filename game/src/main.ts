import "./style.css";
import * as THREE from "three";
import { SceneManager, type LightingPreset, type GraphicsQuality } from "./engine/sceneManager";
import { TankController } from "./tank/tankController";
import { FootController, type FootPromptAction } from "./tank/footController";
import { VehicleManager, type ManagedVehicle } from "./vehicles/vehicleManager";
import { OpenWorld, VILLAGE_CROSSROADS, getTerrainHeight } from "./world/openWorld";
import { LivingWorld } from "./world/livingWorld";
import { StealthPatrolSystem } from "./world/stealthPatrols";
import { LeadPropsSystem } from "./world/leadProps";
import { WW2PeopleManager } from "./world/ww2People";
import { FieldHqInterior } from "./world/fieldHqInterior";
import { DustParticles } from "./world/dustParticles";
import { TrackMarks } from "./world/trackMarks";
import { VirtualThumbstick, VirtualLookPad, installPinchZoomLock } from "./ui/touchControls";
import { loadAssetCatalog, tryLoadOptionalAsset, type LoadedCatalogObject } from "./engine/assetCatalog";
import { Minimap } from "./ui/minimap";
import { SHERMAN_HOTSPOTS, type HotspotSpec } from "./data/shermanData";
import { initCreditsModal } from "./ui/creditsModal";
import { RECON_MISSIONS, FIELD_MANUAL_ENTRIES, type ReconMission, type FieldManualEntry, type JournalSectionId } from "./data/reconMissions";
import {
  loadProgress,
  saveProgress,
  loadSettings,
  saveSettings,
  hasStoryFlag,
  setStoryFlag,
  clearStoryFlags,
} from "./data/saveStore";
import {
  getDialogueNode,
  resolveEntryNode,
  getAvailableChoices,
  getMissingDispatchStatus,
  getDiscoverySeenFlag,
  UNMARKED_DISCOVERIES,
  AUVRAY_DOOR_POS,
  FRYE_CLEARING_POS,
  PHASE3_ENDING_FLAGS,
  PHASE3_LEAD_FLAGS,
  type UnmarkedDiscovery,
} from "./data/phase3Dialogue";
import {
  canFindFrye,
  getActiveMissionStage as resolveMissionStage,
  getJournalBriefCopy,
  getLeadWorldPositions,
  getLeadsFoundCount as countLeadsFound,
  type ReconHudContext,
} from "./data/objectiveHierarchy";
import { SoundEngine } from "./audio/soundEngine";
import {
  applyDevOnlyUnlockButton,
  createBinoLesson,
  createOverheadNpcLabel,
} from "./mission/openingPolish";
import { createBinoLosChecker } from "./mission/binoLos";
import { getGuidanceStep, OP4_BRIDGE_FLAG, type GuidanceStep } from "./mission/guidance";
import { createObjectiveMarker } from "./ui/objectiveMarker";
import { createFieldMap } from "./ui/fieldMap";
import { createFryeEscortController } from "./mission/fryeEscort";
import {
  createAlarmHudIndicator,
  createNorthLaneClosure,
  handlePlayerSpotted,
} from "./mission/alarmEscalation";
import { createReportScreen } from "./mission/reportScreen";
import {
  createDawnSceneController,
  EAST_TIMBER_BRIDGE_POS,
  playDawnTransition,
} from "./mission/dawnScene";
import { installDevHook } from "./mission/devHook";
import {
  checkEmptyDecoyArea,
  CLUE_READINGS,
  createInvestigationModal,
  WITNESS_DIALOGUES,
} from "./mission/investigation";
import { createEscortBeatsController } from "./mission/escortBeats";

type AppMode = "title" | "play" | "archive" | "mission";

type ContextPrompt =
  | { kind: "vehicle"; label: string; keycap: string; vehicle: ManagedVehicle }
  | { kind: "foot"; label: string; keycap: string; action: FootPromptAction }
  | { kind: "narrative-npc"; label: string; keycap: string; npcId: "npc-auvray" | "npc-frye" }
  | { kind: "discovery"; label: string; keycap: string; discovery: UnmarkedDiscovery };

async function bootstrap(): Promise<void> {
  installPinchZoomLock();

  const buildStampEl = document.getElementById("build-stamp");
  const settingsBuildStampEl = document.getElementById("settings-build-stamp");
  const stampText = typeof __BUILD_STAMP__ === "string" ? __BUILD_STAMP__ : "build dev";
  if (buildStampEl) buildStampEl.textContent = stampText;
  if (settingsBuildStampEl) settingsBuildStampEl.textContent = stampText;
  initCreditsModal();

  const canvas = document.getElementById("scene-canvas") as HTMLCanvasElement;
  const hotspotLayer = document.getElementById("hotspot-layer")!;
  const loadingOverlay = document.getElementById("loading-overlay")!;
  const loadingStatus = document.getElementById("loading-status")!;

  // Title Screen & Corner HUD
  const titleScreen = document.getElementById("title-screen")!;
  const btnTitlePlay = document.getElementById("btn-title-play")!;
  const btnTitleJournal = document.getElementById("btn-title-journal")!;
  const btnTitleSettings = document.getElementById("btn-title-settings")!;
  const hudCorner = document.getElementById("hud-corner")!;
  const btnHudJournal = document.getElementById("btn-hud-journal")!;
  const hudJournalCount = document.getElementById("hud-journal-count")!;
  const btnHudSettings = document.getElementById("btn-hud-settings")!;
  const storyTracker = document.getElementById("story-tracker")!;
  const storyTag = document.getElementById("story-tag")!;
  const storyStepText = document.getElementById("story-step-text")!;
  const storySupportText = document.getElementById("story-support-text")!;
  const spottedVignette = document.getElementById("spotted-vignette")!;
  const beatBanner = document.getElementById("beat-banner")!;
  const beatBannerKicker = document.getElementById("beat-banner-kicker")!;
  const beatBannerTitle = document.getElementById("beat-banner-title")!;
  const missionCompleteBanner = document.getElementById("mission-complete-banner")!;

  // Settings Modal
  const settingsModal = document.getElementById("settings-modal")!;
  const closeSettingsBtn = document.getElementById("close-settings")!;
  const settingVolume = document.getElementById("setting-volume") as HTMLInputElement;
  const volumeVal = document.getElementById("volume-val")!;
  const settingSensitivity = document.getElementById("setting-sensitivity") as HTMLInputElement;
  const sensitivityVal = document.getElementById("sensitivity-val")!;
  const settingInvertY = document.getElementById("setting-invert-y")!;
  const settingReducedMotion = document.getElementById("setting-reduced-motion")!;
  const settingSubtitles = document.getElementById("setting-subtitles")!;
  const settingTouchToggle = document.getElementById("setting-touch-toggle")!;
  const settingGuidedObjectives = document.getElementById("setting-guided-objectives")!;
  const settingsIngameActions = document.getElementById("settings-ingame-actions")!;
  const btnSettingsResume = document.getElementById("btn-settings-resume")!;
  const btnSettingsInspect = document.getElementById("btn-settings-inspect")!;
  const btnSettingsTitle = document.getElementById("btn-settings-title")!;

  // Minimal World HUD (Compass + Bottom-Right Minimap + Speedo + Single Context Prompt)
  const compassBar = document.getElementById("compass-bar")!;
  const compassTrack = document.getElementById("compass-track")!;
  const worldHud = document.getElementById("world-hud")!;
  const vehicleSpeedo = document.getElementById("vehicle-speedo")!;
  const speedoVehicleName = document.getElementById("speedo-vehicle-name")!;
  const speedoSurface = document.getElementById("speedo-surface")!;
  const speedoValue = document.getElementById("speedo-value")!;
  const btnVehCam = document.getElementById("btn-veh-cam")!;
  const btnVehExit = document.getElementById("btn-veh-exit")!;
  const minimapCanvas = document.getElementById("minimap-canvas") as HTMLCanvasElement;

  const promptStack = document.getElementById("prompt-stack")!;
  const btnContextPrompt = document.getElementById("btn-context-prompt")!;
  const promptKeycap = document.getElementById("prompt-keycap")!;
  const promptLabelText = document.getElementById("prompt-label-text")!;

  // Portrait Guard Overlay (enforced via CSS media queries + JS state sync)
  const portraitGuard = document.getElementById("portrait-guard")!;

  // Touch Controls
  const touchLayer = document.getElementById("touch-layer")!;
  const lookPadEl = document.getElementById("look-pad")!;
  const thumbZone = document.getElementById("thumbstick-zone")!;
  const thumbBase = document.getElementById("thumbstick-base")!;
  const thumbKnob = document.getElementById("thumbstick-knob")!;
  const touchCrouchBtn = document.getElementById("touch-crouch-btn")!;
  const touchCrouchSub = document.getElementById("touch-crouch-sub")!;
  const touchCamBtn = document.getElementById("touch-cam-btn")!;
  const touchCamSub = document.getElementById("touch-cam-sub")!;
  const touchBinoBtn = document.getElementById("touch-bino-btn")!;

  // Sprint 14: Stealth HUD, Spotted Retry Modal & Debrief Modal
  const stealthHud = document.getElementById("stealth-hud")!;
  const stealthAlertBanner = document.getElementById("stealth-alert-banner")!;
  const stealthStateLabel = document.getElementById("stealth-state-label")!;
  const stealthPosturePill = document.getElementById("stealth-posture-pill")!;
  const stealthTagsPill = document.getElementById("stealth-tags-pill")!;
  const stealthFill = document.getElementById("stealth-fill")!;
  const stealthRecoveryWrap = document.getElementById("stealth-recovery-wrap")!;
  const stealthRecoveryText = document.getElementById("stealth-recovery-text")!;
  const stealthRecoveryPct = document.getElementById("stealth-recovery-pct")!;
  const stealthRecoveryFill = document.getElementById("stealth-recovery-fill")!;
  const spottedModal = document.getElementById("spotted-modal")!;
  const btnSpottedRetry = document.getElementById("btn-spotted-retry")!;
  const afterActionModal = document.getElementById("after-action-modal")!;
  const closeAarBtn = document.getElementById("close-aar")!;
  const aarEndingTitle = document.getElementById("aar-ending-title")!;
  const aarRankBadge = document.getElementById("aar-rank-badge")!;
  const aarRankSub = document.getElementById("aar-rank-sub")!;
  const aarOutcomeCopy = document.getElementById("aar-outcome-copy")!;
  const aarStatTargets = document.getElementById("aar-stat-targets")!;
  const aarStatLeads = document.getElementById("aar-stat-leads")!;
  const aarStatClues = document.getElementById("aar-stat-clues")!;
  const btnAarKeep = document.getElementById("btn-aar-keep")!;
  const btnAarReplay = document.getElementById("btn-aar-replay")!;
  const btnAarNewRun = document.getElementById("btn-aar-new-run")!;
  const debriefModal = document.getElementById("debrief-modal")!;
  const closeDebriefBtn = document.getElementById("close-debrief")!;
  const debriefSummary = document.getElementById("debrief-summary")!;
  const debriefTagCount = document.getElementById("debrief-tag-count")!;
  const debriefChoices = document.getElementById("debrief-choices")!;
  const debriefResult = document.getElementById("debrief-result")!;
  const debriefEndingEyebrow = document.getElementById("debrief-ending-eyebrow")!;
  const debriefEndingTitle = document.getElementById("debrief-ending-title")!;
  const debriefEndingCopy = document.getElementById("debrief-ending-copy")!;
  const btnDebriefRetry = document.getElementById("btn-debrief-retry")!;
  const btnDebriefContinue = document.getElementById("btn-debrief-continue")!;
  const dialogueModal = document.getElementById("dialogue-modal")!;
  const closeDialogueBtn = document.getElementById("close-dialogue")!;
  const dialogueSpeaker = document.getElementById("dialogue-speaker")!;
  const dialogueText = document.getElementById("dialogue-text")!;
  const dialogueChoicesEl = document.getElementById("dialogue-choices")!;

  // Sprint 14.1: Desktop Keybind Hint Bar
  const keybindBar = document.getElementById("keybind-bar")!;
  const kbCrouch = document.getElementById("kb-crouch")!;
  const kbCam = document.getElementById("kb-cam")!;
  const kbBino = document.getElementById("kb-bino")!;
  const kbInteract = document.getElementById("kb-interact")!;
  const kbVehCam = document.getElementById("kb-veh-cam")!;
  const kbVehExit = document.getElementById("kb-veh-exit")!;
  const kbVehReset = document.getElementById("kb-veh-reset")!;
  const touchInteractBtn = document.getElementById("touch-interact-btn")!;
  const touchInteractIcon = document.getElementById("touch-interact-icon")!;
  const touchInteractLabel = document.getElementById("touch-interact-label")!;
  const touchExitBtn = document.getElementById("touch-exit-btn")!;
  const thumbstick = new VirtualThumbstick(thumbZone, thumbBase, thumbKnob);

  const isMobilePortrait = () => {
    if (window.innerHeight <= window.innerWidth) return false;
    const isTouchCapable =
      settings.touchUi ||
      document.body.classList.contains("touch-ui") ||
      window.matchMedia("(pointer: coarse)").matches ||
      navigator.maxTouchPoints > 0;
    return isTouchCapable || window.innerWidth <= 640;
  };

  let lastBlockedState = false;
  const syncPortraitGuard = () => {
    const blocked = isMobilePortrait();
    document.body.classList.toggle("portrait-blocked", blocked);
    portraitGuard.style.display = blocked ? "grid" : "none";
    portraitGuard.setAttribute("aria-hidden", String(!blocked));
    if (blocked) {
      thumbstick.reset();
    }
    if (blocked !== lastBlockedState) {
      lastBlockedState = blocked;
      const showTouch =
        settings.touchUi &&
        mode === "play" &&
        !binoActive &&
        !isAnyModalOpen() &&
        !blocked;
      touchLayer.classList.toggle("hidden", !showTouch);
    }
  };

  window.addEventListener("load", syncPortraitGuard);
  window.addEventListener("resize", syncPortraitGuard);
  window.addEventListener("orientationchange", syncPortraitGuard);
  window.matchMedia?.("(orientation: portrait)").addEventListener?.("change", syncPortraitGuard);
  screen.orientation?.addEventListener?.("change", syncPortraitGuard);

  function getCompactInteractInfo(p: ContextPrompt): { icon: string; label: string } {
    if (p.kind === "vehicle") {
      return {
        icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><line x1="12" y1="3" x2="12" y2="9.8"/><line x1="4.2" y1="16.5" x2="10.1" y2="13.1"/><line x1="19.8" y1="16.5" x2="13.9" y2="13.1"/></svg>`,
        label: p.vehicle.profile.shortLabel,
      };
    }
    if (p.kind === "narrative-npc") {
      return {
        icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
        label: p.npcId === "npc-auvray" ? "Knock" : "Talk",
      };
    }
    if (p.kind === "discovery") {
      return {
        icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16" y2="16"/></svg>`,
        label: "Inspect",
      };
    }
    if (p.action.kind === "npc") {
      return {
        icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
        label: "Talk",
      };
    }
    if (p.action.kind === "enter-hq") {
      return {
        icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>`,
        label: "Enter HQ",
      };
    }
    if (p.action.kind === "bunker-slit") {
      return {
        icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="14.5" r="3.5"/><circle cx="17.5" cy="14.5" r="3.5"/><path d="M10 14.5h4"/></svg>`,
        label: "OP-4",
      };
    }
    return {
      icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>`,
      label: p.action.item.isExit ? "Exit" : "Inspect",
    };
  }

  // Archive / Turntable Mode Elements
  const museumHeader = document.getElementById("museum-header")!;
  const btnBackToWorld = document.getElementById("btn-back-to-world")!;
  const btnPlayMission = document.getElementById("btn-play-mission")!;
  const btnFieldManual = document.getElementById("btn-field-manual")!;
  const manualCountEl = document.getElementById("manual-count")!;
  const museumFooter = document.getElementById("museum-footer")!;
  const pivotBadge = document.getElementById("pivot-badge")!;
  const turretSlider = document.getElementById("turret-slider") as HTMLInputElement;
  const barrelSlider = document.getElementById("barrel-slider") as HTMLInputElement;
  const turretLabel = document.getElementById("turret-label")!;
  const turretVal = document.getElementById("turret-val")!;
  const barrelVal = document.getElementById("barrel-val")!;
  const specsCard = document.getElementById("specs-card")!;
  const specsBody = document.getElementById("specs-body")!;
  const toggleSpecsBtn = document.getElementById("toggle-specs")!;
  const detailCard = document.getElementById("detail-card")!;
  const detailTag = document.getElementById("detail-tag")!;
  const detailTitle = document.getElementById("detail-title")!;
  const detailSummary = document.getElementById("detail-summary")!;
  const detailFact = document.getElementById("detail-fact")!;
  const hotspotButtonsEl = document.getElementById("hotspot-buttons")!;

  // Recon Mission Elements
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

  // Binoculars, Aerial Map, Radio & Toasts
  const binoOverlay = document.getElementById("bino-overlay")!;
  const binoTargetsLayer = document.getElementById("bino-targets-layer")!;
  const binoReticleReadout = document.getElementById("bino-reticle-readout")!;
  const binoReadoutName = document.getElementById("bino-readout-name")!;
  const binoReadoutDist = document.getElementById("bino-readout-dist")!;
  const binoReadoutState = document.getElementById("bino-readout-state")!;
  const binoTagPulse = document.getElementById("bino-tag-pulse")!;
  const binoTagPulseBadge = document.getElementById("bino-tag-pulse-badge")!;
  const binoTagPulseName = document.getElementById("bino-tag-pulse-name")!;
  const binoSpottedCount = document.getElementById("bino-spotted-count")!;
  const binoSnapBtn = document.getElementById("bino-snap-btn")!;
  const binoExitBtn = document.getElementById("bino-exit-btn")!;
  const shutterFlash = document.getElementById("shutter-flash")!;
  const mapPhotoPins = document.getElementById("map-photo-pins")!;

  const mapModal = document.getElementById("map-modal")!;
  const closeMapBtn = document.getElementById("close-map")!;
  const mapStage = document.getElementById("map-stage")!;
  const mapZoom = document.getElementById("map-zoom") as HTMLInputElement;
  const mapNote = document.getElementById("map-note")!;

  const radioModal = document.getElementById("radio-modal")!;
  const closeRadioBtn = document.getElementById("close-radio")!;
  const radioPlayBtn = document.getElementById("radio-play-btn")!;
  const radioMeter = document.getElementById("radio-meter")!;
  const radioLockPill = document.getElementById("radio-lock-pill")!;
  const radioTranscript = document.getElementById("radio-transcript")!;

  const discoveryToast = document.getElementById("discovery-toast")!;
  const toastTag = document.getElementById("toast-tag")!;
  const toastTitle = document.getElementById("toast-title")!;
  const toastSummary = document.getElementById("toast-summary")!;
  const toastFact = document.getElementById("toast-fact")!;
  const toastFactWrap = toastFact.parentElement as HTMLElement;
  const toastFactLabel = toastFactWrap.querySelector(".fun-fact-label") as HTMLElement;
  const closeToastBtn = document.getElementById("close-toast")!;

  // Journal & Badge Modals
  const manualModal = document.getElementById("manual-modal")!;
  const closeManualBtn = document.getElementById("close-manual")!;
  const manualGrid = document.getElementById("manual-grid")!;
  const manualSummaryText = document.getElementById("manual-summary-text")!;
  const manualBadgeChip = document.getElementById("manual-badge-chip")!;
  const manualUnlockAllBtn = document.getElementById("manual-unlock-all")!;
  applyDevOnlyUnlockButton(manualUnlockAllBtn);
  const mdStatusStrip = document.getElementById("md-status-strip")!;
  const mdStripChapter = document.getElementById("md-strip-chapter")!;
  const mdStripCount = document.getElementById("md-strip-count")!;
  const mdStripEnding = document.getElementById("md-strip-ending")!;
  const journalTabsEl = document.getElementById("journal-tabs")!;
  const journalCurrentBrief = document.getElementById("journal-current-brief")!;

  const badgeModal = document.getElementById("badge-modal")!;
  const badgeFinalScore = document.getElementById("badge-final-score")!;
  const badgeEntries = document.getElementById("badge-entries")!;
  const badgeAccuracy = document.getElementById("badge-accuracy")!;
  const badgeOpenManualBtn = document.getElementById("badge-open-manual")!;
  const badgePlayAgainBtn = document.getElementById("badge-play-again")!;

  // Persistent Settings & Sound Engine
  const settings = loadSettings();
  const sound = new SoundEngine();
  sound.setVolume(settings.volume);

  // Unlock live Title Screen ambience reliably on first user gesture (including iOS Safari WebKit)
  const unlockAmbienceOnce = () => {
    sound.unlock();
    if (mode === "title" || mode === "play") {
      sound.setWind(true);
      sound.setOutdoorNature(true);
    }
    window.removeEventListener("touchstart", unlockAmbienceOnce);
    window.removeEventListener("pointerdown", unlockAmbienceOnce);
    window.removeEventListener("click", unlockAmbienceOnce);
    window.removeEventListener("keydown", unlockAmbienceOnce);
  };
  window.addEventListener("touchstart", unlockAmbienceOnce, { passive: true });
  window.addEventListener("pointerdown", unlockAmbienceOnce, { passive: true });
  window.addEventListener("click", unlockAmbienceOnce);
  window.addEventListener("keydown", unlockAmbienceOnce);

  // 3D Scene, Tank, Open World, Unified Fleet & Foot Systems
  const manager = new SceneManager(canvas);
  manager.applyQuality(settings.quality);

  const tank = new TankController();
  manager.scene.add(tank.group);

  loadingStatus.textContent = "Building 1944 Normandy countryside…";
  const openWorld = new OpenWorld();
  manager.scene.add(openWorld.group);

  const dust = new DustParticles(130);
  manager.scene.add(dust.group);

  const livingWorld = new LivingWorld(openWorld.colliders, dust);
  openWorld.group.add(livingWorld.group);
  livingWorld.load();

  // Subtle diegetic 3D beacon over the active mission target (ground ring + faint light shaft)
  const missionBeaconGroup = new THREE.Group();
  missionBeaconGroup.name = "ActiveMissionBeacon";
  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0xffcf5c,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beaconRingMesh = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.48, 28), beaconRingMat);
  beaconRingMesh.rotation.x = -Math.PI * 0.5;
  beaconRingMesh.position.y = 0.22;
  missionBeaconGroup.add(beaconRingMesh);

  const beaconShaftMat = new THREE.MeshBasicMaterial({
    color: 0xffcf5c,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beaconShaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.55, 18, 12, 1, true), beaconShaftMat);
  beaconShaftMesh.position.y = 9.0;
  missionBeaconGroup.add(beaconShaftMesh);
  missionBeaconGroup.visible = false;
  openWorld.group.add(missionBeaconGroup);

  const stealth = new StealthPatrolSystem(openWorld.colliders);
  openWorld.group.add(stealth.group);

  const leadProps = new LeadPropsSystem(openWorld.colliders);
  openWorld.group.add(leadProps.group);

  const people = new WW2PeopleManager(openWorld.colliders);
  openWorld.group.add(people.npcGroup);
  people.load();

  const fieldHq = new FieldHqInterior();
  manager.scene.add(fieldHq.group);
  const reconMapImg = document.getElementById("recon-map-img") as HTMLImageElement | null;
  if (reconMapImg && fieldHq.reconMapDataUrl) {
    reconMapImg.src = fieldHq.reconMapDataUrl;
  }

  const trackMarks = new TrackMarks(200);
  manager.scene.add(trackMarks.group);

  const fleet = new VehicleManager(tank.group, openWorld, dust, trackMarks);
  openWorld.group.add(fleet.fleetGroup);
  const fleetLoadPromise = fleet.loadModels();

  const foot = new FootController(canvas, openWorld, people, fieldHq, sound);
  manager.scene.add(foot.avatarGroup);
  const avatarLoadPromise = foot.loadAvatar();
  const minimap = new Minimap(minimapCanvas, openWorld);

  // Sprint 19.1: Subtle fade veil for seamless walk-through HQ doorway transitions
  const doorFade = document.createElement("div");
  doorFade.id = "door-fade-overlay";
  doorFade.style.cssText =
    "position:fixed;inset:0;background:rgba(12,11,8,0.86);opacity:0;pointer-events:none;transition:opacity 0.16s ease;z-index:45;";
  document.body.appendChild(doorFade);
  let doorTransitioning = false;
  const triggerHqDoorTransition = (dir: "enter" | "exit") => {
    if (doorTransitioning) return;
    doorTransitioning = true;
    hideInfoToast();
    doorFade.style.opacity = "1";
    window.setTimeout(() => {
      if (dir === "enter") {
        foot.enterFieldHq();
        sound.setIndoorAmbience(true);
        sound.setOutdoorNature(false);
        openInfoToast("FARMHOUSE HQ", "Command Room");
      } else {
        foot.exitFieldHq();
        sound.setIndoorAmbience(false);
        sound.setOutdoorNature(true);
      }
      window.setTimeout(() => {
        doorFade.style.opacity = "0";
        doorTransitioning = false;
      }, 60);
    }, 150);
  };
  foot.onAutoDoorTransition = triggerHqDoorTransition;

  // Spawn player at Crossroads/Farmhouse facing the stone farmhouse with Lt. Miller squarely in view
  const SPAWN_X = -6.2;
  const SPAWN_Z = -56.5;
  const SPAWN_YAW = Math.atan2(-10.8 - SPAWN_X, -68.8 - SPAWN_Z);
  foot.spawnAt(SPAWN_X, SPAWN_Z, SPAWN_YAW, 0.03);
  const millerLabel = createOverheadNpcLabel("Lt. Arthur Miller", "HQ Officer");
  const fryeEscort = createFryeEscortController();
  let fryeSpotCooldown = 0;
  const alarmHud = createAlarmHudIndicator();
  const northLaneClosure = createNorthLaneClosure(openWorld.group, openWorld.colliders);
  const reportScreen = createReportScreen();
  const objectiveMarker = createObjectiveMarker();
  const fieldMap = createFieldMap(
    openWorld,
    () => {
      const step = getCurrentStep();
      const at = getPlayerWorldXZ();
      return {
        player: { ...at, yaw: fleet.active ? fleet.active.heading : foot.yaw },
        vehicles: fleet.all
          .filter((v) => v !== fleet.active)
          .map((v) => ({ x: v.pos.x, z: v.pos.z, label: v.profile.shortLabel })),
        target: step.target
          ? { ...step.target, label: step.marker, areaRadius: step.areaRadius }
          : null,
        title: step.title,
        how: step.how,
      };
    },
    () => {
      sound.click();
      applyTouchUi();
    }
  );
  const toggleFieldMap = () => {
    if (fieldMap.isOpen()) {
      fieldMap.close();
      return;
    }
    if (mode !== "play" || binoActive || isAnyModalOpen()) return;
    sound.click();
    fieldMap.open();
    applyTouchUi();
  };
  document.getElementById("minimap-open")?.addEventListener("click", toggleFieldMap);
  const investigationModal = createInvestigationModal();
  const escortBeats = createEscortBeatsController();
  let dawnScene: ReturnType<typeof createDawnSceneController> | null = null;
  let binoLesson: ReturnType<typeof createBinoLesson> | null = null;

  // Optional plug-and-play assets from catalog
  const optionalActors: LoadedCatalogObject[] = [];
  loadAssetCatalog().then(async (catalog) => {
    if (!catalog) return;
    for (const entry of catalog.assets) {
      if (entry.id === "p51_mustang" || entry.id === "heavy_truck" || entry.id === "willys_jeep") continue;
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

  loadingStatus.textContent = "Loading Golden Hour sky & lighting…";
  const hdriPromise = manager.loadHDRI("/assets/hdris/field_overcast.hdr").catch((err) => {
    console.warn("HDRI fallback:", err);
  });

  loadingStatus.textContent = "Loading M4A3(76)W Sherman & vehicles…";
  const tankMeta = await tank.load(
    "/assets/tanks/m4_sherman.glb",
    "/assets/tanks/m4_sherman.meta.json"
  );
  await Promise.all([hdriPromise, fleetLoadPromise, avatarLoadPromise]);
  manager.applyPreset(settings.lighting);
  fleet.ensureShermanInWorld();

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
    const tn = document.getElementById("tank-name");
    if (tn) tn.textContent = tankMeta.display_name;
  }

  // Persistent Progress / Field Journal / Discovered Landmarks / Operation Crossroads
  const progress = loadProgress();
  northLaneClosure.sync(progress, stealth);
  alarmHud.sync(progress);
  if (hasStoryFlag(progress, "md.report.signed")) {
    manager.applyPreset("dawn");
  }
  fryeEscort.restoreFromSave(progress, { x: -10.8, z: -68.8 });
  const unlockedSet = new Set<string>(progress.unlockedIds);
  for (const id of progress.discoveredLandmarks) openWorld.markDiscovered(id);
  for (const id of progress.discoveredHqItems) {
    const it = fieldHq.interactables.find((x) => x.id === id);
    if (it) it.discovered = true;
  }

  // Unified 4-stage Recon Mission Loop (Operation Crossroads + The Missing Dispatch)
  const MOTOR_POOL_POS = { x: VILLAGE_CROSSROADS.x + 7.6, z: VILLAGE_CROSSROADS.z + 11.8 };
  const MILLER_POS = { x: -10.8, z: -68.8 };
  let storyStep = Math.max(0, Math.min(3, progress.storyStep));
  let completeBannerTimer: number | null = null;
  let beatBannerTimer: number | null = null;

  function showBeatBanner(kicker: string, title: string, durationMs = 2800): void {
    beatBannerKicker.textContent = kicker;
    beatBannerTitle.textContent = title;
    beatBanner.classList.remove("hidden");
    if (beatBannerTimer !== null) window.clearTimeout(beatBannerTimer);
    beatBannerTimer = window.setTimeout(() => {
      beatBanner.classList.add("hidden");
      beatBannerTimer = null;
    }, durationMs);
  }

  function getLeadsFoundCount(): number {
    return countLeadsFound(progress);
  }

  function resolveLeadPropPos(discoveryId: string): { x: number; z: number } | null {
    const propPos = leadProps.getLeadWorldPos(discoveryId);
    return propPos ? { x: propPos.x, z: propPos.z } : null;
  }

  function getCompletedLeadPositions(): Array<{ x: number; z: number }> {
    return getLeadWorldPositions(progress, true, resolveLeadPropPos).map((lead) => ({
      x: lead.x,
      z: lead.z,
    }));
  }

  function getReconHudContext(): ReconHudContext {
    const nextTarget = stealth.targets.find((t) => !t.tagged);
    return {
      taggedCount: stealth.taggedCount,
      targetCount: stealth.targets.length,
      nextTargetLabel: nextTarget ? nextTarget.shortLabel : null,
      bridgeTagged: binoSpotted.has("bino-bridge"),
    };
  }

  function getActiveMissionStage(): 1 | 2 | 3 | 4 | 5 {
    return resolveMissionStage(
      progress,
      storyStep,
      stealth.taggedCount,
      stealth.targets.length
    );
  }

  function getPlayerWorldXZ(): { x: number; z: number } {
    if (fleet.active) return { x: fleet.active.pos.x, z: fleet.active.pos.z };
    return { x: foot.pos.x, z: foot.pos.z };
  }

  function getCurrentStep(): GuidanceStep {
    const fryePos = people.getNpcWorldPos("npc-frye");
    return getGuidanceStep(progress, {
      briefed: storyStep > 0 || hasStoryFlag(progress, "md.started"),
      miller: { x: MILLER_POS.x, z: MILLER_POS.z },
      op4: { x: 16, z: -99 },
      bridge: EAST_TIMBER_BRIDGE_POS,
      frye: fryePos ? { x: fryePos.x, z: fryePos.z } : { x: FRYE_CLEARING_POS.x, z: FRYE_CLEARING_POS.z },
      fryeMode: fryeEscort.getMode(),
      cluePos: (flag) => {
        const lead = getLeadWorldPositions(progress, false, resolveLeadPropPos).find((l) => l.flag === flag);
        return lead ? { x: lead.x, z: lead.z } : null;
      },
    });
  }

  function syncStoryTrackerUI(): void {
    const step = getCurrentStep();
    storyTracker.classList.toggle("complete", Boolean(step.complete));
    storyTag.textContent = step.complete ? "COMPLETE" : "NEXT STEP";
    storyStepText.textContent = step.title;
    storySupportText.textContent = step.how;
  }

  function advanceStoryStep(nextStep: number): void {
    if (nextStep <= storyStep) return;
    storyStep = nextStep;
    progress.storyStep = storyStep;
    saveProgress(progress);
    syncStoryTrackerUI();
    if (storyStep === 2) {
      sound.success();
      openInfoToast(
        "RECON UPDATE",
        "Bridge & Valley Logged",
        "Follow the marker to the next step. Kowalski at the village motor pool may know something too."
      );
    } else if (storyStep === 3) {
      sound.badgeUnlock();
      unlockEntries(["village-crossroads"]);
      missionCompleteBanner.classList.remove("hidden");
      if (completeBannerTimer !== null) window.clearTimeout(completeBannerTimer);
      completeBannerTimer = window.setTimeout(() => {
        missionCompleteBanner.classList.add("hidden");
        completeBannerTimer = null;
      }, 6500);
    }
  }

  function checkBinoStoryObjective(): void {
    syncStoryTrackerUI();
    if (storyStep === 1 && binoSpotted.has("bino-truck") && binoSpotted.has("bino-bridge")) {
      advanceStoryStep(2);
    }
  }

  function syncProgressUI(): void {
    const count = FIELD_MANUAL_ENTRIES.filter((e) => unlockedSet.has(e.id)).length;
    const label = `${count}/${FIELD_MANUAL_ENTRIES.length}`;
    manualCountEl.textContent = label;
    hudJournalCount.textContent = label;
    manualSummaryText.textContent = `${count} of ${FIELD_MANUAL_ENTRIES.length} entries discovered`;
    manualBadgeChip.classList.toggle("hidden", !progress.badgeEarned);
    progress.unlockedIds = Array.from(unlockedSet);
    progress.discoveredLandmarks = openWorld.markers.filter((m) => m.discovered).map((m) => m.id);
    progress.discoveredHqItems = fieldHq.interactables
      .filter((i) => !i.isExit && i.discovered)
      .map((i) => i.id);
    saveProgress(progress);
  }

  function unlockEntries(ids: string[]): void {
    for (const id of ids) unlockedSet.add(id);
    syncProgressUI();
  }

  let activeJournalTab: JournalSectionId = "current";

  function resolveEntrySection(entry: FieldManualEntry): JournalSectionId {
    if (entry.section) return entry.section;
    if (entry.category === "OPERATIONS" || entry.category === "SECTOR" || entry.category === "STORY") {
      return "operations";
    }
    if (
      entry.category === "TERRAIN" ||
      entry.category === "CIVILIANS" ||
      entry.category === "RESISTANCE" ||
      entry.category === "HISTORY"
    ) {
      return "terrain_history";
    }
    if (entry.category === "FIELD NOTE") return "field_notes";
    if (entry.category === "CLOSED") return "endings";
    return "intelligence";
  }

  function isEntryUnlocked(entry: FieldManualEntry): boolean {
    if (unlockedSet.has(entry.id)) return true;
    if (entry.unlockFlags && entry.unlockFlags.some((f) => hasStoryFlag(progress, f))) {
      return true;
    }
    return false;
  }

  function renderFieldManual(): void {
    const mdStatus = getMissingDispatchStatus(progress);
    mdStripChapter.textContent = mdStatus.chapterLabel;
    mdStripCount.textContent = `${mdStatus.entriesUnlocked}/${mdStatus.entriesTotal}`;
    mdStripEnding.textContent = mdStatus.endingLabel;
    mdStatusStrip.classList.toggle("ending-reached", mdStatus.endingFlag !== null);

    // Sync unread brass dots on section tabs
    const seenSet = new Set(progress.seenJournalIds);
    journalTabsEl.querySelectorAll<HTMLButtonElement>(".journal-tab").forEach((tab) => {
      const tabId = (tab.dataset.jtab as JournalSectionId) ?? "current";
      tab.classList.toggle("active", tabId === activeJournalTab);
      tab.setAttribute("aria-selected", String(tabId === activeJournalTab));
      const hasUnread = FIELD_MANUAL_ENTRIES.some((e) => {
        if (tabId === "current") return false;
        return resolveEntrySection(e) === tabId && isEntryUnlocked(e) && !seenSet.has(e.id);
      });
      tab.classList.toggle("has-unread", hasUnread);
    });

    // Show Active Operation Brief in Lt. Miller's voice on the Current tab
    if (activeJournalTab === "current") {
      journalCurrentBrief.classList.remove("hidden");
      const brief = getJournalBriefCopy(progress, storyStep, getReconHudContext());
      journalCurrentBrief.innerHTML = `<span class="brief-kicker">${brief.kicker}</span><h3>${brief.title}</h3><p>${brief.body}</p>`;
    } else {
      journalCurrentBrief.classList.add("hidden");
    }

    const classLabel: Record<string, string> = {
      historical_fact: "Historical Fact",
      inspired_by_history: "Inspired by History",
      fictional_narrative: "Fictional Narrative",
    };

    const entriesToShow =
      activeJournalTab === "current"
        ? FIELD_MANUAL_ENTRIES.filter((e) => {
            const sec = resolveEntrySection(e);
            return isEntryUnlocked(e) && (sec === "field_notes" || sec === "operations" || sec === "endings");
          }).slice(-6).reverse()
        : FIELD_MANUAL_ENTRIES.filter(
            (e) => resolveEntrySection(e) === activeJournalTab && isEntryUnlocked(e)
          );

    manualGrid.innerHTML = "";
    if (entriesToShow.length === 0) {
      const empty = document.createElement("div");
      empty.className = "journal-empty";
      empty.textContent = "Nothing written here yet — keep exploring Normandy to fill this page.";
      manualGrid.appendChild(empty);
      return;
    }

    let markedAnySeen = false;
    for (const entry of entriesToShow) {
      const wasUnread = !seenSet.has(entry.id);
      if (wasUnread && activeJournalTab !== "current") {
        seenSet.add(entry.id);
        markedAnySeen = true;
      }
      const card = document.createElement("article");
      const entryType = entry.type ?? (entry.classification === "fictional_narrative" ? "narrative" : "historical");
      card.className = `manual-entry unlocked type-${entryType}`;
      const badge = classLabel[entry.classification] ?? entry.classification;
      const stampHtml = entry.category === "CLOSED" ? `<span class="journal-stamp">CLOSED</span>` : "";
      const unreadHtml = wasUnread ? `<span class="journal-unread-dot" title="Unread entry"></span>` : "";
      const sourceLinks =
        entry.sourceUrls.length > 0
          ? `<ul class="manual-sources">${entry.sourceUrls
              .map(
                (url) =>
                  `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${url.replace(/^https?:\/\//, "")}</a></li>`
              )
              .join("")}</ul>`
          : "";
      card.innerHTML = `
        <span class="card-kicker">${entry.category} • ${badge}${stampHtml}${unreadHtml}</span>
        <h3>${entry.title}</h3>
        <p class="manual-spec">${entry.period} • ${entry.location}</p>
        <p class="manual-spec">${entry.specLine}</p>
        <p>${entry.summary}</p>
        <div class="manual-fact"><strong>Note:</strong> ${entry.funFact}</div>
        <details class="manual-details">
          <summary>Deeper reading &amp; sources</summary>
          <p>${entry.deeperReading}</p>
          ${sourceLinks}
        </details>
      `;
      manualGrid.appendChild(card);
    }

    if (markedAnySeen) {
      progress.seenJournalIds = Array.from(seenSet);
      saveProgress(progress);
    }
  }

  journalTabsEl.querySelectorAll<HTMLButtonElement>(".journal-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      sound.click();
      activeJournalTab = (tab.dataset.jtab as JournalSectionId) ?? "current";
      renderFieldManual();
    });
  });

  // App State
  let mode: AppMode = "title";
  let currentPrompt: ContextPrompt | null = null;
  let binoActive = false;
  let binoYaw = 0.15;
  let binoPitch = 0;

  // Cinematic swoop transition from Title orbit -> First-Person eye level
  let transitionActive = false;
  let transitionT = 0;
  const transitionStartPos = new THREE.Vector3();
  const transitionStartLook = new THREE.Vector3();
  const transitionEndPos = new THREE.Vector3();
  const transitionEndLook = new THREE.Vector3();
  const transitionDuration = 1.65;

  // Smooth exit camera glide (from vehicle chase cam -> side door eye level)
  let exitGlideT = 1;
  const exitGlideFromPos = new THREE.Vector3();
  const exitGlideFromLook = new THREE.Vector3();

  // Orbit look-at cache for seamless Title -> Play swoop
  const orbitTarget = new THREE.Vector3(-8, 3.2, -62);
  const currentLookVec = new THREE.Vector3(-8, 3.2, -62);

  // Settings UI sync
  const applyTouchUi = () => {
    document.body.classList.toggle("touch-ui", settings.touchUi);
    settingTouchToggle.classList.toggle("on", settings.touchUi);
    settingTouchToggle.setAttribute("aria-checked", String(settings.touchUi));
    settingGuidedObjectives.classList.toggle("on", settings.guidedObjectives);
    settingGuidedObjectives.setAttribute("aria-checked", String(settings.guidedObjectives));
    const showTouch =
      settings.touchUi &&
      mode === "play" &&
      !binoActive &&
      !isAnyModalOpen() &&
      !isMobilePortrait();
    touchLayer.classList.toggle("hidden", !showTouch);
    // Single Exit button lives inside the speedometer card next to Cam; never show duplicate floating Exit pill
    touchExitBtn.classList.add("hidden");
    btnVehExit.classList.remove("hidden");
    if (settings.touchUi) {
      promptStack.classList.add("hidden");
      btnContextPrompt.classList.add("hidden");
    } else {
      touchInteractBtn.classList.add("hidden");
      thumbstick.reset();
    }
    syncDialogueOverlayState();
    binoLesson?.syncTouchMode(settings.touchUi);
    syncPortraitGuard();
  };

  const syncSettingsUI = () => {
    settingVolume.value = String(Math.round(settings.volume * 100));
    volumeVal.textContent = `${Math.round(settings.volume * 100)}%`;
    settingSensitivity.value = String(settings.sensitivity);
    sensitivityVal.textContent = `${settings.sensitivity.toFixed(2).replace(/\.00$/, ".0")}×`;
    settingInvertY.classList.toggle("on", settings.invertY);
    settingInvertY.setAttribute("aria-checked", String(settings.invertY));
    settingReducedMotion.classList.toggle("on", settings.reducedMotion);
    settingReducedMotion.setAttribute("aria-checked", String(settings.reducedMotion));
    settingSubtitles.classList.toggle("on", settings.subtitles);
    settingSubtitles.setAttribute("aria-checked", String(settings.subtitles));
    document.querySelectorAll<HTMLButtonElement>("[data-quality]").forEach((b) => {
      b.classList.toggle("active", b.dataset.quality === settings.quality);
    });
    document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === settings.lighting);
    });
    document.querySelectorAll<HTMLButtonElement>("[data-hud-scale]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hudScale === settings.hudScale);
    });
    document.body.dataset.hudScale = settings.hudScale;
    document.body.classList.toggle("reduced-motion", settings.reducedMotion);
    document.body.classList.toggle("subtitles-off", !settings.subtitles);
    foot.setCameraPreferences({
      sensitivity: settings.sensitivity,
      invertY: settings.invertY,
      reducedMotion: settings.reducedMotion,
    });
    settingsIngameActions.classList.toggle("hidden", mode === "title");
    applyTouchUi();
  };

  settingVolume.addEventListener("input", () => {
    const v = Number(settingVolume.value) / 100;
    settings.volume = v;
    sound.setVolume(v);
    volumeVal.textContent = `${Math.round(v * 100)}%`;
    saveSettings(settings);
  });

  settingSensitivity.addEventListener("input", () => {
    settings.sensitivity = Number(settingSensitivity.value);
    sensitivityVal.textContent = `${settings.sensitivity.toFixed(2).replace(/\.00$/, ".0")}×`;
    foot.setCameraPreferences({ sensitivity: settings.sensitivity });
    saveSettings(settings);
  });

  settingInvertY.addEventListener("click", () => {
    sound.click();
    settings.invertY = !settings.invertY;
    saveSettings(settings);
    syncSettingsUI();
  });

  settingReducedMotion.addEventListener("click", () => {
    sound.click();
    settings.reducedMotion = !settings.reducedMotion;
    saveSettings(settings);
    syncSettingsUI();
  });

  settingSubtitles.addEventListener("click", () => {
    sound.click();
    settings.subtitles = !settings.subtitles;
    saveSettings(settings);
    syncSettingsUI();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-hud-scale]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.click();
      settings.hudScale = (btn.dataset.hudScale as "sm" | "md" | "lg") ?? "md";
      saveSettings(settings);
      syncSettingsUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-quality]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.click();
      settings.quality = btn.dataset.quality as GraphicsQuality;
      manager.applyQuality(settings.quality);
      saveSettings(settings);
      syncSettingsUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.click();
      settings.lighting = btn.dataset.preset as LightingPreset;
      manager.applyPreset(settings.lighting);
      saveSettings(settings);
      syncSettingsUI();
    });
  });

  settingTouchToggle.addEventListener("click", () => {
    sound.click();
    settings.touchUi = !settings.touchUi;
    saveSettings(settings);
    syncSettingsUI();
  });
  settingGuidedObjectives.addEventListener("click", () => {
    sound.click();
    settings.guidedObjectives = !settings.guidedObjectives;
    saveSettings(settings);
    syncSettingsUI();
  });

  function isAnyModalOpen(): boolean {
    return (
      !settingsModal.classList.contains("hidden") ||
      !manualModal.classList.contains("hidden") ||
      !mapModal.classList.contains("hidden") ||
      !radioModal.classList.contains("hidden") ||
      !badgeModal.classList.contains("hidden") ||
      !spottedModal.classList.contains("hidden") ||
      reportScreen.isOpen() ||
      investigationModal.isOpen() ||
      fieldMap.isOpen() ||
      !debriefModal.classList.contains("hidden") ||
      !dialogueModal.classList.contains("hidden") ||
      !afterActionModal.classList.contains("hidden")
    );
  }

  function openJournal(): void {
    sound.click();
    renderFieldManual();
    manualModal.classList.remove("hidden");
    applyTouchUi();
  }

  function openSettings(): void {
    sound.click();
    syncSettingsUI();
    settingsModal.classList.remove("hidden");
    applyTouchUi();
  }

  function closeSettings(): void {
    sound.click();
    settingsModal.classList.add("hidden");
    applyTouchUi();
  }

  btnTitleJournal.addEventListener("click", openJournal);
  btnHudJournal.addEventListener("click", openJournal);
  btnFieldManual.addEventListener("click", openJournal);
  closeManualBtn.addEventListener("click", () => {
    sound.click();
    manualModal.classList.add("hidden");
    applyTouchUi();
  });
  manualUnlockAllBtn.addEventListener("click", () => {
    sound.success();
    unlockEntries(FIELD_MANUAL_ENTRIES.map((e) => e.id));
    renderFieldManual();
  });

  btnTitleSettings.addEventListener("click", openSettings);
  btnHudSettings.addEventListener("click", openSettings);
  closeSettingsBtn.addEventListener("click", closeSettings);
  btnSettingsResume.addEventListener("click", closeSettings);

  // Toast / NPC Dialogue & FIELD NOTE card helpers
  let toastTimer: number | null = null;
  function isDialogueCardOpen(): boolean {
    return (
      !discoveryToast.classList.contains("hidden") &&
      (!toastSummary.classList.contains("toast-empty") ||
        !toastFactWrap.classList.contains("toast-empty"))
    );
  }
  function syncFootCamButton(): void {
    const isThird = foot.cameraMode === "third";
    touchCamSub.textContent = isThird ? "3P" : "1P";
    touchCamBtn.classList.toggle("active", isThird);
    touchCamBtn.setAttribute("aria-pressed", String(isThird));
    const isCrouched = foot.crouching;
    touchCrouchBtn.classList.toggle("active", isCrouched);
    touchCrouchSub.textContent = isCrouched ? "Low" : "Stand";
  }

  function toggleFootCrouch(): void {
    const crouched = foot.toggleCrouch();
    sound.click();
    syncFootCamButton();
    if (crouched) {
      openInfoToast("STEALTH", "Crouched — Low Profile", "Reduced movement speed and smaller patrol detection radius.", "", 1800);
    }
  }
  function toggleFootCamera(): void {
    sound.click();
    foot.toggleCameraMode();
    syncFootCamButton();
  }
  function syncDialogueOverlayState(): void {
    const dialogueOpen = isDialogueCardOpen();
    document.body.classList.toggle("dialogue-open", dialogueOpen);
    touchBinoBtn.classList.toggle("hidden", dialogueOpen);
    touchCamBtn.classList.toggle("hidden", dialogueOpen || Boolean(fleet.activeId));
    touchCrouchBtn.classList.toggle("hidden", dialogueOpen || Boolean(fleet.activeId));
    if (dialogueOpen) {
      touchInteractBtn.classList.add("hidden");
      btnContextPrompt.classList.add("hidden");
      promptStack.classList.add("hidden");
    }
  }
  function hideInfoToast(): void {
    discoveryToast.classList.add("hidden");
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    syncDialogueOverlayState();
  }
  function openInfoToast(tag: string, title: string, summary = "", fact = "", durationMs = 3600): void {
    toastTag.textContent = tag;
    toastTitle.textContent = title;
    toastSummary.textContent = summary;
    toastSummary.classList.toggle("toast-empty", !summary);
    toastFact.textContent = fact;
    toastFactLabel.textContent = fact ? "FIELD NOTE" : "";
    toastFactWrap.classList.toggle("toast-empty", !fact);
    discoveryToast.classList.remove("hidden");
    syncDialogueOverlayState();
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      hideInfoToast();
    }, durationMs);
  }
  closeToastBtn.addEventListener("click", () => {
    sound.click();
    hideInfoToast();
  });

  // OP-4 & Field Cover Binoculars setup
  let binoFieldMode = false;
  const binoSpotted = new Set<string>();
  const binoTargets = [
    {
      id: "bino-truck",
      label: "GMC CCKW 6×6",
      mapLeft: "62%",
      mapTop: "42%",
      isStealth: false,
      getPos: () => fleet.getVehicle("truck").pos.clone().add(new THREE.Vector3(0, 2.0, 0)),
    },
    {
      id: "bino-bridge",
      label: "East Timber Bridge",
      mapLeft: "75%",
      mapTop: "54%",
      isStealth: false,
      getPos: () => new THREE.Vector3(88, getTerrainHeight(88, 21) + 2.0, 21),
    },
    {
      id: "bino-sherman",
      label: "M4A3(76)W Sherman",
      mapLeft: "50%",
      mapTop: "49%",
      isStealth: false,
      getPos: () => fleet.getVehicle("sherman").pos.clone().add(new THREE.Vector3(0, 2.2, 0)),
    },
    {
      id: "bino-depot",
      label: "Old Supply Depot",
      mapLeft: "64%",
      mapTop: "36%",
      isStealth: false,
      getPos: () => new THREE.Vector3(48, getTerrainHeight(48, -32) + 2.2, -32),
    },
    ...stealth.targets.map((st) => ({
      id: st.id,
      label: st.label,
      mapLeft: "28%",
      mapTop: "62%",
      isStealth: true,
      getPos: () => new THREE.Vector3(st.x, getTerrainHeight(st.x, st.z) + st.yOffset, st.z),
    })),
  ];
  const syncPhotoPinsOnMap = () => {
    mapPhotoPins.innerHTML = "";
    for (const bt of binoTargets) {
      if (!binoSpotted.has(bt.id)) continue;
      const pin = document.createElement("button");
      pin.className = "map-pin photo-pin";
      pin.style.left = bt.mapLeft;
      pin.style.top = bt.mapTop;
      pin.textContent = `📷 ${bt.label}`;
      pin.addEventListener("click", () => {
        sound.click();
        mapNote.textContent = `Recon Photo Logged: ${bt.label}.`;
      });
      mapPhotoPins.appendChild(pin);
    }
  };
  let binoPulseTimer: number | null = null;
  const showBinoTagPulse = (badge: string, name: string) => {
    binoTagPulseBadge.textContent = badge;
    binoTagPulseName.textContent = name;
    binoTagPulse.classList.remove("hidden", "animate");
    void binoTagPulse.offsetWidth;
    binoTagPulse.classList.add("animate");
    if (binoPulseTimer !== null) window.clearTimeout(binoPulseTimer);
    binoPulseTimer = window.setTimeout(() => {
      binoTagPulse.classList.add("hidden");
      binoTagPulse.classList.remove("animate");
      binoPulseTimer = null;
    }, 1850);
  };
  const binoPinMap = new Map<string, HTMLButtonElement>();
  const registerBinoTag = (bt: (typeof binoTargets)[number]) => {
    if (!binoSpotted.has(bt.id)) {
      binoSpotted.add(bt.id);
      binoPinMap.get(bt.id)?.classList.add("spotted");
      if (bt.isStealth) {
        stealth.tagTarget(bt.id);
        unlockEntries(["jrn-recon-by-stealth"]);
        showBeatBanner(`RECON ${stealth.taggedCount}/${stealth.targets.length} TAGGED`, bt.label);
      }
      sound.shutter();
      const opCount = binoTargets.filter((x) => !x.isStealth && binoSpotted.has(x.id)).length;
      const stealthCount = stealth.taggedCount;
      binoSpottedCount.textContent = binoFieldMode
        ? `${stealthCount}/${stealth.targets.length} Intel`
        : `${opCount}/4`;
      showBinoTagPulse(
        bt.isStealth ? `INTEL ${stealthCount}/${stealth.targets.length}` : `TAGGED ${opCount}/4`,
        bt.label
      );
      syncPhotoPinsOnMap();
      if (bt.id === "bino-bridge" && setStoryFlag(progress, OP4_BRIDGE_FLAG)) {
        saveProgress(progress);
        showBeatBanner("BRIDGE MARKED", `Next: ${getCurrentStep().title}`, 5200);
      }
      checkBinoStoryObjective();
      return true;
    }
    return false;
  };
  for (const bt of binoTargets) {
    const el = document.createElement("button");
    el.className = "bino-target";
    el.textContent = bt.label;
    el.addEventListener("click", () => {
      if (registerBinoTag(bt)) {
        if (bt.isStealth) {
          openInfoToast("INTEL TAGGED", bt.label, "Report back to Lt. Arthur Miller at Farmhouse HQ when ready.", "", 3600);
        }
      } else {
        sound.click();
      }
    });
    binoTargetsLayer.appendChild(el);
    binoPinMap.set(bt.id, el);
  }
  const binoLos = createBinoLosChecker(openWorld.group);
  binoSnapBtn.addEventListener("click", () => {
    sound.shutter();
    shutterFlash.classList.remove("hidden");
    window.setTimeout(() => shutterFlash.classList.add("hidden"), 110);
    let bestTarget: (typeof binoTargets)[number] | null = null;
    let bestDist = Infinity;
    for (const bt of binoTargets) {
      if (bt.isStealth !== binoFieldMode) continue;
      const worldPos = bt.getPos();
      // OP-4 was sited to see its four targets; hills only block hand-held binoculars
      if (binoFieldMode && !binoLos.hasClearLineOfSight(manager.camera.position, worldPos)) continue;
      const p = worldPos.project(manager.camera);
      if (p.z < -1 || p.z > 1) continue;
      const d = Math.hypot(p.x, p.y);
      if (d < 0.72 && d < bestDist) {
        bestDist = d;
        bestTarget = bt;
      }
    }
    if (bestTarget && registerBinoTag(bestTarget)) {
      openInfoToast(
        bestTarget.isStealth ? "INTEL TAGGED" : "PHOTO TAGGED",
        bestTarget.label,
        bestTarget.isStealth ? "Report back to Lt. Arthur Miller at Farmhouse HQ." : "",
        "",
        3400
      );
    } else if (bestTarget) {
      openInfoToast("SNAPSHOT SAVED", bestTarget.label);
    } else {
      openInfoToast("SNAPSHOT SAVED", binoFieldMode ? "Village Edge" : "Normandy Valley");
    }
  });

  function enterBinoculars(forceOp4 = false): void {
    binoLesson?.markUsed();
    const distToOp4 = Math.hypot(foot.pos.x - 16, foot.pos.z + 99);
    binoFieldMode = !forceOp4 && distToOp4 > 28;
    binoActive = true;
    // At OP-4, open facing East Timber Bridge until it is marked
    binoYaw = binoFieldMode ? foot.yaw : hasStoryFlag(progress, OP4_BRIDGE_FLAG) ? 0.18 : 0.54;
    binoPitch = binoFieldMode ? THREE.MathUtils.clamp(-foot.pitch * 0.6, -0.35, 0.35) : -0.03;
    const opCount = binoTargets.filter((x) => !x.isStealth && binoSpotted.has(x.id)).length;
    binoSpottedCount.textContent = binoFieldMode
      ? `${stealth.taggedCount}/${stealth.targets.length} Intel`
      : `${opCount}/4`;
    foot.setAvatarVisible(false);
    binoOverlay.classList.remove("hidden");
    hideInfoToast();
    manager.camera.fov = 22;
    manager.camera.updateProjectionMatrix();
    sound.click();
    applyTouchUi();
  }
  function exitBinoculars(): void {
    binoActive = false;
    foot.setAvatarVisible(!fleet.activeId);
    binoOverlay.classList.add("hidden");
    binoReticleReadout.classList.add("hidden");
    binoTagPulse.classList.add("hidden");
    binoTagPulse.classList.remove("animate");
    binoOverlay.classList.remove("reticle-locked", "reticle-tagged");
    manager.camera.fov = 42;
    manager.camera.updateProjectionMatrix();
    sound.click();
    applyTouchUi();
  }
  binoLesson = createBinoLesson(touchBinoBtn);
  binoExitBtn.addEventListener("click", exitBinoculars);
  touchCrouchBtn.addEventListener("click", () => {
    if (!fleet.activeId && !binoActive) toggleFootCrouch();
  });
  touchCamBtn.addEventListener("click", () => {
    if (fleet.activeId) {
      sound.click();
      fleet.cycleCameraMode();
    } else if (!binoActive) {
      toggleFootCamera();
    }
  });
  touchBinoBtn.addEventListener("click", () => {
    if (binoActive) exitBinoculars();
    else enterBinoculars(false);
  });

  // Spotted / Compromised Retry & Lt. Miller Debrief handlers
  const resetStealthRun = (respawnAtOverlook: boolean) => {
    stealth.resetMission();
    for (const bt of binoTargets) {
      if (bt.isStealth) {
        binoSpotted.delete(bt.id);
        binoPinMap.get(bt.id)?.classList.remove("spotted");
      }
    }
    spottedModal.classList.add("hidden");
    debriefModal.classList.add("hidden");
    stealthHud.classList.add("hidden");
    if (respawnAtOverlook) {
      foot.setCrouch(true);
      foot.spawnAt(-102, 12, -Math.PI * 0.65, 0.08);
      syncFootCamButton();
    }
    applyTouchUi();
  };

  btnSpottedRetry.addEventListener("click", () => {
    sound.click();
    resetStealthRun(true);
    openInfoToast("RECON RESET", "Try again from hedgerow cover — keep Crouch (C) active near patrols.");
  });

  const openDebriefModal = () => {
    debriefTagCount.textContent = `${stealth.taggedCount}/${stealth.targets.length}`;
    debriefSummary.classList.remove("hidden");
    debriefChoices.classList.remove("hidden");
    debriefResult.classList.add("hidden");
    debriefModal.classList.remove("hidden");
    applyTouchUi();
  };

  closeDebriefBtn.addEventListener("click", () => {
    debriefModal.classList.add("hidden");
    applyTouchUi();
  });
  btnDebriefContinue.addEventListener("click", () => {
    debriefModal.classList.add("hidden");
    applyTouchUi();
  });
  btnDebriefRetry.addEventListener("click", () => {
    sound.click();
    resetStealthRun(true);
  });

  closeDialogueBtn.addEventListener("click", () => {
    dialogueModal.classList.add("hidden");
    applyTouchUi();
  });

  const ENDING_OUTCOMES: Record<string, { title: string; copy: string }> = {
    "md.ending.whole": {
      title: "The Whole Picture",
      copy: "T/5 Daniel Frye is recovered safely with his broken wrist treated. The village contact remains unnamed and protected from follow-up sweeps. Lt. Miller sends trucks across the East Timber Bridge while the Sherman column holds for engineers — zero armor lost.",
    },
    "md.ending.name": {
      title: "The Right Road, a Name Too Many",
      copy: "T/5 Daniel Frye is recovered and the Sherman column safely holds short of the weakened bridge while trucks cross. However, naming the café contact puts the village under official inquiry and exposes civilians who helped in the dark.",
    },
    "md.ending.hold": {
      title: "An Honest Blank",
      copy: "With unconfirmed bridge intelligence, Lt. Miller holds the Sherman column at Farmhouse HQ rather than risking a crossing. Frye's fate remains unresolved in the evening log, but both the village and the armored column stay intact.",
    },
    "md.ending.yesterday": {
      title: "Yesterday's Map",
      copy: "Acting on outdated routing, the lead Sherman halts at the East Timber Bridge just in time. No one is hurt and the village stays clear, but the column loses three hours turning back through the valley in full earshot of patrols.",
    },
  };

  function openAfterActionReport(endingFlag: string): void {
    const info = ENDING_OUTCOMES[endingFlag] ?? {
      title: "Recon Report Filed",
      copy: "Your report has been logged at Farmhouse HQ. Normandy remains open to explore.",
    };
    const tagged = stealth.taggedCount;
    const leads = getLeadsFoundCount();
    const clues = UNMARKED_DISCOVERIES.filter((d) =>
      hasStoryFlag(progress, getDiscoverySeenFlag(d.id))
    ).length;

    const isGhost = !progress.everSpotted && tagged >= stealth.targets.length;
    const isUnseen = !progress.everSpotted;
    const rankClass = isGhost ? "ghost" : isUnseen ? "unseen" : "compromised";
    const rankLabel = isGhost ? "GHOST" : isUnseen ? "UNSEEN" : "COMPROMISED";
    const rankSub = isGhost
      ? "0 detections & all 3 patrol targets tagged"
      : isUnseen
        ? `0 detections (${tagged}/${stealth.targets.length} targets tagged)`
        : `Spotted ${progress.timesSpotted}× during recon`;

    aarEndingTitle.textContent = info.title;
    aarOutcomeCopy.textContent = info.copy;
    aarRankBadge.textContent = rankLabel;
    aarRankBadge.className = `aar-rank-badge ${rankClass}`;
    aarRankSub.textContent = rankSub;
    aarStatTargets.textContent = `${tagged}/${stealth.targets.length}`;
    aarStatLeads.textContent = `${leads}/${PHASE3_LEAD_FLAGS.length}`;
    aarStatClues.textContent = `${clues}/${UNMARKED_DISCOVERIES.length}`;

    dialogueModal.classList.add("hidden");
    afterActionModal.classList.remove("hidden");
    syncStoryTrackerUI();
    applyTouchUi();
  }

  const closeAfterAction = () => {
    afterActionModal.classList.add("hidden");
    applyTouchUi();
  };
  closeAarBtn.addEventListener("click", () => {
    sound.click();
    closeAfterAction();
  });
  btnAarKeep.addEventListener("click", () => {
    sound.click();
    closeAfterAction();
  });
  function openStructuredReportScreen(): void {
    applyPhase3Flags(["md.started"]);
    dialogueModal.classList.add("hidden");
    reportScreen.open(progress, () => {
      dawnScene?.clear();
      saveProgress(progress);
      syncStoryTrackerUI();
      applyTouchUi();
      sound.click();
      playDawnTransition(() => {
        manager.applyPreset("dawn");
        const nextDawn = dawnScene?.getSavedState(progress);
        if (nextDawn) dawnScene?.applyState(nextDawn);
        showBeatBanner("DAWN", "See what happened at East Timber Bridge", 4400);
      });
    });
    applyTouchUi();
  }

  btnAarReplay.addEventListener("click", () => {
    sound.click();
    afterActionModal.classList.add("hidden");
    openStructuredReportScreen();
  });
  btnAarNewRun.addEventListener("click", () => {
    sound.click();
    storyStep = 0;
    progress.storyStep = 0;
    progress.debriefAnswered = false;
    progress.everSpotted = false;
    progress.timesSpotted = 0;
    progress.storyFlags = progress.storyFlags.filter((f) => !f.startsWith("md."));
    progress.fryeMode = undefined;
    progress.fryePos = undefined;
    fryeEscort.reset();
    escortBeats.reset();
    people.getNpcRoot("npc-frye")?.position.copy(fryeEscort.getState().pos);
    fryeSpotCooldown = 0;
    northLaneClosure.clear();
    stealth.removeAlarmPatrol();
    alarmHud.sync(progress);
    dawnScene?.clear();
    manager.applyPreset(settings.lighting);
    saveProgress(progress);
    resetStealthRun(false);
    spottedVignette.classList.add("hidden");
    afterActionModal.classList.add("hidden");
    if (foot.insideHq) foot.exitFieldHq();
    foot.setCrouch(false);
    foot.spawnAt(SPAWN_X, SPAWN_Z, SPAWN_YAW, 0.08);
    syncFootCamButton();
    syncStoryTrackerUI();
    applyTouchUi();
    openInfoToast("NEW RECON RUN", "Slip through Normandy unseen and report to Lt. Miller at Farmhouse HQ.");
  });

  function applyPhase3Flags(flags: readonly string[] | undefined): void {
    if (!flags || flags.length === 0) return;
    const hadFryeFound = hasStoryFlag(progress, "md.frye.found");
    let changed = false;
    for (const f of flags) {
      if (setStoryFlag(progress, f)) changed = true;
    }
    const nowFryeFound = hasStoryFlag(progress, "md.frye.found");
    if (hasStoryFlag(progress, "md.prologue.complete")) {
      unlockEntries(["note-first-clean-report"]);
    }
    if (hasStoryFlag(progress, "md.lead.mark")) {
      unlockEntries(["note-chalk-swallow"]);
    }
    if (hasStoryFlag(progress, "md.lead.jeep")) {
      unlockEntries(["note-low-road"]);
    }
    if (hasStoryFlag(progress, "md.lead.wire")) {
      unlockEntries(["note-clean-cut", "jrn-ee8-telephone"]);
    }
    if (hasStoryFlag(progress, "md.complete")) {
      unlockEntries(["jrn-missing-dispatch", "jrn-east-timber-bridge"]);
    }
    if (hasStoryFlag(progress, "md.dispatch.read")) {
      unlockEntries(["jrn-bridge-plates", "jrn-east-timber-bridge"]);
    }
    if (hasStoryFlag(progress, "md.auvray.contact")) {
      unlockEntries(["jrn-women-couriers"]);
    }
    if (hasStoryFlag(progress, "md.ending.whole")) {
      unlockEntries(["note-ending-whole"]);
    }
    if (hasStoryFlag(progress, "md.ending.name")) {
      unlockEntries(["note-ending-name"]);
    }
    if (hasStoryFlag(progress, "md.ending.hold")) {
      unlockEntries(["note-ending-hold"]);
    }
    if (hasStoryFlag(progress, "md.ending.yesterday")) {
      unlockEntries(["note-ending-yesterday"]);
    }
    if (changed) {
      saveProgress(progress);
      syncStoryTrackerUI();
    }
    if (!hadFryeFound && nowFryeFound && getActiveMissionStage() === 4) {
      showBeatBanner(
        "COURIER FOUND",
        hasStoryFlag(progress, "md.frye.at_hq") ? "Report to Lt. Miller at HQ" : "Get Frye to HQ",
        3400
      );
    }
  }

  function openNarrativeNode(nodeId: string): void {
    const node = getDialogueNode(nodeId);
    if (!node) {
      dialogueModal.classList.add("hidden");
      applyTouchUi();
      return;
    }
    applyPhase3Flags(node.set);
    const activeEnding = PHASE3_ENDING_FLAGS.find((f) => hasStoryFlag(progress, f));
    if (
      activeEnding &&
      (nodeId === "end_whole" || nodeId === "end_name" || nodeId === "end_hold" || nodeId === "end_yesterday")
    ) {
      sound.badgeUnlock();
      openAfterActionReport(activeEnding);
      return;
    }
    dialogueSpeaker.textContent = node.speaker;
    dialogueText.textContent = node.text;
    dialogueChoicesEl.innerHTML = "";
    const choices = getAvailableChoices(node, progress);
    if (choices.length === 0) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dialogue-choice-btn";
      btn.textContent = "Close.";
      btn.addEventListener("click", () => {
        sound.click();
        dialogueModal.classList.add("hidden");
        applyTouchUi();
      });
      dialogueChoicesEl.appendChild(btn);
    } else {
      for (const ch of choices) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dialogue-choice-btn";
        btn.textContent = ch.text;
        btn.addEventListener("click", () => {
          sound.click();
          // Re-opening the report from mil_done opens the structured report screen so ending & dawn stay in sync
          if (nodeId === "mil_done" && ch.to === "mil_report") {
            openStructuredReportScreen();
            return;
          }
          if (ch.clear && ch.clear.length > 0) {
            clearStoryFlags(progress, ch.clear);
          }
          applyPhase3Flags(ch.set);
          saveProgress(progress);
          if (ch.to) {
            openNarrativeNode(ch.to);
          } else {
            dialogueModal.classList.add("hidden");
            applyTouchUi();
            if (
              nodeId === "mil_prologue_brief" ||
              nodeId === "mil_prologue_detail" ||
              nodeId === "mil_prologue_route"
            ) {
              // OP-4 is where the player learns the binoculars now
              syncStoryTrackerUI();
            }
          }
        });
        dialogueChoicesEl.appendChild(btn);
      }
    }
    dialogueModal.classList.remove("hidden");
    applyTouchUi();
  }

  function openNarrativeDialogue(npcId: string): boolean {
    const entry = resolveEntryNode(npcId, progress);
    if (!entry) return false;
    openNarrativeNode(entry);
    return true;
  }

  debriefChoices.querySelectorAll<HTMLButtonElement>(".debrief-choice-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const route = btn.dataset.route;
      const tagged = stealth.taggedCount;
      const goodIntel = tagged >= 2 && route === "east";
      progress.debriefAnswered = true;
      saveProgress(progress);
      debriefSummary.classList.add("hidden");
      debriefChoices.classList.add("hidden");
      debriefResult.classList.remove("hidden", "good", "bad");
      if (goodIntel) {
        sound.success();
        debriefResult.classList.add("good");
        debriefEndingEyebrow.textContent = "ENDING 1 • GOOD INTEL";
        debriefEndingTitle.textContent = "Convoy Avoids Ambush Safely";
        debriefEndingCopy.textContent = `With ${tagged}/3 targets confirmed, you steered the M4A3(76)W column onto the East Bypass Road. The convoy bypassed both the north lane roadblock and the south hedgerow ambush without incident.`;
      } else {
        sound.click();
        debriefResult.classList.add("bad");
        debriefEndingEyebrow.textContent = "ENDING 2 • INCOMPLETE / BAD INTEL";
        debriefEndingTitle.textContent = "Convoy Forced to Turn Back";
        debriefEndingCopy.textContent =
          tagged < 2
            ? `With only ${tagged}/3 targets tagged, the convoy lacked enough warning to bypass the opposing roadblock and had to halt and turn back.`
            : "The convoy took a blocked or observed approach and was forced to turn back to Farmhouse HQ before nightfall.";
      }
    });
  });

  let binoDragging = false;
  let binoLastX = 0;
  let binoLastY = 0;
  canvas.addEventListener("pointerdown", (e) => {
    if (binoActive) {
      binoDragging = true;
      binoLastX = e.clientX;
      binoLastY = e.clientY;
    }
  });
  window.addEventListener("pointermove", (e) => {
    if (binoActive && binoDragging) {
      const dx = e.clientX - binoLastX;
      const dy = e.clientY - binoLastY;
      binoLastX = e.clientX;
      binoLastY = e.clientY;
      binoYaw -= dx * 0.004;
      binoPitch = THREE.MathUtils.clamp(binoPitch - dy * 0.0032, -0.42, 0.42);
    }
  });
  window.addEventListener("pointerup", () => {
    binoDragging = false;
  });

  // Aerial Map Modal
  closeMapBtn.addEventListener("click", () => {
    sound.click();
    mapModal.classList.add("hidden");
    applyTouchUi();
  });
  mapZoom.addEventListener("input", () => {
    mapStage.style.transform = `scale(${mapZoom.value})`;
  });
  document.querySelectorAll<HTMLButtonElement>(".map-pin").forEach((pin) => {
    pin.addEventListener("click", () => {
      sound.click();
      document.querySelectorAll(".map-pin").forEach((p) => p.classList.remove("active"));
      pin.classList.add("active");
      mapNote.textContent = pin.dataset.mapNote ?? "";
    });
  });

  // Field Radio Modal
  let radioTimer: number | null = null;
  const setRadioLockState = (state: "standby" | "locking" | "locked", label: string) => {
    radioLockPill.className = `radio-lock-pill ${state}`;
    radioLockPill.textContent = label;
  };
  closeRadioBtn.addEventListener("click", () => {
    sound.click();
    radioModal.classList.add("hidden");
    if (radioTimer) {
      window.clearInterval(radioTimer);
      radioTimer = null;
    }
    setRadioLockState("standby", "STANDBY");
    radioMeter.style.width = "12%";
    applyTouchUi();
  });
  radioPlayBtn.addEventListener("click", () => {
    sound.playRadioBroadcast();
    setRadioLockState("locking", "LOCKING…");
    radioTranscript.innerHTML =
      `<strong>[MORSE: . .- ... -.-- / ---.. ]</strong><br/>“42.8 MHz (fictionalized SCR-300 band net — not direct Sherman SCR-508 tank-net tuning), OP-4 weather update: Golden skies clearing, East Timber Bridge (fictionalized crossing) rated Class 40. Safe recon, over!”`;
    if (radioTimer) window.clearInterval(radioTimer);
    let ticks = 0;
    radioTimer = window.setInterval(() => {
      ticks++;
      if (ticks === 4) {
        setRadioLockState("locked", "SIGNAL LOCKED");
      }
      radioMeter.style.width = `${28 + Math.round(Math.random() * 68)}%`;
      if (ticks > 20 && radioTimer) {
        window.clearInterval(radioTimer);
        radioTimer = null;
        setRadioLockState("standby", "STANDBY");
        radioMeter.style.width = "14%";
      }
    }, 120);
  });

  // Mode Transitions
  function enterTitleScreen(): void {
    mode = "title";
    transitionActive = false;
    keybindBar.classList.add("hidden");
    if (fleet.activeId) {
      fleet.exit();
    }
    if (binoActive) exitBinoculars();
    if (foot.insideHq) foot.exitFieldHq();
    sound.setEngine(false);
    sound.setIndoorAmbience(false);
    sound.setWind(true);
    sound.setOutdoorNature(true);

    manager.museumGroup.visible = false;
    openWorld.group.visible = true;
    openWorld.setMarkersVisible(false);
    people.setPinsVisible(false);
    foot.setAvatarVisible(false);
    dust.group.visible = true;
    trackMarks.group.visible = true;
    fieldHq.group.visible = false;
    hotspotLayer.style.display = "none";
    manager.controls.enabled = false;

    titleScreen.classList.remove("hidden");
    hudCorner.classList.add("hidden");
    storyTracker.classList.add("hidden");
    stealthHud.classList.add("hidden");
    spottedVignette.classList.add("hidden");
    beatBanner.classList.add("hidden");
    missionBeaconGroup.visible = false;
    afterActionModal.classList.add("hidden");
    missionCompleteBanner.classList.add("hidden");
    compassBar.classList.add("hidden");
    worldHud.classList.add("hidden");
    promptStack.classList.add("hidden");
    vehicleSpeedo.classList.add("hidden");
    museumHeader.classList.add("hidden");
    museumFooter.classList.add("hidden");
    specsCard.classList.add("hidden");
    missionCard.classList.add("hidden");
    detailCard.classList.add("hidden");
    settingsModal.classList.add("hidden");
    hideInfoToast();
    applyTouchUi();
  }

  function startPlayingFromTitle(): void {
    sound.unlock();
    sound.click();
    sound.setWind(true);
    sound.setOutdoorNature(true);
    sound.setIndoorAmbience(false);

    // Ensure player starts cleanly at Crossroads/Farmhouse on foot
    foot.spawnAt(SPAWN_X, SPAWN_Z, SPAWN_YAW, 0.08);
    foot.setAvatarVisible(true);
    syncFootCamButton();
    const eyePose = foot.getCameraPose();

    transitionStartPos.copy(manager.camera.position);
    transitionStartLook.copy(currentLookVec);
    transitionEndPos.copy(eyePose.pos);
    transitionEndLook.copy(eyePose.look);
    transitionT = 0;
    transitionActive = true;

    mode = "play";
    openWorld.setMarkersVisible(true);
    people.setPinsVisible(true);
    titleScreen.classList.add("hidden");
    hudCorner.classList.remove("hidden");
    storyTracker.classList.remove("hidden");
    syncStoryTrackerUI();
    compassBar.classList.remove("hidden");
    worldHud.classList.remove("hidden");
    vehicleSpeedo.classList.add("hidden");
    museumHeader.classList.add("hidden");
    museumFooter.classList.add("hidden");
    specsCard.classList.add("hidden");
    missionCard.classList.add("hidden");
    detailCard.classList.add("hidden");
    applyTouchUi();
  }

  function enterVehicle(v: ManagedVehicle): void {
    sound.click();
    sound.setEngineProfile(v.profile.id);
    sound.setEngine(true);
    foot.pauseAnimation(true);
    foot.setAvatarVisible(false);
    const target = foot.getCameraPose().look;
    fleet.enter(v.profile.id, manager.camera.position, target);
    speedoVehicleName.textContent = v.profile.displayName;
    vehicleSpeedo.classList.remove("hidden");
    promptStack.classList.add("hidden");
    applyTouchUi();
  }

  function exitActiveVehicle(): void {
    if (!fleet.activeId) return;
    sound.click();
    sound.setEngine(false);
    exitGlideFromPos.copy(manager.camera.position);
    const av = fleet.active!;
    exitGlideFromLook.set(av.pos.x, av.pos.y + 1.8, av.pos.z);

    const result = fleet.exit();
    if (result) {
      foot.spawnAt(result.exitPos.x, result.exitPos.z, result.exitYaw, 0.08);
    }
    foot.setAvatarVisible(true);
    foot.resumeAnimation();
    syncFootCamButton();
    exitGlideT = 0;
    vehicleSpeedo.classList.add("hidden");
    manager.controls.enabled = false;
    applyTouchUi();
  }

  function openFryeActionMenu(): void {
    const mode = fryeEscort.getMode();
    const statusLine =
      mode === "hidden"
        ? "He is keeping low. Bring the Willys Jeep, or tell him to move with you."
        : mode === "following"
          ? "He is staying on your shoulder. Keep him moving toward Farmhouse HQ or tell him to stay hidden."
          : "He is safe behind the stone wall at Farmhouse HQ.";
    dialogueSpeaker.textContent = "T/5 Daniel Frye";
    dialogueText.textContent = statusLine;
    dialogueChoicesEl.innerHTML = "";
    const addBtn = (label: string, onClick: () => void) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dialogue-choice-btn";
      btn.textContent = label;
      btn.addEventListener("click", () => {
        sound.click();
        onClick();
      });
      dialogueChoicesEl.appendChild(btn);
    };
    addBtn("Follow me", () => {
      fryeEscort.setMode("following");
      fryeEscort.writeToSave(progress);
      saveProgress(progress);
      dialogueModal.classList.add("hidden");
      showBeatBanner("FRYE FOLLOWING", "Move slowly or crouch toward HQ", 3200);
      syncStoryTrackerUI();
      applyTouchUi();
    });
    addBtn("Stay hidden", () => {
      fryeEscort.setMode("hidden");
      fryeEscort.writeToSave(progress);
      saveProgress(progress);
      dialogueModal.classList.add("hidden");
      showBeatBanner("FRYE HIDDEN", "Bring the Willys Jeep to pick him up", 3200);
      syncStoryTrackerUI();
      applyTouchUi();
    });
    addBtn("Talk", () => {
      openNarrativeDialogue("npc-frye");
    });
    dialogueModal.classList.remove("hidden");
    applyTouchUi();
  }

  function interactWithFrye(): void {
    if (!canFindFrye(progress)) {
      showBeatBanner("NO TRAIL YET", "Find two clues, or one clue and ask Cpl. Kowalski", 3400);
      return;
    }
    const newlyFound = !hasStoryFlag(progress, "md.frye.found");
    applyPhase3Flags(["md.started", "md.frye.found"]);
    const fryeRoot = people.getNpcRoot("npc-frye");
    if (fryeEscort.startSecondHalf(fryeRoot)) {
      fryeEscort.writeToSave(progress);
      saveProgress(progress);
      stealth.triggerClearingSweep(FRYE_CLEARING_POS.x, FRYE_CLEARING_POS.z);
      showBeatBanner(
        "YOU FOUND FRYE",
        "A patrol is coming. Walk him home, or hide him and bring the Jeep",
        4200
      );
    }
    syncStoryTrackerUI();
    if (!newlyFound && fryeEscort.getMode() !== "safe_hq") {
      openFryeActionMenu();
      return;
    }
    openNarrativeDialogue("npc-frye");
  }

  function executeFootAction(action: FootPromptAction): void {
    if (action.kind === "enter-hq") {
      sound.click();
      hideInfoToast();
      foot.enterFieldHq();
      sound.setIndoorAmbience(true);
      sound.setOutdoorNature(false);
      openInfoToast("FARMHOUSE HQ", "Command Room");
      return;
    }
    if (action.kind === "bunker-slit") {
      enterBinoculars(true);
      return;
    }
    if (action.kind === "npc") {
      const { spec } = action.npc;
      action.npc.talked = true;
      sound.radioChirp();
      if (spec.unlockManualId) unlockEntries([spec.unlockManualId]);
      if (spec.id === "npc-farmhouse-lt") {
        // 1. Always deliver revised opening briefing first — prevents soft-lock if player tagged a target early
        if (storyStep === 0) {
          advanceStoryStep(1);
          openNarrativeNode("mil_prologue_brief");
          return;
        }
        // 1b. In Stage 4 (courier found / dispatch read / dispatch lost), open structured Lt. Miller report screen
        if (getActiveMissionStage() === 4 || hasStoryFlag(progress, "md.dispatch.lost")) {
          openStructuredReportScreen();
          return;
        }
        // 1c. After all 3 Crossroads recon targets are tagged, deliver the seamless handoff into Missing Dispatch
        if (stealth.taggedCount >= stealth.targets.length && !hasStoryFlag(progress, "md.prologue.complete")) {
          unlockEntries(["note-first-clean-report"]);
          openNarrativeNode("mil_crossroads_debrief");
          return;
        }
        // 2. Offer convoy debrief once per recon run if at least one target is tagged
        if (!progress.debriefAnswered && stealth.taggedCount >= 1) {
          openDebriefModal();
          return;
        }
        // 3. Otherwise enter The Missing Dispatch dialogue tree (after prologue or once started)
        if (storyStep >= 3 || hasStoryFlag(progress, "md.started")) {
          if (openNarrativeDialogue("npc-farmhouse-lt")) return;
        }
      }
      if (spec.id === "npc-frye") {
        interactWithFrye();
        return;
      }
      if (spec.id === "npc-motorpool-fuel") {
        if (storyStep === 2) {
          advanceStoryStep(3);
          return;
        }
        if (hasStoryFlag(progress, "md.started") || getLeadsFoundCount() > 0) {
          applyPhase3Flags(["md.started"]);
          if (openNarrativeDialogue("npc-motorpool-fuel")) return;
        }
      }
      const witness = WITNESS_DIALOGUES[spec.id];
      if (
        witness &&
        (hasStoryFlag(progress, "md.started") || storyStep >= 3 || getLeadsFoundCount() > 0) &&
        !hasStoryFlag(progress, "md.frye.found")
      ) {
        investigationModal.openWitness(witness, progress, () => {
          saveProgress(progress);
          syncStoryTrackerUI();
          applyTouchUi();
        });
        applyTouchUi();
        return;
      }
      openInfoToast(spec.role, spec.name, `“${spec.greeting}”`, spec.historicalNote, 6200);
      return;
    }
    if (action.kind === "interior-item") {
      const { item } = action;
      if (item.isExit) {
        sound.click();
        hideInfoToast();
        foot.exitFieldHq();
        sound.setIndoorAmbience(false);
        sound.setOutdoorNature(true);
        return;
      }
      item.discovered = true;
      if (item.unlockManualId) unlockEntries([item.unlockManualId]);
      else syncProgressUI();
      if (item.id === "hq-map") {
        sound.click();
        unlockEntries(["jrn-bocage-breakout"]);
        mapModal.classList.remove("hidden");
        applyTouchUi();
      } else if (item.id === "hq-radio") {
        sound.click();
        unlockEntries(["jrn-scr300-radio", "jrn-net-42-8"]);
        radioModal.classList.remove("hidden");
        applyTouchUi();
      } else {
        sound.success();
        openInfoToast(item.tag, item.title);
      }
    }
  }

  function executeContextPrompt(p: ContextPrompt): void {
    if (p.kind === "vehicle") {
      enterVehicle(p.vehicle);
    } else if (p.kind === "narrative-npc") {
      sound.radioChirp();
      if (p.npcId === "npc-frye") {
        interactWithFrye();
      } else {
        openNarrativeDialogue(p.npcId);
      }
    } else if (p.kind === "discovery") {
      sound.success();
      const d = p.discovery;
      const isNewLead = Boolean(d.flag) && !hasStoryFlag(progress, d.flag!);
      const flagsToSet: string[] = [getDiscoverySeenFlag(d.id)];
      if (d.flag) {
        flagsToSet.push(d.flag);
        if (d.startsStoryIfPrologueDone && storyStep >= 3) {
          flagsToSet.push("md.started");
        }
      }
      const readingSpec = CLUE_READINGS[d.id];
      if (readingSpec && !hasStoryFlag(progress, "md.frye.found")) {
        applyPhase3Flags([getDiscoverySeenFlag(d.id)]);
        if (d.unlockJournalId) unlockEntries([d.unlockJournalId]);
        investigationModal.openClueReading(readingSpec, progress, (opt) => {
          if (d.startsStoryIfPrologueDone && storyStep >= 3) {
            setStoryFlag(progress, "md.started");
          }
          saveProgress(progress);
          syncStoryTrackerUI();
          applyTouchUi();
          if (opt.isRight) {
            if (canFindFrye(progress) && !hasStoryFlag(progress, "md.frye.found")) {
              showBeatBanner("THE TRAIL LEADS SOUTH", "Search the clearing below Farmhouse HQ", 5200);
            } else {
              showBeatBanner("READING NOTED", opt.label, 3800);
            }
          } else {
            showBeatBanner("SEARCH AREA UPDATED", opt.resultNote, 4200);
          }
        });
        applyTouchUi();
        return;
      }
      applyPhase3Flags(flagsToSet);
      if (d.unlockJournalId) unlockEntries([d.unlockJournalId]);
      if (isNewLead) {
        const leadName = d.shortLabel ?? d.label;
        if (canFindFrye(progress) && !hasStoryFlag(progress, "md.frye.found")) {
          showBeatBanner("THE TRAIL LEADS SOUTH", "Search the clearing below Farmhouse HQ", 5200);
        } else {
          showBeatBanner("TRAIL FOUND", leadName);
        }
      }
      const tagLabel = d.flag ? `LEAD DISCOVERED • ${d.zone}` : `FIELD DISCOVERY • ${d.zone}`;
      openInfoToast(tagLabel, d.label, d.text, "", 7200);
    } else {
      executeFootAction(p.action);
    }
  }

  // Optional Archive / Recon Quiz Mode (tucked neatly inside Settings)
  let missionIdx = 0;
  let score = 0;
  let attempts = 0;
  let correctFirstTry = 0;
  let stepSolved = false;
  let stepMissed = false;
  let activeHotspotId: string | null = null;
  const pinMap = new Map<string, HTMLButtonElement>();
  const listBtnMap = new Map<string, HTMLButtonElement>();

  function resetTankToMuseumOrigin(): void {
    tank.group.position.set(0, 0, 0);
    tank.group.rotation.order = "XYZ";
    tank.group.rotation.set(0, 0, 0);
    manager.followShadowTarget(new THREE.Vector3(0, 0, 0));
    manager.controls.enabled = true;
    manager.setDefaultCameraFromBox(tank.box);
    sound.setEngine(false);
  }

  function enterArchiveMode(quiz = false): void {
    if (fleet.activeId) fleet.exit();
    if (foot.insideHq) foot.exitFieldHq();
    if (binoActive) exitBinoculars();
    settingsModal.classList.add("hidden");
    sound.setPlaneProximity(999, false);
    sound.setConvoyProximity(999, false);
    sound.setOutdoorNature(false);
    sound.setIndoorAmbience(false);

    mode = quiz ? "mission" : "archive";
    titleScreen.classList.add("hidden");
    hudCorner.classList.add("hidden");
    storyTracker.classList.add("hidden");
    stealthHud.classList.add("hidden");
    spottedVignette.classList.add("hidden");
    beatBanner.classList.add("hidden");
    missionBeaconGroup.visible = false;
    compassBar.classList.add("hidden");
    worldHud.classList.add("hidden");
    promptStack.classList.add("hidden");
    touchLayer.classList.add("hidden");
    keybindBar.classList.add("hidden");

    manager.museumGroup.visible = true;
    openWorld.group.visible = false;
    foot.setAvatarVisible(false);
    dust.group.visible = false;
    trackMarks.group.visible = false;
    hotspotLayer.style.display = "block";
    museumHeader.classList.remove("hidden");
    museumFooter.classList.remove("hidden");
    btnPlayMission.classList.toggle("active", quiz);

    resetTankToMuseumOrigin();
    if (quiz) {
      missionIdx = 0;
      score = 0;
      attempts = 0;
      correctFirstTry = 0;
      specsCard.classList.add("hidden");
      missionCard.classList.remove("hidden");
      renderMissionStep();
    } else {
      specsCard.classList.remove("hidden");
      missionCard.classList.add("hidden");
      clearHotspot();
    }
  }

  function returnToOpenWorldFromArchive(): void {
    sound.click();
    mode = "play";
    museumHeader.classList.add("hidden");
    museumFooter.classList.add("hidden");
    specsCard.classList.add("hidden");
    missionCard.classList.add("hidden");
    detailCard.classList.add("hidden");
    badgeModal.classList.add("hidden");
    hotspotLayer.style.display = "none";

    manager.museumGroup.visible = false;
    openWorld.group.visible = true;
    openWorld.setMarkersVisible(true);
    people.setPinsVisible(true);
    foot.setAvatarVisible(true);
    syncFootCamButton();
    dust.group.visible = true;
    trackMarks.group.visible = true;
    hudCorner.classList.remove("hidden");
    storyTracker.classList.remove("hidden");
    syncStoryTrackerUI();
    compassBar.classList.remove("hidden");
    worldHud.classList.remove("hidden");
    manager.controls.enabled = false;
    tank.setYaw(0);
    fleet.ensureShermanInWorld();
    sound.setWind(true);
    sound.setOutdoorNature(true);
    applyTouchUi();
  }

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
      showMissionFeedback(false, `That’s the ${hs.label}. Keep searching!`);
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

  for (const hs of SHERMAN_HOTSPOTS) {
    const pin = document.createElement("button");
    pin.className = "hotspot-pin";
    pin.innerHTML = `<span class="hotspot-dot">${hs.number}</span><span>${hs.label}</span>`;
    pin.addEventListener("click", () => {
      if (mode === "mission") handleMissionHotspotClick(hs);
      else {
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

  // Wire buttons
  btnTitlePlay.addEventListener("click", startPlayingFromTitle);
  btnSettingsInspect.addEventListener("click", () => enterArchiveMode(false));
  btnSettingsTitle.addEventListener("click", () => {
    sound.click();
    enterTitleScreen();
  });
  btnBackToWorld.addEventListener("click", returnToOpenWorldFromArchive);
  btnPlayMission.addEventListener("click", () => {
    sound.click();
    enterArchiveMode(true);
  });
  missionExitBtn.addEventListener("click", () => enterArchiveMode(false));
  missionHintBtn.addEventListener("click", () => {
    sound.click();
    missionHintText.classList.toggle("hidden");
  });
  missionNextBtn.addEventListener("click", () => {
    sound.click();
    if (missionIdx < RECON_MISSIONS.length - 1) {
      missionIdx++;
      renderMissionStep();
    } else finishMission();
  });
  badgeOpenManualBtn.addEventListener("click", () => {
    badgeModal.classList.add("hidden");
    openJournal();
  });
  badgePlayAgainBtn.addEventListener("click", () => enterArchiveMode(true));

  btnVehCam.addEventListener("click", () => {
    sound.click();
    fleet.cycleCameraMode();
  });
  btnVehExit.addEventListener("click", exitActiveVehicle);
  touchExitBtn.addEventListener("click", exitActiveVehicle);

  btnContextPrompt.addEventListener("click", () => {
    if (currentPrompt) executeContextPrompt(currentPrompt);
  });
  touchInteractBtn.addEventListener("click", () => {
    if (currentPrompt) executeContextPrompt(currentPrompt);
  });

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

  // Direct 3D tap/click on any parked vehicle or NPC
  const raycaster = new THREE.Raycaster();
  const tapNdc = new THREE.Vector2();
  const handleWorldTap = (clientX: number, clientY: number) => {
    if (mode !== "play" || binoActive || isAnyModalOpen() || fleet.activeId) return;
    const rect = canvas.getBoundingClientRect();
    tapNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(tapNdc, manager.camera);

    // 1. Check click on any nearby drivable vehicle
    if (!foot.insideHq) {
      for (const v of fleet.all) {
        const dist = Math.hypot(foot.pos.x - v.pos.x, foot.pos.z - v.pos.z);
        if (dist <= v.profile.interactRadius + 1.5 && raycaster.intersectObject(v.group, true).length > 0) {
          enterVehicle(v);
          return;
        }
      }
      // 2. Check click on NPCs
      const npcHits = raycaster.intersectObject(people.npcGroup, true);
      if (npcHits.length > 0) {
        let cur: THREE.Object3D | null = npcHits[0].object;
        while (cur && !cur.userData.npcId) cur = cur.parent;
        const npcId = cur?.userData.npcId as string | undefined;
        const found = people.npcs.find((n) => n.spec.id === npcId);
        if (found) {
          executeFootAction({ kind: "npc", label: `Talk to ${found.spec.name}`, npc: found });
          return;
        }
      }
    }
  };

  let downX = 0;
  let downY = 0;
  canvas.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
    handleWorldTap(e.clientX, e.clientY);
  });

  // Unobstructed right-55% drag-to-look pad with smooth acceleration & independent pointerId
  new VirtualLookPad(
    lookPadEl,
    (dx, dy, speedFactor) => {
      if (mode !== "play" || isAnyModalOpen()) return;
      if (binoActive) {
        binoYaw -= dx * 0.004 * speedFactor;
        binoPitch = THREE.MathUtils.clamp(binoPitch - dy * 0.0032 * speedFactor, -0.42, 0.42);
        return;
      }
      if (!fleet.activeId) {
        foot.applyTouchLook(dx, dy, speedFactor);
      }
    },
    handleWorldTap
  );

  // Keyboard shortcuts
  const keys = new Set<string>();
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === " " && mode === "play" && fleet.activeId && !isAnyModalOpen()) {
      e.preventDefault();
    }
    keys.add(k);

    if (k === "m" && !e.repeat && !e.metaKey && !e.ctrlKey && mode === "play") {
      toggleFieldMap();
      return;
    }
    if (k === "escape" && fieldMap.isOpen()) {
      fieldMap.close();
      return;
    }
    if (k === "b" && mode === "play" && binoActive) {
      exitBinoculars();
      return;
    }
    if (k === "escape") {
      if (binoActive) {
        exitBinoculars();
      } else if (!mapModal.classList.contains("hidden")) {
        mapModal.classList.add("hidden");
      } else if (!radioModal.classList.contains("hidden")) {
        radioModal.classList.add("hidden");
      } else if (!dialogueModal.classList.contains("hidden")) {
        dialogueModal.classList.add("hidden");
      } else if (!afterActionModal.classList.contains("hidden")) {
        afterActionModal.classList.add("hidden");
      } else if (!debriefModal.classList.contains("hidden")) {
        debriefModal.classList.add("hidden");
      } else if (!manualModal.classList.contains("hidden")) {
        manualModal.classList.add("hidden");
      } else if (!settingsModal.classList.contains("hidden")) {
        closeSettings();
      } else if (!badgeModal.classList.contains("hidden")) {
        badgeModal.classList.add("hidden");
      } else if (activeHotspotId) {
        clearHotspot();
      } else if (isDialogueCardOpen()) {
        hideInfoToast();
      } else if (mode === "play") {
        openSettings();
      }
      applyTouchUi();
      return;
    }

    if (mode === "play" && !isAnyModalOpen() && !binoActive && !transitionActive) {
      if (fleet.activeId) {
        if (k === "f" || k === "e") {
          exitActiveVehicle();
        } else if (k === "c") {
          sound.click();
          fleet.cycleCameraMode();
        } else if (k === "r") {
          sound.click();
          fleet.resetActiveToSpawn();
        }
      } else {
        if ((k === "f" || k === "e") && currentPrompt && !isDialogueCardOpen()) {
          executeContextPrompt(currentPrompt);
        } else if (k === "c") {
          toggleFootCrouch();
        } else if (k === "v") {
          toggleFootCamera();
        } else if (k === "b") {
          enterBinoculars(false);
        } else if (k === "r") {
          if (foot.insideHq) foot.exitFieldHq();
          foot.spawnAt(SPAWN_X, SPAWN_Z, SPAWN_YAW, 0.08);
        }
      }
    } else if ((mode === "archive" || mode === "mission") && k === "r") {
      clearHotspot();
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

  // Initialize starting Title Screen state
  syncProgressUI();
  syncStoryTrackerUI();
  syncSettingsUI();
  enterTitleScreen();
  loadingOverlay.classList.add("done");

  const surfaceLabels: Record<ManagedVehicle["surface"], string> = {
    road: "Road",
    mud: "Mud",
    bridge: "Bridge",
    stream: "Stream",
    meadow: "Meadow",
  };

  const projVec = new THREE.Vector3();
  let lastTime = performance.now();
  const startTime = lastTime;

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastTime = performance.now();
    }
  });

  manager.scene.onBeforeRender = (_renderer, _scene, camera) => {
    openWorld.updateLod(camera as THREE.PerspectiveCamera);
  };

  function animate(now: number): void {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    const elapsed = (now - startTime) / 1000;
    lastTime = now;

    // Continuously guard against iOS Safari delayed orientationchange events
    if (isMobilePortrait() !== lastBlockedState) {
      syncPortraitGuard();
    }

    // 1. Live Cinematic Title Screen (slow Golden Hour orbit over Normandy Crossroads & Farmhouse)
    if (mode === "title") {
      openWorld.update(dt, elapsed);
      livingWorld.update(dt, elapsed, orbitTarget);
      people.update(dt, elapsed, orbitTarget);
      dust.update(dt);
      trackMarks.update(dt);
      sound.setPlaneProximity(orbitTarget.distanceTo(livingWorld.planePos), true);
      sound.setConvoyProximity(livingWorld.nearestConvoyDist, true);

      const angle = elapsed * 0.075 + 0.55;
      const radius = 39 + Math.sin(elapsed * 0.14) * 3.5;
      const cx = orbitTarget.x + Math.cos(angle) * radius;
      const cz = orbitTarget.z + Math.sin(angle) * radius;
      const cy = Math.max(getTerrainHeight(cx, cz) + 7.5, 13.5 + Math.sin(elapsed * 0.18) * 2.2);
      manager.camera.position.set(cx, cy, cz);
      currentLookVec.set(
        orbitTarget.x + Math.sin(elapsed * 0.1) * 3.5,
        getTerrainHeight(orbitTarget.x, orbitTarget.z) + 3.2,
        orbitTarget.z + 6
      );
      manager.camera.lookAt(currentLookVec);
      manager.followShadowTarget(orbitTarget);
      manager.renderOnly();
      return;
    }

    // 2. Unified Open-World Sandbox (Always on foot, hop into any parked vehicle!)
    if (mode === "play") {
      const activeVehicle = fleet.active;
      const activePos = activeVehicle ? activeVehicle.pos : foot.pos;
      const modalOpen = isAnyModalOpen();

      // Initialize permanent dawn tableau once models exist
      if (!dawnScene) {
        dawnScene = createDawnSceneController(
          openWorld.group,
          fleet.getVehicle("truck").group,
          fleet.getVehicle("sherman").group,
          people.getNpcRoot("npc-farmhouse-guard")
        );
      }
      const dawnRes = dawnScene.update(dt, elapsed, activePos, progress);
      const decoyRes = checkEmptyDecoyArea(activePos, progress);
      if (decoyRes) {
        saveProgress(progress);
        syncStoryTrackerUI();
        showBeatBanner(decoyRes.hintTitle.toUpperCase(), decoyRes.hintBody, 5200);
      }
      if (dawnRes.revealed && dawnRes.state) {
        saveProgress(progress);
        syncStoryTrackerUI();
        sound.badgeUnlock();
        if (dawnRes.state === "trucks_wait") {
          showBeatBanner(
            "DAWN — EAST TIMBER BRIDGE",
            "Trucks crossing while the Shermans wait for engineers",
            5200
          );
        } else if (dawnRes.state === "column_hold") {
          showBeatBanner(
            "DAWN — EAST TIMBER BRIDGE",
            "Empty bridge — the column waits west of the creek",
            5200
          );
        } else {
          showBeatBanner(
            "DAWN — EAST TIMBER BRIDGE",
            "Sherman nose-down in the creek — crew safe on the bank",
            5200
          );
        }
      }

      openWorld.update(dt, elapsed);
      livingWorld.update(dt, elapsed, activePos);
      people.update(dt, elapsed, !foot.insideHq ? activePos : orbitTarget);
      const fryeNode = people.getNpcRoot("npc-frye");
      if (fryeNode && !hasStoryFlag(progress, "md.frye.found")) {
        fryeNode.visible = canFindFrye(progress);
      }
      if (hasStoryFlag(progress, "md.frye.found")) {
        const escortRes = fryeEscort.update(
          dt,
          activePos,
          !activeVehicle && foot.crouching,
          activeVehicle?.profile.id === "jeep",
          MILLER_POS,
          people.getNpcRoot("npc-frye")
        );
        escortBeats.update(
          dt,
          activePos,
          fryeEscort.getMode(),
          stealth.getNearestPatrolDist(activePos.x, activePos.z),
          (line) => {
            showBeatBanner("T/5 DANIEL FRYE", line, 4400);
          }
        );
        if (fryeSpotCooldown > 0) fryeSpotCooldown -= dt;
        const fryeMode = fryeEscort.getMode();
        if (
          !modalOpen &&
          fryeSpotCooldown <= 0 &&
          (fryeMode === "following" || fryeMode === "hidden")
        ) {
          const fPos = fryeEscort.getState().pos;
          const rangeFactor = fryeMode === "hidden" ? 0.45 : 0.78;
          if (stealth.isPointSeenByPatrol(fPos.x, fPos.z, rangeFactor)) {
            fryeSpotCooldown = 15.0;
            progress.everSpotted = true;
            progress.timesSpotted += 1;
            const esc = handlePlayerSpotted(progress, stealth);
            saveProgress(progress);
            alarmHud.sync(progress);
            northLaneClosure.sync(progress, stealth);
            sound.click();
            showBeatBanner(
              esc.lostUnreadDispatch ? "FRYE SPOTTED — DISPATCH LOST" : esc.warned ? "SPOTTED — LAST CHANCE" : "FRYE SPOTTED",
              esc.warned
                ? "Break line of sight. If they see you again, the dispatch is gone"
                : esc.secondPatrolDeployed
                ? "North Lane closed — extra patrol deployed"
                : "Patrol saw Frye — get him moving to cover",
              4200
            );
          }
        }
        if (escortRes.fellBehind) {
          fryeEscort.writeToSave(progress);
          saveProgress(progress);
          showBeatBanner("FRYE STOPPED", "You got too far ahead — he is hiding behind cover", 3600);
          syncStoryTrackerUI();
        }
        if (escortRes.pickedUpByJeep) {
          fryeEscort.writeToSave(progress);
          saveProgress(progress);
          sound.success();
          showBeatBanner("FRYE ABOARD", "Drive back to Farmhouse HQ", 3200);
        }
        if (escortRes.arrivedHq) {
          fryeEscort.writeToSave(progress);
          saveProgress(progress);
          sound.badgeUnlock();
          if (hasStoryFlag(progress, "md.dispatch.lost")) {
            applyPhase3Flags(["md.frye.at_hq"]);
            showBeatBanner("FRYE SAFE AT HQ", "Pouch was lost — report to Lt. Arthur Miller", 4200);
          } else {
            applyPhase3Flags(["md.frye.at_hq", "md.dispatch.read"]);
            showBeatBanner("FRYE SAFE AT HQ", "Dispatch unsealed — Class 24 bridge! Report to Lt. Miller", 4600);
          }
          syncStoryTrackerUI();
        }
      }
      millerLabel.update(
        manager.camera,
        people.getNpcWorldPos("npc-farmhouse-lt"),
        mode === "play" && !foot.insideHq && !binoActive && !isAnyModalOpen(),
        window.innerWidth,
        window.innerHeight
      );
      trackMarks.update(dt);

      // Update optional catalog actors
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

      // Update top-center minimal compass bar (collision-aware labels + glowing story waypoint)
      const camDir = new THREE.Vector3();
      manager.camera.getWorldDirection(camDir);
      const camHeading = Math.atan2(camDir.x, camDir.z);
      const normDelta = (targetAngle: number) => {
        let d = targetAngle - camHeading;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return d;
      };
      const items: Array<{
        icon: string;
        label: string;
        angle: number;
        cls: string;
        priority: number;
      }> = [
        { icon: "N", label: "", angle: Math.PI, cls: "", priority: 60 },
        { icon: "E", label: "", angle: Math.PI * 0.5, cls: "", priority: 60 },
        { icon: "S", label: "", angle: 0, cls: "", priority: 60 },
        { icon: "W", label: "", angle: -Math.PI * 0.5, cls: "", priority: 60 },
        {
          icon: "⌂",
          label: "HQ",
          angle: Math.atan2(-14 - activePos.x, -76 - activePos.z),
          cls: "hq",
          priority: 50,
        },
        {
          icon: "⌂",
          label: "VILLAGE",
          angle: Math.atan2(VILLAGE_CROSSROADS.x - activePos.x, VILLAGE_CROSSROADS.z - activePos.z),
          cls: "village",
          priority: 50,
        },
      ];
      const step = getCurrentStep();
      const storyWp = step.target;
      if (storyStepText.textContent !== step.title || storySupportText.textContent !== step.how) {
        syncStoryTrackerUI();
      }
      const isAreaWaypoint = step.areaRadius !== undefined;
      if (storyWp) {
        const wpDist = Math.round(Math.hypot(storyWp.x - activePos.x, storyWp.z - activePos.z));
        items.push({
          icon: "★",
          label: `${step.marker.toUpperCase()} ${wpDist}m`,
          angle: Math.atan2(storyWp.x - activePos.x, storyWp.z - activePos.z),
          cls: "mission",
          priority: 100,
        });
      }

      // Update diegetic 3D active mission beacon (point targets only; search zones use the map circle)
      if (storyWp && !isAreaWaypoint && !foot.insideHq) {
        const by = getTerrainHeight(storyWp.x, storyWp.z);
        missionBeaconGroup.position.set(storyWp.x, by, storyWp.z);
        missionBeaconGroup.visible = true;
        const pulse = 0.92 + Math.sin(elapsed * 2.8) * 0.14;
        beaconRingMesh.scale.set(pulse, pulse, 1);
        beaconRingMat.opacity = 0.32 + Math.sin(elapsed * 2.8) * 0.12;
        beaconShaftMat.opacity = 0.1 + Math.sin(elapsed * 2.2) * 0.04;
      } else {
        missionBeaconGroup.visible = false;
      }

      const markerDist = storyWp ? Math.hypot(storyWp.x - activePos.x, storyWp.z - activePos.z) : 0;
      objectiveMarker.update(
        manager.camera,
        {
          visible:
            settings.guidedObjectives &&
            storyWp !== null &&
            !foot.insideHq &&
            !binoActive &&
            !isAnyModalOpen() &&
            markerDist > 4,
          label: step.marker,
          x: storyWp?.x ?? 0,
          y: storyWp ? getTerrainHeight(storyWp.x, storyWp.z) + 2.8 : 0,
          z: storyWp?.z ?? 0,
          distance: markerDist,
          insideArea: step.areaRadius !== undefined && markerDist < step.areaRadius,
        },
        window.innerWidth,
        window.innerHeight
      );

      const minimapGuidance = {
        activeTarget:
          storyWp && !isAreaWaypoint ? { x: storyWp.x, z: storyWp.z } : null,
        searchAreas:
          storyWp && step.areaRadius ? [{ x: storyWp.x, z: storyWp.z, radius: step.areaRadius }] : undefined,
        completedLeads: getCompletedLeadPositions(),
        elapsed,
      };
      if (!activeVehicle && !foot.insideHq) {
        for (const v of fleet.all) {
          const d = Math.hypot(v.pos.x - activePos.x, v.pos.z - activePos.z);
          if (d < 85) {
            items.push({
              icon: "◆",
              label: v.profile.shortLabel.toUpperCase(),
              angle: Math.atan2(v.pos.x - activePos.x, v.pos.z - activePos.z),
              cls: "tank",
              priority: 40,
            });
          }
        }
      }
      for (const m of openWorld.markers) {
        if (!m.discovered) {
          items.push({
            icon: "●",
            label: "",
            angle: Math.atan2(m.x - activePos.x, m.z - activePos.z),
            cls: "landmark",
            priority: 20,
          });
        }
      }
      const barWidth = compassTrack.clientWidth || 320;
      const visible = items
        .map((it) => {
          const diff = normDelta(it.angle);
          // Headings increase anticlockwise, so a positive difference is to the player's left
          const pct = 50 - (diff / 1.25) * 48;
          const px = (pct / 100) * barWidth;
          return {
            ...it,
            diff,
            pct,
            px,
            centerDistPx: Math.abs(px - barWidth * 0.5),
            estWidthPx: it.label ? Math.max(48, it.label.length * 7.2 + 28) : 16,
            showLabel: false,
            hiddenByLabel: false,
          };
        })
        .filter((it) => Math.abs(it.diff) <= 1.25);

      // Give text labels to the story waypoint and centered markers first; hide colliding labels
      const labelCandidates = visible
        .filter((it) => it.label.length > 0)
        .sort((a, b) => {
          if (a.cls === "mission" && b.cls !== "mission") return -1;
          if (b.cls === "mission" && a.cls !== "mission") return 1;
          if (Math.abs(a.centerDistPx - b.centerDistPx) > 10) return a.centerDistPx - b.centerDistPx;
          return b.priority - a.priority;
        });
      const acceptedLabels: Array<{ px: number; halfW: number; cls: string }> = [];
      for (const it of labelCandidates) {
        const halfW = it.estWidthPx * 0.5;
        const collides = acceptedLabels.some((acc) => Math.abs(it.px - acc.px) < Math.max(48, halfW + acc.halfW + 10));
        if (!collides) {
          it.showLabel = true;
          acceptedLabels.push({ px: it.px, halfW, cls: it.cls });
        }
      }

      // Suppress yellow landmark dots and any secondary icons that would overlap an accepted label (e.g. ★ LT. MILLER)
      for (const it of visible) {
        if (it.showLabel) continue;
        const overlapsLabel = acceptedLabels.some((acc) => Math.abs(it.px - acc.px) < acc.halfW + 14);
        if (overlapsLabel) {
          it.hiddenByLabel = true;
        }
      }

      let html = "";
      for (const it of visible) {
        if (it.hiddenByLabel) continue;
        const labelHtml = it.showLabel ? `<span class="compass-label">${it.label}</span>` : "";
        html += `<span class="compass-item ${it.cls}" style="left:${it.pct.toFixed(1)}%"><span class="compass-icon">${it.icon}</span>${labelHtml}</span>`;
      }
      compassTrack.innerHTML = html;

      // Handle smooth cinematic swoop from Title Screen -> First-Person Eye Level
      if (transitionActive) {
        transitionT = Math.min(1, transitionT + dt / transitionDuration);
        // Smooth cubic ease-out-in feel
        const e = 1 - Math.pow(1 - transitionT, 3);
        manager.camera.position.lerpVectors(transitionStartPos, transitionEndPos, e);
        const look = new THREE.Vector3().lerpVectors(transitionStartLook, transitionEndLook, e);
        manager.camera.lookAt(look);
        manager.followShadowTarget(foot.pos);
        minimap.render(fleet.all, null, {
          x: foot.pos.x,
          z: foot.pos.z,
          yaw: foot.yaw,
          insideHq: false,
        }, minimapGuidance);
        if (transitionT >= 1) transitionActive = false;
        dust.update(dt);
        manager.renderOnly();
        return;
      }

      // OP-4 or Field Cover Binocular View
      if (binoActive) {
        const panYaw =
          (keys.has("arrowleft") || keys.has("a") ? 1 : 0) -
          (keys.has("arrowright") || keys.has("d") ? 1 : 0);
        const panPitch =
          (keys.has("arrowup") || keys.has("w") ? 1 : 0) -
          (keys.has("arrowdown") || keys.has("s") ? 1 : 0);
        binoYaw += (panYaw * 0.92 - thumbstick.x * 1.1) * dt;
        binoPitch = THREE.MathUtils.clamp(
          binoPitch + (panPitch * 0.68 + thumbstick.y * 0.72) * dt,
          -0.42,
          0.42
        );
        const originX = binoFieldMode ? foot.pos.x : 16;
        const originZ = binoFieldMode ? foot.pos.z : -99;
        const eyeY = binoFieldMode
          ? foot.pos.y + (foot.crouching ? 1.06 : 1.66)
          : getTerrainHeight(16, -99) + 2.25;
        manager.camera.position.set(originX, eyeY, originZ);
        const cosP = Math.cos(binoPitch);
        manager.camera.lookAt(
          originX + Math.sin(binoYaw) * cosP * 60,
          eyeY + Math.sin(binoPitch) * 60,
          originZ + Math.cos(binoYaw) * cosP * 60
        );
        const rect = canvas.getBoundingClientRect();
        let reticleTarget: (typeof binoTargets)[number] | null = null;
        let reticleDistM = 0;
        let bestReticleNdc = 0.48;
        for (const bt of binoTargets) {
          const el = binoPinMap.get(bt.id)!;
          if (bt.isStealth !== binoFieldMode) {
            el.style.display = "none";
            continue;
          }
          const worldPt = bt.getPos();
          const hasLos =
            !binoFieldMode || binoLos.hasClearLineOfSight(manager.camera.position, worldPt);
          const distM = Math.round(manager.camera.position.distanceTo(worldPt));
          worldPt.project(manager.camera);
          const vis = hasLos && worldPt.z >= -1 && worldPt.z <= 1;
          el.style.display = vis ? "inline-flex" : "none";
          if (vis) {
            el.style.left = `${(worldPt.x * 0.5 + 0.5) * rect.width}px`;
            el.style.top = `${(-worldPt.y * 0.5 + 0.5) * rect.height}px`;
            const isTagged = binoSpotted.has(bt.id);
            el.textContent = isTagged
              ? `✓ ${bt.label} (${distM}m)`
              : `${bt.label} • ${distM}m`;
            const ndcDist = Math.hypot(worldPt.x, worldPt.y);
            if (ndcDist < bestReticleNdc) {
              bestReticleNdc = ndcDist;
              reticleTarget = bt;
              reticleDistM = distM;
            }
          }
        }
        if (reticleTarget) {
          const isTagged = binoSpotted.has(reticleTarget.id);
          const tPos = reticleTarget.getPos();
          const bearingRad = Math.atan2(tPos.x - originX, tPos.z - originZ);
          const bearingDeg = ((Math.round((THREE.MathUtils.radToDeg(Math.PI - bearingRad)) % 360) + 360) % 360);
          const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
          const cardinal = dirs[Math.round(bearingDeg / 45) % 8];
          binoReadoutName.textContent = reticleTarget.label;
          binoReadoutDist.textContent = `${reticleDistM} m • ${cardinal} ${String(bearingDeg).padStart(3, "0")}°`;
          binoReadoutState.textContent = isTagged ? "✓ TAGGED" : "LOCKED • SNAP";
          binoReticleReadout.classList.toggle("tagged", isTagged);
          binoReticleReadout.classList.remove("hidden");
          binoOverlay.classList.add("reticle-locked");
          binoOverlay.classList.toggle("reticle-tagged", isTagged);
        } else {
          binoReticleReadout.classList.add("hidden");
          binoOverlay.classList.remove("reticle-locked", "reticle-tagged");
        }
        // Keep patrols animating even while glassing from cover!
        const binoStealth = stealth.update(
          dt,
          foot.pos,
          0,
          foot.crouching,
          foot.detectionMultiplier,
          !modalOpen && !foot.insideHq && binoFieldMode
        );
        if (binoStealth.justSpotted) {
          progress.everSpotted = true;
          progress.timesSpotted += 1;
          const esc = handlePlayerSpotted(progress, stealth);
          saveProgress(progress);
          alarmHud.sync(progress);
          northLaneClosure.sync(progress, stealth);
          exitBinoculars();
          sound.click();
          if (esc.escapePos) {
            foot.spawnAt(esc.escapePos.x, esc.escapePos.z, esc.escapePos.yaw, 0.04);
          }
          showBeatBanner(
            esc.lostUnreadDispatch ? "CAUGHT — DISPATCH LOST" : esc.warned ? "SPOTTED — LAST CHANCE" : "ALARM RAISED",
            esc.warned
                ? "Break line of sight. If they see you again, the dispatch is gone"
                : esc.secondPatrolDeployed
              ? "North Lane closed — extra patrol deployed"
              : "North Lane closed — slip back into cover",
            4200
          );
        }
        // Hide desktop keybind bar while on title/archive/bino/modal or on touch UI
        if (!keybindBar.classList.contains("hidden")) keybindBar.classList.add("hidden");
        promptStack.classList.add("hidden");
        dust.update(dt);
        manager.renderOnly();
        return;
      }

      const dialogueOpen = isDialogueCardOpen();
      const actionsSuppressed = modalOpen || dialogueOpen;

      // Sync minimal desktop keybind pill bar (hidden on touch/mobile & modals)
      const showKeybindBar = !settings.touchUi && !modalOpen && !binoActive;
      keybindBar.classList.toggle("hidden", !showKeybindBar);
      if (showKeybindBar) {
        const driving = Boolean(activeVehicle);
        kbCrouch.classList.toggle("hidden", driving);
        kbCam.classList.toggle("hidden", driving);
        kbBino.classList.toggle("hidden", driving);
        kbInteract.classList.toggle("hidden", driving);
        kbVehCam.classList.toggle("hidden", !driving);
        kbVehExit.classList.toggle("hidden", !driving);
        kbVehReset.classList.toggle("hidden", !driving);
      }

      if (activeVehicle) {
        // Driving any of the 3 vehicles (Sherman, Willys Jeep, Supply Truck)
        if (!modalOpen) {
          fleet.updateActive(
            dt,
            keys,
            manager.camera,
            manager.controls,
            settings.touchUi ? thumbstick : undefined
          );
        }
        dust.update(dt);
        sound.setPlaneProximity(activeVehicle.pos.distanceTo(livingWorld.planePos), true);
        sound.setConvoyProximity(livingWorld.nearestConvoyDist, true);
        sound.setEngineSpeed(fleet.normalizedSpeed(activeVehicle));
        manager.followShadowTarget(activeVehicle.pos);

        speedoValue.textContent = String(Math.round(activeVehicle.displaySpeedKmh));
        speedoSurface.textContent = surfaceLabels[activeVehicle.surface];
        speedoSurface.className = `surface-chip ${activeVehicle.surface}`;
        const swapVeh = fleet.findNearbySwapVehicle(activeVehicle);
        btnVehExit.innerHTML = swapVeh
          ? `Swap ${swapVeh.profile.shortLabel} <kbd>F</kbd>`
          : `Exit <kbd>F</kbd>`;
        promptStack.classList.add("hidden");
        btnContextPrompt.classList.add("hidden");
        touchInteractBtn.classList.add("hidden");
        // Hide Binoculars, Crouch, Cam & duplicate floating Exit pill while driving; Exit/Cam live inside the speedometer card
        touchBinoBtn.classList.add("hidden");
        touchCrouchBtn.classList.add("hidden");
        touchCamBtn.classList.add("hidden");
        touchExitBtn.classList.add("hidden");
        btnVehExit.classList.remove("hidden");
        const isJeep = activeVehicle.profile.id === "jeep";
        const jeepHearingR = Math.abs(activeVehicle.speed) > 0.6 ? 28 : 16;
        const vehStealth = stealth.update(
          dt,
          activeVehicle.pos,
          Math.abs(activeVehicle.speed),
          false,
          isJeep ? 1.45 : 1.0,
          isJeep && !modalOpen,
          isJeep ? jeepHearingR : undefined
        );
        if (isJeep) {
          const vehSpotted = vehStealth.alertState === "spotted";
          const showVehStealth =
            !modalOpen && (vehStealth.inMissionZone || vehStealth.alertLevel > 1 || vehSpotted);
          stealthHud.classList.toggle("hidden", !showVehStealth);
          spottedVignette.classList.toggle("hidden", !vehSpotted);
          if (showVehStealth) {
            const pct = Math.round(vehStealth.alertLevel);
            stealthFill.style.width = `${pct}%`;
            stealthStateLabel.textContent =
              vehStealth.alertState === "spotted"
                ? "SPOTTED (JEEP)"
                : vehStealth.alertState === "suspicious"
                  ? vehStealth.detectionReason === "sound"
                    ? "HEARD ENGINE"
                    : "SEEN"
                  : "UNSEEN";
          }
          if (vehStealth.justSpotted) {
            progress.everSpotted = true;
            progress.timesSpotted += 1;
            const esc = handlePlayerSpotted(progress, stealth);
            saveProgress(progress);
            alarmHud.sync(progress);
            northLaneClosure.sync(progress, stealth);
            sound.click();
            showBeatBanner(
              esc.lostUnreadDispatch ? "JEEP SPOTTED — DISPATCH LOST" : esc.warned ? "SPOTTED — LAST CHANCE" : "JEEP SPOTTED",
              esc.warned
                ? "Break line of sight. If they see you again, the dispatch is gone"
                : esc.secondPatrolDeployed
                ? "Engine gave you away — North Lane closed, extra patrol deployed"
                : "Patrol heard the Jeep — break contact!",
              4200
            );
          }
        } else {
          stealthHud.classList.add("hidden");
          spottedVignette.classList.add("hidden");
        }

        minimap.render(fleet.all, activeVehicle.profile.id, undefined, minimapGuidance);

        // Operation Crossroads Step 3: Check in at Motor Pool No. 2 while driving any vehicle
        if (storyStep === 2) {
          const distPool = Math.hypot(
            activeVehicle.pos.x - MOTOR_POOL_POS.x,
            activeVehicle.pos.z - MOTOR_POOL_POS.z
          );
          if (distPool < 24) {
            advanceStoryStep(3);
          }
        }
      } else {
        // Walking on foot in first-person
        if (!modalOpen) {
          foot.update(
            dt,
            keys,
            manager.camera,
            (fp) => {
              fleet.collideFootWithVehicles(fp);
              livingWorld.collideCircle(fp, 0.48);
            },
            settings.touchUi ? thumbstick : undefined
          );
        }
        dust.update(dt);
        if (exitGlideT < 1) {
          exitGlideT = Math.min(1, exitGlideT + dt * 3.1);
          const e = 1 - Math.pow(1 - exitGlideT, 3);
          const targetEye = foot.getCameraPose();
          manager.camera.position.lerpVectors(exitGlideFromPos, targetEye.pos, e);
          const look = new THREE.Vector3().lerpVectors(exitGlideFromLook, targetEye.look, e);
          manager.camera.lookAt(look);
        }
        fieldHq.update(elapsed);
        sound.setPlaneProximity(
          foot.insideHq ? 999 : foot.pos.distanceTo(livingWorld.planePos),
          !foot.insideHq
        );
        sound.setConvoyProximity(livingWorld.nearestConvoyDist, !foot.insideHq);
        if (!foot.insideHq) manager.followShadowTarget(foot.pos);

        minimap.render(fleet.all, null, {
          x: foot.pos.x,
          z: foot.pos.z,
          yaw: foot.yaw,
          insideHq: foot.insideHq,
        }, minimapGuidance);

        // Compute single clean floating context prompt (nearest vehicle OR NPC/HQ/bunker)
        const nearVeh = !foot.insideHq ? fleet.findNearestInteractable(foot.pos) : null;
        const footAction = foot.getNearestPrompt();
        let narrativePrompt: ContextPrompt | null = null;
        if (!foot.insideHq && !footAction && !nearVeh) {
          const dAuv = Math.hypot(foot.pos.x - AUVRAY_DOOR_POS.x, foot.pos.z - AUVRAY_DOOR_POS.z);
          const fryePos = people.getNpcWorldPos("npc-frye");
          const fx = fryePos ? fryePos.x : FRYE_CLEARING_POS.x;
          const fz = fryePos ? fryePos.z : FRYE_CLEARING_POS.z;
          const dFrye = Math.hypot(foot.pos.x - fx, foot.pos.z - fz);
          if (dAuv <= AUVRAY_DOOR_POS.radius && (hasStoryFlag(progress, "md.started") || storyStep >= 3)) {
            narrativePrompt = {
              kind: "narrative-npc",
              label: "Knock on Café Back Door",
              keycap: "E",
              npcId: "npc-auvray",
            };
          } else if (
            fryeEscort.getMode() !== "in_jeep" &&
            dFrye <= FRYE_CLEARING_POS.radius &&
            canFindFrye(progress)
          ) {
            narrativePrompt = {
              kind: "narrative-npc",
              label: "Talk to T/5 Daniel Frye",
              keycap: "E",
              npcId: "npc-frye",
            };
          } else {
            for (const disc of UNMARKED_DISCOVERIES) {
              const propPos = leadProps.getLeadWorldPos(disc.id);
              const dx = propPos ? propPos.x : disc.x;
              const dz = propPos ? propPos.z : disc.z;
              if (Math.hypot(foot.pos.x - dx, foot.pos.z - dz) <= disc.radius) {
                const seen = hasStoryFlag(progress, getDiscoverySeenFlag(disc.id));
                const prefix = disc.flag ? "Lead" : "Clue";
                narrativePrompt = {
                  kind: "discovery",
                  label: seen ? `${prefix} (Seen): ${disc.label}` : `${prefix}: ${disc.label}`,
                  keycap: "E",
                  discovery: disc,
                };
                break;
              }
            }
          }
        }
        const vehicleWins =
          nearVeh &&
          (!footAction ||
            foot.targetScore(nearVeh.pos.x, nearVeh.pos.z, nearVeh.profile.interactRadius) <= foot.promptScore);
        if (vehicleWins && !actionsSuppressed) {
          currentPrompt = {
            kind: "vehicle",
            label: nearVeh.profile.enterLabel,
            keycap: "F",
            vehicle: nearVeh,
          };
        } else if (footAction && !actionsSuppressed) {
          currentPrompt = {
            kind: "foot",
            label: footAction.label,
            keycap: "E",
            action: footAction,
          };
        } else if (narrativePrompt && !actionsSuppressed) {
          currentPrompt = narrativePrompt;
        } else {
          currentPrompt = null;
        }

        // Sprint 14: Update patrolling units, sightline + hearing checks, and alert HUD
        const stealthRes = stealth.update(
          dt,
          foot.pos,
          foot.speed,
          foot.crouching,
          foot.detectionMultiplier,
          !modalOpen && !foot.insideHq
        );
        const isSpottedNow = stealthRes.alertState === "spotted";
        const showStealthHud =
          !modalOpen &&
          !foot.insideHq &&
          (stealthRes.inMissionZone || foot.crouching || stealthRes.alertLevel > 1 || isSpottedNow);
        stealthHud.classList.toggle("hidden", !showStealthHud);
        spottedVignette.classList.toggle("hidden", modalOpen || foot.insideHq || !isSpottedNow);
        if (showStealthHud) {
          const stateText = isSpottedNow
            ? "SPOTTED"
            : stealthRes.alertState === "suspicious"
              ? stealthRes.detectionReason === "sound"
                ? "HEARD"
                : stealthRes.detectionReason === "sight"
                  ? "SEEN"
                  : "SUSPICIOUS"
              : stealthRes.concealedInCover
                ? "CONCEALED"
                : "UNSEEN";
          stealthStateLabel.textContent = stateText;
          stealthStateLabel.className = `stealth-state ${stealthRes.alertState}`;
          stealthHud.classList.toggle("state-suspicious", stealthRes.alertState === "suspicious");
          stealthHud.classList.toggle("state-spotted", isSpottedNow);
          stealthHud.classList.toggle("concealed", stealthRes.concealedInCover);
          stealthAlertBanner.classList.toggle("hidden", !isSpottedNow);
          stealthRecoveryWrap.classList.toggle("hidden", !isSpottedNow);
          if (isSpottedNow) {
            const pct = Math.round(stealthRes.recoveryProgress * 100);
            stealthRecoveryPct.textContent = `${pct}%`;
            stealthRecoveryFill.style.width = `${pct}%`;
            stealthRecoveryText.textContent = stealthRes.breakingLos
              ? foot.crouching
                ? "HIDDEN IN COVER…"
                : "LOSING PATROL…"
              : "IN LINE OF SIGHT";
          }
          stealthFill.style.width = `${Math.round(stealthRes.alertLevel)}%`;
          stealthFill.className = `stealth-fill ${stealthRes.alertState}`;
          stealthPosturePill.textContent = foot.crouching ? "CROUCH" : "STAND";
          stealthPosturePill.classList.toggle("crouched", foot.crouching);
          stealthTagsPill.textContent = `INTEL ${stealthRes.taggedCount}/${stealthRes.totalTargets}`;
        }
        if (stealthRes.justSpotted) {
          progress.everSpotted = true;
          progress.timesSpotted += 1;
          const esc = handlePlayerSpotted(progress, stealth);
          saveProgress(progress);
          alarmHud.sync(progress);
          northLaneClosure.sync(progress, stealth);
          sound.click();
          if (esc.escapePos) {
            foot.spawnAt(esc.escapePos.x, esc.escapePos.z, esc.escapePos.yaw, 0.04);
          }
          showBeatBanner(
            esc.lostUnreadDispatch ? "CAUGHT — DISPATCH LOST" : esc.warned ? "SPOTTED — LAST CHANCE" : "ALARM RAISED",
            esc.warned
                ? "Break line of sight. If they see you again, the dispatch is gone"
                : esc.secondPatrolDeployed
              ? "North Lane closed — extra patrol deployed"
              : "North Lane closed — slip back into cover",
            4200
          );
        }
        if (stealthRes.recoveredFromSpotted) {
          sound.success();
          openInfoToast("EVADED", "Patrol lost your trail", "Stay crouched in bocage cover to remain unseen.", "", 2600);
        }

        // Enforce strictly ONE context action button at a time (touch right-side OR desktop bottom-center)
        // and hide Binoculars, Crouch, Cam & context action buttons while dialogue / FIELD NOTE cards are open
        touchBinoBtn.classList.toggle("hidden", actionsSuppressed);
        touchCrouchBtn.classList.toggle("hidden", actionsSuppressed);
        touchCamBtn.classList.toggle("hidden", actionsSuppressed);
        if (currentPrompt && !actionsSuppressed) {
          if (settings.touchUi) {
            btnContextPrompt.classList.add("hidden");
            promptStack.classList.add("hidden");
            const compact = getCompactInteractInfo(currentPrompt);
            touchInteractIcon.innerHTML = compact.icon;
            touchInteractLabel.textContent = compact.label;
            touchInteractBtn.setAttribute("aria-label", currentPrompt.label);
            touchInteractBtn.classList.remove("hidden");
          } else {
            touchInteractBtn.classList.add("hidden");
            promptKeycap.textContent = currentPrompt.keycap;
            promptLabelText.textContent = currentPrompt.label;
            const isLead = currentPrompt.kind === "discovery" && Boolean(currentPrompt.discovery.flag);
            const isDiscovery = currentPrompt.kind === "discovery" && !currentPrompt.discovery.flag;
            btnContextPrompt.classList.toggle("is-lead", isLead);
            btnContextPrompt.classList.toggle("is-discovery", isDiscovery);
            btnContextPrompt.classList.remove("hidden");
            promptStack.classList.remove("hidden");
          }
        } else {
          btnContextPrompt.classList.add("hidden");
          promptStack.classList.add("hidden");
          touchInteractBtn.classList.add("hidden");
        }
        touchExitBtn.classList.add("hidden");
      }

      // Check landmark discovery (works seamlessly on foot AND in any vehicle!)
      if (activeVehicle || !foot.insideHq) {
        for (const m of openWorld.markers) {
          if (m.discovered) continue;
          const d = Math.hypot(activePos.x - m.x, activePos.z - m.z);
          if (d < m.radius) {
            openWorld.markDiscovered(m.id);
            sound.success();
            if (m.id === "village-crossroads") {
              unlockEntries(["village-crossroads"]);
            } else {
              syncProgressUI();
            }
            openInfoToast(m.id === "village-crossroads" ? "SECTOR DISCOVERED" : "LANDMARK DISCOVERED", m.title);
          }
        }
      }

      manager.renderOnly();
      return;
    }

    // 3. Archive / Recon Quiz Turntable Mode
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

  const devBootTimeMs = performance.now();
  installDevHook({
    getProgress: () => progress,
    getPlayerPos: () => {
      const p = fleet.active ? fleet.active.pos : foot.pos;
      return { x: p.x, y: p.y, z: p.z };
    },
    getInVehicle: () => fleet.activeId ?? null,
    getActiveStage: () => getActiveMissionStage(),
    getDawnState: () => dawnScene?.getSavedState(progress) ?? null,
    getElapsedSeconds: () => (performance.now() - devBootTimeMs) * 0.001,
    teleportTo: (x, z, yaw) => {
      const v = fleet.active;
      if (v) {
        const ty = getTerrainHeight(x, z);
        v.pos.set(x, ty, z);
        v.speed = 0;
        v.group.position.set(x, ty, z);
        if (typeof yaw === "number" && Number.isFinite(yaw)) {
          v.heading = yaw;
          v.group.rotation.y = yaw;
        }
      } else {
        if (foot.insideHq) foot.exitFieldHq();
        foot.spawnAt(x, z, typeof yaw === "number" && Number.isFinite(yaw) ? yaw : foot.yaw, 0.08);
      }
    },
    onFlagsChanged: () => {
      fryeEscort.restoreFromSave(progress, MILLER_POS);
      northLaneClosure.sync(progress, stealth);
      alarmHud.sync(progress);
      if (hasStoryFlag(progress, "md.report.signed")) {
        manager.applyPreset("dawn");
      }
      saveProgress(progress);
      syncStoryTrackerUI();
    },
  });

  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error(err);
  const status = document.getElementById("loading-status");
  if (status) status.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
});
