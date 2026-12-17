# conditions Specification

## Purpose

Defines one declarative format for unlock and requirement conditions, shared by actions, moves, subskills and items, which can be both evaluated against the game state and shown to the player.

## Requirements

### Requirement: Condition tree format
A condition SHALL be a JSON tree of `all` nodes (every child must hold), `any` nodes (at least one child must hold) and leaf nodes. An absent condition SHALL always hold.

#### Scenario: Nested condition
- **WHEN** a condition is `{ "all": [ A, { "any": [ B, C ] } ] }` and A and C hold but B does not
- **THEN** the condition holds

#### Scenario: Absent condition
- **WHEN** an action defines no unlock condition
- **THEN** the action is unlocked

### Requirement: Stage 1 leaf types
The following leaf types SHALL be supported:
- `subskill` with `minLevel`
- `attribute` with `min`, using the effective value
- `item` with `count`, the owned quantity
- `visited`, a location id
- `flag`, a story flag that is set or unset, defined in content with a display label
- `upgrade`, an upgrade id, which holds when that upgrade is built

#### Scenario: Subskill leaf
- **WHEN** a leaf is `{ "subskill": "herbalism.farming", "minLevel": 2 }` and farming is level 2
- **THEN** the leaf holds

#### Scenario: Item leaf
- **WHEN** a leaf is `{ "item": "tool.sickle", "count": 1 }` and the player owns none
- **THEN** the leaf does not hold

#### Scenario: Flag leaf
- **WHEN** a leaf is `{ "flag": "met_hermit" }` and that flag has never been set
- **THEN** the leaf does not hold

#### Scenario: Upgrade leaf
- **WHEN** a leaf is `{ "upgrade": "farm.clear_field_1" }` and Clear Field I is built
- **THEN** the leaf holds, and its label reads "Built Clear Field I"

### Requirement: Extensible leaf types
The condition format SHALL allow new leaf types to be added (for example faction rank, quest completion, NPC affinity in stage 2) without changing the meaning of existing conditions.

#### Scenario: Unknown leaf rejected at load
- **WHEN** content uses a leaf type the game does not support
- **THEN** content loading fails, naming the unsupported leaf type

### Requirement: Human-readable labels
Every condition leaf SHALL produce a human-readable label from a text-catalog template, filled with display names, never ids (for example "Farming level 2", "Visited Forest"). Evaluating a condition SHALL report each leaf's label and whether it is met, so that locked content can show what's missing.

#### Scenario: Report unmet leaves
- **WHEN** a move to the forest requires farming level 2 and the player has level 1
- **THEN** the evaluation reports the label "Farming level 2" as unmet

### Requirement: NPC leaf types
The following leaf types SHALL be supported:
- `met`, an NPC id, which holds once the player has met that NPC
- `affinity`, an NPC id with `min`, which holds when that NPC's current affinity is at least `min`

Their labels SHALL read like "Met Old Wendel" and "Affinity 60 with Old Wendel".

#### Scenario: Met leaf
- **WHEN** a leaf is `{ "met": "forest.wendel" }` and the player has talked to Wendel
- **THEN** the leaf holds, and its label reads "Met Old Wendel"

#### Scenario: Affinity leaf
- **WHEN** a leaf is `{ "affinity": "forest.wendel", "min": 60 }` and his affinity is 52
- **THEN** the leaf does not hold

### Requirement: Quest leaf type
A `quest` leaf SHALL name a quest and a status (`available`, `active`, `ready` or `completed`). `active` SHALL also hold for ready quests. Its label SHALL read like "Completed Land for the Willing I".

#### Scenario: Completed leaf
- **WHEN** a leaf is `{ "quest": "farm.land_1", "status": "completed" }` and that quest has been turned in
- **THEN** the leaf holds

#### Scenario: Active includes ready
- **WHEN** a leaf requires a quest to be `active` and the quest is ready
- **THEN** the leaf holds
