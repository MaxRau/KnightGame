# Tasks

## 1. Content schema and loading

- [x] 1.1 Add the `upgrade` condition leaf (validation in `src/content/condition.ts`, evaluation in `src/sim/conditions.ts`, label `condition.upgrade` = "Built {upgrade}" in `src/text/conditions.ts` and `data/text/en.json`); verify with new cases in `tests/unit/conditions.test.ts` (holds/doesn't hold, label text, unknown upgrade id rejected at load)
- [x] 1.2 Extend `actionSchema` with optional `plotStep` and `duration.multiplyFrom`; extend `gameConfigSchema` with `startingItems` and `harvestTithe` (0–1); verify with schema cases in `tests/unit/content-loader.test.ts`
- [x] 1.3 Add schemas for plot kinds, plots (`data/plots.json`), crops (`data/crops/*.json`) and upgrades (`data/upgrades/*.json`), and wire them into `readDirs.ts`/`loader.ts` and `Content`; verify that loading a minimal fixture set succeeds and that `bun run typecheck` passes
- [x] 1.4 Add the farming cross-reference checks from the game-data spec (crop items, plot kind subskills, attributes and step actions with matching `plotStep`, plot/crop kind ids, upgrade locations, actions, effect attributes and cost items, starting items, each build action used by exactly one upgrade); verify with a failing-content test per check in `tests/unit/content-loader.test.ts`, including "crop yields missing `crop.rye`" and "shared build action"

## 2. Engine: actions, attributes and upgrades

- [x] 2.1 Add `GameState.plots`, `GameState.upgrades`, the targeted `ActiveAction`, the new commands (`assignHand`, `releaseHand`, `startAction` with `plot`/`crop`), the reject codes, `StopReason "done"` and the new events (`cropSown`, `cropReady`, `tithePaid`, `upgradeBuilt`, `handIdle`) in `src/sim/types.ts`; `newGame` initialises every plot unprepared and grants `startingItems`; verify in `tests/unit/engine.test.ts` that a new game has all plots unprepared and 8 wheat seeds when content says so
- [x] 2.2 Implement the `multiplyFrom` term in `actionDuration`; verify the spec scenario (3000 → 2500 → 1250 with `till_speed` 1) in `tests/unit/progression.test.ts`
- [x] 2.3 Add built upgrades as an attribute source in `computeAttributes` and `attributeBreakdown`; verify the "Sources stack" scenario with `field_yield` 0.35 from two upgrades
- [x] 2.4 Implement upgrade build availability (unbuilt, `requires`, free-count cost reported as item leaves, action unlock), completion (consume cost, mark built, emit `upgradeBuilt`, stop "done"), the cost-gone-at-completion stop "locked", and built-upgrade reporting; verify with a new `tests/unit/upgrades.test.ts` covering every upgrades-spec scenario against fixture content
- [x] 2.5 Make one-shot actions stop with "done" after success and retry after failure, and report the target in `activeProgress`; verify the actions-spec "One-shot" and "Targeted actions" scenarios in `tests/unit/engine.test.ts`

## 3. Engine: plots

- [x] 3.1 Create `src/sim/plots.ts` with plot availability (location, lock with requirement leaves, stage, hand busy, seeds) and wire `startAction` targeting through `actionAvailability`/`handle`; verify the rejection scenarios (wrong stage, plot elsewhere, missing target, no seeds, wrong crop) in a new `tests/unit/plots.test.ts`
- [x] 3.2 Implement prepare and sow (consuming free planting items and computing `readyAt` with the growth formula) and the `cropSown` event; verify the "Sow wheat" and "Unupgraded wheat" scenarios
- [x] 3.3 Add crop readiness as a timed occurrence in `nextEventTick` and `resolveDue`, following the documented same-tick order, with the `cropReady` event; verify the "Away from the field" scenario and a split-advance equality test with a growing crop
- [x] 3.4 Implement tend (move `readyAt` earlier, clamped; stop "done" when ready); verify the "Tending speeds growth" and "Tend ends when ready" scenarios
- [x] 3.5 Implement harvest yields with the yield attribute and the tithe split, emitting `tithePaid` before `itemGained`; annual plots return to unprepared and perennial plots regrow; verify the "Scarecrows raise yield", "Count's share", "Gardens are not tithed", "Field after harvest" and "Orchard regrows" scenarios
- [x] 3.6 Add plot status reporting (lock and labels, stage, crop, elapsed and remaining, sowable crops with owned counts); verify the "Growth progress" scenario

## 4. Engine: hired hands

- [x] 4.1 Create `src/sim/hands.ts`: `assignHand`/`releaseHand` with capacity from `hired_hands`, field-only, replacing the crop and stopping the player's action on that field; verify the capacity, assign, not-a-field and release scenarios in a new `tests/unit/hands.test.ts`
- [x] 4.2 Implement the hand state machine on `hand.until` (prepare → sow, consuming seeds at step start → wait for ready → harvest with tithe → repeat) with no XP or step drops, integrated into `nextEventTick` and `resolveDue`; verify the "Unattended harvest", "Tithe on hand harvest" and "Crop ready mid-advance" scenarios, plus a 24-hour advance producing the expected number of cycles
- [x] 4.3 Implement idle-on-no-seeds with a single `handIdle` event, the re-check after every dispatch and resolve, and the hand-busy rejection for player steps; verify the "Out of seeds", "Seeds arrive" and "Busy field" scenarios
- [x] 4.4 Add hand status reporting (crop, step, progress, free hands); verify the "Hand progress" scenario

## 5. Persistence

- [x] 5.1 Bump `SAVE_VERSION` to 2 and add `MIGRATIONS[1]` (adds plots and upgrades, grants 8 wheat seeds); verify in `tests/unit/persistence.test.ts` that a v1 save fixture with `farm.till` active loads with plots initialised, seeds granted and the active action dropped with a warning
- [x] 5.2 Sanitise plots, upgrades, hands and `activeAction.target` against content (drop unknowns, clamp hands to `hired_hands`); verify with round-trip and removed-content cases, and that offline catch-up with a growing crop and a busy hand matches a direct `advance`

## 6. Shipped content

- [x] 6.1 Add the special attributes (`till_speed`, `field_growth`/`yield`, `garden_growth`/`yield`, `orchard_growth`/`yield`, `hired_hands`), the `game.json` `startingItems` and `harvestTithe`, the Farming rewards from design §8, and the new subskills (Foraging, Gardening, Orcharding, Angling, Mining) with their unlocks; verify that `tests/unit/starter-content.test.ts` checks the level-1 Strength reward and the level-7 `till_speed` halving Prepare
- [x] 6.2 Replace `data/actions/farm.json` with the field, garden and orchard step actions, write `data/plots.json` (3 kinds, 8 fields, 4 garden plots, 2 orchards, quest flags in `data/flags.json`) and the field crops (wheat, flax); verify the farming-content "Fields", "Field crops", "Starting seeds" and "Rare tend drops" (expected-value calculation) scenarios in a new `tests/unit/farming-content.test.ts`
- [x] 6.3 Add the new items (seeds, crop products, materials, fish, herbs, vegetables as consumables with an END buff, fruit, saplings) and the garden and orchard crops; verify that every herb and vegetable has a garden crop, and the "Eat a turnip" and "One-hour orchard" scenarios
- [x] 6.4 Add the forage actions at the six forest locations with Foraging-level gates; add `farm.riverbank` (gated exit from the field, placeholder description) with Fish and Dig Clay; verify the "Seeds from the forest edge", "Foraging unlocks" and "Materials for irrigation" scenarios
- [x] 6.5 Add every upgrade from design §10 in `data/upgrades/` with its build actions; verify the "Clearing unlocks a field", "Scarecrow bonus" and "Compost speeds gardens" scenarios, and that each upgrade's requirements and costs are satisfiable from shipped drops (a content test that every cost item appears in some drop or yield table)
- [x] 6.6 Rewrite `tests/unit/starter-content.test.ts`, `tests/fixtures/data` (farm actions, plots, crops) and `tests/test_data/happy_path.json` for the new loop (Farming 2 by working Field 1, Sorrel from tending, Feverfew moved to a unit test); extend the scenario harness `commandSchema` for `plot`/`crop` and the hand commands; verify with `bun test` and the happy-path scenario passing within its tick limits
- [x] 6.7 Add `tests/test_data/farming.json` (prepare, sow, tend and harvest Field 1 gaining grain and straw; forage flax seeds at the Outskirts; sow and harvest flax); verify that it passes in `tests/scenarios/scenarios.test.ts`

## 7. UI

- [x] 7.1 Add the text-catalog entries for plot stages, step labels, growth, tithe note, hand controls, improvements and the new event and stop-reason messages; map the new events in `src/ui/log.ts`; verify in `tests/ui/log.test.tsx` the tithe message matches the spec example and that each new event renders
- [x] 7.2 Restructure `LocationView` into the four sections and filter plot-step and build actions out of `ActionGrid`; verify in `tests/ui/main.test.tsx` that Kleinacker Field shows no Prepare button in the grid and the sections render in order
- [x] 7.3 Build `PlotCards`/`PlotCard`: stage-driven step button with active/stop behaviour, locked card with inline requirement list, crop dropdown with owned counts and disabled options, growth bar with remaining mm:ss, `step-ready` Harvest colour, and step details including growth time and tithe note; verify each ui-plots-view scenario in a new `tests/ui/plots.test.tsx`
- [x] 7.4 Add hand controls on field cards (Assign Hand with crop when a hand is free; hand status with Release); verify the "Assign from card" scenario
- [x] 7.5 Build `ImprovementsSection` (next-in-chain only, locked tooltips with costs, build progress, details with cost and effects) and the left-panel Improvements tab (`ImprovementsView`, empty state, readable effects), and add the Improvements source to the Stats breakdown; verify the ui-improvements-view and ui-shell scenarios in a new `tests/ui/improvements.test.tsx` and in `tests/ui/shell.test.tsx`
- [x] 7.6 Update `e2e/ui.e2e.ts` and `e2e/smoke.e2e.ts` for the new farm loop (prepare, then sow, then the growth bar visible); verify with `bun run e2e`

## 8. Integration

- [x] 8.1 Run `bun run typecheck`, `bun run lint`, `bun test` and `bun run build`, and verify that all pass
- [x] 8.2 Do a balance pass in the dev build at 100x: one field cycle about 5–10 minutes at 1x, Farming 2 within the first cycle, first upgrade affordable within about an hour, Hire a Hand I reachable around Farming 7; adjust the data values and re-run 8.1, verifying that the scenarios still pass
- [x] 8.3 Run `openspec validate add-farming --strict` and verify that it reports the change as valid

## Workflow follow-up

- Archive the change once implementation is merged and reviewed.
- Ask the author to write the Riverbank description and review the placeholder item and forage text.

## 9. Follow-up: layout and pacing

- [x] 9.1 Move the garden plots, orchards and their upgrades from the Croft to Kleinacker Field (ids `croft.*` renamed to `farm.*`), keeping the Croft free for later indoor upgrades and actions; verify with `bun test` and `bun run e2e`
- [x] 9.2 Group plot cards under a heading per plot kind (Fields, Garden, Orchard); verify in `tests/ui/plots.test.tsx`
- [x] 9.3 Add an optional `clear` plot step (growing or ready → unprepared, with drops and a `plotCleared` event) and the orchard's Fell Trees action, with a Fell button on the card; verify in `tests/unit/plots.test.ts`, `tests/ui/plots.test.tsx` and `tests/unit/farming-content.test.ts`
- [x] 9.4 Cap every build action at 120,000 ticks and multiply field, garden and orchard step XP by 10; verify with the farming-content pacing tests and the scenarios
- [x] 9.5 Add `tests/unit/time-to-max.test.ts`, which prints the time for Farming, Gardening and Orcharding to reach max level working one plot; verify that it passes
- [x] 9.6 Extend Hire a Hand to I–VIII (up to 8 hands) and let hands work garden plots and orchards (`hiredHands` on both kinds; reject code renamed to `noHandsHere`); verify in `tests/unit/farming-content.test.ts`
- [x] 9.7 Show "X/Y hired hands available" above the plot groups once a hand is hired; verify in `tests/ui/plots.test.tsx`
