# Tasks

## 1. Foundation

- [x] 1.1 Add the `useGame(selector)` store over the driver, with per-frame notification; verify with a unit test that a component subscribed to an unchanged slice doesn't re-render
- [x] 1.2 Support building against an alternative content directory (`DATA_DIR`) for E2E; verify `DATA_DIR=tests/fixtures/data bun run build` bundles the fixture content
- [x] 1.3 Build the six-region CSS grid shell, the top bar (name, disabled Save/Load with tooltip, version), the main tab bar (Location/Map), the left tabs and the right tabs (Quests/Factions disabled), with an empty bottom panel; verify by component test and a visual check in `bun run dev`
- [x] 1.4 Enable the no-JSX-string-literals lint rule for `src/ui` and add every UI string to `data/text/en.json`; verify lint passes, and that a test renders each view with fixture content and finds no content id or catalog key in the DOM text
- [x] 1.5 Add the dev-only speed control (pause/1x/10x/100x) gated by `DEV_HOOKS`; verify it's absent from the production bundle

## 2. Main panel

- [x] 2.1 Implement the Location view header with theme class switching; verify by component test that changing location swaps the theme class
- [x] 2.2 Implement the action/move grid with lock state, requirement tooltip, active highlight, click-to-stop and the progress bar; verify with component tests for locked, active and progress-width cases
- [x] 2.3 Implement the action details popover (duration, success %, XP, drop table %); verify by component test against a fixture action
- [x] 2.4 Implement the Map view known-places list with Travel buttons and travel times, disabled when unreachable; verify by component test

## 3. Left panel views

- [x] 3.1 Build the shared `ItemList` (search, type/rarity/equipped filters, sort); verify with component tests matching the `inventory` query scenarios
- [x] 3.2 Implement the inventory view: coin balance, sections, rarity colours, equipped and quick-slot badges, Use, Equip (with quick-slot chooser), and Delete with the free-count cap, confirmation and "Unequip first"; verify with component tests for each scenario in the `ui-inventory-view` spec
- [x] 3.3 Implement the equipment view: grouped slots, missing markers, locked consumable slots with ×N and Use, loadout tabs with locks, and the slot picker with the green/red attribute preview; verify with component tests for each scenario in the `ui-equipment-view` spec
- [x] 3.4 Implement the stats view with live values and breakdown tooltips, including buff time remaining; verify by component test
- [x] 3.5 Implement the skill outline: collapsible levels with persisted expansion, rolled-up bars, subskill XP bars and MAX, reward markers with tooltips, greyed locked subskills and "???" undiscovered skills; verify with component tests for each scenario in the `ui-skill-view` spec

## 4. Right panel and dialogs

- [x] 4.1 Implement catalog-driven `formatEvent` and the log store (200 cap, summarise above 20 per advance, not saved); verify with unit tests for each event type and the collapse rule
- [x] 4.2 Implement the offline-summary dialog from the catch-up summary; verify by component test that it shows for 2h and is absent for 0h

## 5. End-to-end

- [x] 5.1 Add a Playwright test against the fixture build: click an action, set 100x through the hook, and assert the progress bar changes and a log line appears with no console errors; verify it passes locally and in CI
- [x] 5.2 Add a Playwright test that loads a headless-scenario state through the hook and asserts the Map and Inventory show it; verify it passes locally and in CI
- [x] 5.3 Keep the console-error smoke test against the real `data/` build; verify it passes in CI
