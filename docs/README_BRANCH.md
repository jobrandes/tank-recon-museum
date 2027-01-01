# Branch Proposal: feature/opening-flow-and-journal

Created for review by Jo-Anne / the project owner.

## Contents of this folder

```
docs/
  revised_opening_miller_dialogue.md   ← Priority 1 deliverable
  field_journal_design.md              ← Priority 2 deliverable
README_BRANCH.md                       ← this file
```

## How to use

1. Create a new branch from `main`:
   ```bash
   git checkout -b feature/opening-flow-and-journal
   ```

2. Copy the two markdown files into the real `docs/` folder of the repo.

3. (Optional) Have Claude or Anti-Gravity implement the dialogue nodes and journal data changes based on these specs.

4. Open a PR when ready. These documents are written so an agent can implement from them with minimal extra prompting.

## What these two pieces achieve together

- The opening 10–15 minutes now feel like one continuous story instead of a tutorial + new mission.
- The Field Journal becomes the emotional and educational center of the experience — the thing that makes the game feel like Assassin’s Creed’s codex + a personal notebook.
- Both documents respect the existing Phase 3 dialogue flags, endings, and historical classification system. No systems are thrown away.

## Recommended next implementation order after this branch

1. Soft-lock fix + storyFlags save support (already documented in phase3_dialogue_spec.md)
2. Wire the revised Miller opening nodes
3. Journal data model extension + basic paper UI
4. Unlock wiring for the new field notes and the Missing Dispatch pages

---

Questions or requested changes: just reply in the PR or here.  
These are living design docs — iterate freely.