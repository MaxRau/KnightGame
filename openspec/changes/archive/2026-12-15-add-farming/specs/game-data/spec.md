# Spec Delta

## MODIFIED Requirements

### Requirement: Content lives in JSON data files
All game content SHALL be defined in JSON files under the `data/` directory, separated by content type: skills, items, actions, locations, crops, plots and plot kinds, upgrades, and global tuning such as the XP table and game config. Adding a new skill, subskill, item, action, location, crop, plot or upgrade SHALL require only JSON changes.

#### Scenario: Add an item purely through data
- **WHEN** a new item entry is added to the items data and referenced by an action's drop table
- **THEN** the item can drop in game without any code change

#### Scenario: Add a crop purely through data
- **WHEN** a new garden crop entry is added for an existing herb item
- **THEN** it can be sown in garden plots without any code change

## ADDED Requirements

### Requirement: Farming cross-references
Content loading SHALL verify that farming references resolve: items in crop plantings and yields, upgrade costs and starting items; plot kinds in plots and crops; subskills, attributes and step actions in plot kinds; locations, actions and effect attributes in upgrades; and upgrade ids in conditions. Each build action SHALL be referenced by exactly one upgrade. Any failure SHALL fail loading.

#### Scenario: Crop yields a missing item
- **WHEN** a crop's yield table names item `crop.rye`, which is not defined
- **THEN** loading fails with an error naming the crop and the missing id `crop.rye`

#### Scenario: Shared build action
- **WHEN** two upgrades name the same build action
- **THEN** loading fails, naming both upgrades

### Requirement: Starting items and tithe in game config
The game config SHALL define the items a new game starts with (item id and count) and the harvest tithe fraction, a number from 0 to 1.

#### Scenario: Starting items applied
- **WHEN** the game config lists 8 handfuls of wheat seeds as starting items
- **THEN** a new game's inventory holds 8 handfuls of wheat seeds
