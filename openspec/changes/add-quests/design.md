# Design: Quests

## Context

After `add-npcs`, NPCs have dialogue graphs whose options apply effects through the `chooseOption` command, and conversation position is UI state. Subskill unlocks are re-evaluated whenever state changes could satisfy them. Fast travel already plans the cheapest route through visited locations. Fields 5–8 unlock on `quest.field_N` flags that nothing can set. `SAVE_VERSION` is 3.

## Goals / Non-Goals

**Goals:**
- Quest progress is derived wherever possible (item and condition objectives are evaluated live), and only counters that can't be derived are stored.
- Quests reuse dialogue for offering and turning in, so writing a quest is a quest file plus a couple of dialogue options.

**Non-Goals:**
- Repeatable or daily quests, timed quests, quest failure, branching outcomes, kill objectives (no combat yet), quest markers on a map.
- Faction reputation rewards and faction-gated offers. `add-factions` adds those.

## Decisions

- **Stored state is minimal:** `GameState.quests: Record<questId, { status: "active" | "completed"; startedAt: number; counts: number[]; visited: boolean[] }>`. A missing entry means not started. Locked, available and ready are computed. `counts` and `visited` are indexed by objective. *Alternative:* store every status. Rejected: "ready" depends on the inventory, which changes constantly (the "Item objective falls back" scenario).
- **Counters update from events in the engine.** After each resolved action completion and location entry, `quests.ts` updates the matching counters of active quests. This runs inside `advance`, so offline catch-up counts exactly like live play. Hired hands' work doesn't emit `actionCompleted`, so it never counts. That is intended: quests ask the player to do the work.
- **Quest events are emitted on transitions.** `questObjectiveMet` and `questReady` come from comparing derived status before and after each command and each advance step. For item objectives this means a ready event can fire repeatedly as items come and go. The comparison is debounced per quest by remembering the last reported readiness in a non-saved engine cache, which is rebuilt as "not reported" after load. One extra "ready" log line after a reload is acceptable.
- **Rewards and dialogue effects share the effect union** from `add-npcs`, plus `unlockSubskill`. `turnInQuest` runs: deliver items → rewards in order → status completed → events. Then subskill unlocks are re-evaluated (a `quest` leaf may have become true). `unlockSubskill` sets `unlocked: true` directly, bypassing the subskill's own condition, per the design doc's "subskill unlock" rewards.
- **Locking by quest state is implicit**, like cost effects in `add-npcs`: `startQuest`/`turnInQuest` add a quest leaf (`available` / `ready`) to the option's lock check. These are ordinary `quest` leaves, so the lock shows the same labels as content-authored ones.
- **Fast turn-in is UI orchestration over existing commands.** A sim query `turnInRoute(quest)` returns the destination: among visited locations where the turn-in NPC is present and unlocked, the one with the cheapest fast-travel route (current location first). The UI issues `fastTravel` and keeps a pending `{ quest, npc, node }`. When the location-entered event for the destination arrives and no action is active, it opens the conversation at the turn-in node. Any other command (stop, new action, move) clears the pending turn-in, which gives the "Travel interrupted" behaviour. Pending turn-in isn't saved.
- **Ulrich's chain** (content tuning is decided while writing the content, within these shapes):
  I. deliver 40 wheat grain (back taxes), after Farming 3 → Field 5.
  II. deliver stone and clay for the ditch, and complete Prepare 10 times → Field 6.
  III. deliver fish and pelts for the reeve's table → Field 7.
  IV. Friendly affinity with Ulrich, deliver flax fiber → Field 8.
- **Trapping** is a new subskill with unlock condition `{ quest: "forest.snares", status: "completed" }` *and* the quest's `unlockSubskill` reward. Both are kept so the loader's "every locked subskill has a way to unlock" test stays meaningful. Set Snares uses the existing pelt and feather items.
- **Migration v3 → v4:** add `quests: {}`. Remove `quest.field_5`–`8` from `flags`. Nothing in the game could set them, but a hand-edited or dev save could have them: those players get no field automatically, with a warning.

## Risks / Trade-offs

- [Deliver objectives fight with equipped and quick-slot items] → only free items count and only free items are removed, the same rule as dialogue costs and upgrade costs.
- [Players start a quest that needs a location they can't reach yet] → offer conditions in shipped content include the gates (for example Tracking 2 for Wendel's quest, which implies forest access). A content test checks every quest is completable (the scenario file).
- [Turn-in conversation opens while the player is mid-action after arrival] → the arrival leaves the player idle (moves end idle), so nothing is interrupted.

## Migration Plan

Save v3 → v4 as above. Content: `data/flags.json` loses four flags; `data/plots.json` switches Fields 5–8 to `quest` leaves.
