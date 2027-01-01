# Field Journal — Visual & Interaction Design

**Branch proposal:** `feature/opening-flow-and-journal`  
**Companion to:** revised_opening_miller_dialogue.md  
**Goal:** Turn the Field Journal from a static list of facts into the emotional and educational heart of the game — the place the player *feels* like a recon soldier keeping a real notebook in August 1944.

---

## 1. Design Pillars

1. **It is a personal field notebook**, not a Wikipedia popup.
2. **Discovery creates ownership.** Entries appear because the player did something, not because a checklist completed.
3. **History and story sit side-by-side** without apology. Fictional narrative pages are clearly marked; historical pages cite sources.
4. **Beauty serves atmosphere.** The journal should make a teenager want to open it even when there is no new objective.

---

## 2. Visual Language

### Overall Feel
- Aged, slightly yellowed paper with subtle fiber texture and soft edge wear.
- Faint ruled lines or light grid (very low opacity).
- Occasional coffee ring, pencil smudge, or folded corner on older pages (subtle, not cartoon).
- Brass or dark-olive binding / spiral suggestion on the left edge.
- Soft drop shadow so the journal feels physically present in the UI layer.

### Typography
- **Headers / titles:** Clean military stencil or condensed sans (slightly imperfect, not perfect vector).
- **Body:** Readable serif or humanist sans that feels like a typewriter or careful handwriting hybrid. Prefer high legibility on mobile.
- **Dates / classifications:** Small caps or mono-spaced for that field-report texture.
- **Player notes / personal observations:** Slightly different weight or a light italic to distinguish from formal entries.

### Color Palette (suggested)
- Paper: `#f4ecd8` → `#e8d9b8` (warm, not pure white)
- Ink: `#2c2a26` (near-black with warmth)
- Accents: muted olive `#5c6b4a`, faded red for “SECRET” or ending stamps, brass `#b08d57` for interactive elements
- Historical vs Story: small colored tab or left-edge stripe (olive for historical, soft blue-gray for narrative)

### Motion
- Pages turn with a short, soft paper sound and a gentle curl.
- New entries can have a brief “ink drying” or stamp animation the first time they appear.
- Avoid flashy modern UI transitions.

---

## 3. Information Architecture / Sections

Recommended top-level tabs or sections (left rail or top tabs):

| Section            | Purpose                                      | Unlock behavior                          |
|--------------------|----------------------------------------------|------------------------------------------|
| **Current**        | Active operation brief + open leads          | Always visible once story starts         |
| **Operations**     | Completed ops + final reports                | Fills as chapters finish                 |
| **Field Notes**    | Personal observations the player “wrote”     | Unlocked by specific actions / dialogue  |
| **Intelligence**   | Armor Archive, unit markings, technical      | Existing Sherman + new vehicle entries   |
| **Terrain & History** | Bocage, bridges, civilian cost, resistance | Unlocked by location or specific finds   |
| **Endings**        | The final report page(s)                     | Only after the player submits to Miller  |

The player should never see empty sections as “locked.” Instead show a quiet line such as “Nothing written yet” or a faint pencil outline of a future page.

---

## 4. Entry Types & Unlock Rules

### A. Historical Fact entries
- Source: existing `phase3_journal_seeds.json` + current `FIELD_MANUAL` entries.
- Unlock triggers:
  - Visiting a location for the first time (e.g., standing near the bridge unlocks bridge-class entry).
  - Interacting with a prop (radio, map, jerry can).
  - Completing a related objective.
- Display: clear “Historical” classification + confidence + source links (tappable on desktop, expandable on mobile).

### B. Inspired / Fictional Narrative entries
- The Missing Dispatch story pages, Auvray’s June memory (if revealed), personal observations.
- Always marked so the player knows what is invented.
- Unlock via dialogue flags (`md.lead.*`, `md.auvray.*`, etc.).

### C. Player Field Notes (new, high value)
Short first-person lines the system generates from the player’s actions. Examples:

- After tagging the third target:  
  “Three tags. Miller didn’t smile. He just said there was another problem.”

- After finding the jeep:  
  “Jeep nose-down in the creek. Seat empty. Blanket gone. Someone pulled him out.”

- After the final report:  
  One of four different closing notes depending on the ending chosen.

These make the journal feel *lived in*.

### D. Operation Briefs
When an operation is active, the top of the Current section shows the brief in Miller’s voice (or the original written order). Completing it moves the brief to Operations with a “Closed” stamp and the player’s outcome note.

---

## 5. Example Pages (ready to implement)

### Example 1 — Opening personal note (unlocks after Crossroads debrief)

**Title:** 1 August — First Clean Report  
**Classification:** Field Note  
**Body:**  
Miller took the three tags without much comment. Then he told me about Frye. A twenty-minute run that never finished. The pouch is still out there. Column moves at dusk on yesterday’s map unless somebody finds it.

### Example 2 — Historical entry (already in seeds, shown for layout)

**Title:** Out of the Hedgerows  
**Category:** TERRAIN  
**Period:** July 1944  
**Spec Line:** Operation Cobra • 25–31 July 1944  
**Summary:** (existing text)  
**Deeper Reading:** (existing)  
**Source:** Chemins de Mémoire + National Museum of the U.S. Army  
**Fun Fact:** The hedge-cutting prongs earned their tanks a nickname: Rhinos.  
**Classification badge:** Historical Fact • High confidence

### Example 3 — Story lead page (unlocks on md.lead.jeep)

**Title:** Low Road  
**Classification:** Narrative  
**Body:**  
Found the jeep below the east bridge. Nose in the water, driver’s seat empty, blanket missing. Someone got him out. The question is who, and why they didn’t bring him the rest of the way to the motor pool.

### Example 4 — Final report page (one of four endings)

**Title:** After-Action — East Road  
**Stamp:** CLOSED  
**Body (Whole Picture ending):**  
Reported the bridge at class 24. Trucks can cross; armor waits. Did not put local names on the page. Miller said he would write “local assistance” and misplace his pen. Column is moving.

---

## 6. Interaction Rules

- Opening the journal pauses the game (or heavily soft-pauses) so the player can read without pressure.
- On mobile, full-screen journal with large tap targets and swipe-to-turn pages.
- New entries get a small unread indicator (subtle brass dot or folded corner) until opened once.
- Player can add a short free-text note on any page (optional future enhancement; not required for first ship).
- The journal is always available from the pause menu / Field Journal button. No artificial locks after the prologue.

---

## 7. Technical Notes for Implementation

- Re-use the existing `FieldManualEntry` interface; extend it with optional `type: "historical" | "narrative" | "field_note" | "brief"` and `unlockFlags: string[]`.
- Store which entries the player has seen in `SavedProgress` so the unread state survives reloads.
- The Phase 3 journal seeds already have good structure — map them directly into the new sections.
- Visual assets needed: paper texture (tileable), optional page-turn sprites or CSS animation, small classification badges, brass paperclip or corner fold icons.

---

## 8. Success Criteria

A player who finishes the Missing Dispatch should open the journal at the end and feel they have a personal record of what happened — not just a list of facts they collected. The journal should be one of the reasons they want to start a second playthrough and choose a different ending.