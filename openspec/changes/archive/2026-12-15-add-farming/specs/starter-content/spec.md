# Spec Delta

## MODIFIED Requirements

### Requirement: Start at the Farm
A new game SHALL start at the Farm, with Herbalism → Farming unlocked at level 0, no coins, and an inventory holding only 8 handfuls of wheat seeds.

#### Scenario: New game
- **WHEN** a new game starts
- **THEN** the player is at the Farm, Farming is unlocked at level 0, and the inventory holds only 8 handfuls of wheat seeds

### Requirement: Farm actions
Kleinacker Field SHALL offer its fields' step actions (Prepare, Sow, Tend, Harvest), all awarding Farming XP, with Field 1 workable from the start. It SHALL offer no other repeating farm actions. Prepare SHALL be able to drop earthworms and, rarely, stone.

#### Scenario: Tilling progresses Farming
- **WHEN** the player prepares and sows Field 1 and tends it until it is ready
- **THEN** Farming has gained XP

### Requirement: Subskill rewards
Farming, Tracking and Woodcutting SHALL each grant attribute rewards at defined levels: Farming at every level from 1 to 7, Woodcutting at levels 1, 3, 5 and 7, and Tracking at levels 1, 4 and 7.

#### Scenario: Farming reward
- **WHEN** Farming reaches level 1
- **THEN** the level-1 Strength reward is applied

### Requirement: Happy-path playthrough
The happy-path scenario SHALL, from a fixed seed and within bounded ticks:
- reach Farming 2 by working Field 1
- travel to the Forest
- obtain a Sorrel, by foraging at the Forest Outskirts or from tending
- obtain and equip a Sparrowhawk
- level Woodcutting
- return to the Farm
- use a Sorrel

#### Scenario: Happy path passes
- **WHEN** the test suite runs
- **THEN** the happy-path scenario completes all steps within its tick limits

## REMOVED Requirements

### Requirement: Weeding finds herbs
**Reason**: The Weed action is removed; weeding is now part of Tend, and Tend's rare drops include Sorrel and Feverfew.
**Migration**: See farming-content's "Field step actions" requirement, whose scenario guarantees both herbs can be obtained by tending.
