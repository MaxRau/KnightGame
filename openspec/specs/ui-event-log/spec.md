# ui-event-log Specification

## Purpose

Defines the event log in the right panel, which tells the player in plain language what the simulation just did.

## Requirements

### Requirement: Event messages
The Log tab SHALL show a human-readable message for each simulation event, newest first. Messages SHALL name plots, crops and upgrades by their display names. The events covered are:
- item gained, coins gained, level up, subskill unlocked, item used
- action failed, action stopped with reason, location entered, buff expired
- crop sown, crop ready, upgrade built, hired hand idle
- the tithe, phrased as the Count's reeve taking his share, with amounts taken and kept

#### Scenario: Drop message
- **WHEN** a successful chop grants 2 pine logs
- **THEN** the log shows a message like "+2 Pine Log"

#### Scenario: Tithe message
- **WHEN** a wheat harvest pays a tithe of 27 wheat grain and 18 straw and the player keeps 3 and 2
- **THEN** the log shows a message like "The Count's reeve takes 27 Wheat Grain and 18 Straw. You keep 3 Wheat Grain and 2 Straw."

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

### Requirement: NPC event messages
The Log tab SHALL show a message, naming NPCs by display name, for meeting an NPC, for each change in rapport, and for items taken and coins paid in dialogue.

#### Scenario: Rapport message
- **WHEN** a dialogue effect raises rapport with Old Wendel by 10
- **THEN** the log shows a message like "Old Wendel thinks better of you."

#### Scenario: Meeting message
- **WHEN** the player meets Ulrich for the first time
- **THEN** the log shows a message like "You meet Ulrich the Reeve."

### Requirement: Quest event messages
The Log tab SHALL show a message, naming quests by display name, when a quest is started, an objective is met, a quest becomes ready, a quest is completed, and a quest is abandoned.

#### Scenario: Ready message
- **WHEN** the last objective of Land for the Willing I is met
- **THEN** the log shows a message like "Land for the Willing I is ready to turn in to Ulrich the Reeve."
