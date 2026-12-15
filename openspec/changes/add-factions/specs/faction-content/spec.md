## Purpose

Defines the two shipped factions, their quests and the content their ranks unlock, and the guarantees that playthrough tests check.

## ADDED Requirements

### Requirement: Wardens of the Dornwald
The game SHALL ship the Wardens of the Dornwald with four ranks (Beater, Huntsman, Forester, Warden), joined and promoted through Old Wendel. Joining SHALL require completing Snares and Patience. Rank rewards SHALL favour Perception and hunting-related attributes.

#### Scenario: Join the Wardens
- **WHEN** Snares and Patience is completed and the player asks Wendel to join
- **THEN** the player becomes a Beater of the Wardens

### Requirement: Wardens unlocks
The exit from King's Steps to the White Ruins SHALL require Wardens membership, and a new Hunting → Falconry subskill SHALL unlock at rank Huntsman with a Fly the Hawk action at Hart's Run.

#### Scenario: Falconry at Huntsman
- **WHEN** the player is promoted to Huntsman of the Wardens
- **THEN** Falconry becomes unlocked and Fly the Hawk is available at Hart's Run

#### Scenario: Ruins gated
- **WHEN** the player isn't a Warden member
- **THEN** travel from King's Steps to the White Ruins is locked, showing the membership requirement

### Requirement: Charcoal-burners' Fellowship
The game SHALL ship the Charcoal-burners' Fellowship with four ranks, joined and promoted through Marthe. Joining SHALL require completing Wood for the Kiln. Rank rewards SHALL favour woodcutting and Endurance.

#### Scenario: Join the Fellowship
- **WHEN** Wood for the Kiln is completed and the player asks Marthe to join
- **THEN** the player becomes a member at the Fellowship's first rank

### Requirement: Fellowship unlocks
Charcoaler's Glade SHALL offer a Make Charcoal action, consuming wood and producing a new charcoal material, unlocked at the Fellowship's second rank.

#### Scenario: Make Charcoal
- **WHEN** the player holds the Fellowship's second rank and owns wood
- **THEN** Make Charcoal can be started at Charcoaler's Glade

### Requirement: Faction quests
Each faction SHALL offer two quests gated by membership rank, each rewarding reputation, so that every rank is reachable with shipped content.

#### Scenario: Reach top rank
- **WHEN** the factions scenario completes all Wardens quests and meets the rank conditions
- **THEN** the player can be promoted to Warden
