# Phase 3 dialogue and flag spec: The Missing Dispatch

**Draft for PO review.** Written against `main` at `9001cc5` (Phase 2). The same content is in `phase3_dialogue_nodes.json`, ready to load. Story outline: [phase3_missing_dispatch.md](phase3_missing_dispatch.md).

## Rules

1. **Nothing blocks exploring.** Every conversation can be closed at any point. Every lead can be found without being sent to it.
2. **No wrong turn locks the story.** Any choice still leads to Frye, the dispatch and an ending.
3. **Trust changes how, not whether.** Auvray's help marks Frye's position. Without it, the player can still find him on foot.
4. **Choices show what they say, not what they score.** Don't show flags, trust numbers or "she will remember that".
5. **No combat, no gore, no villains' speeches.**

## Fix before wiring: Miller's debrief takes over

**Found in testing on `8ab3b6c`; the same code is still in `9001cc5`:** if the player tags any recon target before first talking to Miller, he opens the convoy debrief every time and the story stays on step 1 of 3. Only "Retry Recon Mission" or a reload clears it. The same check would also hide all of Miller's new dialogue after the prologue.

In `main.ts`, `taggedCount >= 1` is checked before `storyStep === 0`. Suggested order:

1. `storyStep === 0`: give the first briefing.
2. Debrief not yet answered and at least one target tagged: offer the debrief.
3. Otherwise: use the dialogue below.

The debrief answer is also not saved. Add it if later lines should mention it.

## Saving

- Add one field to `SavedProgress` in `saveStore.ts`, such as `storyFlags: string[]`, and pass it through `sanitizeStringList` in `migrateProgress`. **That function rebuilds the save from a fixed list of fields, so a flag saved without this step disappears on the next load.**
- `prologue.done` comes from `storyStep >= 3`. Don't store it separately.
- **Trust** is a count of the `md.trust.*` flags, 0 to 4. Each can be earned once, so it can't be farmed.
- Going back over the report clears the old ending before setting the new one.

| Flag | Meaning |
|:--|:--|
| `prologue.done` | Derived from the existing `storyStep >= 3`. Never stored twice. |
| `md.started` | Story accepted. Also set by the first lead found after the prologue. |
| `md.lead.jeep` | Found Frye's jeep below the bridge. |
| `md.lead.wire` | Found the cut wire on the north lane. |
| `md.lead.mark` | Recognised the chalk swallow. |
| `md.told.jeep` | Told Miller about the jeep. |
| `md.told.wire` | Told Miller about the wire. |
| `md.told.mark` | Told Miller about the chalk, one way or another. |
| `md.told.frye` | Told Miller that Frye is alive. |
| `md.kow.met` | Spoke to Kowalski about Frye. |
| `md.kow.talked` | He admitted he skipped the run. |
| `md.kow.kept` | Kept his confidence. |
| `md.kow.reported` | Said it would go in the report. |
| `md.auvray.contact` | Spoke through the café door. |
| `md.auvray.june` | Heard about June. |
| `md.auvray.exposed` | Named the Resistance to Miller. Cannot be undone. |
| `md.auvray.parted` | Had the last talk about the report. |
| `md.auvray.promised` | Promised to leave her name out. |
| `md.auvray.nopromise` | Would not promise. |
| `md.trust.discreet` | Trust: kept the chalk quiet. |
| `md.trust.heard` | Trust: listened about June. |
| `md.trust.honest` | Trust: gave a straight reason. |
| `md.trust.warned` | Trust: warned her, unasked. |
| `md.frye.known` | Auvray said where he is. Turns on his map marker. |
| `md.frye.found` | Found Frye. |
| `md.dispatch.read` | Read the dispatch. |
| `md.complete` | Reported to Miller. |
| `md.ending.whole` | Ending: The Whole Picture. |
| `md.ending.name` | Ending: The Right Road, a Name Too Many. |
| `md.ending.hold` | Ending: An Honest Blank. |
| `md.ending.yesterday` | Ending: Yesterday's Map. |

## How to read the nodes

`node` · what opening it sets. Then the line, then the choices. Nodes with no choices listed simply close. When a character is used, pick the first matching entry from their list.

## Lt. Arthur Miller (`npc-farmhouse-lt`)

Dry, tired, careful with other people's names. He would rather have a gap than a guess.

**Opens with**

1. `mil_done` if `md.complete`
2. `mil_hub` if `md.started`
3. `mil_start` if `prologue.done`

#### `mil_start`

