# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
