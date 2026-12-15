## ADDED Requirements

### Requirement: Quest leaf type
A `quest` leaf SHALL name a quest and a status (`available`, `active`, `ready` or `completed`). `active` SHALL also hold for ready quests. Its label SHALL read like "Completed Land for the Willing I".

#### Scenario: Completed leaf
- **WHEN** a leaf is `{ "quest": "farm.land_1", "status": "completed" }` and that quest has been turned in
- **THEN** the leaf holds

#### Scenario: Active includes ready
- **WHEN** a leaf requires a quest to be `active` and the quest is ready
- **THEN** the leaf holds
