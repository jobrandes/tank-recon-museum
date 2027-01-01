# 1944: Tank Recon Museum — Roadmap

Visual tracker of completed milestones, active sprint work, upcoming features, and low-priority backlog items.  
Checkboxes are updated whenever a sprint is finished and pushed to `main`.

---

## Done (Sprints 1–11.4)

- [x] Open-world Normandy terrain (700×700 m playable countryside, stream, bridge, mud pit)
- [x] OP-4 concrete observation bunker & Farmhouse Field HQ
- [x] 6×30 rangefinder binoculars & recon target spotting
- [x] Title screen & mission steps HUD
- [x] Netlify live deployment (`origin main`)
- [x] iOS landscape guard & mobile touch controls
- [x] Floating thumbstick & responsive action pills
- [x] Vehicle / on-foot camera toggle (`C`)
- [x] Mixamo `Idle` / `Walk` / `Run` retarget & `THREE.AnimationMixer` integration
- [x] Sprint 11.4 sleeve/hem weight cleanup (`0a4130f`)

---

## Sprint 12 — Historical Accuracy (Vehicles, Weapons & Village Starter)

- [x] GMC CCKW 353 2½-ton 6×6 supply truck (`gmc_cckw.glb`, 0.90 MB, `7c1377a`)
- [x] June 1944 Sherman label/codex accuracy check (`M4A3(76)W` / `VVSS` / timeline, `ac23696`)
- [x] Period-accurate WWII infantry weaponry slung on all 10 US NPCs (`m1_garand.glb`, `m1_carbine.glb`, `thompson_m1a1.glb`, `7c1377a`)
- [x] Sprint 12.1: Box3-normalized slung weapon alignment, sloped terrain foundation skirts on Village buildings/props, and natural NPC idle motion
- [x] Sprint 12.2: Rigged `player_soldier.glb` NPCs with staggered Mixamo `Idle` clips (`SkeletonUtils.clone`), right-shoulder strap slung rifles, player M1 Carbine attached to `Spine1`, and building AO/dirt grounding collars
- [ ] Live visual QA on Netlify (ready to kick off Sprint 13!)

---

## Sprint 13 — Normandy Village Expansion & Battle Wear

- [x] Initial Village Crossroads building swaps (`normandy_stone_house.glb`, `normandy_barn.glb`, `ac23696`)
- [x] Blended dirt/stone-cobble courtyard starter texture (`ac23696`)
- [x] Expand Normandy village beyond the 3 core crossroads structures (9 total structures framing all 4 approaches with foundation skirts & AO collars)
- [x] Add war-damaged / bombed-out stone buildings & rubble piles (`normandy_ruin_corner.glb`, `normandy_ruin_rowhouse.glb`)
- [x] Sprint 13.1: Replaced procedural ruins with real Sketchfab CC-BY-4.0 photogrammetry ruins (`b_nealie` Stone building ruins, `matousekfoto` Forest house ruin, WebP PBR, <1 MB each)
- [x] Replace repeating courtyard tile pattern with organic Normandy dirt & fine irregular cobblestone blend + blast scorch decals
- [x] Sprint 13.2: Aligned setting copy to **August 1944 (Normandy Breakout / post-Operation Cobra)** so `M4A3(76)W Sherman` is 100% historically accurate; removed shredded photogrammetry ruins (`normandy_ruin_corner.glb`, `normandy_ruin_rowhouse.glb`); added in-game **Asset Credits** modal from `docs/asset_credits.md`

---

## Sprint 14 — 10-Minute Stealth-Recon Mission

- [x] Player crouch toggle (`C` on desktop, dedicated 50×50 px touch button on mobile) lowering camera/posture, move speed, and detection radius
- [x] 2 patrolling opposing recon units (`Patrol Alpha`, `Patrol Bravo`) looping along the hedgerow lane & village edge with ground sightline cones
- [x] Sightline (LOS blocked by buildings/trees/boulders) + hearing radius detection with diegetic/HUD alert meter (`Unseen` → `Suspicious` → `Spotted`) and non-violent retreat-and-retry screen
- [x] Portable 6×30 field binoculars (`B` / touch button) tagging 3 recon targets from cover + **Lt. Arthur Miller** debrief triggering **Good Intel** vs. **Bad / Incomplete Intel** convoy endings

---

## Sprint 15 — Vehicle Handling, Binoculars Clarity & Crouch Polish

- [x] Responsive active vehicle braking when pressing reverse/down while moving forward + crisp `Space` handbrake (`vehicleManager.ts`)
- [x] Tuned `GMC CCKW 6×6` low-end torque curve, acceleration, mud traction, and hill-climb power so it feels heavy yet genuinely drivable (`vehicleManager.ts`)
- [x] Binoculars (`B`) center-reticle target readout (target name + distance in meters + `TAGGED` check state) and confirmation pulse/toast (`INTEL 1/3`, `2/3`, `3/3`) (`main.ts`, `index.html`, `style.css`)
- [x] Removed vertical mesh squash-and-stretch crouch visual; feet stay planted at `y = 0` with uniform scale, subtle torso/spine lean, and lowered camera height (`footController.ts`)
- [x] Sprint 15.1: Retargeted real Mixamo `Crouch Idle.fbx` (`CrouchIdle`) and `Crouched Walking.fbx` (`CrouchWalk`) onto `player_soldier.glb` via world-space rest-pose delta retargeting (`build_player_soldier.py`), wired smooth crossfades in `footController.ts`, and removed the temporary spine-lean placeholder

