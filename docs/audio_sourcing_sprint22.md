# Sprint 22 audio sourcing manifest

Checked 31 December 2026. Every Freesound entry below showed a **CC0 1.0** deed on its own page. Nothing here is CC-BY or non-commercial.

**Status:** sources are vetted, not downloaded. Freesound needs a logged-in account to download originals. Nobody has listened to these in context yet; descriptions come from the uploaders' notes.

## Sources

### Evening wind / foliage (loop)

| Use | Output name | Source | Author | Original | Notes |
|:--|:--|:--|:--|:--|:--|
| **Pick** | `amb_wind_leaves` | [gusts in a tree](https://freesound.org/people/bruno.auzet/sounds/714265/) | bruno.auzet | WAV 48k/24 stereo, 4:25, 72.9 MB | Close in the leaves of one tree; recorded in Saint-Brieuc, Brittany, so the right corner of France. Uploader warns of some resonant frequencies to EQ out. |
| **Backup** | `amb_wind_night` | [Night wind, trees ans crickets 2](https://freesound.org/people/fran_marenco/sounds/853993/) | fran_marenco | WAV 48k/24 stereo, 5:51, 97.0 MB | Best match for dusk: wind, dry branches, crickets. Listen for crickets that read as Mediterranean. |
| **Backup** | `amb_wind_soft` | [Wind bright trees med white noise slow variabili...](https://freesound.org/people/TRP/sounds/574550/) | TRP | FLAC 48k/24 stereo, 1:57, 22.8 MB | Smoothest and least distinctive, so the easiest to loop unnoticed. |

### Distant artillery (layered)

| Use | Output name | Source | Author | Original | Notes |
|:--|:--|:--|:--|:--|:--|
| **Pick** | `amb_artillery_far` | [G43-14-25 Distant Explosions](https://freesound.org/people/craigsmith/sounds/438693/) | craigsmith | WAV 48k/24 mono, 1:41, 15.7 MB | Layer 1, constant. 26 booms and rumbles, described as muffled with echo. |
| **Pick** | `amb_artillery_mid` | [R12-31-Artillery Guns Firing](https://freesound.org/people/craigsmith/sounds/486027/) | craigsmith | WAV 48k/24 mono, 0:47, 9.1 MB | Layer 2, fire every 40-90 s at random. Guns, shells passing over, explosions. Trim out any close overhead shell. |
| **Backup** | `amb_rumble_bed` | [Distant rumbles](https://freesound.org/people/richwise/sounds/584946/) | richwise | WAV 88.2k/24 stereo, 2:00, 60.6 MB | Real thunderstorm, low rumbles only. Use if the archive tape hiss is too obvious. |

### Distant aircraft

| Use | Output name | Source | Author | Original | Notes |
|:--|:--|:--|:--|:--|:--|
| **Pick** | `air_p47_far` | [G04-28_P-47 Fighters Pass Overhead](https://freesound.org/people/craigsmith/sounds/437795/) | craigsmith | WAV 48k/24 mono, 1:45, 17.3 MB | Actual P-47s, several passes. Pick one pass. |
| **Pick** | `air_p51_far` | [G04-21_P-51 Mustang Past Fast](https://freesound.org/people/craigsmith/sounds/437787/) | craigsmith | WAV 48k/24 mono, 0:31, 7.1 MB | Matches the `p51_mustang.glb` flyover already in the game. |
| **Backup** | `air_prop_loop` | [Distant Airplane - Loop](https://freesound.org/people/gis_sweden/sounds/814318/) | gis_sweden | WAV 44.1k/16 mono, 0:13, 1.1 MB | Generic light aircraft; already loops. |

### Footsteps

| Use | Output name | Source | Author | Original | Notes |
|:--|:--|:--|:--|:--|:--|
| **Pick** | `step_mud` | [Footsteps_Mountain_Boots_Mud_Mono](https://freesound.org/people/Nox_Sound/sounds/548384/) | Nox_Sound | WAV 48k/16 mono, 0:15, 1.3 MB | Five walk, five run, three land. Short, clean, mono. |
| **Backup** | `step_mud_wetfield` | [steps on wet field](https://freesound.org/people/bruno.auzet/sounds/670305/) | bruno.auzet | WAV 48k/24 stereo, 2:32, 41.7 MB | Rubber boots on wet grass and mud, France. Softer: good for the meadow. |
| **Pick** | `step_gravel` | [Footsteps_Mountain_Boots_Gravel_Mono](https://freesound.org/people/Nox_Sound/sounds/556002/) | Nox_Sound | WAV 48k/24 mono, 0:54, 7.4 MB | Walk, run, jump, scrape and scuff sets in one file. Only the opening walk section is cut; extend `length` for running. |
| **Backup** | `step_gravel_soft` | [FEETMisc_Outdoor, Croxall Lakes](https://freesound.org/people/JW_Audio/sounds/827199/) | JW_Audio | WAV 96k/32 stereo, 0:52, 37.8 MB | Walking boots on gravel. Less crunchy. |
| **Pick** | `step_oak` | [Boot Footsteps on wooden surface](https://freesound.org/people/jb_stems/sounds/614291/) | jb_stems | WAV 48k/24 mono, 0:58, 7.9 MB | Boots, slow walk in an old wooden hut, with stops and scrapes. |
| **Backup** | `step_oak_alt` | [FEETHmn_Int_Footsteps on Wooden Floor](https://freesound.org/people/kgopong/sounds/766212/) | kgopong | WAV 48k/24 stereo, 0:33, 9.2 MB | Plain wooden floor walk. |

### HQ and tension

| Use | Output name | Source | Author | Original | Notes |
|:--|:--|:--|:--|:--|:--|
| **Pick** | `hq_lantern_hiss` | [Propane Lantern](https://freesound.org/people/clairinski/sounds/159386/) | clairinski | AIFF 48k/24 stereo, 0:30, 8.1 MB | A real propane mantle lantern. Right for a pressure (Coleman-type) lantern only; see the note below. |
| **Optional** | `hq_floor_creak` | [Footsteps with floor creak](https://freesound.org/people/TheBuilder15/sounds/367050/) | TheBuilder15 | WAV 44.1k/16 stereo, 0:03, 0.5 MB | Occasional one-off creak. |
| **Backup** | `cue_heartbeat_slow` | [Slow Heartbeat - Deep Steady Pulse](https://freesound.org/people/gionui/sounds/877805/) | gionui | WAV 44.1k/32 stereo, 0:02, 0.6 MB | A heartbeat, if the synthesised pulse feels too abstract. |

### Original cues (already in the repo)

Made for this project by `scripts/staging/synth_cues.py`. No third-party audio, so nothing to credit.

| File (`assets/staging/audio/generated/`) | Loop | Size | Use |
|:--|:--|:--|:--|
| `hq_lantern_hum_synth.mp3` | 8.0 s | 65 KB | Quiet burner hiss with a faint hum |
| `cue_suspicious_pulse_synth.mp3` | 1.6 s | 14 KB | Low double pulse while `alertState` is `"suspicious"`; has overtones so phone speakers can play it |

## Licence notes

- **CC0:** no credit required, and commercial use is fine. Freesound still asks that you don't claim to be the author, so the credits rows in the staging report are worth adding.
- **`craigsmith` tapes:** these come from the USC optical sound effects library: 1930s-50s Hollywood studio recordings, digitised and released as CC0 by the uploader ([background](https://blog.freesound.org/?p=901)). Good period texture. The original studios' rights were not separately checked, so treat the CC0 mark as the uploader's statement. `amb_rumble_bed` and `air_prop_loop` are the swaps if that matters to you.

## Period notes

- **Lanterns:** a kerosene hurricane lantern burns almost silently. Only pressure lanterns hiss. The HQ uses a hurricane-style model (`ww2_lantern.glb`), so keep this cue barely audible, or swap the prop.
- **Aircraft:** the game flies a P-51. Use `air_p51_far` with it, and keep `air_p47_far` for unseen aircraft.
- **Skylarks and daytime birds** were rejected for the twilight setting.

## Target format

| | Format | Channels | Level |
|:--|:--|:--|:--|
| Wind loop | MP3 96 kbps, 48 kHz | Stereo | -23 LUFS, peaks at or below -3 dB |
| Other loops | MP3 64 kbps | Mono | -23 LUFS, peaks at or below -3 dB |
| One-offs | MP3 64 kbps | Mono | Peak -3 dB |
| Footsteps | MP3 64 kbps, up to 6 takes, under 0.5 s each | Mono | Peak -6 dB |

- **Size:** the picks came to **about 1.6 MB** in a test run with stand-in audio of the same lengths.
- **Why MP3:** one file plays everywhere, including older iPhones. Add `--ogg` if you want OGG too.

## Steps

1. Log in to Freesound and download the **Pick** rows into `assets/staging/audio/raw/`. Keep the original file names; the script matches on the ID at the front.
2. Run `python3 scripts/staging/process_audio.py` (needs `ffmpeg` and `numpy`).
3. Listen to `assets/staging/audio/ready/`. Adjust `start`, `length` or filters in `scripts/staging/audio_sources.json` and re-run.
4. Copy approved files to `game/public/assets/audio/`.

`raw/` and `ready/` are git-ignored, so unvetted audio can't be committed by accident.
