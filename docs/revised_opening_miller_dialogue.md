# Revised Opening: Miller Dialogue + Crossroads → Missing Dispatch Handoff

**Branch proposal:** `feature/opening-flow-and-journal`
**Status:** Ready for review / implementation
**Depends on:** Existing Phase 3 dialogue nodes + storyFlags system (see phase3_dialogue_spec.md)
**Goal:** Make the first 10–15 minutes feel like one continuous story instead of a tutorial checklist followed by a new mission.

---

## Design Intent

The player should finish the three original Crossroads recon targets feeling competent, then immediately receive a problem that only *they* can solve because of the work they just did. Miller’s tone stays dry and careful. The handoff should feel natural, not like a quest giver switching scripts.

No new systems required beyond what is already specified in the Phase 3 packet. This is mostly dialogue rewrite + ordering + one soft flag.

---

## New / Revised Nodes for Lt. Arthur Miller

These replace or extend the existing `mil_start` / prologue flow. Keep the existing soft-lock fix (check `storyStep` before taggedCount).

### Prologue Flow (storyStep 0 → 3)

#### `mil_prologue_brief` (first meeting, storyStep === 0)

**Lt. Arthur Miller:**  
You’re the one they sent up from the rear. Good. I need eyes, not more opinions.

Command wants a clean picture of the village crossroads and the two approaches before dusk. Three targets. Tag them from cover if you can. Don’t get cute with the patrols.

When you’re done, come back here. I’ll have something else for you.

- Understood. → end (sets storyStep = 1, starts Crossroads recon)
- What exactly am I looking for? → mil_prologue_detail
- Any particular route? → mil_prologue_route

#### `mil_prologue_detail`

**Lt. Arthur Miller:**  
North Lane roadblock, the hedge line south of the village, and the radio relay they set up near the supply dump. Unit markings, vehicle types, anything that tells us who’s still sitting there. Distance estimates help.

- Understood. → end
- Any particular route? → mil_prologue_route

#### `mil_prologue_route`

**Lt. Arthur Miller:**  
OP-4 has the best view of the north approach. After that, work the long way around if you have to. The east road is quieter right now, but that can change.

- Understood. → end

---

### After the three targets are tagged (debrief)

#### `mil_crossroads_debrief` (triggered when taggedCount >= 3 and storyStep < 3, or when player returns and talks)

**Lt. Arthur Miller:**  
You got all three. That’s more than most of the runners manage on the first pass.

The column was going to use the east road tonight. Your tags confirm what I was already half-suspecting — too many eyes still on the village side. We’ll adjust.

Sit down a minute. There’s a separate problem.

- What kind of problem? → mil_missing_start
- I’m ready. → mil_missing_start

#### `mil_missing_start`  *(this is the clean handoff into Missing Dispatch)*

**Lt. Arthur Miller:**  
T/5 Daniel Frye signed out of this building at 2140 last night with a sealed pouch for the motor pool. Twenty-minute drive on a clear road. He never arrived.

The pouch had the routing for tonight’s tanks. If the engineers changed anything yesterday, it’s in that pouch and nowhere else. Right now I’m writing the column on yesterday’s map.

- What was in the pouch exactly? → mil_pouch (existing)
- Who saw him last? → mil_last (existing)
- I’ll find him. → mil_go (existing — sets md.started)
- I need a little time first. → mil_later (existing)

*(From this point the existing Phase 3 Miller hub and all other nodes take over unchanged.)*

---

## Small Supporting Changes

1. **Objective text / HUD during Crossroads**  
   Keep the three targets, but change the framing from pure tutorial language to operational language:

   - “Tag the North Lane roadblock”
   - “Confirm activity on the south hedge line”
   - “Locate the field radio relay near the supply dump”

2. **Journal unlock on completing Crossroads**  
   When the player finishes the three tags and receives the debrief, automatically unlock a short personal journal entry:

   **Title:** First Clean Report  
   **Body:**  
   Miller took the tags without much comment. Then he told me about Frye. A twenty-minute run that never finished. The pouch is still out there.

   (This becomes the first story-linked journal page.)

3. **Save flag**  
   Add `md.prologue.complete` (or simply rely on storyStep >= 3) so the Missing Dispatch can start cleanly even if the player reloads after the debrief.

---

## Implementation Notes for Claude / Anti-Gravity

- Prefer extending the existing `phase3Dialogue.ts` / node graph rather than rewriting the whole system.
- The soft-lock fix from the dialogue spec remains mandatory before this flow can be trusted.
- Keep all existing endings and trust flags intact. This change only affects the front door of the story.
- Test path: New game → talk to Miller → complete 3 tags → return → receive Missing Dispatch → confirm md.started is set and Miller hub appears.

---

## Tone Check

Miller never becomes friendly. He stays tired, precise, and slightly protective of other people’s names. The player should feel useful, not celebrated.