---

## Sprint 16 — Boulder Replacement, Crouch Shoulder Polish & Patrol Variety

- [x] Replaced shard-pile `scanned_boulder.glb` (26,611 tris / 5.0 MB) with a clean, smooth-shaded solid low-poly Normandy field boulder mesh (320 tris / 424 KB, `scripts/blender/build_boulder.py`) using Poly Haven CC0 `rock_boulder_cracked` PBR textures, continuous cube-projected UVs, and flat-bottomed ground seating (`?v=16`, bypassing old shard `scenery_lods.glb` swap)
- [x] Tweaked `CrouchIdle` and `CrouchWalk` in `scripts/blender/build_player_soldier.py` to protract/roll `LeftShoulder` and `RightShoulder` forward with the arm swing and dial back forward `LeftArm`/`RightArm` pitch for tighter shoulder socket seams (`?v=16`)
- [x] Added distinct visual variety to `Patrol Alpha` (cool slate field-gray, slung M1 Garand, standard height) and `Patrol Bravo` (warm olive-gray, slightly stockier build, staggered walk cadence/phase, slung M1 Carbine) in `game/src/world/stealthPatrols.ts`

---

## Sprint 17 — Visual Cohesion & Mobile Battery Polish

- [x] Blended `scanned_boulder.glb` into Normandy twilight hills with cooler/darker mossy-slate material tint (`0x5e6760`, `roughness = 0.94`, subtle per-instance variation) and a single-draw-call `InstancedMesh` soft contact shadow underneath every boulder (`scannedScenery.ts`)
- [x] Audited `player_soldier.glb` eyeball geometry: `eye_paleblue.009` is **already 82 polys** (52 verts), within the 64–128 tri target. The 12,554-poly figure reported earlier is actually `uncommon_misc.005` (pouches/straps/gear), mislabeled under the parent mesh node name `Eyes_eye_paleblue_0.009`. Renamed the mesh data-block to `PlayerSoldierMesh` in `build_player_soldier.py`, re-exported `player_soldier.glb`, and bumped cache-busters to `?v=17`
- [ ] *(Optional Follow-Up)* Decimate `uncommon_misc.005` gear accessories (12,554 polys) on `player_soldier.glb` if further mobile tri savings are needed; JS frame spikes remain open

---

## Sprint 18 — Farmhouse Field HQ Exterior & Authentic 1944 Interior

- [x] Replaced shredded AI `farmhouse.glb` (19,340 tris / 4.0 MB) with a crisp, hand-modeled multi-material low-poly Normandy Stone Farmhouse HQ (`scripts/blender/build_farmhouse_hq.py`, 1,103 polys / 9 draw calls / 1.65 MB) with straight timber beams, recessed shuttered windows, oak double door + awning, stone chimney, and deep stone foundation plinth seated into the hill (`?v=18`)
- [x] Rebuilt `fieldHqInterior.ts` for authentic August 1944 Normandy atmosphere: proper folding wooden radio table with `field_radio.glb` & EE-8 field telephone (replacing bare brown box), worn olive-drab & oak Field Command Table with spread Normandy contour map, brass corner weights & properly scaled `oil_lamp.glb` (fixing floating black rod), darker oak floorboards, timber knee braces, framed door trim, cool overcast window bounce, hanging tungsten shade, jerry cans & canvas bedroll
- [x] Replaced modern white cards on the HQ board with an aged parchment/typewritten **HQ Operations & Field Orders Board** (`AUG 1944 — NORMANDY`, `OP CROSSROADS`, `"Read HQ Operations Board"`) and removed leftover `"Proving Ground"` / `"VVSS Track Test"` copy in `fieldHqInterior.ts` and `reconMissions.ts`

---

## Sprint 19 — HQ Fine-Detail Polish + Normandy Bocage & Sunken Lanes

