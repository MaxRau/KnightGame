## ADDED Requirements

### Requirement: NPC event messages
The Log tab SHALL show a message, naming NPCs by display name, for meeting an NPC, for each change in rapport, and for items taken and coins paid in dialogue.

#### Scenario: Rapport message
- **WHEN** a dialogue effect raises rapport with Old Wendel by 10
- **THEN** the log shows a message like "Old Wendel thinks better of you."

#### Scenario: Meeting message
- **WHEN** the player meets Ulrich for the first time
- **THEN** the log shows a message like "You meet Ulrich the Reeve."
