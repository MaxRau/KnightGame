# tick-engine Specification

## Purpose

Defines the game's simulation clock: how player commands and the passage of time change the game state, deterministically and independently of rendering or wall-clock time.

## Requirements

### Requirement: Tick as the unit of game time
All game time SHALL be measured in integer ticks. At 1x speed, 1000 ticks SHALL elapse per real-time second. Game rules SHALL never read wall-clock time directly.

#### Scenario: Real time converts to ticks
- **WHEN** the game runs at 1x speed for 2 real seconds
- **THEN** the simulation advances by 2000 ticks

#### Scenario: Rules ignore wall-clock time
- **WHEN** the same state is advanced by the same number of ticks on two different dates
- **THEN** both results are identical

### Requirement: Commands apply instantly
Player intents (start or stop an action, move, equip, unequip, use, delete, switch loadout, assign or release a hired hand) SHALL be applied as commands at the current tick, without consuming ticks. An invalid command SHALL be rejected with a reason and SHALL leave the state unchanged.

#### Scenario: Valid command
- **WHEN** the player issues a command to start an unlocked action at tick 5000
- **THEN** that action becomes active at tick 5000 and the tick counter is still 5000

#### Scenario: Invalid command is rejected
- **WHEN** the player issues a command to start a locked action
- **THEN** the command is rejected with a reason naming the unmet requirements
- **AND** the game state is unchanged

### Requirement: Advancing time
The engine SHALL advance the state by any non-negative number of ticks, processing every timed occurrence within that span in tick order: action completions, buff expiries, crops becoming ready and hired-hand steps completing. Occurrences at the same tick SHALL be processed in a fixed, documented order. Advancing N ticks in one call SHALL produce the same state as advancing in several smaller calls that total N.

#### Scenario: Split advance equals single advance
- **WHEN** one copy of a state is advanced 10000 ticks in one call and another copy is advanced 3000 then 7000 ticks
- **THEN** both resulting states are identical

#### Scenario: Occurrences processed in order
- **WHEN** a buff expires at tick 1500 and an action completes at tick 2000 within one advance
- **THEN** the action completion is calculated with the buff already removed

#### Scenario: Crop ready mid-advance
- **WHEN** a crop's ready tick is 600,000 and the state is advanced from 0 to 1,000,000 ticks
- **THEN** a crop-ready event stamped 600,000 is emitted, and a hired hand on that field starts harvesting at tick 600,000

### Requirement: Event-to-event advancement
Advancing a large tick span SHALL cost work proportional to the number of timed occurrences in the span, not to the number of ticks.

#### Scenario: Long idle span
- **WHEN** a state with no active action and no timed effects is advanced by 86,400,000 ticks
- **THEN** the advance completes without stepping through individual ticks

### Requirement: Deterministic randomness
All random outcomes SHALL come from a seeded random generator whose state is part of the game state. Given the same initial state, content and sequence of commands and advances, the resulting state SHALL be identical.

#### Scenario: Replay reproduces outcome
- **WHEN** a scenario is run twice from the same seed
- **THEN** both runs produce identical inventories, XP and event logs

### Requirement: Emitted events
Each command and advance SHALL return the list of game events it produced (for example item gained, XP gained, level up, action failed, action stopped, buff expired, location entered), each stamped with the tick at which it occurred.

#### Scenario: Events from an advance
- **WHEN** an advance completes an action that grants an item and a level up
- **THEN** the returned events include an item-gained event and a level-up event with the tick at which the completion happened

### Requirement: Speed multiplier
The real-time driver SHALL support a speed multiplier that scales how many ticks are advanced per real second. The multiplier SHALL NOT change the results of the simulation for a given tick count.

#### Scenario: Double speed
- **WHEN** the speed multiplier is 2 and 1 real second elapses
- **THEN** the simulation advances 2000 ticks
