## ADDED Requirements

### Requirement: NPC content
NPCs SHALL be defined in JSON files under `data/npcs/`, and locations SHALL be able to list NPCs. Adding an NPC with its dialogue and placing it at a location SHALL require only JSON changes.

#### Scenario: Add an NPC purely through data
- **WHEN** a new NPC file is added and a location lists the NPC
- **THEN** the NPC appears there and can be talked to without any code change

### Requirement: NPC cross-references
Content loading SHALL verify that NPC references resolve: NPC ids in locations and in `met`/`affinity` leaves; greeting and next-node ids within the NPC's own dialogue; and items, flags, subskills and NPCs named in dialogue effects. Option ids SHALL be unique within an NPC, and the last greeting SHALL have no condition. Any failure SHALL fail loading.

#### Scenario: Dangling next node
- **WHEN** an option's next node is `ask_bears`, which the NPC doesn't define
- **THEN** loading fails, naming the NPC, the option and the missing node

#### Scenario: Unknown NPC at a location
- **WHEN** a location lists NPC `forest.hermit`, which is not defined
- **THEN** loading fails, naming the location and the missing id
