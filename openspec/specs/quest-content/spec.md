# quest-content Specification

## Purpose

Defines the shipped quests and their guarantees: Ulrich's land chain for Fields 5–8, Wendel's Trapping quest, and Marthe's kiln errand.

## Requirements

### Requirement: Land for the Willing
Ulrich SHALL give a chain of four quests, Land for the Willing I–IV, each available only after the previous one is completed, and the first after Farming level 3. The objectives SHALL use farm, forest and riverbank output, including at least one delivery of wheat grain. Quest IV SHALL also require Friendly affinity with Ulrich.

#### Scenario: Chain order
- **WHEN** Land for the Willing I is completed and II hasn't been started
- **THEN** II is available, and III and IV are locked

### Requirement: Snares and Patience
Old Wendel SHALL give a quest, available once he is met and Tracking is level 2, whose objectives involve the forest's game and Hart's Run, and whose reward unlocks Hunting → Trapping.

#### Scenario: Trapping unlocked by quest
- **WHEN** Snares and Patience is turned in
- **THEN** Trapping is unlocked and Set Snares becomes available at Trapper's Hut

### Requirement: Trapping subskill
Hunting SHALL gain a Trapping subskill whose only unlock is the Snares and Patience reward, and a Set Snares action at Trapper's Hut that trains Trapping and drops pelts and feathers.

#### Scenario: Locked before the quest
- **WHEN** Snares and Patience isn't completed
- **THEN** Trapping is locked and Set Snares is locked

### Requirement: Wood for the Kiln
Marthe SHALL give a quest to deliver wood, rewarding coins, rapport with her and Persuasion XP.

#### Scenario: Deliver wood
- **WHEN** the player turns in Wood for the Kiln
- **THEN** the wood is removed, and the player gains coins, rapport with Marthe and Persuasion XP

### Requirement: Quests are completable
Every shipped quest SHALL be completable from a new game using only shipped content, and the farming happy path SHALL be able to unlock Field 5 through Ulrich's first quest.

#### Scenario: Scenario run
- **WHEN** the quests scenario file runs from a new game
- **THEN** Land for the Willing I is completed and Field 5 is unlocked within its tick limit
