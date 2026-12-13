# Proposal

## Why

KnightGame has design notes but no code. Every later piece (the prototype UI, the starter content, stage 2 NPCs and quests) depends on a deterministic simulation core and a JSON-driven data model. Building and specifying that foundation first lets content be added without code changes, and lets whole playthroughs be tested almost instantly.

## What Changes

- A tick-based simulation core that is independent of the UI. Player intent is applied instantly as commands, and time passing is simulated by advancing a number of ticks, jumping from event to event. Randomness comes from a seeded generator held in the game state.
- A content pipeline that loads all game content from JSON files in a data directory, validates it against schemas and checks cross-references at load time.
- A shared, declarative unlock-condition format used by actions, moves, subskills and items. Every condition produces a human-readable label.
- An attribute system: seven core attributes (Strength, Dexterity, Endurance, Perception, Intellect, Charisma, Luck), open-ended special attributes, and code-defined derived attributes. Subskill rewards, equipment and buffs only ever change attributes.
- A skill hierarchy: four categories (Knightly, Scholarly, Mechanical, Sundry), then skills, then subskills with levels 0-7. XP thresholds and per-level rewards are data-driven.
- Non-instanced items with type, subtype, rarity and base value, held in an inventory of quantities, plus coins.
- Equipment slots and loadouts that reference inventory items. Slot and loadout counts are gated by attributes, and items equipped in the active loadout can't be deleted.
- Consumables that can be used from the inventory or from quick slots, with instant effects or timed attribute buffs.
- A location graph with exits that act as move actions, visited-location tracking, and shortest-path fast travel.
- A repeating action loop with one active action, attribute-driven duration and success chance, XP awards and drop tables.
- Autosave to browser storage with a versioned save format, and offline catch-up capped at 24 hours.
- A test harness: JSON scenario files run headless against the simulation core, plus a browser smoke test.
- All player-visible text comes from dedicated display fields or a keyed text catalog, never from ids or key names. This keeps rewording and future translation independent of code.
- No stamina or other resource pools in stage 1.

## Capabilities

### New Capabilities

- `tick-engine`: The simulation clock. Commands versus time advancement, the event-to-event advance, speed multipliers, determinism and emitted events.
- `game-data`: Loading, schema validation and cross-reference checking of JSON content from the data directory.
- `conditions`: The declarative unlock-condition tree (`all`/`any`, plus leaves), how it is evaluated, and the labels it generates.
- `attributes`: Core, special and derived attributes, and how their effective values are computed from their sources.
- `skills`: Categories, skills, subskills, XP thresholds, levels 0-7, level rewards and subskill unlocking.
- `items`: The item definition model (type, subtype, rarity, base value, attributes, effects).
- `inventory`: Item quantities, coins, deletion and the free-count rule that protects equipped items.
- `equipment`: Equipment slots, loadouts, equipping by reference, and attribute-gated slot and loadout counts.
- `consumables`: Using consumables, quick slots, instant effects and timed buffs.
- `locations`: The location graph, exits as moves, visited tracking and fast travel.
- `actions`: Action definitions, availability, the repeating action loop, duration and success formulas, XP awards and drop tables.
- `persistence`: Autosave, load, save versioning and offline catch-up.
- `test-harness`: Scenario file format and runner, and the browser smoke test.
- `game-text`: Player-visible text kept separate from ids and logic: display-text fields in content, a text catalog for generated and interface text, completeness checks, and a single text layer that is ready for translation.

### Modified Capabilities

None. This is the first change.

## Impact

- New TypeScript project using the Bun runtime and toolchain, with a React entry point stub. The full UI comes in the `add-prototype-ui` change.
- New `data/` directory for JSON content. Real content arrives in `add-starter-content`, so this change ships only test fixtures and the skill-category skeleton.
- New dependencies: a schema validation library and Playwright (dev only).
- GitHub Actions workflow to test and deploy the static build to GitHub Pages.
