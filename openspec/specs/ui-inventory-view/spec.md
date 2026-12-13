# ui-inventory-view Specification

## Purpose

Defines the inventory view in the left panel, where the player finds, inspects, uses, equips and deletes their items without accidentally losing equipped gear.

## Requirements

### Requirement: Sectioned listing
The inventory view SHALL show the coin balance and list owned items grouped into sections by primary type (Equipment, Consumables, Materials, Treasure). Each entry SHALL show name, quantity and rarity (by colour and text).

#### Scenario: Sections
- **WHEN** the player owns pine logs and a sparrowhawk
- **THEN** pine logs appear under Materials and the sparrowhawk under Equipment

### Requirement: Search, sort and filter
The view SHALL provide a text search box, filters for type, rarity and equipped status, and sorting by name, quantity, rarity or base value. The listing SHALL update as the controls change.

#### Scenario: Text search
- **WHEN** the player types "hawk" into the search box
- **THEN** only items whose name, description or tags contain "hawk" are listed

### Requirement: Equipped and quick-slot badges
An entry with a non-zero equipped count SHALL show an "equipped" badge with that count (for example "×3 (1 equipped)"). An entry referenced by a consumable quick slot SHALL show a quick-slot badge.

#### Scenario: Equipped badge
- **WHEN** the player owns 3 iron sickles and 1 is in the active loadout's Sickle slot
- **THEN** the entry reads "×3 (1 equipped)" with an equipped badge

### Requirement: Delete within free count
Each entry SHALL offer Delete with a quantity input capped at the free count. The view SHALL ask for confirmation before deleting. When the free count is 0, Delete SHALL be disabled with an explanation that the item is equipped.

#### Scenario: Equipped item cannot be deleted
- **WHEN** the player owns 1 sparrowhawk and it is equipped
- **THEN** Delete is disabled with "Unequip first"

### Requirement: Use consumables
Consumable entries SHALL offer Use, which uses one unit.

#### Scenario: Use from inventory
- **WHEN** the player clicks Use on a consumable with 2 owned
- **THEN** 1 remains and an event appears in the log

### Requirement: Equip from inventory
Equipment and consumable entries SHALL offer Equip. For equipment, it equips into the matching slot of the active loadout. For consumables, it lets the player choose an unlocked quick slot.

#### Scenario: Equip companion
- **WHEN** the player clicks Equip on the sparrowhawk
- **THEN** it is placed in the Animal Companion slot and shows the equipped badge