**Lt. Arthur Miller:** Good work on the crossroads. Here's the part I don't like. T/5 Daniel Frye signed out of here at 2140 last night with a sealed pouch for the motor pool. It's a twenty-minute drive.

- What was in the pouch? → `mil_pouch`
- Who saw him last? → `mil_last`
- I'll find him. → `mil_go` *(sets `md.started`)*
- I need some time first. → `mil_later`

#### `mil_pouch`

**Lt. Arthur Miller:** Routing for tonight's column. It was sealed, so I know what it was for, not what it says. If the engineers changed anything yesterday, it's in there and nowhere else.

- Who saw him last? → `mil_last`
- I'll find him. → `mil_go` *(sets `md.started`)*

#### `mil_last`

**Lt. Arthur Miller:** Callahan had the gate. Kowalski was waiting on the other end. They don't agree on the time, and I've stopped asking them.

- What was in the pouch? → `mil_pouch`
- I'll find him. → `mil_go` *(sets `md.started`)*

#### `mil_go`

**Lt. Arthur Miller:** Go where you like and take the time it takes. But the column rolls at dusk, and right now I'm routing it on yesterday's map.


#### `mil_later`

**Lt. Arthur Miller:** Take it. If you see anything out there that looks like Frye's driving, you'll know it.


#### `mil_hub`

**Lt. Arthur Miller:** Anything on Frye?

- His jeep's off the road below the bridge. Empty. → `mil_jeep` *(needs `md.lead.jeep`; hidden once `md.told.jeep`; sets `md.told.jeep`)*
- The phone wire on the north lane was cut. Cleanly. → `mil_wire` *(needs `md.lead.wire`; hidden once `md.told.wire`; sets `md.told.wire`)*
- I keep seeing the same chalk bird. → `mil_mark` *(needs `md.lead.mark`; hidden once `md.told.mark`)*
- Frye's alive. Broken wrist. → `mil_frye` *(needs `md.frye.found`; hidden once `md.told.frye`; sets `md.told.frye`)*
- I'm ready to report. → `mil_report`
- Still looking. → end

#### `mil_jeep`

**Lt. Arthur Miller:** Empty means he walked, or somebody carried him. Either one beats what I was picturing.

- One more thing. → `mil_hub`
- I'll keep at it. → end

#### `mil_wire`

**Lt. Arthur Miller:** Shellfire chews a wire. It doesn't trim it. So somebody wanted that lane quiet. Stay low up there.

- One more thing. → `mil_hub`
- Understood. → end

#### `mil_mark`

**Lt. Arthur Miller:** Chalk. You think that's a local sign?

- Could be. I don't know enough to say. → `mil_mark_ok` *(sets `md.told.mark`)*
- It's Resistance. Somebody in the village knows where our pouch is. → `mil_mark_bad` *(sets `md.told.mark`, `md.auvray.exposed`)*
- Forget it. Could be kids. → `mil_mark_ok` *(sets `md.told.mark`)*

#### `mil_mark_ok`

**Lt. Arthur Miller:** Then don't say. I'd rather have a blank on the page than a guess with a name on it.

- One more thing. → `mil_hub`
- I'll be back. → end

#### `mil_mark_bad`

**Lt. Arthur Miller:** Then I have to send someone to knock on doors. You understand that? Once it's written down, it's not just ours anymore.

- One more thing. → `mil_hub`
- I understand. → end

#### `mil_frye`

**Lt. Arthur Miller:** Broken wrist. He'll be telling people it was shrapnel by Sunday. Thank you. Truly.

- One more thing. → `mil_hub`
- I'll be back. → end

#### `mil_report`

**Lt. Arthur Miller:** Column moves at dusk. Tell me what you know, not what you'd like to be true.

- The bridge has dropped to class 24. Trucks can cross. Shermans can't. → `mil_source` *(needs `md.dispatch.read`)*
- I can't confirm the east road. Hold them. → `end_hold` *(sets `md.complete`, `md.ending.hold`)*
- The east road's fine. Same as yesterday. → `mil_sure`
- Not yet. → `mil_wait`

#### `mil_wait`

**Lt. Arthur Miller:** Fine by me. Wrong and early is still wrong.


#### `mil_sure`

**Lt. Arthur Miller:** You've seen it yourself? Today?

- Yes. → `end_yesterday` *(sets `md.complete`, `md.ending.yesterday`)*
- No. Give me more time. → `mil_wait`

#### `mil_source`

