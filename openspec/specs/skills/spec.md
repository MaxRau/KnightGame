# skills Specification

## Purpose

Defines the skill hierarchy (categories, skills and levelled subskills), how XP turns into levels, and how levels grant rewards. This is the game's main progression path.

## Requirements

### Requirement: Three-level skill hierarchy
Skills SHALL be organised as categories, then skills, then subskills. There SHALL be four categories: Knightly, Scholarly, Mechanical and Sundry, each mapped to a compass direction (N, S, E, W) for later tree display. Each skill belongs to exactly one category, and each subskill to exactly one skill. Skills and subskills SHALL have display names and MAY have a Latin name.

#### Scenario: Subskill resolves to its category
- **WHEN** the subskill `herbalism.farming` is looked up
- **THEN** its skill is Herbalism (Latin Agricultura) and its category is Mechanical

### Requirement: Subskill levels 0-7
Each subskill SHALL have a level from 0 to 7. A subskill SHALL be at level 0 with 0 XP when first unlocked. Level 7 is the maximum, and further XP SHALL NOT raise the level.

#### Scenario: Maximum level
- **WHEN** a level-7 subskill gains XP
- **THEN** its level stays 7

### Requirement: Data-driven XP thresholds
The XP needed for each level SHALL be defined in content as a global table of cumulative thresholds for levels 1-7. A subskill MAY override the table. A subskill's level SHALL be the highest level whose threshold its XP meets.

#### Scenario: Level up from XP
- **WHEN** the global threshold for level 2 is 300, and a subskill at 290 XP gains 20 XP
- **THEN** the subskill becomes level 2 and a level-up event is emitted

#### Scenario: Multiple levels at once
- **WHEN** a single XP gain crosses the thresholds for levels 2 and 3
- **THEN** the subskill becomes level 3, and level-up events and rewards are applied for both levels

### Requirement: Level rewards
A subskill SHALL define rewards for chosen levels. Each reward is a list of effects: an attribute modifier (core or special) or setting a flag. Rewards for a level SHALL apply when that level is reached and SHALL remain for as long as the level is held.

#### Scenario: Attribute reward
- **WHEN** farming defines a level-3 reward of Dexterity +1 and farming reaches level 3
- **THEN** effective Dexterity increases by 1

### Requirement: Subskill unlocking
A subskill MAY define an unlock condition. A subskill whose condition holds SHALL become unlocked at level 0. A locked subskill SHALL NOT gain XP. Its unlock condition labels SHALL be available for display. Unlocking SHALL be checked whenever state changes could satisfy it.

#### Scenario: Locked subskill gains no XP
- **WHEN** an action would award XP to a locked subskill
- **THEN** that subskill's XP is unchanged

#### Scenario: Unlock on condition met
- **WHEN** falconry requires tracking level 3 and tracking reaches level 3
- **THEN** falconry becomes unlocked at level 0 and a subskill-unlocked event is emitted

### Requirement: Discovery state
Each skill SHALL be either discovered (at least one of its subskills is unlocked) or undiscovered. Undiscovered skills SHALL be identifiable, so that the UI can show them as unknown placeholders.

#### Scenario: Undiscovered skill
- **WHEN** no subskill of Swordplay is unlocked
- **THEN** Swordplay is reported as undiscovered

### Requirement: Completion progress
The game SHALL report completion progress for each skill, each category and overall: the sum of current levels divided by the sum of maximum levels, over unlocked subskills only, so hidden subskills are not revealed.

#### Scenario: Skill completion
- **WHEN** a skill has two unlocked subskills at levels 3 and 1
- **THEN** its completion is 4/14
