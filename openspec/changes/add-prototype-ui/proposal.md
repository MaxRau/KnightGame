# Proposal

## Why

The simulation core from `add-core-engine` has no way to be played. A minimal, throwaway prototype UI lets the game be played and tested by hand, and gives the end-to-end tests something real to drive. The styling stays minimal on purpose: the layout will go through many iterations.

## What Changes

- A six-region page shell:
  - top bar: character name, disabled save/load placeholders, game version, and a dev-only speed control
  - tab bar the width of the main panel
  - main panel
  - left panel with tabbed informational views
  - right panel with tabbed log, quests and factions (the last two disabled)
  - bottom placeholder
- Main view: the current location with description and theme, and a grid of action and move buttons showing lock state, requirements, and a left-to-right progress bar on the active action.
- A Map tab with a list of known places and fast travel. The graphical map is deferred.
- Inventory view: sections by item type, search, sort and filter, equipped and quick-slot badges, delete (capped at free count), use for consumables, and equip.
- Equipment view: the slot layout in groups, loadout tabs (locked beyond `loadout_slots`), consumable slots (locked beyond `consumable_slots`), and an item picker with an attribute-change preview.
- Skill view: a collapsible outline of categories, skills and subskills, with rolled-up completion bars, XP progress, reward markers and `???` placeholders for undiscovered skills.
- Stats view: core and visible special attributes with their effective values.
- Event log fed by simulation events, and an offline catch-up summary dialog.
- UI-driven end-to-end tests added to the test harness.

## Capabilities

### New Capabilities

- `ui-shell`: The six-region layout, top bar, tab bars, panels and the offline-summary dialog.
- `ui-main-view`: The location display, the action and move grid with lock and progress state, and the Map tab's known places list with fast travel.
- `ui-inventory-view`: Inventory listing, sections, search/sort/filter, badges, and the delete, use and equip actions.
- `ui-equipment-view`: The slot layout, loadout tabs, consumable slots, and the item picker with attribute preview.
- `ui-skill-view`: The skill outline with rolled-up progress and level-reward markers.
- `ui-stats-view`: The attribute display.
- `ui-event-log`: The rolling log of game events in the right panel.

### Modified Capabilities

- `test-harness`: Adds UI-level end-to-end requirements. The capability is introduced by `add-core-engine`, which must be archived first.

## Impact

- New `src/ui/` React components and a minimal stylesheet, with no UI framework dependency.
- All UI text goes through the `game-text` layer from `add-core-engine`, with no hard-coded strings.
- Uses only `add-core-engine` selectors and commands, with no new simulation rules. This change depends on `add-core-engine` being implemented.
- Playwright tests extended.
