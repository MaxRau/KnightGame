# Spec Delta

## MODIFIED Requirements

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
