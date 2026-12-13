# items Specification

## Purpose

Defines what an item is: a non-instanced content definition with a type, subtype, rarity and value that decide how it can be used, equipped and traded.

## Requirements

### Requirement: Item definition
Every item SHALL have an id, name, description, primary type, subtype, rarity and base value. It MAY have tags for search.

#### Scenario: Complete item
- **WHEN** an item omits `rarity`
- **THEN** content loading fails, naming the item and the missing field

### Requirement: Primary item types
An item's primary type SHALL be one of `equipment`, `consumable`, `material` or `treasure`, and SHALL decide how the item can be used.

#### Scenario: Only equipment can be equipped to gear slots
- **WHEN** the player tries to equip a `material` item into the chest slot
- **THEN** the command is rejected

### Requirement: Subtypes
For `equipment`, the subtype SHALL be the slot it fits: `head`, `arms`, `chest`, `legs`, `feet`, `primary`, `offhand`, `lumber_axe`, `pickaxe`, `sickle`, `companion` or `mount`. For `consumable` and `material` items, the subtype is a free-form hint (for example the crafting skill that uses it).

#### Scenario: Companion item
- **WHEN** an item has type `equipment` and subtype `companion`
- **THEN** it can be equipped only in the Animal Companion slot

### Requirement: Rarity tiers
Rarity SHALL be one of, in ascending order: `common`, `uncommon`, `rare`, `epic`, `legendary`.

#### Scenario: Rarity ordering
- **WHEN** items are sorted by rarity, descending
- **THEN** legendary items come before epic, which come before rare

### Requirement: Equipment attribute bonuses
An equipment item MAY define attribute modifiers (core or special). The modifiers SHALL apply while the item is equipped in the active loadout.

#### Scenario: Equipped bonus
- **WHEN** an item granting Strength +2 is equipped in the active loadout
- **THEN** effective Strength rises by 2

### Requirement: Items are not instanced
All units of an item id SHALL be identical. Differences in quality SHALL be represented as separate item ids (for example `dagger.copper` and `dagger.copper.plus1`).

#### Scenario: Stacking
- **WHEN** the player gains two units of the same item id from different sources
- **THEN** the inventory holds one entry for that id with quantity 2
