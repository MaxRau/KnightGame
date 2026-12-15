# npc-content Specification

## Purpose

Defines the shipped NPCs of stage 2's first slice and the guarantees the rest of the game relies on: who lives where, what talking to them offers, and the Persuasion subskill.

## Requirements

### Requirement: Starter NPCs
The game SHALL ship three NPCs: Ulrich the reeve at Kleinacker Field, Old Wendel the trapper at Trapper's Hut, and Marthe the charcoal-burner at Charcoaler's Glade. Each SHALL have a first-meeting greeting, a later greeting, at least two lore topics about the setting, and a farewell.

#### Scenario: Meet the reeve
- **WHEN** a new game opens a conversation with Ulrich at Kleinacker Field
- **THEN** the conversation opens at his first-meeting greeting

### Requirement: Gifts build rapport
Wendel and Marthe SHALL each offer a once-only gift option that takes items obtainable in their part of the forest and raises rapport with them.

#### Scenario: Gift to Marthe
- **WHEN** the player owns enough of the requested wood and chooses Marthe's gift option
- **THEN** the items are taken, rapport with Marthe rises, and the option is gone

### Requirement: Affinity-gated topic
Each starter NPC SHALL have at least one option that requires a minimum affinity reachable by a player who has given their gift.

#### Scenario: Reachable gate
- **WHEN** the player has met Wendel, given his gift and has base Charisma
- **THEN** Wendel's affinity-gated option is unlocked

### Requirement: Persuasion subskill
Rhetoric SHALL gain a Persuasion subskill, unlocked on meeting any NPC. Persuasive once-only options of the starter NPCs SHALL grant Persuasion XP. Persuasion's level rewards SHALL raise `npc_affinity`, and SHALL raise Charisma at levels 3 and 7.

#### Scenario: Persuasion unlocks
- **WHEN** the player meets Ulrich for the first time
- **THEN** Rhetoric → Persuasion becomes unlocked at level 0 and Rhetoric is discovered

#### Scenario: Persuasion raises affinity
- **WHEN** Persuasion reaches a level whose reward is `npc_affinity` +3
- **THEN** every NPC's affinity rises by 3 (before clamping)
