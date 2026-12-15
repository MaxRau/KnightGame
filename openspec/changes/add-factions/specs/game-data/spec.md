## ADDED Requirements

### Requirement: Faction content
Factions SHALL be defined in JSON files under `data/factions/`. Adding a faction, its ranks and its rewards SHALL require only JSON changes.

#### Scenario: Add a faction purely through data
- **WHEN** a new faction file is added and an NPC option lets the player join it
- **THEN** the faction can be joined and appears in the Factions tab without any code change

### Requirement: Faction cross-references
Content loading SHALL verify that faction references resolve: faction ids on NPCs, in leaves, effects and rewards; rank ids in leaves, unique within their faction; and attributes and flags in rank rewards. Rank reputation thresholds SHALL not decrease from one rank to the next. Any failure SHALL fail loading.

#### Scenario: Unknown rank
- **WHEN** a leaf names rank `wardens.ranger`, which the Wardens don't define
- **THEN** loading fails, naming the leaf's owner and the missing rank
