# Spec Delta

## MODIFIED Requirements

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