- [x] Procedural weathered dark-slate tile roof & doorway awning PBR texture (staggered slate courses, moss/rainwater streaks, roughness breakup, OpenGL normal map) baked into `farmhouse.glb` via `scripts/blender/build_farmhouse_hq.py` (`?v=19`, 1,223 polys / 1.67 MB)
- [x] Added visible vertical plank seams, horizontal ledger rails, dark wrought-iron strap hinges with knuckles, and iron pull handles on the front oak double door of `farmhouse.glb`
- [x] Upgraded HQ interior corner props in `game/src/world/fieldHqInterior.ts`: replaced plain olive box with stenciled, steel-bound `U.S. HQ • AUG 1944` footlocker (lid rim, corner brackets, draw latches, hasp, side handles) and replaced smooth bedroll cylinder with woven canvas texture, pinched fold wrinkles, spiral rolled end-caps, and leather cinch straps with brass buckles
- [x] Added grounded Normandy **bocage hedgerow banks** (raised PBR dirt embankments topped with dense `scanned_shrub.glb` foliage) framing the approaches between Farmhouse HQ, the crossroads, and the village edge (`openWorld.ts`)
- [x] Added subtle hand-painted wooden directional signposts (`HQ`, `MP`, `BRIDGE 40T`) grounded at key Normandy road forks (`openWorld.ts`)
- [x] **Sprint 19.1 — Seamless Auto-Opening HQ Doors:** Split `farmhouse.glb` (`?v=19.1`) double oak doors into hinged `HQDoorLeft`/`HQDoorRight` objects with dark recessed alcove backing, added matching hinged double oak exit doors in `fieldHqInterior.ts` with overcast daylight backing, implemented proximity hinge swing (`<= 2.25 m` open to ~88°, `> 3.2 m` close) with hysteresis & 1.25 s debounce cooldown, replaced manual `[E]` door prompts with automatic walk-through threshold transitions, and added a subtle 150 ms cross-fade veil (`main.ts`)
- [x] **Sprint 19.2 — HQ Interior Detail Lock:** Replaced plain jerry can blocks with sculpted/stenciled 5-gal WWII `GAS` & `WATER` cans (X-emboss ribs, tri-bar handles, angled spout), fixed stacked `scanned_crate.glb` seating via exact `Box3` bounds (zero float gap/overhang), swapped floral `oil_lamp.glb` for a rugged olive-drab & brass WWII hurricane/Coleman field lantern with warm emissive globe & bail handle, upgraded the EE-8-B field phone (stitched leather case, brass latch, hand crank, draped strap & braided handset cord), tightened interaction prompt radii (`1.65 m` map / `1.75 m` radio & board), and replaced thick yellow torus rings with subtle pulsing brass glint diamonds (`fieldHqInterior.ts`)
- [x] **Sprint 19.3 — Vestibule Fix, Rich Recon Map & Wood Polish:** Fixed pitch-black `DoorAlcoveBacking` by painting `HQ_Vestibule` in readable warm sRGB tones with hanging tungsten lamp/table silhouette/oak floorboards, pushed quad cleanly proud of `MainWalls` (`?v=19.3`), widened doorway suppression for `Pfc. Sam Callahan` (`3.85 m` threshold / `2.1 m` reach), upgraded the Normandy `1:25,000` map to a rich `1024×768` folded topo sheet (dense contours, bocage field polygons, stream/bridge, red grease-pencil patrol loops & blue `M4A3(76)W` convoy arrows), applied dark-oak wood-grain PBR texture to both tables, and slimmed the command table corners into flush thin brass L-brackets
- [x] **Sprint 19.4 — 3D Doorway Alcove & Unified 1944 Recon Map Modal:** Replaced the upside-down painted vestibule plane in `farmhouse.glb` (`?v=19.4`) with a clean 3D recessed dark doorway alcove (stone side jamb returns, timber soffit, threshold sill, and dim warm shadowed back wall), wired the rich `1024×768` Normandy topographic map from `fieldHqInterior.ts` directly into the Interactive Recon Map modal (`#recon-map-img`) with aligned clickable survey pins, and tightened `hq-map` prompt radius to **`1.30 m`**

---

## Sprint 20 — Authentic Sketchfab CC-BY HQ Interior Props

- [x] Imported, normalized (bottom-center at `Z=0`, 1K WebP PBR), and exported 7 clean low-poly CC-BY Sketchfab WWII models via Blender MCP into `game/public/assets/models/` (`?v=20`, ~3.94 MB total):
  - **Must-Haves:** `ww2_jerry_can.glb` (`billyjackman3d`, 191.9 KB), `ww2_lantern.glb` (`mana5677`, 396.8 KB), `ww2_footlocker.glb` (`dashkilya`, 288.9 KB)
  - **Bonus CP Storytelling:** `ww2_m1_helmet.glb` (`MelvinEbbuts`, 1.14 MB), `ww2_typewriter.glb` (`landout`, 839.6 KB), `ww2_compass.glb` (`firaira`, 782.9 KB), `ww2_wooden_barrel.glb` (`DZs`, 369.2 KB)
- [x] Wired all 7 GLBs into `game/src/world/fieldHqInterior.ts` with soft contact shadows (keeping procedural replacements only as offline fallbacks) and logged full attributions in `docs/asset_credits.md`

---

## Sprint 21 — Village Crossroads & Recon Targets (Sketchfab CC-BY Props)

- [x] Imported, normalized (bottom-center at `Z=0`, sanitized IOR, max `1K` WebP PBR), and exported 6 low-poly Sketchfab outdoor WWII models via Blender MCP into `game/public/assets/models/` (`?v=21`, ~2.39 MB total):
  - **Must-Haves:** `ww2_sandbag_wall.glb` (`PieterSnauwaert`, 168.6 KB), `ww2_czech_hedgehog.glb` (`Gerhald`, 311.3 KB), `ww2_barbed_wire.glb` (`ahmagh2e`, 518.1 KB), `ww2_tarp_supply.glb` (`IlyaMir`, 198.4 KB)
  - **Bonus Period Storytelling:** `ww2_farm_cart.glb` (`DZs`, 757.5 KB), `ww2_oil_drum.glb` (`wikiti`, 494.9 KB)
