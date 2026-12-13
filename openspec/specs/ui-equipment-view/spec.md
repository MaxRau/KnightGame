# ui-equipment-view Specification

## Purpose

Defines the equipment view in the left panel: a visual layout of slots and loadouts, and an item picker that previews how a choice would change the player's attributes.

## Requirements

### Requirement: Grouped slot layout
The equipment view SHALL show every slot in four labelled groups (Clothing/Armor, Weapons/Tools, Consumables, Animals). Each slot shows the equipped item's name or "Empty". Missing items (from a loadout switch) SHALL be marked as missing.

#### Scenario: Empty slots on new game
- **WHEN** a new game starts
- **THEN** every unlocked slot reads "Empty"

### Requirement: Locked consumable slots
Consumable slots beyond the effective `consumable_slots` SHALL be shown locked, with an explanation. Unlocked consumable slots SHALL show the referenced item's quantity, including ×0. Each SHALL have a Use button, which is disabled at ×0.

#### Scenario: Quick-slot at zero
- **WHEN** consumable slot 1 references sorrel and the player owns none
- **THEN** the slot shows "Sorrel ×0" with a disabled Use button

### Requirement: Loadout tabs
The view SHALL show loadout tabs 1-3. Tabs beyond the effective `loadout_slots` SHALL be locked. Clicking an unlocked tab SHALL switch the active loadout.

#### Scenario: Locked loadout tabs
- **WHEN** `loadout_slots` is 1
- **THEN** tabs 2 and 3 show a lock and do nothing when clicked

### Requirement: Slot item picker
Clicking a slot SHALL open a picker listing only owned items that fit that slot, with the same search, sort and filter controls as the inventory, plus an option to unequip. Selecting an item SHALL not equip it until the player confirms.

#### Scenario: Picker filters by slot
- **WHEN** the player clicks the Sickle slot
- **THEN** only owned items with subtype `sickle` are listed

### Requirement: Attribute change preview
While an item is selected in the picker, the picker SHALL show each attribute that would change. Increases SHALL be shown in green with a plus sign, and decreases in red with a minus sign.

#### Scenario: Preview colours
- **WHEN** the selected item would change Strength by +2 and Dexterity by -1
- **THEN** the picker shows "STR +2" in green and "DEX -1" in red
