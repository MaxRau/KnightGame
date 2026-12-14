# ui-event-log Specification

## Purpose

Defines the event log in the right panel, which tells the player in plain language what the simulation just did.

## Requirements

### Requirement: Event messages
The Log tab SHALL show a human-readable message for each simulation event (item gained, coins gained, level up, subskill unlocked, action failed, action stopped with reason, location entered, buff expired, item used), newest first.

#### Scenario: Drop message
- **WHEN** a successful chop grants 2 pine logs
- **THEN** the log shows a message like "+2 Pine Log"

### Requirement: Bounded and summarised
The log SHALL keep at most the 500 most recent messages. When a single advance produces more than 20 events (for example during catch-up or at high speed), they SHALL be collapsed into one summary message.

#### Scenario: High-speed collapse
- **WHEN** one advance produces 500 item-gained events
- **THEN** the log adds one summary message instead of 500 lines

### Requirement: Log is not saved
The event log SHALL NOT be part of the save. It starts empty on each page load, apart from any catch-up summary.

#### Scenario: Reload clears log
- **WHEN** the page is reloaded with no offline time
- **THEN** the log is empty
