# Design

## Context

The repository has no code yet. Requirements come from `design_docs/stage_1` and are captured in this change's specs; see proposal.md for motivation. The game is a static, client-only idle/incremental website hosted on GitHub Pages. There is no backend, and all state lives in the browser. The UI in this change is only an entry-point stub; the prototype UI follows in `add-prototype-ui`.

## Goals / Non-Goals

**Goals:**
- A simulation core that is pure TypeScript with no DOM or React imports, so it runs identically in the browser, in `bun test` and in scenario runs.
- Deterministic, replayable outcomes, and catch-up over long spans in time proportional to events, not ticks.
- Content authored only in JSON, with schema and reference errors caught at build or test time.

**Non-Goals:**
- Stamina, HP or any other resource pool. Combat and crafting systems, and therefore derived attributes beyond an empty registry.
- Save export or import (stage 2), NPCs, quests, factions.
- Performance tuning beyond the event-to-event advance.

## Decisions

### D1. Architecture: sim core, driver, UI

```
 data/*.json --build-time import--> content loader --> Content (frozen)
                                                        |
 +------------------------------------------------------v-------------+
 | src/sim  (pure, no DOM)                                            |
 |   dispatch(state, content, command) -> { state, events } | reject  |
 |   advance(state, content, ticks)    -> { state, events }          |
 |   selectors: effectiveAttributes, actionAvailability, freeCount,  |
 |              skillProgress, knownPlaces, equipPreview, ...        |
 +------------------------------------------------------^-------------+
                  ^                    ^                |
  src/driver: rAF clock      persistence (autosave,     tests/: scenario runner
  real ms * speed -> ticks   load, migrate, catch-up)   + bun unit tests
                  |
  src/ui (React): subscribes to state, sends commands
```

`dispatch` and `advance` return new state objects and never mutate their input, so tests can compare snapshots and React can detect changes by reference. Selectors are pure functions of `(state, content)`, shared by the UI, the scenario expectations and the command validation, so "shown as locked" and "rejected" can never disagree.

*Alternative considered:* an ECS or class-based mutable world. That was rejected because snapshot comparisons, replay and the save/load round trip are all simpler with plain serialisable state.

### D2. Event-to-event advance

`advance(state, N)` loops: it computes `nextEventTick` as the minimum of the active action's completion tick and the earliest buff expiry. If that is beyond `now + N`, it jumps there by applying only partial progress. Otherwise it jumps to that tick and resolves the event. Event ties resolve in this order: buff expiry, then action completion. Moves are a kind of action with a fixed duration. Fast travel stores a queue of remaining hops in state, and each completed hop starts the next.

The state stores `action.startedAt` and `action.duration`, not a mutable progress counter, so a partial advance is a no-op apart from `tick += N`.

### D3. RNG

A small seedable PRNG (sfc32 or mulberry32), with its 32-bit state words stored in `GameState.rng`. Every random draw goes through `rng.next(state)` → `[value, newState]`. `Math.random` is banned in `src/sim`, enforced by a lint rule or a grep test.

### D4. Content schemas and loading

- Zod schemas per content type in `src/content/schema/`. TS types are inferred from the schemas (`z.infer`), giving one source of truth.
- `data/` layout: `skills/*.json` (one file per skill, including its subskills), `items/*.json`, `actions/*.json`, `locations/*.json`, `attributes.json`, `flags.json`, `xp.json`, `game.json` (start location, base values), and `text/en.json` (see D10). Each file holds an array of entries.
- The data files are imported statically at build time through a generated `data/index.ts` (via a glob, or a small codegen script run before build/test). There is no runtime fetch, so the GitHub Pages build is a single static bundle.
- Loading goes: parse with Zod, then build id maps (failing on duplicates), then a reference-checker pass, then `Object.freeze` deeply.
- Condition leaves are a discriminated union. Adding a leaf type means adding a schema variant, an evaluator and a labeler, all in `src/sim/conditions/`.

### D5. Formulas and attribute resolution

`effectiveAttributes(state, content)` = base + Σ earned-level rewards + Σ active-loadout gear modifiers + Σ active buffs. It's memoised by state reference. The duration and success formulas are exactly as specified in the `actions` spec. Failure XP uses a 25% fraction, defined as a constant in `game.json` so it can be tuned.

Default global XP thresholds (cumulative, in `data/xp.json`): `[100, 300, 700, 1500, 3100, 6300, 12700]` for levels 1-7. These are tunable.

Derived attributes: an empty `derived` registry of named pure functions `(effective) => number`, ready for combat.

### D6. State shape (sketch)

```ts
GameState {
  version: number; tick: number; rng: [number, number, number, number];
  characterName: string;            // default from game.json; renaming is out of scope for stage 1
  location: LocationId; visited: LocationId[];
  activeAction?: { id: ActionId | MoveRef; startedAt: number; duration: number };
  travelQueue: LocationId[];
  subskills: Record<SubskillId, { xp: number; level: number; unlocked: boolean }>;
  inventory: Record<ItemId, number>; coins: number;
  loadouts: [Loadout, Loadout, Loadout]; activeLoadout: 0 | 1 | 2;
  buffs: { sourceItem: ItemId; modifiers: AttrMods; expiresAt: number }[];
  flags: Record<string, true>;
}
```

