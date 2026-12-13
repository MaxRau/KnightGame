# locations Specification

## Purpose

Defines the world map as a graph of locations: where the player is, what each location offers, how the player moves between locations, and fast travel to previously visited places.

## Requirements

### Requirement: Location definition
Each location SHALL have an id, name, description and optional visual theme (background and border style hints). It SHALL also list the actions available there, each with an optional location-specific unlock condition, and its exits.

#### Scenario: Location lists its actions
- **WHEN** the player is at a location that lists `farm.till` and `farm.weed`
- **THEN** exactly those actions, plus moves for its exits, are offered there

### Requirement: Single current location
The player SHALL be at exactly one location at any time. A new game SHALL start at the location designated as the start in content, which SHALL be marked visited.

#### Scenario: New game location
- **WHEN** a new game starts
- **THEN** the player is at the content's start location and it is marked visited

### Requirement: Exits generate move actions
Each exit SHALL name a destination location, a travel duration in ticks, and an optional unlock condition. Each exit SHALL be offered as a move action at its source location without a separate action definition. A move SHALL take exactly its travel duration, always succeed, and award no XP. A completed move SHALL set the current location to the destination, mark it visited, emit a location-entered event, and leave the player idle.

#### Scenario: Locked move
- **WHEN** the exit from farm to forest requires farming level 2 and farming is level 1
- **THEN** the move is offered but locked, reporting "Farming level 2" as unmet

#### Scenario: Completing a move
- **WHEN** a move to the forest with travel duration 3000 is started and 3000 ticks pass
- **THEN** the player is in the forest, the forest is marked visited, and no action is active

### Requirement: Actions are only usable at their location
An action SHALL only be startable while the player is at a location that lists it. Moving away SHALL stop the active action.

#### Scenario: Action elsewhere
- **WHEN** the player is in the forest and tries to start `farm.till`
- **THEN** the command is rejected

### Requirement: Fast travel
The player SHALL be able to fast travel to any visited location. Fast travel SHALL take the route with the lowest total travel duration, using only unlocked exits between visited locations, and SHALL perform it as a sequence of moves. If there is no such route, the command SHALL be rejected.

#### Scenario: Multi-hop travel
- **WHEN** the player is at A, has visited B and C, and the only unlocked route is A to B to C
- **THEN** fast travel to C moves through B and arrives at C after the sum of both travel durations

#### Scenario: Unreachable destination
- **WHEN** every route to a visited location passes through an exit that is now locked
- **THEN** fast travel to it is rejected

### Requirement: Known places list
The game SHALL report all visited locations, and for each one whether fast travel to it is currently possible, along with its total travel duration.

#### Scenario: Known places
- **WHEN** the player has visited farm and forest and is at the farm
- **THEN** the known places list includes the forest with its travel duration and the farm marked as current