- [x] Wired all 6 GLBs into the 3 recon target sites (`North Lane Roadblock`, `South Hedge Ambush`, `Field Radio Relay`), East Bridge approach, Village Crossroads defensive corner, Farmhouse Yard, and Supply Depot cluster with grounded soft contact shadows (`game/src/world/stealthPatrols.ts`)
- [x] Logged full CC-BY attributions and Sketchfab URLs in `docs/asset_credits.md`
- [x] **Sprint 20.2 — HQ Wall Collision, M1 Helmet & Interior Oak Door:** Rebuilt tight solid perimeter wall colliders around the Farmhouse HQ leaving only the open front doorway walkable (`landmarks.ts`), converted `ww2_m1_helmet.glb` (`?v=20.2`) to clean opaque `MeshStandardMaterial` (fixing Sketchfab `ior: 1000` / specularGlossiness issues) seated at `0.30 m` width with debug `Box3` logging, scaled `ww2_compass.glb` (`?v=20.2`) up to `0.17 m` with brass catchlight, and upgraded the interior South exit double oak doors with dark-oak wood-grain PBR texture, ledger rails, and matte wrought-iron hardware (`fieldHqInterior.ts`)
- [x] **Sprint 21.1 — Outdoor Visual Polish:** Fixed inverted downward triangle winding on `buildBocageHedgerows()` (`a,b,c / b,d,c`, `DoubleSide`, warmer earthy moss-olive tint `0x736b4e`, denser crest shrubs), scaled `ww2_tarp_supply.glb` down ~0.55× (`0.46 m`), shifted clear of the radio mast, and tinted muted olive-drab khaki (`0x6b6f57`), muted `ww2_oil_drum.glb` toward weathered olive-rust (`0x5c5b4f`), and moved procedural supply depot `U.S. ORD` crates into `fallbackSceneryGroup` to eliminate z-fighting with `scanned_crate.glb`
- [x] **Sprint 21.2 — Dense Bocage Foliage & Embankment Ground Seating:** Softened/lowered bocage banks (`crestH = 0.85–0.98 m`, `halfW = 3.1–3.4 m`), added vertex-colored earthy soil-to-moss gradient, packed dense overlapping `scanned_shrub.glb` hedge clusters (`4–5` shrubs/node, `1.55–2.47×` scale) across crest & flanks, and wired `getBocageHeightOffset(x, z)` directly into `getTerrainHeight(x, z)` so players, NPCs, cameras, and vehicles ride cleanly over embankments without sinking (`openWorld.ts`)
- [x] **Sprint 21.3 — Fuller Bocage Hedgerow Canopy & Ring Cleanup:** Exported lush CC-BY `ww2_hedge_bush.glb` (`arekusandoru.kurobe`, 1,080 polys, 585.4 KB, `?v=21.3`) from Sketchfab via Blender MCP and instanced it densely along every bocage embankment crest (`openWorld.ts` + `scannedScenery.ts`), replacing sparse sprig silhouettes with thick Normandy hedgerow canopies; replaced slope-clipping flat yellow ground rings around recon targets with compact floating diamond beacons (`stealthPatrols.ts`)
- [x] **Sprint 21.4 — Authentic Bocage Canopy & Tree Mix:** Replaced the uniform buxus topiary rows with sparse, darkened dark-olive foliage pockets (`0–1`/node, tinted `#3d4a2d`, `roughness: 0.92`), airy `scanned_shrub.glb` understory, and interleaved real deciduous `scanned_tree.glb` hedgerow trees along the crest; softened and lowered earthen berm seams (`crestH = 0.58–0.70 m`, `halfW = 3.5–3.9 m`) to blend into inland Normandy meadow grass
- [x] **Sprint 21.5 — Remove Topiary Spheres & Expand Hedgerow Trees:** Completely removed `ww2_hedge_bush.glb` instancing from `scannedScenery.ts` (quarantined/unused in `docs/asset_credits.md`), increased hedgerow `scanned_tree.glb` density ~1.5× (`0.75–1.35×` scale, anchored at `getTerrainHeight - 0.12`), expanded `scanned_shrub.glb` understory (`2–3`/node, `1.3–2.2×` scale along both flanks), and lowered/widened earthen banks to `crestH = 0.32–0.45 m`, `halfW = 4.2–4.8 m` (`openWorld.ts`)
- [x] **Sprint 21.6 — Solid Tree/Prop Collisions & Hedgerow Variation:** Registered every hedgerow `scanned_tree.glb` trunk collider (`0.55–0.75 m` radius, kept `>4.6 m` clear of `North Lane Roadblock`), added individual colliders for peripheral `ww2_*` props in `stealthPatrols.ts`, added patrol steering separation against `this.colliders` (player & vehicles already slide-resolve against `this.colliders`), and added non-uniform `scaleX/Z` vs `scaleY`, `180°` yaw flips, `±0.08 rad` tilt, deeper root seating (`-0.26..-0.35 m`), and darkened bark tinting (`openWorld.ts`, `scannedScenery.ts`)

---

## Sprint 22 — Stage Freesound CC0 Audio & Wire Soundscape