Commands are a discriminated union: `startAction`, `stopAction`, `move`, `fastTravel`, `equip`, `unequip`, `switchLoadout`, `useItem`, `useQuickSlot`, `deleteItem`.

### D7. Persistence

- The local storage key `knightgame.save` holds JSON `{ saveVersion, savedAt (epoch ms), state }`.
- Migrations are an ordered array `migrations[v] : (old) => new`.
- When a save can't be loaded, it is copied to `knightgame.save.broken-<timestamp>` before any new game overwrites the main key.
- Catch-up: `ticks = clamp(now - savedAt, 0, 24h) * 1`. The resulting events are rolled up into a summary (XP per subskill, items gained, levels) that the UI will show.
- Autosave runs on a 10 s interval and on `visibilitychange` (hidden) and `pagehide`.

### D8. Tooling and stack

- **Bun** as package manager, test runner (`bun test`) and bundler/dev server (Bun's HTML entry-point bundling), with **React 19** and strict TypeScript.
- **Playwright** for E2E against `bun run build` output served statically. The test fails on any `console` error or `pageerror` event.
- The test hook is `window.__game`, registered only when `import.meta.env`/build define `DEV_HOOKS` is true. The production build sets it to false, and dead-code elimination removes the hook.
- Scenario runner: `tests/scenarios/*.test.ts` discovers `tests/test_data/*.json` and runs each one as a test case.
- **CI/Deploy:** a GitHub Actions workflow runs `bun install`, typecheck, `bun test` and Playwright, builds, and deploys `dist/` to GitHub Pages on push to `main`.

### D9. Skill-category skeleton data

This change ships `data/skills/` entries for the four categories and the 21 named skills (Scholarly, Knightly, Mechanical, with Forestry renamed **Silvestria**, whose scope is woodcutting, skinning, butchering and mining), but no subskills except test fixtures. The Sundry category ships with no skills. Real subskills (Herbalism → farming, Hunting → tracking, Silvestria → woodcutting) arrive with `add-starter-content`.

### D10. Text layer

- **Content text** lives in the content entries as dedicated fields (`name`, `description`, `latinName`, reward/buff `label`). Zod schemas mark them as required non-empty strings. A new `data/flags.json` declares each flag id with its `label`, and the reference checker rejects unknown flag ids in conditions and effects.
- **Catalog text** lives in `data/text/en.json`: a flat map of dotted keys to ICU-lite templates with `{named}` placeholders (for example `"condition.subskill": "{subskill} level {level}"`, `"rarity.uncommon": "Uncommon"`, `"slot.lumber_axe": "Lumber Axe"`). Enum labels are catalog entries keyed by enum value.
- **One resolver:** `t(key, params)` for catalog text and `ct(contentRef, field)` for content text, both in `src/text/`. Nothing else turns ids into strings. Event and condition objects carry ids and numbers only, and are formatted into text at display time. That keeps the sim core language-free and lets the language switch without re-simulating.
- **Keys are typed:** a generated `TextKey` union from `en.json` makes an unknown key a type error. A test also scans for `t("...")` calls and checks the params are complete.
- **Later translation:** another language is added as `data/text/<lang>.json` (catalog) plus `data/text/<lang>.content.json` (overrides keyed by `<type>.<id>.<field>`), layered over English by the same resolver. Only the language picker and the overlay loading are future work.
- **Missing text at runtime** renders `"…"` and calls `console.error`, which the E2E smoke test catches.

*Alternative:* an i18n library (i18next or FormatJS). That was deferred: the stage 1 need is a key lookup with placeholders, and the resolver interface lets a library replace it without touching call sites.

## Risks / Trade-offs

- [Immutable state copies are slow with large inventories] → State stays small in stage 1, and structural sharing only copies the changed branches. If profiling shows a problem, it can be revisited later.
- [Bun's bundler is less mature than Vite for React] → Keep the build config minimal. Falling back to Vite only affects `package.json` scripts, not the sim.
- [Determinism broken by iteration order or floating point] → Iterate content in sorted id order, round the duration to an integer, and add a test that replays one scenario twice and compares serialised state.
- [Developers hard-code strings in the UI out of convenience] → A lint rule bans JSX string literals in `src/ui` (with an escape hatch for punctuation), backed by the catalog completeness test.
- [Content refactors orphan saves] → The persistence spec drops unknown ids with a warning, and the save version is bumped with a migration when ids are renamed.

## Migration Plan

This is a greenfield project. The first deploy publishes to GitHub Pages, and to roll back you re-run the deploy of a previous commit.

## Open Questions

- Exact XP thresholds and the failure-XP fraction are tuning values, adjusted during playtesting.
