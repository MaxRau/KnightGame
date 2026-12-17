## ADDED Requirements

### Requirement: Quest dialogue effects
Dialogue options SHALL support a `startQuest` effect, which starts an available quest, and a `turnInQuest` effect, which turns in a ready quest. An option with `startQuest` SHALL be locked unless the quest is available, and an option with `turnInQuest` SHALL be locked unless the quest is ready; their requirement labels SHALL name the quest.

#### Scenario: Accept a quest
- **WHEN** the player chooses Ulrich's option with `startQuest` for an available quest
- **THEN** the quest becomes active and a quest-started event is emitted

#### Scenario: Turn-in option locked
- **WHEN** the quest is active but not ready
- **THEN** the turn-in option is shown locked, listing the quest as not ready
