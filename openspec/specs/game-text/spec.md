# game-text Specification

## Purpose

Keeps every piece of player-visible text separate from identifiers and logic, so that the game's wording can be refactored or translated into other languages without changing code or ids.

## Requirements

### Requirement: Identifiers are never shown to players
No id, key name, field name or enum value (for example `herbalism.farming`, `consumable_slots`, `equipment`, `lumber_axe`) SHALL appear in player-visible text. All visible text SHALL come from dedicated display-text fields or text templates.

#### Scenario: Special attribute shown by its name
- **WHEN** the player sees the `consumable_slots` attribute anywhere in the game
- **THEN** it is shown by its display name (for example "Consumable Slots"), never as `consumable_slots`

#### Scenario: Enum values shown by label
- **WHEN** an item of type `material` and rarity `uncommon` is shown
- **THEN** its type and rarity appear as their display labels (for example "Material", "Uncommon")

### Requirement: Display-text fields in content
Every content entry that can be shown SHALL carry its own display-text fields, separate from its id. That includes: categories, skills, subskills, attributes, items, actions, locations, level rewards, buffs and flags. At minimum this is a `name` (or `label`), plus a `description` where the entry is described to the player. Optional extras such as a Latin name are also dedicated fields.

#### Scenario: Missing display text rejected
- **WHEN** a subskill entry has an id but no `name`
- **THEN** content loading fails, naming the entry and the missing field

#### Scenario: Flag has a label
- **WHEN** a condition uses the leaf `{ "flag": "met_hermit" }`
- **THEN** the flag is defined in content with a display label, which is what the condition's label shows

### Requirement: Text catalog for generated and interface text
Text that isn't a content field SHALL come from a text catalog of keyed templates with named placeholders. That includes: condition labels, event messages, slot and section names, type and rarity labels, button captions, tooltips and error messages. Code SHALL refer to text only by catalog key and supply placeholder values, which are themselves display text or numbers.

#### Scenario: Generated condition label
- **WHEN** the label for `{ "subskill": "herbalism.farming", "minLevel": 2 }` is generated
- **THEN** it is produced from a catalog template such as "{subskill} level {level}", filled with the subskill's display name, giving "Farming level 2"

#### Scenario: Rewording without code changes
- **WHEN** the catalog template for a level-up message is changed from "{subskill} reached level {level}" to "Your {subskill} is now level {level}"
- **THEN** the new wording appears in game, and no code or id changes

### Requirement: Text completeness is checked
The automated test suite SHALL fail if any catalog key used by the game is missing from the catalog, or any content entry lacks a required display-text field. At runtime, missing text SHALL render as a neutral placeholder (never the key or id) and SHALL log a console error.

#### Scenario: Missing catalog key
- **WHEN** the UI references a catalog key that doesn't exist
- **THEN** the test suite fails, and at runtime the placeholder is shown and a console error is logged

### Requirement: Translation-ready text layer
All visible text SHALL be resolved through a single text layer, keyed by content id plus field and by catalog key, so that another language can be supplied later as a text set that replaces the base text without changing ids, content logic or code that uses text. Stage 1 SHALL ship English only, and language selection is out of scope.

#### Scenario: Ids stay stable across text changes
- **WHEN** an item's display name is changed in its text
- **THEN** existing saves, conditions and drop tables referring to that item's id keep working
