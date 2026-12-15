## ADDED Requirements

### Requirement: Quest content
Quests SHALL be defined in JSON files under `data/quests/`. Adding a quest with existing items, actions, locations and NPCs SHALL require only JSON changes.

#### Scenario: Add a quest purely through data
- **WHEN** a new quest file is added and an NPC option starts it
- **THEN** the quest can be accepted, progressed and turned in without any code change

### Requirement: Quest cross-references
Content loading SHALL verify that quest references resolve: giver and turn-in NPCs, the turn-in node in the turn-in NPC's dialogue, items, actions, locations and conditions in objectives, items, subskills, NPCs and flags in rewards, and quest ids in leaves and dialogue effects. The turn-in node SHALL contain an option with `turnInQuest` for that quest. Any failure SHALL fail loading.

#### Scenario: Missing turn-in option
- **WHEN** a quest's turn-in node has no option that turns it in
- **THEN** loading fails, naming the quest and the node
