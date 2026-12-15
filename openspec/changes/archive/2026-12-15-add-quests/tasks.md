# Tasks

## 1. Content schema and loading

- [x] 1.1 Add the `quest` condition leaf (statuses `available`/`active`/`ready`/`completed`, label "{Status} {quest}" from the catalog) in `src/content/condition.ts`, `src/sim/conditions.ts` and `src/text/conditions.ts`; verify the "Completed leaf" and "Active includes ready" scenarios in `tests/unit/conditions.test.ts`
- [x] 1.2 Add the quest schema (giver, `turnIn { npc?, node }`, `offer` condition, objectives `item`/`action`/`visit`/`condition` with `deliver`, rewards) and the `startQuest`, `turnInQuest` and `unlockSubskill` effect members; wire `data/quests/` into `readDirs.ts`/`loader.ts`/`Content`; verify with schema cases in `tests/unit/content-loader.test.ts`
- [x] 1.3 Add the quest cross-reference checks from the game-data spec, including the turn-in node holding a `turnInQuest` option for that quest; verify with a failing-content test per check, including "missing turn-in option"

## 2. Engine

- [x] 2.1 Add `GameState.quests`, the `abandonQuest` command, the quest events (`questStarted`, `questObjectiveMet`, `questReady`, `questCompleted`, `questAbandoned`) and reject codes in `src/sim/types.ts`; verify in `tests/unit/engine.test.ts` that a new game has no started quests
- [x] 2.2 Create `src/sim/quests.ts`: derived status (locked/available/active/ready/completed), objective evaluation for item, action, visit and condition objectives with capped progress, and the quest query; verify the "Becomes available", "Item objective falls back", "Chop count", "Failures don't count", "Visit after start" and "Progress report" scenarios in a new `tests/unit/quests.test.ts`
- [x] 2.3 Update action and visit counters from resolved `actionCompleted` and location-entered events inside `advance`; verify that a split advance and offline catch-up give the same counts as one advance, and that hired-hand harvests don't count
- [x] 2.4 Implement `startQuest`/`turnInQuest` dialogue effects with implicit quest-state locks, turn-in order (deliver, rewards, complete, re-check unlocks), the `unlockSubskill` reward, and `abandonQuest`; verify the "Accept a quest", "Turn-in option locked", "Not ready", "Deliver grain", "Turn-in order", "Subskill unlock reward" and "Abandon and restart" scenarios in `tests/unit/quests.test.ts` and `tests/unit/dialogue.test.ts`
- [x] 2.5 Emit `questObjectiveMet`/`questReady` on transitions with the per-quest debounce cache; verify that the event fires once when the last objective is met and again only after falling back and recovering
- [x] 2.6 Add the `turnInRoute(quest)` query (nearest visited location where the turn-in NPC is present and unlocked, or a reason); verify the cases "already there", "route via fast travel" and "no reachable location" in `tests/unit/quests.test.ts`

## 3. Persistence

- [x] 3.1 Bump `SAVE_VERSION` to 4 and add `MIGRATIONS[3]` (adds `quests`, removes the four field flags with a warning); sanitise quest state (drop unknown quests, resize `counts`/`visited` to the current objective list); verify in `tests/unit/persistence.test.ts` with a v3 save fixture and with a save whose quest lost an objective

## 4. Shipped content

- [x] 4.1 Write Ulrich's Land for the Willing I–IV in `data/quests/` with his offer and turn-in dialogue nodes, switch Fields 5–8 in `data/plots.json` to `quest` leaves and remove the four flags from `data/flags.json`; verify the "Chain order", "Quest fields locked" and "Quest unlocks a field" scenarios in a new `tests/unit/quest-content.test.ts` and update `tests/unit/farming-content.test.ts`
- [x] 4.2 Add Hunting → Trapping, the Set Snares action at Trapper's Hut, and Wendel's Snares and Patience quest with dialogue; verify the "Trapping unlocked by quest" and "Locked before the quest" scenarios
- [x] 4.3 Add Marthe's Wood for the Kiln quest with dialogue; verify the "Deliver wood" scenario
- [x] 4.4 Add `tests/test_data/quests.json` (reach Farming 3, accept Land for the Willing I from Ulrich, gather grain, turn in, Field 5 unlocked), extending the scenario harness with `abandonQuest` and quest-status assertions; verify that it passes in `tests/scenarios/scenarios.test.ts` within its tick limit, and add a content test that every quest's objectives use items that appear in some drop, yield or reward table

## 5. UI

- [x] 5.1 Add the text-catalog entries (quest statuses, objective labels, Turn in, Abandon, confirmation, empty state, quest event messages) and map the quest events in `src/ui/log.ts`; verify the "Ready message" scenario in `tests/ui/log.test.tsx`
- [x] 5.2 Enable the Quests tab and build `QuestsView` (ready first, objectives with progress, collapsed completed list, empty state, Abandon with confirmation); verify the "Quests tab", "Active quest shown", "Empty" and "Abandon" scenarios in a new `tests/ui/quests.test.tsx` and in `tests/ui/shell.test.tsx`
- [x] 5.3 Implement fast turn-in (Turn in button using `turnInRoute`, disabled with a tooltip when unreachable, pending turn-in that opens the dialogue at the turn-in node on arrival and is cleared by any other command); verify the "Turn in from afar" and "Travel interrupted" scenarios in `tests/ui/quests.test.tsx`
- [x] 5.4 Add an e2e test to `e2e/ui.e2e.ts` (dev-hook state with a ready quest elsewhere, Turn in, dialogue opens, turn in, Field 5 card unlocked); verify with `bun run e2e`

## 6. Integration

- [x] 6.1 Run `bun run typecheck`, `bun run lint`, `bun test` and `bun run build`, and verify that all pass
