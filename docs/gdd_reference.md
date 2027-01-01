# Game Design Document (GDD) Reference Note

The primary Game Design Document (PDF) is maintained externally outside this repository. This note tracks the repository-aligned fictionalized labels and Phase 3 narrative packet references for *1944: Tank Recon Museum*.

## Phase 3 Narrative Packet (Checked in under `docs/`)

- [phase3_missing_dispatch.md](phase3_missing_dispatch.md) — *The Missing Dispatch* chapter outline, endings, and 9 unmarked discovery coordinates.
- [phase3_dialogue_spec.md](phase3_dialogue_spec.md) — Dialogue rules, Miller soft-lock fix, save-flag contract, and NPC scripts.
- [phase3_dialogue_nodes.json](phase3_dialogue_nodes.json) — Structured node/choice graph loaded by `game/src/data/phase3Dialogue.ts`.
- [phase3_journal_seeds.json](phase3_journal_seeds.json) — 12 sourced Phase 3 Field Journal entries integrated into `game/src/data/reconMissions.ts`.

## Fictionalized / In-Game Reference Labels

| Label | Classification | Note |
| :--- | :--- | :--- |
| **OP-4** | Fictionalized place / callsign | Composite concrete observation bunker and crew (Sgt. Reyes, Cpl. Delgado) created for the game. |
| **East Timber Bridge** | Fictionalized crossing | Composite crossing over the east creek; Class 40 → Class 24 rating change is fictional narrative. |
| **42.8 MHz (“Crossroads / Easy Eight Net”)** | Fictionalized frequency | In-game label inside the real SCR-300 (40–48 Mc VHF/FM) band; cannot communicate directly with a Sherman's SCR-508 (20–27.9 Mc) armor radio. |
| **Village Crossroads & Motor Pool No. 2** | Fictionalized layout | Composite 700 × 700 m Normandy sector layout for exploration and recon. |
| **T/5 Daniel Frye & Madeleine Auvray** | Fictional characters | Invented characters inspired by real Signal Corps messengers and French Resistance couriers. |

## Deferred / Parked

- Sprint 22.1 audio review items (`hq_lantern_hum_synth.mp3`, `cue_suspicious_pulse_synth.mp3`) remain parked as `draft_synth` and disabled.
- `game/src/audio/soundEngine.ts` is untouched during Phase 3.
