# Proposal: Quests

## Why

`design_docs/stage_2/quests.md` gives the player short-term goals with meaningful rewards (rare items, subskill unlocks, land), handed out by NPCs. `add-npcs` provides the people and the dialogue to hang quests on. Farming already promises quest rewards: Fields 5–8 are locked behind placeholder "coming later" flags. This change makes those real.

## What Changes

- **Quest content type** (`data/quests/*.json`): id, name, description, the NPC who gives it and the NPC (and dialogue node) where it is turned in, an offer condition, objectives and rewards.
- **Objectives**: have items (optionally delivered, so consumed at turn-in), complete an action a number of times (optionally at a given location), visit a location, and meet any condition (for example a subskill level). Action and visit objectives count only from when the quest was accepted.
- **Quest lifecycle**: locked → available → active → ready (all objectives met) → completed. Active quests can be abandoned, which returns them to available and resets their progress. Quests are not repeatable in this change.
- **Rewards**: items, coins, XP, rapport with an NPC, set a flag, and **unlock a subskill** (unlocked at level 0 even if its own condition doesn't hold yet).
- **Dialogue integration**: new dialogue effects `startQuest` and `turnInQuest`. Options using them are locked unless the quest is available or ready. A new condition leaf `quest` checks a quest's state.
- **Quests tab** (right panel, enabled): active quests with objective progress, a **Turn in** button on ready quests that fast-travels to the turn-in NPC and opens the dialogue at the turn-in node, an Abandon button, and a collapsed list of completed quests.
- **Shipped quests**:
  - Ulrich's four-quest "Land for the Willing" chain, each unlocking one of Fields 5–8. The placeholder quest flags are removed.
  - Old Wendel's "Snares and Patience", which unlocks a new Hunting → Trapping subskill with a Set Snares action at Trapper's Hut.
  - Marthe's "Wood for the Kiln", rewarding coins, rapport and Persuasion XP.
- **BREAKING (content)**: the `quest.field_5`–`quest.field_8` flags are removed and Fields 5–8 unlock on quest completion.
- **BREAKING (save format)**: game state gains quest status and progress. The save version goes to 4, with a migration that drops the old field flags.

## Capabilities

### New Capabilities
- `quests`: the quest content type, objectives and their progress, the lifecycle, abandoning, and rewards.
- `quest-content`: the shipped quests and the Trapping subskill, and their playthrough guarantees.
- `ui-quests-view`: the Quests tab with objective progress, fast turn-in and abandon.

### Modified Capabilities
- `dialogue` (from `add-npcs`): the `startQuest` and `turnInQuest` effects.
- `conditions`: a new `quest` leaf type.
- `game-data`: the quest content type and its cross-references.
- `farming-content`: Fields 5–8 unlock by completing Ulrich's quests instead of placeholder flags.
- `ui-shell`: the Quests tab is enabled.
- `ui-event-log`: messages for quests started, objectives complete, quests ready, completed and abandoned.

## Impact

- **Sim**: `src/sim/types.ts` (state `quests`, `abandonQuest` command, events); new `src/sim/quests.ts` (status, objective progress, rewards); `dialogue.ts` gains the two effects; `engine.ts` feeds action-completed and location-entered events into objective counters; `conditions.ts` gains the `quest` leaf.
- **Content**: quest schema, objective and reward unions, cross-references in `loader.ts`; new `data/quests/`; dialogue nodes added to Ulrich, Wendel and Marthe; Trapping subskill and Set Snares action; `data/plots.json` and `data/flags.json` changes.
- **Persistence**: `SAVE_VERSION` 3→4, migration and sanitising of quest state.
- **UI**: new `src/ui/right/QuestsView.tsx`; fast turn-in plumbing between the Quests tab and the dialogue panel; log messages.
- **Tests**: unit tests for quests, the leaf and the dialogue effects; content tests; `tests/test_data/quests.json` covering Ulrich's first quest; farming-content and happy-path tests updated for quest-unlocked fields; UI and e2e tests.

## Order

Builds on `add-npcs`, which must be applied (and preferably archived) first.