- [x] Consumed staging docs & scripts selectively from `origin/staging/sprint22-assets` without overwriting Sprint 21.5 / 21.6 world & collision changes (`docs/audio_sourcing_sprint22.md`, `docs/asset_staging_sprint22.md`, `scripts/staging/*`)
- [x] Staged & normalized all 9 downloaded Freesound CC0 **Pick** audio files via `scripts/staging/process_audio_macos.py` (Blender `numpy` + macOS `afconvert`, `1.72 MB` total across 26 files in `game/public/assets/audio/` + `manifest.json`), keeping the 2 repo-original synth cues flagged as `draft_synth` pending review
- [x] Wired real CC0 wind (`amb_wind_leaves`), distant/mid artillery (`amb_artillery_far`, `amb_artillery_mid`), quiet HQ lantern hiss (`hq_lantern_hiss`), and randomized non-repeating mud/gravel/oak boot footsteps into `game/src/audio/soundEngine.ts` (procedural synth stays active as seamless fallback)
- [x] Carried forward Claude's Sprint 22 licence & provenance audit notes into `docs/asset_credits.md`
- [x] **Sprint 22.1 — Wind Balance & HQ Interior Ducking:** Attenuated outdoor `amb_wind_leaves.m4a` bed ~`-8 dB` (`0.24` → `0.095`, ducking to `0.065` during outdoor steps), muted wind inside HQ (`0.0001` over 150 ms cross-fade) and heavily muffled `amb_artillery_far.m4a` (`0.014`), lifted mud/gravel/oak boot footsteps (`0.24` / `0.26` / `0.27`), set `hq_lantern_hiss.m4a` (`0.024`) indoors, and kept `draft_synth` cues disabled (`soundEngine.ts`)

---

## Sprint 23 — Mobile Perf, Payload Lock & Release Hygiene

- [x] **Indoor Audio Bus Guard:** Disabled the fallback 1 s `clockTimer` tick inside Farmhouse HQ once `hq_lantern_hiss.m4a` is loaded so zero periodic timer/click fallback triggers indoors; wind fades to `0.0001` over `150 ms`, artillery muffled (`0.014`), `draft_synth` cues remain disabled (`game/src/audio/soundEngine.ts`)
- [x] **Mobile Frame Allocation Win:** Reused 6 pre-allocated scratch `THREE.Vector3` instances (`_fpPos`, `_fpLook`, `_tpPivot`, `_tpDesired`, `_tpSample`, `_tpLook`) inside `FootController` camera/update hot loops to reduce per-frame GC spikes (`game/src/tank/footController.ts`)
- [x] **Payload Audit (Deferred Decision):** Measured `game/public/assets/` (`models/` 31 MB, `characters/` 13 MB, `textures/gravel_dirt/` 9.6 MB, `hdris/field_overcast.hdr` 6.2 MB, `vehicles/` 3.7 MB, `audio/` 1.8 MB). Deferred the ~12.5 MB 1K `mud_damp` + `kloppenheim_07_puresky` swap until a dedicated visual A/B pass approves lighting & ground parity
- [x] **Provenance & Release Hygiene:** Verified `ww2_tarp_supply` (`Free Standard`), Smithsonian metadata-only caveat, and legacy soldier/truck/jeep provenance notes are clearly logged in `docs/asset_credits.md`

---

## GDD Phase 0 — Baseline, Chronology & Rights Audit

- [x] **World Footprint Locked:** Preserved the existing `700 × 700 m` playable Normandy terrain footprint (no geometry altered in Phase 0).
- [x] **Asset & Rights Register Reconciled (`docs/asset_credits.md`):** Reconciled documented entries against actual shipped files in `game/public/assets/` and `assets/manifests/`; fixed local paths, added missing entries (`player_soldier.glb`, `ww2_player_animated.glb`, `scenery_lods.glb`), documented unreferenced/missing manifest slots, and explicitly flagged `ww2_tarp_supply` (`Free Standard`), the Smithsonian metadata-vs-media caveat, and legacy soldier/truck/jeep IP review status.
- [x] **Chronology & Fictionalized Labeling Audit (`game/src/data/`, `assets/manifests/`, `game/index.html`, `game/src/main.ts`):** Separated early-Normandy June 1944 `75 mm` Sherman context, active August 1944 `M4A3(76)W` (`VVSS`, 32.3 t) data, and later December 1944 `M4A3E8` “Easy Eight” (`HVSS`) archive metadata (`SHERMAN_CHRONOLOGY` + manifest `early_normandy_reference` / `archive_reference_later_variant`). Added fictionalized/reference labels for `OP-4`, `East Timber Bridge`, and the `42.8 MHz` net.
- [x] **Audio Deferred (No Code Touch):** Sprint 22.1 audio tuning/draft-synth review items remain **parked as deferred**; `game/src/audio/soundEngine.ts` was not modified and no Sketchfab searches were re-run.
- [x] **Build Gate:** `cd game && npm run build` (`tsc && vite build`) — verified with 0 TypeScript errors.
- [ ] **Next Desktop Baseline Check (to fill on next run):**
  - Browser / OS / GPU: `[TBD]`
  - Avg FPS / frame-spike notes (HQ exterior, interior, Village Crossroads, OP-4): `[TBD]`
  - Visual/HUD notes (map pins, radio modal fictionalized label, Normandy lighting): `[TBD]`
