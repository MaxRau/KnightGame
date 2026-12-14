# starter-content Specification

## Purpose

Defines the first playable slice of content (the Farm and the Forest): the progression guarantees the happy-path playthrough checks, and the contract that later content builds on.

## Requirements

### Requirement: Start at the Farm
A new game SHALL start at the Farm, with Herbalism → Farming unlocked at level 0 and no items or coins.

#### Scenario: New game
- **WHEN** a new game starts
- **THEN** the player is at the Farm, Farming is unlocked at level 0, and the inventory is empty

### Requirement: Farm actions
The Farm SHALL offer Till and Weed, both unlocked from the start and both awarding Farming XP. Till SHALL be able to drop coins and earthworms.

#### Scenario: Tilling progresses Farming
- **WHEN** the player tills until 10 completions
- **THEN** Farming has gained XP

### Requirement: Weeding finds herbs
Weed SHALL drop weeds on success, and SHALL independently have a chance of dropping each of at least two valuable herb varieties: Sorrel (a consumable) and Feverfew (a material of higher rarity).

#### Scenario: Both herbs obtainable
- **WHEN** the player weeds for long enough
- **THEN** both Sorrel and Feverfew are eventually obtained

### Requirement: Sorrel buff
Using Sorrel SHALL apply a timed Perception buff.

#### Scenario: Use Sorrel
- **WHEN** the player uses a Sorrel
- **THEN** effective Perception increases until the buff expires

### Requirement: Gated route to the Forest
The Farm SHALL have an exit to the Forest that is locked until Farming reaches level 2. The Forest SHALL have an ungated exit back to the Farm.

#### Scenario: Gate enforced
- **WHEN** Farming is level 1 and the player tries to travel to the Forest
- **THEN** the move is rejected, reporting "Farming level 2" as unmet

#### Scenario: Gate opened
- **WHEN** Farming reaches level 2
- **THEN** the player can travel to the Forest

### Requirement: Forest subskills unlock on arrival
Hunting → Tracking and Silvestria → Woodcutting SHALL unlock when the Forest is first visited.

#### Scenario: First arrival
- **WHEN** the player arrives in the Forest for the first time
- **THEN** Tracking and Woodcutting are unlocked at level 0

### Requirement: Forest actions
The Forest SHALL offer Hunt, awarding Tracking XP and dropping game items, and Chop, awarding Woodcutting XP and dropping pine logs, with occasional other forestry items (branches, bird eggs, mushrooms).

#### Scenario: Chopping yields logs
- **WHEN** chop completes successfully
- **THEN** the player gains at least one pine log

### Requirement: Sparrowhawk
Hunt SHALL have a small chance (at most 2% per success) of dropping a Sparrowhawk. The Sparrowhawk SHALL be an equipment item for the Animal Companion slot that raises Perception and `hunting_power`. Hunt's success chance SHALL increase with `hunting_power`.

#### Scenario: Equip the Sparrowhawk
- **WHEN** the player owns a Sparrowhawk and equips it
- **THEN** it occupies the Animal Companion slot, and Hunt's success chance rises

### Requirement: Subskill rewards
Farming, Tracking and Woodcutting SHALL each grant attribute rewards at defined levels: Farming and Woodcutting at levels 1, 3, 5 and 7, and Tracking at levels 1, 4 and 7.

#### Scenario: Farming reward
- **WHEN** Farming reaches level 1
- **THEN** the level-1 attribute reward is applied

### Requirement: Happy-path playthrough
The happy-path scenario SHALL, from a fixed seed and within bounded ticks:
- reach Farming 2
- travel to the Forest
- obtain and equip a Sparrowhawk
- obtain both herbs
- level Woodcutting
- return to the Farm
- use a Sorrel

#### Scenario: Happy path passes
- **WHEN** the test suite runs
- **THEN** the happy-path scenario completes all steps within its tick limits