**Lt. Arthur Miller:** That's an engineer's number. Who gave it to you?

- Frye had it the whole time. He had help from people who'd like to stay out of it. → `end_whole` *(hidden once `md.auvray.exposed`; sets `md.complete`, `md.ending.whole`)*
- Frye had it the whole time. The locals helped him. → `end_name` *(needs `md.auvray.exposed`; sets `md.complete`, `md.ending.name`)*
- The woman behind the café. I can take you to her. → `end_name` *(sets `md.auvray.exposed`, `md.complete`, `md.ending.name`)*

#### `mil_done`

**Lt. Arthur Miller:** Road's moving, more or less. There's still plenty out there nobody's written down, if you feel like walking.

- I want to go over that report again. → `mil_report` *(clears the previous ending)*
- I'll take a look. → end

### Endings (spoken by Miller)

#### `end_whole`

**Lt. Arthur Miller:** People who'd like to stay out of it. All right. Trucks over the bridge, armor waits for the engineers. And I'll write 'local assistance' and misplace my pen.


#### `end_name`

**Lt. Arthur Miller:** Trucks over, armor waits. It's the right call. I have to send the rest up the line, names and all. I'd have liked not to know that part.


#### `end_hold`

**Lt. Arthur Miller:** An honest 'I don't know.' Somebody up the line will shout at me about it. They'll be shouting about a late column, though, not a lost one.


#### `end_yesterday`

**Lt. Arthur Miller:** The lead tank stopped at the bridge. Mercer was standing in the road waving both arms. Nobody's hurt. Three hours lost, and the whole valley heard us turn around.


## Cpl. Hank Kowalski (`npc-motorpool-fuel`)

Motor pool and logistics. Talks fast when he feels guilty, and he does. The existing step 3 hand-off still runs first.

**Opens with**

1. `kow_hub` if `md.started`, `md.kow.met`
2. `kow_start` if `md.started`

Both answers to his confession give the route. Only keeping it quiet also gives the depot hint.

#### `kow_start` · sets `md.kow.met`

**Cpl. Hank Kowalski:** Frye? Never showed. I had coffee on for him and everything.

- What time were you expecting him? → `kow_time`
- And you didn't report it? → `kow_report`
- Thanks, Corporal. → end

#### `kow_time`

**Cpl. Hank Kowalski:** Ten. Ten-fifteen if the gate's slow. By eleven I figured the lieutenant had kept him.

- And you didn't report it? → `kow_report`
- Thanks, Corporal. → end

#### `kow_report`

**Cpl. Hank Kowalski:** I was going to. Look. A night run's supposed to have two men in the jeep. I was the second man. I had a truck up on blocks and I told him to go on without me.

- That stays between us. Which way did he go? → `kow_warm` *(sets `md.kow.talked`, `md.kow.kept`)*
- That has to go in my report. Which way did he go? → `kow_cold` *(sets `md.kow.talked`, `md.kow.reported`)*

#### `kow_warm`

**Cpl. Hank Kowalski:** Low road, by the creek. He said the village road had eyes on it. And listen, a fuel can walked off from the depot the same night. Whoever took it left a little chalk bird on the crate. Like a receipt.


#### `kow_cold`

**Cpl. Hank Kowalski:** Yeah. No, that's fair. Low road, by the creek. He didn't like the village road. Put that in too.


#### `kow_hub`

**Cpl. Hank Kowalski:** Any word?

- I found the jeep. He wasn't in it. → `kow_jeep` *(needs `md.lead.jeep`; hidden once `md.frye.found`)*
- He's alive. He wants his coffee. → `kow_alive` *(needs `md.frye.found`)*
- What would class 24 mean for your trucks? → `kow_class` *(needs `md.dispatch.read`)*
- You said nothing about the second seat before. → `kow_report` *(hidden once `md.kow.talked`)*
- Not yet. → end

#### `kow_jeep`

**Cpl. Hank Kowalski:** Not in it. Okay. Okay, that's something. You don't leave a jeep unless you can walk, right?


#### `kow_alive`

**Cpl. Hank Kowalski:** Oh, thank God. I'll make a fresh pot. This one's been on since last night and I think it's turned into axle grease.


#### `kow_class`

**Cpl. Hank Kowalski:** Trucks? No trouble. A Sherman? Only if you don't want the bridge back.


## Madeleine Auvray, "Hirondelle" (`npc-auvray`, new)

Runs the local courier line. Precise, unimpressed, funnier than she lets on. She has a reason not to trust a uniform.

