# game-data Specification

## Purpose

Defines how game content (skills, items, actions, locations and global tuning) is authored as JSON files in a data directory and turned into validated, read-only content, so that content can be added without code changes.

## Requirements

### Requirement: Content lives in JSON data files
All game content SHALL be defined in JSON files under the `data/` directory, separated by content type (skills, items, actions, locations, and global tuning such as the XP table). Adding a new skill, subskill, item, action or location SHALL require only JSON changes.

#### Scenario: Add an item purely through data
- **WHEN** a new item entry is added to the items data and referenced by an action's drop table
- **THEN** the item can drop in game without any code change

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
