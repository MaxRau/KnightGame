# attributes Specification

## Purpose

Defines the player's attributes (core, special and derived) and how their effective values are computed from progression, equipment and temporary effects. Attributes are the single channel through which those sources influence game systems.

## Requirements

### Requirement: Core attributes
The game SHALL define exactly seven core attributes: Strength, Dexterity, Endurance, Perception, Intellect, Charisma and Luck. Each SHALL have a base value defined in content.

#### Scenario: New character
- **WHEN** a new game starts
- **THEN** all seven core attributes exist at their content-defined base values

### Requirement: Special attributes
Content SHALL be able to define additional special attributes (for example `woodcutting_power`, `consumable_slots`, `loadout_slots`), each with an id, display name, base value and visibility flag. Special attributes are not derived from core attributes.

#### Scenario: Special attribute defined in data
- **WHEN** content defines `consumable_slots` with base value 1
- **THEN** the player's effective `consumable_slots` is 1 before any bonuses

### Requirement: Effective attribute value
A core or special attribute's effective value SHALL be its base value plus the sum of all active modifiers from earned subskill level rewards, items equipped in the active loadout, active buffs and built upgrades.

#### Scenario: Sources stack additively
- **WHEN** Perception has base 5, a subskill reward of +1, an equipped companion giving +2, and an active buff of +1
- **THEN** effective Perception is 9

#### Scenario: Unequipping removes the modifier
- **WHEN** the companion giving +2 Perception is unequipped
- **THEN** effective Perception drops by 2 immediately

#### Scenario: Built upgrade adds a modifier
- **WHEN** `field_yield` has base 0 and Scarecrows (+0.2) and Fertilize Soil (+0.15) are built
- **THEN** effective `field_yield` is 0.35

### Requirement: Derived attributes
Derived attributes SHALL be computed from other attributes by formulas defined in the game rules, not in content. They SHALL NOT be modified directly by any source.

#### Scenario: Derived value recomputes
- **WHEN** a core attribute that a derived attribute depends on changes
- **THEN** the derived attribute reflects the new value the next time it is read

### Requirement: Attributes are the only influence channel
Subskill rewards, equipment, buffs and built upgrades SHALL affect game systems only by modifying attributes. Systems such as actions and plots SHALL read attributes (and their own subskill level), not equipment, buffs or upgrades directly. Upgrades MAY additionally satisfy conditions that unlock content.

#### Scenario: Tool affects action through attribute
- **WHEN** an axe grants `woodcutting_power` +3 and the chop action reads `woodcutting_power`
- **THEN** equipping the axe changes the chop action's duration, while an action that doesn't read `woodcutting_power` is unaffected

#### Scenario: Upgrade affects growth through attribute
- **WHEN** Irrigation grants `field_growth` +1.0
- **THEN** field growth durations change, while garden growth, which reads `garden_growth`, is unaffected
