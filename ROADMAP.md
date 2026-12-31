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
- [ ] Expand Normandy village beyond the 3 core crossroads structures
- [ ] Add war-damaged / bombed-out stone buildings & rubble piles
- [ ] Further refine courtyard weathering, decals, and street props

---

## Sprint 14 — Terrain Elevation & Road Network

- [ ] More terrain elevation variety (hills, dirt piles, berms, shell craters)
- [ ] Expanded connected road network & crossroads approaches

---

## Sprint 15 — Enterable Buildings

- [ ] Enterable Normandy buildings with interior colliders
- [ ] Interior props, doorways, and seamless camera transitions

---

## Sprint 16 — Field Hospital & French Civilians

- [ ] Red Cross field hospital / aid station (cots, medics, injured soldiers, medical supplies, subtle battle wear)
- [ ] Period-accurate French civilians around the village

---

## Backlog (Low Priority)

- [ ] Player soldier stiff/open hands (20-bone rig limit — also tracked in [docs/backlog.md](docs/backlog.md))
- [ ] Parked rifle / dying Mixamo clips in `assets/mixamo/`
- [ ] Water shader pass (creek reflections, shoreline foam, flow detail)
