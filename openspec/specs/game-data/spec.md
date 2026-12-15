# game-data Specification

## Purpose

Defines how game content (skills, items, actions, locations and global tuning) is authored as JSON files in a data directory and turned into validated, read-only content, so that content can be added without code changes.

## Requirements

### Requirement: Content lives in JSON data files
All game content SHALL be defined in JSON files under the `data/` directory, separated by content type: skills, items, actions, locations, crops, plots and plot kinds, upgrades, and global tuning such as the XP table and game config. Adding a new skill, subskill, item, action, location, crop, plot or upgrade SHALL require only JSON changes.

#### Scenario: Add an item purely through data
- **WHEN** a new item entry is added to the items data and referenced by an action's drop table
- **THEN** the item can drop in game without any code change

#### Scenario: Add a crop purely through data
- **WHEN** a new garden crop entry is added for an existing herb item
- **THEN** it can be sown in garden plots without any code change

### Requirement: Every content entry has a stable unique id
Every content entry SHALL have a string id that is unique within its content type. Ids SHALL be namespaced with dots where helpful (for example `herbalism.farming`). Saves and conditions SHALL refer to content only by id.

#### Scenario: Duplicate id rejected
- **WHEN** two item entries share the id `herb.sorrel`
- **THEN** content loading fails with an error naming the duplicate id and both sources

### Requirement: Schema validation at load
Each content entry SHALL be validated against the schema for its content type when content is loaded. Invalid content SHALL fail loading with an error that identifies the file, the entry id and the offending field.

#### Scenario: Invalid field
- **WHEN** an action defines `durationTicks` as a negative number
- **THEN** loading fails with an error naming the action id and the `durationTicks` field

### Requirement: Cross-reference checking
Content loading SHALL verify that every reference resolves: item ids in drop tables, subskill ids in XP awards and conditions, attribute ids, location ids in exits and action availability, and action ids in locations. Any unresolved reference SHALL fail loading.

#### Scenario: Dangling reference
- **WHEN** an exit points to location `swamp`, which is not defined
- **THEN** loading fails with an error naming the exit's location and the missing id `swamp`

### Requirement: Content is immutable at runtime
Loaded content SHALL be read-only during play. Everything that changes during play SHALL live in the game state, not in content.

#### Scenario: State does not duplicate content
- **WHEN** the game state is serialised
- **THEN** it contains content ids and player progress but no copies of content definitions

### Requirement: All shipped content is validated by the test suite
The automated test suite SHALL load and validate the complete `data/` directory, so that content errors fail the build.

#### Scenario: Broken content fails tests
- **WHEN** a content file with a dangling reference is committed
- **THEN** the test suite fails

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

### Requirement: NPC content
NPCs SHALL be defined in JSON files under `data/npcs/`, and locations SHALL be able to list NPCs. Adding an NPC with its dialogue and placing it at a location SHALL require only JSON changes.

#### Scenario: Add an NPC purely through data
- **WHEN** a new NPC file is added and a location lists the NPC
- **THEN** the NPC appears there and can be talked to without any code change

### Requirement: NPC cross-references
Content loading SHALL verify that NPC references resolve: NPC ids in locations and in `met`/`affinity` leaves; greeting and next-node ids within the NPC's own dialogue; and items, flags, subskills and NPCs named in dialogue effects. Option ids SHALL be unique within an NPC, and the last greeting SHALL have no condition. Any failure SHALL fail loading.

#### Scenario: Dangling next node
- **WHEN** an option's next node is `ask_bears`, which the NPC doesn't define
- **THEN** loading fails, naming the NPC, the option and the missing node

#### Scenario: Unknown NPC at a location
- **WHEN** a location lists NPC `forest.hermit`, which is not defined
- **THEN** loading fails, naming the location and the missing id

### Requirement: Quest content
Quests SHALL be defined in JSON files under `data/quests/`. Adding a quest with existing items, actions, locations and NPCs SHALL require only JSON changes.

#### Scenario: Add a quest purely through data
- **WHEN** a new quest file is added and an NPC option starts it
- **THEN** the quest can be accepted, progressed and turned in without any code change

### Requirement: Quest cross-references
Content loading SHALL verify that quest references resolve: giver and turn-in NPCs, the turn-in node in the turn-in NPC's dialogue, items, actions, locations and conditions in objectives, items, subskills, NPCs and flags in rewards, and quest ids in leaves and dialogue effects. The turn-in node SHALL contain an option with `turnInQuest` for that quest. Any failure SHALL fail loading.

#### Scenario: Missing turn-in option
- **WHEN** a quest's turn-in node has no option that turns it in
- **THEN** loading fails, naming the quest and the node
