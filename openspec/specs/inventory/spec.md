# inventory Specification

## Purpose

Defines the player's holdings (item quantities and coins) and the rules that protect equipped items from accidental removal, plus the queries the inventory and future vendor views rely on.

## Requirements

### Requirement: Item quantities
The inventory SHALL hold a non-negative integer quantity per item id, with no limit on the number of distinct items or on quantities. An item whose quantity reaches 0 SHALL no longer be listed as owned.

#### Scenario: Gain items
- **WHEN** the player owns 3 pine logs and gains 2
- **THEN** the inventory holds 5 pine logs

### Requirement: Coins
The player SHALL have a coin balance, separate from items, that is a non-negative integer.

#### Scenario: Coins from an action
- **WHEN** an action awards 4 coins
- **THEN** the coin balance increases by 4

### Requirement: Free count protects equipped items
For each item, the game SHALL report the equipped count (the number of gear slots in the active loadout that reference it; consumable quick slots don't count) and the free count (owned minus equipped). Removing items (deleting, and later selling) SHALL NOT reduce the owned quantity below the equipped count.

#### Scenario: Delete capped at free count
- **WHEN** the player owns 3 iron sickles, 1 is equipped in the active loadout's Sickle slot, and the player tries to delete 3
- **THEN** the command is rejected, and deleting at most 2 is allowed

#### Scenario: Equipped status is queryable
- **WHEN** the inventory is listed
- **THEN** each entry reports its owned quantity, its equipped count, and whether a quick slot references it

### Requirement: Deleting items
The player SHALL be able to delete a chosen quantity of an item, up to its free count.

#### Scenario: Delete
- **WHEN** the player deletes 2 of 5 unequipped pine logs
- **THEN** 3 pine logs remain

### Requirement: Inventory queries
The game SHALL support listing inventory entries filtered by primary type, subtype, rarity and equipped status, sorted by name, quantity, rarity or base value, and matched by case-insensitive text search over name, description and tags.

#### Scenario: Combined filter
- **WHEN** the inventory is filtered to type `material` with search text "herb"
- **THEN** only material items whose name, description or tags contain "herb" are returned
