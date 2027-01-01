# Sprint 22 asset staging report

Checked 31 December 2026 against `main` at `6a52a25`. For Antigravity to wire in. Audio has its own file: [audio_sourcing_sprint22.md](audio_sourcing_sprint22.md).

**Status:** every texture and HDRI below is **CC0**, with its licence, size and (for Poly Haven) checksum recorded in `scripts/staging/materials.json`. The download links come from each source's API (ambientCG's follow its standard pattern) but have not been run. They were reviewed as preview renders, not in the game, and are not downloaded yet.

```
python3 scripts/staging/fetch_materials.py          # picks
python3 scripts/staging/fetch_materials.py --all    # picks and backups
```

Files land in `assets/staging/materials/` (git-ignored), already named `diff.jpg`, `rough.jpg` and `nor_gl.jpg` to match the game's texture folders.

## Materials

| Use | Slot | Source | Author | Resolution | Download | Tile size | Notes |
|:--|:--|:--|:--|:--|:--|:--|:--|
| **Pick** | `stone_caen` | [White Sandstone Blocks 02](https://polyhaven.com/a/white_sandstone_blocks_02) | Rob Tuytel | 1K (1024x1024) JPG | 2.37 MB | 2.0 m | Pale, irregular, worn blocks. Closest match to Caen limestone, although the scan is sandstone. |
| **Pick** | `stone_rubble` | [Castle Wall Variation](https://polyhaven.com/a/castle_wall_varriation) | Rob Tuytel | 1K (1024x1024) JPG | 2.01 MB | 2.0 m | Dark mixed rubble. Use for most village walls (see note). |
| **Pick** | `plaster_limewash` | [White Rough Plaster](https://polyhaven.com/a/white_rough_plaster) | Rob Tuytel | 1K (1024x1024) JPG | 1.79 MB | 1.0 m | Flaking limewash with no brick showing through. |
| **Pick** | `roof_slate` | [Roof Slates 03](https://polyhaven.com/a/roof_slates_03) | Rob Tuytel | 1K (1024x1024) JPG | 1.46 MB | 3.0 m | Thin blue-grey slate courses. Its roughness map is only 13 KB, so nearly flat: skip it and set `roughness` to about 0.7. |
| **Pick** | `mud_damp` | [Brown Mud 03](https://polyhaven.com/a/brown_mud_03) | Rob Tuytel | 1K (1024x1024) JPG | 2.04 MB | 1.3 m | Wet, glossy churned mud. |
| **Pick** | `mud_rutted` | [Muddy Tracks](https://polyhaven.com/a/muddy_tracks) | Amal Kumar | 1K (1024x1024) JPG | 2.77 MB | 2.25 m | Real wheel ruts, but reddish. Tint towards grey-brown. Directional, so use it along lanes only. |
| **Backup** | `stone_caen_alt` | [White Sandstone Bricks 03](https://polyhaven.com/a/white_sandstone_bricks_03) | Rob Tuytel | 1K (1024x1024) JPG | 1.44 MB | 2.0 m | More regular and yellower than the pick. |
| **Backup** | `roof_slate_alt` | [Roofing Tiles 003](https://ambientcg.com/a/RoofingTiles003) | ambientCG | 1K JPG (zip) | 7.68 MB | not given | Greener slate. |
| **Backup** | `plaster_limewash_alt` | [Plaster 007](https://ambientcg.com/a/Plaster007) | ambientCG | 1K JPG (zip) | 8.07 MB | not given | Clean limewash. |
| **Backup** | `plaster_damaged_alt` | [Painted Plaster 016](https://ambientcg.com/a/PaintedPlaster016) | ambientCG | 1K JPG (zip) | 9.36 MB | not given | Heavier damage, bare render patches. |

**Which stone where:** pale Caen limestone belongs to the plain around Caen. As far as I know, the Saint-Lô and Operation Cobra bocage is mostly darker local schist, sandstone and granite. Suggested split: `stone_rubble` for walls, `stone_caen` for door and window surrounds, corners and the church. Worth confirming against period photos.

## HDRI

| Use | Source | Author | Resolution | Download | Notes |
|:--|:--|:--|:--|:--|:--|
| **Pick** | [Kloppenheim 07 (Pure Sky)](https://polyhaven.com/a/kloppenheim_07_puresky) | Greg Zaal, Jarod Guest | 1K HDR | 1.28 MB | Heavy blue cloud with a low break of light. Best twilight match. |
| **Backup** | [Kloofendal Overcast (Pure Sky)](https://polyhaven.com/a/kloofendal_overcast_puresky) | Greg Zaal | 1K HDR | 1.17 MB | Neutral, flat overcast for daytime. |
| **Backup** | [Mud Road (Pure Sky)](https://polyhaven.com/a/mud_road_puresky) | Sergey Rudavin, Jarod Guest | 1K HDR | 1.11 MB | Brighter overcast. |

All three are sky-only, so no modern buildings or roads can appear in reflections.

## Worth doing while you're in there

| Current file | Now | Candidate | Saves |
|:--|:--|:--|:--|
| `textures/gravel_dirt/` (2K) | 10.03 MB | `mud_damp` at 1K | about 8.0 MB |
| `hdris/field_overcast.hdr` (2K) | 6.53 MB | `kloppenheim_07_puresky` at 1K | about 5.2 MB |

That is about 13 MB off the first load. Both change the look, so compare before and after.

## Smithsonian references: look, don't ship

On these pages "CC0" covers the **text**. Use the objects for shape, markings and proportions. **Don't put the photos in the game:** the museum's image notice was present on all but the Bantam page, which I couldn't confirm either way.

| Object | Useful for | Notes |
|:--|:--|:--|
| [EE-8-A field telephone](https://www.si.edu/object/nmah_1081464) | HQ phone | Leather case, magneto crank. About 24 x 9 x 19.5 cm. This one was a prop on *M\*A\*S\*H* |
| [BC-745, part of the SCR-511 radio](https://www.si.edu/object/nmah_1816412) | Field radio relay | Made about 1943 by Galvin. 118 x 18 x 18 cm |
| [Supper ration, Type K](https://www.si.edu/object/nmah_442386) | HQ table, crates | Kellogg, 1940-45. 4.1 x 18.1 x 9.2 cm |
| [Breakfast ration, Type K](https://www.si.edu/object/nasm_A19810691000) | HQ table | Cardboard box with wax-paper envelope |
| [Remington Remette typewriter](https://www.si.edu/object/nmah_1091918) | HQ desk | Late 1930s to early 1940s. 12.7 x 33 x 33 cm |
| [M1 rifle](https://www.si.edu/object/nmah_418516) | Check `m1_garand.glb` | 110.5 cm long; the game's is 1.10 m |
| [Inland M1 carbine](https://www.si.edu/object/nmah_1173746) | Check `m1_carbine.glb` | 92.7 cm long in the record; the game's is 0.90 m. Made 1945, so check sights and bayonet lug before copying details |
| [US Army helmet, 1941-45](https://www.si.edu/object/nmah_437387) | Helmet shape | |
| [US Army jacket, 1941-45](https://www.si.edu/object/nmah_437329) | Uniform cut and colour | |
| [German Army helmet](https://www.si.edu/object/nmah_1273370) | Patrols | Refurbished First World War shell; carries Nazi insignia, so leave the decals off |
| [Bantam jeep prototype, 1940](https://www.si.edu/object/nmah_841492) | Background only | Not a Willys MB |
| [P-47D Thunderbolt](https://www.si.edu/object/nasm_A19600306000) | Any future P-47 | The display colours are not Normandy 1944 markings |

## Licence issues found in `asset_credits.md`

1. **`ww2_tarp_supply`** is listed as "Free Standard (Sketchfab)", but the roadmap calls all Sprint 21 props CC-BY. Check the Sketchfab page and correct whichever is wrong.
2. **Still open from the first review:** the soldiers (*Quake Champions*), GMC truck (*Call of Duty: World at War*) and jeep (*Red Orchestra / Darkest Hour*) carry commercial game names in their source links. Crediting the uploader doesn't fix that if they didn't own the model.

## Drop-in checklist

**Before wiring**
- [ ] Confirm `6a52a25` is verified in the browser
- [ ] Run `fetch_materials.py`; every line should say `ok`
- [ ] Download the Freesound picks, run `process_audio.py`, and listen to the results

**Materials**
- [ ] Copy approved folders to `game/public/assets/textures/<slot>/`
- [ ] Set texture repeat from the tile size above
- [ ] Use a new folder name or a `?v=22` suffix: `/assets/*` is cached for a year

**Audio** (`game/src/audio/soundEngine.ts`; currently all synthesised)
- [ ] Load files after the first tap, and keep the current synth as the fallback
- [ ] `setWind()`: `amb_wind_*`
- [ ] `setPlaneProximity()`: `air_p51_far`
- [ ] `footstep("grass" | "gravel" | "wood")`: `step_mud`, `step_gravel`, `step_oak`. Random take, never the same twice running, +/-5% playback rate
- [ ] `setIndoorAmbience()`: lantern on, outdoor beds down and muffled
- [ ] New: artillery layers, outdoors only
- [ ] New: suspicious pulse while `alertState === "suspicious"`, with a 0.3 s fade each way
- [ ] Loop with the values in `report.json`:

```ts
source.loop = true;
source.loopStart = 0.1;
source.loopEnd = 0.1 + loopSeconds; // loop_seconds in report.json
source.start(0, 0.1);
```

**Test:** iPhone 17 size and desktop, with the mute setting, volume slider, and tab switched away and back.

**Records**
- [ ] Add a Sprint 22 section to `ROADMAP.md`
- [ ] Paste the rows you used into `docs/asset_credits.md` (delete the rest), and update the in-game credits

### Rows for `asset_credits.md`

```markdown
| `stone_caen` | PBR Texture | `game/public/assets/textures/stone_caen/` | https://polyhaven.com/a/white_sandstone_blocks_02 | Rob Tuytel (Poly Haven) | CC0 | Sprint 22, 1K diffuse, roughness & OpenGL normal |
| `stone_rubble` | PBR Texture | `game/public/assets/textures/stone_rubble/` | https://polyhaven.com/a/castle_wall_varriation | Rob Tuytel (Poly Haven) | CC0 | Sprint 22, 1K diffuse, roughness & OpenGL normal |
| `plaster_limewash` | PBR Texture | `game/public/assets/textures/plaster_limewash/` | https://polyhaven.com/a/white_rough_plaster | Rob Tuytel (Poly Haven) | CC0 | Sprint 22, 1K diffuse, roughness & OpenGL normal |
| `roof_slate` | PBR Texture | `game/public/assets/textures/roof_slate/` | https://polyhaven.com/a/roof_slates_03 | Rob Tuytel (Poly Haven) | CC0 | Sprint 22, 1K diffuse, roughness & OpenGL normal |
| `mud_damp` | PBR Texture | `game/public/assets/textures/mud_damp/` | https://polyhaven.com/a/brown_mud_03 | Rob Tuytel (Poly Haven) | CC0 | Sprint 22, 1K diffuse, roughness & OpenGL normal |
| `mud_rutted` | PBR Texture | `game/public/assets/textures/mud_rutted/` | https://polyhaven.com/a/muddy_tracks | Amal Kumar (Poly Haven) | CC0 | Sprint 22, 1K diffuse, roughness & OpenGL normal |
| `kloppenheim_07_puresky` | HDRI | `game/public/assets/hdris/kloppenheim_07_puresky_1k.hdr` | https://polyhaven.com/a/kloppenheim_07_puresky | Greg Zaal, Jarod Guest (Poly Haven) | CC0 | Sprint 22, 1K twilight overcast sky |
| `amb_wind_leaves` | Audio | `game/public/assets/audio/amb_wind_leaves.mp3` | https://freesound.org/people/bruno.auzet/sounds/714265/ | bruno.auzet (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `amb_artillery_far` | Audio | `game/public/assets/audio/amb_artillery_far.mp3` | https://freesound.org/people/craigsmith/sounds/438693/ | craigsmith (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `amb_artillery_mid` | Audio | `game/public/assets/audio/amb_artillery_mid.mp3` | https://freesound.org/people/craigsmith/sounds/486027/ | craigsmith (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `air_p47_far` | Audio | `game/public/assets/audio/air_p47_far.mp3` | https://freesound.org/people/craigsmith/sounds/437795/ | craigsmith (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `air_p51_far` | Audio | `game/public/assets/audio/air_p51_far.mp3` | https://freesound.org/people/craigsmith/sounds/437787/ | craigsmith (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `step_mud` | Audio | `game/public/assets/audio/step_mud_NN.mp3` | https://freesound.org/people/Nox_Sound/sounds/548384/ | Nox_Sound (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `step_gravel` | Audio | `game/public/assets/audio/step_gravel_NN.mp3` | https://freesound.org/people/Nox_Sound/sounds/556002/ | Nox_Sound (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `step_oak` | Audio | `game/public/assets/audio/step_oak_NN.mp3` | https://freesound.org/people/jb_stems/sounds/614291/ | jb_stems (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `hq_lantern_hiss` | Audio | `game/public/assets/audio/hq_lantern_hiss.mp3` | https://freesound.org/people/clairinski/sounds/159386/ | clairinski (Freesound) | CC0 | Sprint 22, trimmed, filtered & levelled |
| `hq_lantern_hum_synth` | Audio | `game/public/assets/audio/hq_lantern_hum_synth.mp3` | `scripts/staging/synth_cues.py` | Project original | Own work | Sprint 22, synthesised |
| `cue_suspicious_pulse_synth` | Audio | `game/public/assets/audio/cue_suspicious_pulse_synth.mp3` | `scripts/staging/synth_cues.py` | Project original | Own work | Sprint 22, synthesised |
```
