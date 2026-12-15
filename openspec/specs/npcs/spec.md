# npcs Specification

## Purpose

Defines non-player characters: who they are, where they can be found, when the player can talk to them, and how much they like the player.

## Requirements

### Requirement: NPC definition
Each NPC SHALL have an id, a name, a short description, a base affinity from 0 to 100, an optional talk condition and a dialogue. NPC names and descriptions SHALL be display text.

#### Scenario: NPC loaded from data
- **WHEN** content defines an NPC `forest.wendel` named "Old Wendel" with base affinity 40
- **THEN** the NPC can be looked up by id with that name and base affinity

### Requirement: Locations host NPCs
A location SHALL be able to list NPCs present there, each with an optional presence condition. An NPC SHALL be present at a location when that location lists it and its presence condition holds. An NPC MAY be listed by several locations.

#### Scenario: NPC present
- **WHEN** Trapper's Hut lists Old Wendel with no presence condition and the player is at Trapper's Hut
- **THEN** Old Wendel is reported as present

#### Scenario: Presence condition unmet
- **WHEN** a location lists an NPC with presence condition `{ "flag": "fair_day" }` and the flag is unset
- **THEN** the NPC is not present there

### Requirement: Talk condition
An NPC's talk condition SHALL gate starting a conversation. A present NPC whose talk condition doesn't hold SHALL be reported as present but locked, with its requirement labels marked met or unmet.

#### Scenario: Locked NPC
- **WHEN** a present NPC requires Persuasion level 2 to talk and Persuasion is level 1
- **THEN** the NPC is reported as locked, with "Persuasion level 2" unmet

### Requirement: Met status
An NPC SHALL be marked met the first time the player opens a conversation with it, emitting an NPC-met event once. Met status SHALL be saved.

#### Scenario: First conversation
- **WHEN** the player opens a conversation with Ulrich for the first time
- **THEN** Ulrich is marked met and one NPC-met event is emitted

#### Scenario: Second conversation
- **WHEN** the player opens a conversation with Ulrich again
- **THEN** no NPC-met event is emitted

### Requirement: Rapport
The game SHALL keep a rapport value per NPC, starting at 0 and clamped to the range -50 to 50. Rapport SHALL change only through effects (for example dialogue effects), each emitting a rapport-changed event naming the NPC and the change actually applied.

#### Scenario: Rapport clamp
- **WHEN** rapport with an NPC is 45 and an effect adds 10
- **THEN** rapport becomes 50 and the event reports a change of +5

### Requirement: Affinity
An NPC's affinity toward the player SHALL be its base affinity plus rapport, plus 2 × (effective Charisma − 5), plus the effective `npc_affinity` attribute, clamped to 0–100. Affinity SHALL be reported with a tier: Wary (0–19), Cool (20–39), Neutral (40–59), Friendly (60–79) or Devoted (80–100).

#### Scenario: Affinity from sources
- **WHEN** an NPC has base affinity 40, rapport 10, Charisma is 7 and `npc_affinity` is 5
- **THEN** affinity is 59, tier Neutral

#### Scenario: Clamped affinity
- **WHEN** the sum of an NPC's affinity sources is 112
- **THEN** affinity is 100, tier Devoted

### Requirement: NPC query
The game SHALL report the NPCs present at the current location, each with name, met status, affinity and tier, and lock status with requirement labels.

#### Scenario: People at the field
- **WHEN** the player is at Kleinacker Field and has never talked to Ulrich
- **THEN** the report lists Ulrich as present, unlocked, not met, with his affinity and tier
