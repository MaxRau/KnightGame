# KnightGame

A browser idle/incremental game about becoming a knight. TypeScript + React, built and tested with [Bun](https://bun.sh), hosted as a static site on GitHub Pages. All state lives in the browser (autosaved to `localStorage`).

Specs and planned changes live in [`openspec/`](openspec/); design notes in [`design_docs/`](design_docs/).

## Commands

```sh
bun install            # install dependencies
bun run dev            # dev server with rebuild-on-change at http://localhost:3000 (PORT to override)
bun run build          # production build into dist/
bun run build:test     # build with dev hooks (window.__game) into dist-test/, used by E2E tests
bun run typecheck      # TypeScript, no emit
bun run lint           # no string literals in JSX under src/ui (all UI text comes from data/text/en.json)
bun test               # unit, component (happy-dom), content-validation, scenario and build tests
bun run e2e            # browser tests (Playwright): smoke on data/, UI tests on the fixture content
```

Build against an extra content layer (for example the test fixtures) with `DATA_DIR`:

```sh
DATA_DIR=tests/fixtures/data bun run build:test
```

## Layout

| Path | What |
|---|---|
| `src/sim/` | The simulation core: pure, deterministic, no DOM, no wall-clock time. `dispatch` applies player commands; `advance` passes ticks event-to-event. |
| `src/content/` | Zod schemas and the loader that validates, cross-references and freezes `data/`. |
| `src/text/` | The text layer: all player-visible text comes from here. |
| `src/persistence/` | Save format, migrations, offline catch-up. |
| `src/driver/` | Real-time driver (frames to ticks, autosave) and the dev-only `window.__game` hook. |
| `src/ui/` | Prototype React UI: reads state only through `useGame(selector)` and changes it only through commands. Every string comes from the text layer. |
| `data/` | All game content as JSON. |
| `tests/` | Unit tests, scenario harness (`tests/test_data/*.json`), fixture content (`tests/fixtures/data`). |
| `e2e/` | Browser tests. |
| `tests/ui/` | Component tests (happy-dom + Testing Library, preloaded via `bunfig.toml`). |

## Content (`data/`)

Adding content means editing JSON only. Everything is validated on load and by `bun test`: schema errors, duplicate ids and dangling references fail the build.

| File | Holds |
|---|---|
| `attributes.json` | The seven core attributes and any special attributes (`consumable_slots`, `loadout_slots`, ...) |
| `categories.json` | The four skill categories |
| `skills/<skill>.json` | One skill per file, with its subskills, unlock conditions and level rewards |
| `items/*.json` | Items: type, subtype (the slot, for equipment), rarity, value, modifiers, consumable effects |
| `actions/*.json` | Actions: primary subskill, unlock, duration and success formulas, XP, drop table |
| `locations/*.json` | Locations: description, theme, offered actions, exits (moves) |
| `flags.json` | Story flags and their display labels |
| `xp.json` | Cumulative XP thresholds for levels 1-7 |
| `game.json` | Start location, default character name, failure XP fraction |
| `text/en.json` | The text catalog: every interface string and message template |

Ids are never shown to players: every entry carries its own display text (`name`, `description`, `label`), and everything else comes from `text/en.json`.

Unlock conditions share one format:

```json
{ "all": [ { "subskill": "herbalism.farming", "minLevel": 2 },
           { "any": [ { "item": "tool.sickle", "count": 1 }, { "attribute": "strength", "min": 5 } ] } ] }
```

Leaves: `subskill`+`minLevel`, `attribute`+`min`, `item`+`count`, `visited`, `flag`.

## Scenarios

`tests/test_data/*.json` are scripted playthroughs run headless against the sim core in milliseconds:

```json
{ "seed": 1, "content": "fixture", "steps": [
  { "do": { "type": "startAction", "action": "field.gather" } },
  { "advanceUntil": { "subskill": "herbalism.gathering", "minLevel": 1 }, "maxTicks": 100000 },
  { "expect": { "visited": "field" } } ] }
```

Steps: `do` (a command; `expectRejected` optional), `advanceTicks`, `advanceUntil` (condition + required `maxTicks`), `expect`. Every scenario also runs with five other seeds.