**No new model needed:** she is a voice behind the café's back door, near (-163, -4). French civilians are on hold in the roadmap, so this avoids reopening that. Her name should only appear in the journal after the ending.

**Opens with**

1. `auv_gone` if `md.auvray.exposed`
2. `auv_done` if `md.auvray.parted`
3. `auv_after` if `md.frye.found`, `md.auvray.contact`
4. `auv_hub` if `md.auvray.contact`
5. `auv_first` if `md.started`
6. `auv_early` otherwise

#### `auv_first` · sets `md.auvray.contact`

**Voice behind the door:** The café is closed.

- I'm looking for an American driver. → `auv_driver`
- I saw the chalk swallow. → `auv_swallow` *(needs `md.lead.mark`)*
- Sorry to bother you. → `auv_polite`

#### `auv_driver`

**Voice behind the door:** Then look where Americans leave things. In ditches, mostly.

- I saw the chalk swallow. → `auv_swallow` *(needs `md.lead.mark`)*
- He's in trouble, and so is anyone using that road tonight. → `auv_want`
- Good night, then. → end

#### `auv_polite`

**Voice behind the door:** That is new. Usually you people knock with the whole arm.


#### `auv_swallow`

**Voice behind the door:** Children draw birds.

- Then I won't mention what the children draw. → `auv_want` *(sets `md.trust.discreet`)*
- At night? On a fuel crate? → `auv_june`

#### `auv_june` · sets `md.auvray.june`

**Voice behind the door:** You count our chalk. Do you count our roofs? In June we sent word to your side: German trucks, in our square, leaving at four. The aeroplanes came at six. The trucks had gone. We had not.

- I didn't know. I'm sorry. → `auv_want` *(sets `md.trust.heard`)*
- That wasn't me. → `auv_close`

#### `auv_close`

**Voice behind the door:** No. It is never anybody. Come back when you have a question that is not an order.


#### `auv_want`

**Voice behind the door:** Suppose someone had a pouch. What would you do with it?

- Stop a column from driving onto a road nobody's checked today. → `auv_weigh` *(sets `md.trust.honest`)*
- I don't know what's in it. That's what scares me. → `auv_weigh` *(sets `md.trust.honest`)*
- It's Army property. Hand it over. → `auv_close`

#### `auv_weigh`

**Voice behind the door:** Hm.

- (Wait.) → `auv_tell` *(trust 2+)*
- (Wait.) → `auv_notyet` *(trust 1 or less)*

#### `auv_notyet`

**Voice behind the door:** Better. It is not enough. Bring me something true that I did not have to ask for.


#### `auv_hub`

**Voice behind the door:** You again.

- Two patrols are working the lanes by the village. Stay off the north lane. → `auv_warned` *(needs `md.lead.wire`; hidden once `md.trust.warned`; sets `md.trust.warned`)*
- You were going to tell me about June. → `auv_june` *(needs `md.lead.mark`; hidden once `md.trust.heard`)*
- I won't mention the swallow to anyone. → `auv_want` *(needs `md.lead.mark`; hidden once `md.trust.discreet` or `md.auvray.exposed`; sets `md.trust.discreet`)*
- About that pouch. → `auv_want`
- Just passing. → end

#### `auv_warned`

**Voice behind the door:** You did not ask for anything first. I notice that.

- About that pouch. → `auv_want`
- Be careful. → end

#### `auv_tell` · sets `md.frye.known`

**Voice behind the door:** Your driver has a broken wrist and a low opinion of our creek. He is in the low field past the clearing, to the south. The pouch is with him. We did not open it. We wanted to see whether you would come with a question or a rifle.

- You could have told us. → `auv_could`
- Thank you. → end

#### `auv_could`

**Voice behind the door:** We told you things in June.


#### `auv_after` · sets `md.auvray.parted`

**Voice behind the door:** So. Now you will write a report.

- Not with your name in it. → `auv_promise` *(sets `md.auvray.promised`)*
- I have to write down what I know. → `auv_duty` *(sets `md.auvray.nopromise`)*

#### `auv_promise`

**Voice behind the door:** People promise. But you knocked quietly, so perhaps. The swallow means a safe door. Now you know something too.


#### `auv_duty`

**Voice behind the door:** Then write that we kept him warm. And give me until morning before you spell my name.


#### `auv_done`

**Voice behind the door:** The café is closed. But good evening.


#### `auv_gone`

