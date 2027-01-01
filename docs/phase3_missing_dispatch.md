# Operation Crossroads and The Missing Dispatch

**Draft for PO review.** Written against `main` at `9001cc5` (Phase 2), inside the existing 700 × 700 m sector. Dialogue: [phase3_dialogue_spec.md](phase3_dialogue_spec.md). Journal entries: [phase3_journal_seeds.json](phase3_journal_seeds.json).

**The story is fiction** set in a real campaign. The date stays "August 1944", with no day given.

## In short

A messenger left HQ last night with the route for tonight's tanks. He never arrived. The player follows the trail and finds that nobody stole the dispatch. Local people pulled the driver out of the creek, hid him, and waited to see who would come looking.

**The question underneath:** what do you write down, and who pays for it?

## Prologue: Operation Crossroads (already in the game)

| Step | Now | Carries forward |
|:--|:--|:--|
| 1 | Meet Lt. Miller | He is the one waiting for the report |
| 2 | Scout from OP-4 | Teaches watching before moving |
| 3 | Drive to Motor Pool No. 2 | Introduces Kowalski |
| Side job | Tag the three village targets, choose a convoy route | The first convoy used the east road. **Tonight's can't** |

Finishing step 3 opens the new story. It doesn't start until the player talks to Miller or finds a lead.

## Chapters

Chapters are a way of grouping the story, not gates. **2, 3 and 4 can be done in any order, or skipped.**

## Objective hierarchy

The HUD keeps one primary objective visible for the whole run: **Find T/5 Daniel Frye and recover the missing dispatch.**

Supporting layers sit under that line and never replace it:

1. **Scout the sector** — Operation Crossroads reconnaissance (binocular tags, convoy route).
2. **Follow the trail** — the three leads (jeep, chalk swallow, cut wire) in any order, or skipped.
3. **Field notes** — unmarked discoveries stay in the journal. They are never a HUD counter.
4. **Report to Lt. Miller** — the existing four endings and after-action report.

| # | Chapter | Where | What the player learns | Ways in | Quiet way through |
|:--|:--|:--|:--|:--|:--|
| 1 | The Signed-Out Line | Farmhouse HQ | Frye left at 2140 and never arrived | Talk to Miller, or find any lead first | Talk and read |
| 2 | The Low Road | Bridge and creek | His jeep is off the bank, empty. Somebody helped him | Kowalski, Reyes, Bennett, or walk the creek | Look around the jeep. No patrol here |
| 3 | The Swallow | Supply Depot and village | Whoever took a fuel can left a chalk swallow. It marks safe doors | Kowalski if you kept his secret, Morales, Laurent, or spot the chalk | Notice, and decide who to tell |
| 4 | The Quiet Wire | North Lane | The phone wire was cut with a tool, not by shellfire | Miller, or follow the wire | Crouch past Patrol Alpha, or watch from cover with binoculars |
| 5 | The Back Door | Café, then the clearing | Auvray decides whether to help. Frye has the dispatch, seal unbroken | Laurent, the swallow, or find Frye alone by following bicycle tracks | Listen. Trust comes from tact, not errands |
| 6 | What Goes in the Report | Farmhouse HQ | The bridge is down to class 24. Trucks can cross, Shermans can't | Report to Miller at any time, ready or not | The report is the final choice |

**If a patrol spots you:** use the existing "spotted" retry. Keep every lead already found.

## Endings

Nobody dies in any of them, and the player can revisit the report afterwards.

| Ending | How | What happens |
|:--|:--|:--|
| **The Whole Picture** | Read the dispatch, keep Auvray's network out of it | Trucks cross, tanks wait. The swallow stays on the door |
| **The Right Road, a Name Too Many** | Read the dispatch, name the locals | The same good route. The café door is barred and the swallow rubbed out |
| **An Honest Blank** | Say you can't confirm the road | The column waits. Late, and safe |
| **Yesterday's Map** | Say the road is fine without checking | The lead tank stops at the bridge. Three hours lost |