- [ ] **Next iPhone / Safari Baseline Check (to fill on next run):**
  - Device / iOS / Safari version: `[TBD]`
  - Initial load time & memory stability (thermal/crash check): `[TBD]`
  - Touch controls, landscape guard, HQ auto-door transition, audio unlock: `[TBD]`

---

## GDD Phase 1 — On-Foot Camera, Avatar & Collision Slice

- [x] **First / Third-Person Camera Hardening (`game/src/tank/footController.ts`, `game/src/ui/touchControls.ts`, `game/src/main.ts`):** Verified toggle preserves exact player position, yaw, movement state, and crouch/stand stance (on-foot toggle stays on `V` alongside `C` Crouch; `C` switches vehicle camera; persistent mobile `#touch-cam-btn` shows `1P` / `3P` with `aria-pressed`). Added `setCameraMode()`, `setCameraPreferences()` (`sensitivity`, `invertY`), and automatic `prefers-reduced-motion` support (instant view snap, zero head-bob/sway).
- [x] **Indoor / Outdoor Camera Clearance:** Hardened HQ 3P clamping (`pivot` & `desired` inside room bounds, clear of central oak command table) and lowered outdoor ray-sample collider threshold from `0.72 m` to `0.38 m` across `8` steps so 3P pulls cleanly forward before bocage tree trunks, oil drums, crates, boulders, buildings, and sloped terrain.
- [x] **Avatar Grounding & Collision Hygiene:** Boots sit flush on flat HQ oak floorboards (`pos.y`) and snugly into outdoor slopes/bocage berms (`pos.y - 0.015`); added 2-pass collider slide resolution outdoors to prevent corner wedging between trunks and walls.
- [x] **P1 Bug Fix — Floating Ammo Crates Above Oil Drums (`game/src/world/scannedScenery.ts`, `game/src/world/openWorld.ts`):** Fixed the 3 Supply Depot `scanned_crate.glb` crates (and depot/OP sandbags) by grounding base crates flush on `getTerrainHeight(x, z)` via `Box3.min.y` with contact shadows, stacking the 3rd crate directly onto `baseCrateA.max.y` (zero air gap/overhang), and adding matching individual prop colliders.
- [x] **Deferred / Locked:** Sprint 22.1 audio items remain **parked as deferred**; `game/src/audio/soundEngine.ts` untouched, no Sketchfab searches re-run, and `700 × 700 m` world footprint preserved.
- [x] **Build Gate:** `cd game && npm run build` (`tsc && vite build`) — verified with 0 TypeScript errors.

---

## GDD Phase 2 — Vertical Slice & Core Systems

- [x] **Willys MB Jeep Primary Transport (`game/src/vehicles/vehicleManager.ts`, `game/src/main.ts`):** Promoted `jeep` to `PRIMARY_TRANSPORT_ID` and first entry in `VEHICLE_ORDER` (keeping `sherman` and `truck` fully registered and drivable). Added `role` metadata, `getPrimaryTransport()`, mild interaction priority bias (`-0.75 m`) when approaching clustered vehicles, 2-pass prop/trunk/building slide collision resolution, and clean *Operation Crossroads* transport prompt copy.
- [x] **Versioned Save Migration (`game/src/data/saveStore.ts`, `game/src/main.ts`):** Extracted `localStorage` persistence into a typed v2 schema (`SAVE_SCHEMA_VERSION = 2`) with safe v1→v2 migration (`sherman_recon_progress_v1` → `v2`, `recon_1944_settings_v1` → `v2`), sanitization/clamping of `storyStep`, `bestScore`, arrays, `volume`, `quality`, and `lighting`, plus graceful fallbacks when storage is unavailable or malformed.
- [x] **Sourced Field Journal Schema & Onboarding Polish (`game/src/data/reconMissions.ts`, `game/src/main.ts`, `game/src/style.css`):** Extended `FieldManualEntry` with `period`, `location`, `deeperReading`, `sourceUrls`, `classification` (`historical_fact` | `inspired_by_history` | `fictional_narrative`), and `confidence`. Rendered classification badges and collapsible optional **`Deeper reading & sources`** blocks so players can finish *Operation Crossroads* without reading walls.
- [x] **Deferred / Locked:** Sprint 22.1 audio items remain **parked as deferred**; `game/src/audio/soundEngine.ts` untouched, no Sketchfab searches re-run, and `700 × 700 m` world footprint preserved.
- [x] **Build Gate:** `cd game && npm run build` (`tsc && vite build`) — verified with 0 TypeScript errors.

---

## GDD Phase 3 — Story, Dialogue & Save-Flag Integration