**(No one answers):** The shutters are barred from outside. The chalk swallow by the latch has been rubbed out with a thumb.


#### `auv_early`

**(No one answers):** A back door, freshly swept. Somebody inside has just stopped talking.


## T/5 Daniel Frye (`npc-frye`, new)

The messenger. Uses the existing soldier model, sitting if a pose allows. Appears near (-1, 108) once `md.started` is set.

**Opens with**

1. `fry_hub` if `md.frye.found`
2. `fry_found` if `md.started`

#### `fry_found` · sets `md.frye.found`

**T/5 Daniel Frye:** Please tell me you're from Miller, and that this isn't about the jeep.

- It's a little about the jeep. → `fry_jeep`
- Where's the pouch? → `fry_pouch`
- Can you walk? → `fry_walk`

#### `fry_jeep`

**T/5 Daniel Frye:** A tree came out of nowhere. Nobody believes that about trees.

- Where's the pouch? → `fry_pouch`
- Can you walk? → `fry_walk`

#### `fry_walk`

**T/5 Daniel Frye:** My legs are fine. It's the wrist. A lady splinted it with a wooden spoon and told me I was heavy.

- Where's the pouch? → `fry_pouch`

#### `fry_pouch`

**T/5 Daniel Frye:** Under my good arm, seal and all. They never touched it. Go on, open it. Dusk's coming, and I'm not getting there first.

- (Open the dispatch.) → `fry_read` *(sets `md.dispatch.read`)*

#### `fry_read`

**The dispatch:** ENGINEERS, 1900 HRS. EAST TIMBER BRIDGE: EAST ABUTMENT UNDERCUT. REDUCED FROM CLASS 40 TO CLASS 24 UNTIL SHORED. NO ARMOR.

- Class 24. A Sherman's about 37 tons. → `fry_close`
- I'll get this to Miller. → `fry_close`

#### `fry_close`

**T/5 Daniel Frye:** So if I'd made it on time, they'd have had this all night. And if I hadn't ditched it, I'd have driven over that bridge first. I keep going round and round on that.


#### `fry_hub`

**T/5 Daniel Frye:** Still here. Still got the spoon.

- Where's the pouch? → `fry_pouch` *(hidden once `md.dispatch.read`)*
- Sit tight. → end

## Everyone else

One changed line each. No choices. Before `md.started` they keep their current greeting.

| Character | After `md.started` | After `md.dispatch.read` |
|:--|:--|:--|
| Pfc. Sam Callahan, HQ gate | "Signed him out at 2140. I wrote it down, and I don't round." | "Frye's all right? Good. He still owes me a flashlight." |
| Sgt. Mateo Reyes, OP-4 | "Saw a headlamp on the creek road around ten. It stopped, then it went out. I logged it and hoped." | "So that was him. I should have pushed harder on that." |
| Cpl. Ben Delgado, OP-4 | "Look for what's missing. A road with no traffic is telling you something." | "Class 24. That explains the engineers and all the swearing." |
| Lt. Paul Laurent, café | "If you need the back door, knock softly. And ask a question before you give an order." *(sets `md.lead.mark`)* | "She told you something? Then you listened. It is rarer than you think." |
| Pvt. Eddie Novak, crossroads | "Somebody turned my east sign round last night. I turned it back. Now I don't know who was right." | "Should've left the sign alone. Figures." |
| Pfc. Leo Morales, barn | "Depot's one fuel can short, and there's a bird on the crate. I count cans, not birds." | "Found the can by the back step this morning. Washed." |
| Pfc. Walt Mercer, bridge west | "Engineers were under here till dark, looking unhappy. Nobody's told me anything new." | "Class 24. I've been waving Shermans at this thing all week." |
| Sgt. Ray Bennett, bridge east | "Jeep came down the creek road fast last night. Never saw it come up." | "I'll hold armor on this side till it's shored." |

Mercer's current greeting says the bridge is rated for 40 tonnes. Change it once `md.started` is set, or he contradicts the story.

## Tested

An automated walk of every choice, in every order, covered 226,816 story states:

- all 56 nodes can be reached, and so can all four endings
- no state is stuck: an ending can always be reached
- Frye and the dispatch can be reached without ever speaking to Auvray
- no conversation runs out of choices, and no two endings are set at once

This checks the logic, not the writing, the interface or anything in the game.

## Needs from the interface

The current message card has one line and no buttons. This needs a speaker, a line, two to six choices at least 44 px tall on phones, a close button, keyboard focus, and scrolling in phone landscape.
