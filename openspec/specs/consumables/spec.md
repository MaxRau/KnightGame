# consumables Specification

## Purpose

Defines how consumable items are used, from the inventory or from quick slots, and the effects they apply, including timed buffs handled by the tick engine.

## Requirements

### Requirement: Consumable effects
A consumable item SHALL define one or more effects. Stage 1 SHALL support instant effects (gain coins, gain items, set a flag) and timed buffs, which are attribute modifiers lasting a given number of ticks.

#### Scenario: Consumable without effects rejected
- **WHEN** a consumable item defines no effects
- **THEN** content loading fails, naming the item

### Requirement: Using a consumable from the inventory
The player SHALL be able to use a consumable they own directly. Using it SHALL remove one unit and apply its effects immediately.

#### Scenario: Use from inventory
- **WHEN** the player owns 2 sorrel leaves and uses one
- **THEN** 1 sorrel leaf remains and its effects are applied

#### Scenario: Use with none owned
- **WHEN** the player tries to use a consumable they don't own
- **THEN** the command is rejected

### Requirement: Using a consumable from a quick slot
The player SHALL be able to use the consumable referenced by an unlocked consumable slot, with the same result as using it from the inventory. When the player owns 0 of that item, the slot SHALL keep its reference, report quantity 0, and reject use until the item is owned again.

#### Scenario: Slot empties and refills
- **WHEN** consumable slot 1 references sorrel, the player uses their last sorrel, and later gains 3 more
- **THEN** the slot reported quantity 0 in between, and now reports 3 and can be used

### Requirement: Timed buffs
A timed buff SHALL add its attribute modifiers from the tick it is applied until it expires after its duration. Expiry SHALL emit an event. Applying a buff whose source item is already active SHALL refresh its remaining duration instead of stacking.

#### Scenario: Buff expires
- **WHEN** a buff of Perception +2 for 60000 ticks is applied at tick 1000
- **THEN** effective Perception includes +2 until tick 61000, after which it is removed and a buff-expired event is emitted

#### Scenario: Refresh, not stack
- **WHEN** the same buff is applied again at tick 31000 while still active
- **THEN** Perception stays +2 (not +4) and the buff now expires at tick 91000
