# actions Specification

## Purpose

Defines actions, the player's main repeating activities: how they are described in data, when they are available, how long they take, whether they succeed, and what they award. Actions are how time turns into progression and items.

## Requirements

### Requirement: Action definition
Each action SHALL be defined in content with an id, name, description, a primary subskill, an optional unlock condition, a duration specification, a success specification, XP awards (subskill id and amount), and an optional drop table.

#### Scenario: Action authored in data
- **WHEN** a new action entry is added and listed by a location
- **THEN** the action is offered at that location without code changes

### Requirement: Availability
An action offered at the current location SHALL be locked if its own unlock condition, or the location's condition for it, does not hold. Its unmet and met condition labels SHALL be reported. Starting a locked action SHALL be rejected.

#### Scenario: Locked action reports requirements
- **WHEN** an action requires Hunting tracking level 1 and the player has tracking at level 0
- **THEN** the action is reported as locked, with "Tracking level 1" unmet

### Requirement: Single active action
At most one action SHALL be active at a time. Starting an action while another is active SHALL replace it, and the replaced action's progress SHALL be lost. The player SHALL be able to stop the active action.

#### Scenario: Replace active action
- **WHEN** till is active at 50% progress and the player starts weed
- **THEN** weed is active at 0 progress and till is no longer active

### Requirement: Repeating loop
A non-move action SHALL repeat automatically after each completion, until it is stopped, replaced, the player leaves the location, the action becomes locked, or a one-shot action finishes its work. When it stops for a reason other than a player command, an action-stopped event with the reason SHALL be emitted.

#### Scenario: Continuous loop
- **WHEN** an action with duration 2000 is started and 9000 ticks pass
- **THEN** it completes 4 times and is at 1000 of 2000 progress on its fifth loop

#### Scenario: Loop ends when locked
- **WHEN** an action's unlock condition stops holding between loops
- **THEN** the action does not start another loop and an action-stopped event is emitted

### Requirement: Duration formula
An action's duration SHALL be `baseTicks / (1 + Σ(weight × effective attribute) + subskill level × perLevel) / (1 + Σ(multiplier weight × effective attribute))`, rounded to a whole tick, minimum 1. Weights, multiplier weights and `perLevel` come from the action's content; multiplier weights default to none. The level is that of the action's primary subskill. Duration SHALL be recalculated at the start of each loop.

#### Scenario: Faster with attributes
- **WHEN** baseTicks is 3000, Strength weight 0.01, effective Strength 10, perLevel 0.05, and subskill level 2
- **THEN** the loop duration is round(3000 / 1.2) = 2500 ticks

#### Scenario: Multiplier halves duration
- **WHEN** the same action also has multiplier weight 1 on `till_speed` and effective `till_speed` is 1
- **THEN** the loop duration is round(3000 / 1.2 / 2) = 1250 ticks

#### Scenario: Mid-loop change waits
- **WHEN** an attribute rises in the middle of a loop
- **THEN** the current loop's duration is unchanged, and the next loop uses the new value

### Requirement: Success formula
Each completion SHALL roll for success, with probability `clamp(base + Σ(weight × effective attribute) + subskill level × perLevel, min, max)`, all values taken from the action's content.

#### Scenario: Clamped chance
- **WHEN** the formula gives 1.3 and the action's max is 0.98
- **THEN** the success chance is 0.98

### Requirement: XP award
On success, each listed subskill SHALL gain its full XP amount. On failure, it SHALL gain 25% of it, rounded down. A failed completion SHALL emit an action-failed event.

#### Scenario: Failure XP
- **WHEN** an action awards 20 farming XP and the roll fails
- **THEN** farming gains 5 XP and no drops are rolled

### Requirement: Drop tables
On success only, each drop-table entry SHALL be rolled independently with its own chance. When it hits, it SHALL grant a uniformly random quantity between its `min` and `max`, inclusive. An entry may grant an item or coins. The drop table SHALL be available for display with its chances.

#### Scenario: Independent rolls
- **WHEN** a table has pine logs at chance 1.0 (1-2) and bird egg at chance 0.02 (1)
- **THEN** every success grants 1 or 2 pine logs, and independently a bird egg 2% of the time

### Requirement: Progress reporting
The game SHALL report the active action's id, elapsed ticks in the current loop, and the current loop's total duration, so that progress can be displayed.

#### Scenario: Progress fraction
- **WHEN** a 2000-tick loop has run 500 ticks
- **THEN** the reported progress is 500 of 2000

### Requirement: One-shot actions
A one-shot action SHALL stop after its first successful completion, emitting an action-stopped event with the reason "done". One-shot actions are plot steps that change their plot's stage, and upgrade builds. A failed completion of a one-shot action SHALL start another loop.

#### Scenario: One-shot step finishes
- **WHEN** Prepare on Field 1 completes successfully
- **THEN** no action is active and an action-stopped event with reason "done" is emitted

#### Scenario: One-shot step retries after failure
- **WHEN** Prepare on Field 1 completes but fails its success roll
- **THEN** Field 1 is still unprepared and Prepare starts another loop

### Requirement: Targeted actions
An action MAY require a target: plot step actions require a plot, and sowing also requires a crop. Starting an action SHALL carry its target. A missing or invalid target SHALL be rejected. Starting the same action on a different target SHALL count as starting a different action. Progress reporting SHALL include the active action's target.

#### Scenario: Missing target
- **WHEN** the player starts the field Prepare action without naming a plot
- **THEN** the command is rejected

#### Scenario: Progress names the plot
- **WHEN** Tend is active on Field 2
- **THEN** the reported progress names the Tend action and Field 2
