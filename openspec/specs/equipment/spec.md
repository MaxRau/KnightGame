# equipment Specification

## Purpose

Defines equipment slots and loadouts: which inventory items the player has equipped, how loadouts are switched, and how slot and loadout availability is gated by attributes.

## Requirements

### Requirement: Equipment slots
The game SHALL provide these slots, in four groups:
- Clothing/Armor: Head, Arms, Chest, Legs, Feet
- Weapons/Tools: Primary, Offhand, Lumber Axe, Pickaxe, Sickle
- Consumables: Slot 1, Slot 2, Slot 3
- Animals: Animal Companion, Mount

#### Scenario: Slots exist on a new game
- **WHEN** a new game starts
- **THEN** every slot listed above exists, and all are empty

### Requirement: Equipping by reference
Equipping SHALL make a slot reference an item id without removing it from the inventory. An item SHALL only be equippable in a slot matching its subtype (equipment in its gear slot, consumables in consumable slots), and only if the player owns at least one. Equipping into an occupied slot replaces its reference.

#### Scenario: Equip keeps inventory count
- **WHEN** the player owns 1 sparrowhawk and equips it in the Animal Companion slot
- **THEN** the inventory still lists 1 sparrowhawk, with equipped count 1

#### Scenario: Wrong slot rejected
- **WHEN** the player tries to equip a sickle into the Head slot
- **THEN** the command is rejected

#### Scenario: Not owned
- **WHEN** the player tries to equip an item they own 0 of
- **THEN** the command is rejected

### Requirement: Quick-slot references do not lock items
Consumable slot references SHALL NOT count toward an item's equipped count, so consumables in quick slots can still be used or deleted freely. The game SHALL still report, per item, whether it is referenced by a quick slot.

#### Scenario: Delete a quick-slotted consumable
- **WHEN** consumable slot 1 references sorrel and the player deletes all their sorrel
- **THEN** the deletion succeeds and the slot reports quantity 0

### Requirement: Unequipping
The player SHALL be able to empty any slot, which removes that item's modifiers from the effective attributes.

#### Scenario: Unequip
- **WHEN** the player unequips the Chest slot
- **THEN** the slot is empty and the chest item's attribute modifiers no longer apply

### Requirement: Loadouts
The player SHALL have up to three loadouts, each an independent mapping of slots to item ids. Exactly one loadout is active, and only the active loadout's items SHALL contribute modifiers or count as equipped. The number of usable loadouts SHALL equal the effective `loadout_slots` attribute, capped at 3, with a base of 1.

#### Scenario: Locked loadout
- **WHEN** `loadout_slots` is 1 and the player tries to switch to loadout 2
- **THEN** the command is rejected

#### Scenario: Switching loadouts
- **WHEN** `loadout_slots` is 2 and the player switches from loadout 1 to loadout 2
- **THEN** modifiers from loadout 1's items stop applying and loadout 2's items start applying

### Requirement: Missing items in inactive loadouts
An inactive loadout MAY reference items the player no longer owns in sufficient quantity. On switching to it, any slot whose item can't be covered SHALL be treated as empty, and SHALL be reported as missing.

#### Scenario: Switch with a missing item
- **WHEN** loadout 2 references an axe that the player has since deleted, and the player switches to loadout 2
- **THEN** the switch succeeds, the Lumber Axe slot provides no modifiers, and it is reported as missing

### Requirement: Consumable slot gating
The number of usable consumable slots SHALL equal the effective `consumable_slots` attribute, capped at 3, with a base of 1. Slots beyond that number SHALL be locked.

#### Scenario: Locked consumable slot
- **WHEN** `consumable_slots` is 1 and the player tries to equip into Consumable Slot 2
- **THEN** the command is rejected

### Requirement: Attribute change preview
For any candidate item and slot, the game SHALL compute the change in each effective attribute that equipping it would cause, relative to the current active loadout.

#### Scenario: Preview delta
- **WHEN** the current primary weapon gives Strength +1 and Dexterity +1, and the candidate gives Strength +3
- **THEN** the preview reports Strength +2 and Dexterity -1
