# Tasks

## 1. Project setup

- [ ] 1.1 Initialise the Bun + TypeScript (strict) + React project with `src/sim`, `src/content`, `src/driver`, `src/ui`, `data/` and `tests/` folders; verify `bun install` and `bun run typecheck` succeed
- [ ] 1.2 Add a minimal React entry stub and `bun run dev` / `bun run build` scripts; verify the dev server serves the page and `build` produces `dist/index.html`
- [ ] 1.3 Add a check that `Math.random` and DOM globals are not used in `src/sim` (lint rule or test); verify it fails when a violation is introduced

## 2. Content pipeline (game-data, conditions)

- [ ] 2.1 Define Zod schemas for attributes, XP table, game config, skills/subskills, items, actions, locations and the condition tree; verify that unit tests accept valid fixtures and reject invalid ones with file/id/field in the message
- [ ] 2.2 Implement the content loader: static import of `data/`, duplicate-id detection, cross-reference checker and deep freeze; verify that tests cover duplicate ids, dangling item/subskill/location/action references and unknown leaf types
- [ ] 2.3 Implement condition evaluation for `all`/`any`/`subskill`/`attribute`/`item`/`visited`/`flag`, returning per-leaf met/unmet results as structured data (ids and numbers); verify unit tests for nested trees and absent conditions
- [ ] 2.4 Implement the text layer: `data/text/en.json` catalog, typed `TextKey` generation, `t()`/`ct()` resolvers, `data/flags.json` with labels, required display-text fields in all schemas, and the runtime missing-text placeholder with `console.error`; verify with unit tests for placeholder filling, missing keys and missing display fields, and a test that fails on an unknown catalog key
- [ ] 2.5 Make condition labels catalog-driven (one template per leaf type, filled with display names); verify a unit test that renders "Farming level 2" from a fixture and contains no ids
- [ ] 2.6 Add base data: `attributes.json` (7 core + `consumable_slots`, `loadout_slots`), `xp.json`, `game.json`, and the skill category/skill skeleton (with Silvestria); verify a test that loads and validates the entire `data/` directory passes

## 3. Simulation core (tick-engine)

- [ ] 3.1 Implement `GameState`, new-game creation, a seeded PRNG stored in state, and the command/event types; verify that the new-game state matches the `game.json` start location and base attributes
- [ ] 3.2 Implement `dispatch` with validation that rejects commands without changing state; verify that a rejected command returns its reason and the state compares equal to the input
- [ ] 3.3 Implement event-to-event `advance` with tie ordering (buff expiry before action completion); verify that the split-advance-equals-single-advance test passes and that a 24h idle advance finishes in under 50 ms
- [ ] 3.4 Add a determinism test: run the same command/advance sequence twice from one seed; verify the serialised states and event lists are identical

## 4. Attributes, skills, items, inventory

- [ ] 4.1 Implement the `effectiveAttributes` selector (base + level rewards + active-loadout gear + buffs) and an empty derived registry; verify that unit tests cover each source and their stacking
- [ ] 4.2 Implement XP gain, level thresholds (global and override), multi-level-ups, level rewards, subskill unlocking, discovery and completion progress; verify against the `skills` spec scenarios as unit tests
- [ ] 4.3 Implement inventory gain/remove, coins, `equippedCount`/`freeCount`, the quick-slot reference flag, `deleteItem`, and the filter/sort/search query; verify against the `inventory` spec scenarios as unit tests

## 5. Equipment and consumables

- [ ] 5.1 Implement equip/unequip by reference with subtype-to-slot matching, loadouts, `switchLoadout` with missing-item reporting, and slot/loadout gating by attributes; verify against the `equipment` spec scenarios as unit tests
- [ ] 5.2 Implement the `equipPreview` attribute delta selector; verify the Strength +2 / Dexterity -1 scenario
- [ ] 5.3 Implement `useItem` and `useQuickSlot` with instant effects and timed buffs (refresh, not stack), with buff expiry as an advance event; verify against the `consumables` spec scenarios as unit tests

## 6. Locations and actions

- [ ] 6.1 Implement location availability: actions per location, exits as generated moves, move completion, visited tracking and stopping the action when leaving; verify against the `locations` spec scenarios as unit tests
- [ ] 6.2 Implement the action loop: single active action, duration and success formulas, XP on success/failure, independent drop-table rolls, repeat/stop rules with action-stopped events, and progress reporting; verify against the `actions` spec scenarios as unit tests
- [ ] 6.3 Implement fast travel (Dijkstra over visited locations and unlocked exits, travel queue) and the known-places selector; verify the multi-hop and unreachable scenarios

## 7. Persistence and driver

- [ ] 7.1 Implement serialise/deserialise with `saveVersion`, a migration list, dropping unknown ids with a warning, and backup of broken saves; verify round-trip, migration, corrupt-save and removed-item tests
- [ ] 7.2 Implement the real-time driver (requestAnimationFrame clock → ticks × speed) and autosave (10 s interval, visibilitychange, pagehide); verify with a unit test using a fake clock and fake storage
- [ ] 7.3 Implement offline catch-up on load (clamped to 0-24h) that produces an event summary; verify the 2h, 72h and clock-backwards scenarios with a fake clock

## 8. Test harness

- [ ] 8.1 Define the scenario file schema and implement the headless runner (commands, advanceTicks, advanceUntil with required maxTicks, expect, expected rejections) with step/tick/label failure reports; verify with passing and deliberately failing fixture scenarios in `tests/test_data/`
- [ ] 8.2 Add a fixture content set and a fixture happy-path scenario exercising unlock → move → drop → level-up; verify it runs in `bun test` in under a few seconds
- [ ] 8.3 Implement the dev/test-only `window.__game` hook, compiled out of production builds; verify by grepping the production bundle for the hook name
- [ ] 8.4 Add a Playwright smoke test that serves the build and fails on any console or page error, plus a hook test that advances 5000 ticks; verify both pass locally

## 9. CI and deploy

- [ ] 9.1 Add a GitHub Actions workflow running install, typecheck, `bun test` and Playwright on push and PR; verify a green run on a test branch
- [ ] 9.2 Add a GitHub Pages deploy job on push to `main`; verify the deployed page loads without console errors
- [ ] 9.3 Write a short `README.md` covering dev, test and the data directory layout; verify the documented commands run as written