- [x] **Narrative Packet Consumed (Docs-Only Cherry-Pick):** Pulled `docs/phase3_missing_dispatch.md`, `docs/phase3_dialogue_spec.md`, `docs/phase3_dialogue_nodes.json`, and `docs/phase3_journal_seeds.json` from `origin/docs/phase3-narrative` without clobbering `ROADMAP.md` or `docs/asset_credits.md`. Added `docs/gdd_reference.md` documenting external GDD PDF reference and fictionalized labels (`OP-4`, `East Timber Bridge`, `42.8 MHz`).
- [x] **Miller Recon Soft-Lock Fix & Radio Accuracy (`game/src/main.ts`, `game/src/data/reconMissions.ts`, `game/index.html`):** Guarded `npc-farmhouse-lt` so `storyStep === 0` always runs the opening briefing before offering the convoy debrief (`!progress.debriefAnswered && stealth.taggedCount >= 1`), preventing early target tags from trapping Miller. Updated `42.8 MHz` copy to explicitly mark fictionalized in-game SCR-300 (`40–48 Mc`) tuning (not directly compatible with a Sherman's SCR-508 `20–27.9 Mc` radio).
- [x] **Save-Flag Persistence (`game/src/data/saveStore.ts`):** Extended v2 `SavedProgress` and `migrateProgress` with `storyFlags: string[]` (sanitized) and `debriefAnswered: boolean`, plus `hasStoryFlag`, `setStoryFlag`, `clearStoryFlags`, and `countTrustFlags` helpers with safe fallback on malformed/legacy payloads.
- [x] **Dialogue Runner, Unmarked Discoveries & 12 Sourced Journal Entries (`game/src/data/phase3Dialogue.ts`, `game/src/data/reconMissions.ts`, `game/src/main.ts`, `game/index.html`, `game/src/style.css`):** Wired skippable `#dialogue-modal` for Lt. Miller, Cpl. Kowalski, Madeleine Auvray (café back door voice-only), and T/5 Daniel Frye using `docs/phase3_dialogue_nodes.json` (clearing prior `md.ending.*` flags when revisiting the report), added the 9 unmarked discovery / 3 lead proximity triggers at verified dry coordinates, and integrated all 12 sourced Phase 3 entries into `FIELD_MANUAL_ENTRIES`.
- [x] **Deferred / Locked:** Sprint 22.1 audio items and `draft_synth` cues remain **parked as deferred/disabled**; `game/src/audio/soundEngine.ts` untouched, no Sketchfab searches re-run, and `700 × 700 m` world footprint preserved.
- [x] **Build Gate:** `cd game && npm run build` (`tsc && vite build`) — verified with 0 TypeScript errors.

---

## GDD Phase 4 — Region Polish, Payload & Content

- [x] **Discovery & Zone Density Audit (`game/src/data/phase3Dialogue.ts`, `game/src/main.ts`):** Verified all 9 unmarked discoveries and 3 lead coordinates (`md.lead.mark` at `(62, -37)`, `md.lead.jeep` at `(87, 33)`, `md.lead.wire` at `(-110, -20)`) plus `AUVRAY_DOOR_POS` (`-163, -4`) and `FRYE_CLEARING_POS` (`-24, 96`) lie safely inside the `700 × 700 m` playable bounds (`±336 m`) on dry open ground. Cross-checked every `unlockJournalId` against `FIELD_MANUAL_ENTRIES` and wired HQ map/radio unlocks (`jrn-bocage-breakout`, `jrn-scr300-radio`, `jrn-net-42-8`) so all **12 sourced Phase 3 journal entries** are reachable in gameplay.
- [x] **Mobile Frame-Time Allocation Pass (`game/src/vehicles/vehicleManager.ts`, `game/src/tank/driveController.ts`, `game/src/world/livingWorld.ts`):** Eliminated per-frame `new THREE.Vector3()` allocations across vehicle chase/hatch/orbit cameras (`VehicleManager` & `DriveController`) and the P-51 Mustang flyover loop (`LivingWorld`) using pre-allocated scratch vectors (matching Sprint 23's `FootController` pass).
- [x] **Payload Audit & Deferred Decision:** Measured `game/public/assets/` (`~105.6 MB` total: `models/` 31M, `textures/` 23M, `characters/` 13M, `interior/` 12M, `tanks/` 9.1M, `hdris/` 6.2M, `vehicles/` 3.7M, `audio/` 1.8M, `aircraft/` 1.7M, `weapons/` 1.1M). Neither `mud_damp` nor `kloppenheim_07_puresky` are staged locally, so the `~13 MB` swap remains **deferred** until a dedicated visual A/B lighting parity check approves it.
- [ ] **Remaining Phase 5 Release-Hardening Blockers:**
  - Real-device desktop + iPhone/Safari baseline metrics (load time, avg FPS, thermal stability, touch/landscape checks).
  - Provenance/IP review for `ww2_tarp_supply.glb` (`Free Standard`) and legacy soldier/truck/jeep GLBs (`docs/asset_credits.md`).
  - Optional trim of unreferenced/retired GLBs on disk (`normandy_ruin_corner.glb`, `normandy_ruin_rowhouse.glb`, `ww2_hedge_bush.glb`, `ww2_player_animated.glb`, `heavy_truck.glb`).
  - Sprint 22.1 audio tuning & `draft_synth` cue listen/review (kept **parked as deferred/disabled**; `game/src/audio/soundEngine.ts` untouched).
- [x] **Build Gate:** `cd game && npm run build` (`tsc && vite build`) — verified with 0 TypeScript errors.

---

## GDD Phase 5 — Release Hardening & Audio Closure

- [x] **HQ Audio Closure (`game/src/audio/soundEngine.ts`):** Confirmed `amb_wind_leaves.m4a` fades to `0.0001` (~150 ms cross-fade) inside Farmhouse HQ, `amb_artillery_far.m4a` is heavily muffled indoors (`0.014` vs `0.11` outdoors), outdoor wind stays attenuated at `0.095` (~`-8 dB` relative to `0.24–0.27` footsteps), and `draft_synth` cues (`hq_lantern_hum_synth.mp3`, `cue_suspicious_pulse_synth.mp3`) remain skipped/disabled. Removed the remaining 1 s periodic `clockTimer` tick fallback inside `setIndoorAmbience()` so zero periodic timer/click/tick fallback can ever trigger indoors even before `hq_lantern_hiss.m4a` finishes loading.
- [x] **Build Gate:** `cd game && npm run build` (`tsc && vite build`) — verified with 0 TypeScript errors.
- [x] **Locked Scope:** `700 × 700 m` world footprint preserved, no Sketchfab searches re-run, and unreferenced/retired GLBs on disk left untouched.

### Release-Candidate Verification Checklist

- [ ] **Desktop Performance Gate (Target: ≥ 60 FPS):** Verify HQ exterior, HQ interior, Village Crossroads, OP-4, and Supply Depot in Chrome/Safari/Firefox on macOS; confirm zero console errors and smooth 1P/3P camera transitions (`V`).
- [ ] **Mobile Performance Gate (Target: ≥ 30 FPS):** Verify on iPhone Safari & Android Chrome (landscape guard, initial load time, thermal/memory stability over 10-min session, thumbstick/look pad, `1P`/`3P` toggle, HQ auto-door cross-fade, and Web Audio unlock).
- [ ] **Accessibility & Readability:** Check readable modal/dialogue text scaling, clear subtitles/transcripts on radio dispatch & NPC dialogues, `prefers-reduced-motion` instant camera switch + zero head-bob, and non-overlapping HQ recon map pins at `1.0×` and `2.4×` zoom on desktop & narrow mobile viewports.
- [ ] **Save-Migration Soak Test:** Load legacy `v1` `sherman_recon_progress_v1` / `recon_1944_settings_v1`, malformed JSON, and full `v2` saves with `storyFlags`, `debriefAnswered`, and `md.ending.*`; confirm clean migration and reload persistence without crashing.
- [ ] **Final Provenance & IP Sign-Off:** Resolve `ww2_tarp_supply.glb` (`Free Standard` commercial terms) and complete IP review / replacement decision on legacy soldier/truck/jeep GLBs (`ww2_soldier_helmet.glb`, `ww2_soldier_officer.glb`, `player_soldier.glb`, `ww2_player_animated.glb`, `gmc_cckw.glb`, `willys_jeep.glb`) per `docs/asset_credits.md`.

---

## Paused Scenery Sprints (On Hold per PO Decision)

- [ ] *(Paused)* Terrain Elevation & Road Network (hills, dirt piles, berms, shell craters, expanded roads)
- [ ] *(Paused)* Enterable Buildings (interior colliders, props, doorways, camera transitions)
- [ ] *(Paused)* Field Hospital & French Civilians (Red Cross aid station, medics, period-accurate civilians)
- [ ] *(Paused)* Additional photogrammetry ruins / village expansion

---

## Backlog (Low Priority)

- [x] **Real Mixamo Crouch clip:** *(Completed in Sprint 15.1.)* Replace temporary forward torso/spine lean crouch posture in `footController.ts` with a real Mixamo crouched Idle/Walk clip once downloaded into `assets/mixamo/`.
- [x] **Vehicle braking & truck handling:** *(Completed in Sprint 15.)* Add responsive braking/stopping (instead of coasting too far) and tune the `GMC CCKW 6×6` acceleration, torque, and hill-climb speed so it doesn't feel sluggish or stuck.
- [ ] **NPC visual & posture variety:** Right now the 10 cloned `player_soldier.glb` NPCs share the exact same face/face-paint, uniform, gear, and `Idle` posture. Later we'll diversify them (varied face/skin/uniform tinting, helmet vs. cap/officer variants, distinct idle animations/postures, and removing face paint on non-airborne/rear-echelon troops).
- [ ] Player soldier stiff/open hands (20-bone rig limit — also tracked in [docs/backlog.md](docs/backlog.md))
- [ ] Parked rifle / dying Mixamo clips in `assets/mixamo/`
- [ ] Water shader pass (creek reflections, shoreline foam, flow detail)
- [x] **Brick outpost wall texture/UVs (`normandy_barn.glb`):** Upgraded the brick outpost (`barn_76`), adjacent plaster walls (`Plane.006_10`..`Plane.011_5`), slate roofs (`roof_74`/`roof 2_75`/`roof 3_77`), and concrete slab (`Base_73`) with world-scale box-projected PBR textures, ground-level AO collar, and recessed timber doorway + shuttered upper loft window trim.