"An Honest Blank" is a respectable ending, not a failure. Please don't grade these with stars.

## Unmarked discoveries

One per zone. No map pin, no compass marker, no counter on screen. Each is a short line of text plus props the game already has, except where noted. Every position was checked on `8ab3b6c` (the terrain hasn't changed since): dry, open ground, clear of walls and trees.

| Zone | Near (x, z) | What's there | Why it matters |
|:--|:--|:--|:--|
| Farmhouse HQ | (-21, -49) | A flashlight in the grass by the gate, still switched on, battery dead | Frye left in the dark without it |
| OP-4 | (27, -106) | Tally marks on a sandbag: 11 nights, with one crossed out | Somebody here counts the nights nothing went wrong |
| Supply Depot | (62, -37) | A crate with one can missing and a chalk swallow | **Lead:** `md.lead.mark` |
| Bridge and creek | (87, 33) | A jeep nose-down off the road, seat empty, blanket gone | **Lead:** `md.lead.jeep` |
| Mud pit | (-66, 61) | A thin bicycle track crossing the tank ruts, heading for the clearing, deeper on the way out | The rider was carrying something heavy. Leads to Frye |
| Ridge Overlook | (-96, -82) | Flattened grass and a neat row of apple cores, facing HQ | Auvray's people have been watching for days |
| Maintenance Clearing | (-16, 101) | A farm cart with a child's shoes tied to the rail, polished | A family passed through and planned on coming back |
| Village Crossroads | (-150, 44) | A wall of chalked names and arrows: who went where | How a scattered village finds itself again |
| North Lane | (-110, -20) | Phone wire, cut clean, the ends tucked under a stone | **Lead:** `md.lead.wire`. Inside Patrol Alpha's range, so it takes care |

**Also needed:** a second jeep placed as scenery, and simple new art for the flashlight, shoes, chalk marks, bicycle track and wire. Text alone works for a first pass.

## History notes for existing text

Found while checking sources. I haven't edited any of these.

| Where | Now | Suggested | Why |
|:--|:--|:--|:--|
| Radio entry, `reconMissions.ts` | The 42.8 MHz set reaches "tank columns" | "...Farmhouse Field HQs and other infantry sets" | 42.8 fits the SCR-300 (40-48). A Sherman's usual SCR-508 covered 20-27.9 |
| Radio label | "Easy Eight Net" | "Crossroads Net" | The game itself says the Easy Eight arrived in December |
| Radio label | "HF/VHF" | "VHF/FM" | Same source as above |
| Bridge signs | "40 tonnes" | "Class 40" | Allied plates used a class number based on tons |
| Bridge entry | "Every bridge received a yellow circular sign" | "Bridges were often marked..." | I found no source for "every" |
| Sherman weight | 32.3 tonnes | Check | One reference gives 74,200 lb combat-loaded, about 33.7 tonnes |
| Journal sources | Several entries link only to a museum's or agency's home page | Link to the exact page, or drop it. The seed file has specific pages for radios and bridge plates | A home page doesn't back up a claim |
| Patrols | Opposing soldiers use the US soldier model and US rifles | Needs an art decision | Players will notice |

**M4A3(76)W in August 1944 holds up**, in small numbers. Steven Zaloga's *Armored Attack 1944* is the source to cite.

## Parked

- `hq_lantern_hum_synth.mp3` and `cue_suspicious_pulse_synth.mp3` stay **`draft_synth`**. Don't wire them until the PO has listened and decided. Nothing in this story depends on them.
- French civilian models stay on hold. Auvray is a voice only.

## Questions for the PO

1. **Does this match the GDD?** It isn't in the repo, so the plot, cast and endings here are proposals. The journal seeds do match the Phase 2 schema.
2. **Is Auvray's June story right for teens?** It says plainly that an Allied air raid killed people in her village. It is invented, but true to what happened in Normandy.
3. **Does the east road cross East Timber Bridge?** The story needs it to. The current route text only says it goes round the village.
