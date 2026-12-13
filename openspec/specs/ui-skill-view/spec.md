# ui-skill-view Specification

## Purpose

Defines the skill view in the left panel: a compact outline that shows overall, per-category and per-skill completion at a glance, with detail available by expanding branches.

## Requirements

### Requirement: Collapsible outline
The skill view SHALL show a collapsible outline: overall, then the four categories (with compass labels), then skills (with Latin names where defined), then subskills. Categories and skills SHALL be collapsible independently, and the expanded state SHALL persist while switching tabs.

#### Scenario: Collapse a category
- **WHEN** the player collapses the Mechanical category
- **THEN** its skills are hidden and its completion bar remains visible

### Requirement: Rolled-up completion bars
The overall line, each category and each discovered skill SHALL show a completion bar and percentage, using the completion progress defined by the skills capability.

#### Scenario: Completion visible without expanding
- **WHEN** all categories are collapsed
- **THEN** the overall and per-category completion percentages are still visible

### Requirement: Subskill rows
Each unlocked subskill SHALL show its name, its level out of 7, and an XP bar of progress from the current level's threshold to the next level's (or "MAX" at 7). Level-reward markers SHALL show which rewards are earned and which is next. Hovering a marker shows the reward's effects.

#### Scenario: Next reward tooltip
- **WHEN** the player hovers the next-reward marker on farming
- **THEN** a tooltip shows the level it unlocks at and its effects (for example "Lv 3: +1 DEX")

### Requirement: Locked and undiscovered entries
Locked subskills of a discovered skill SHALL be listed greyed out, with their unlock requirement labels. Undiscovered skills SHALL appear only as "???" placeholders, without revealing names or subskills.

#### Scenario: Undiscovered skill
- **WHEN** no Swordplay subskill is unlocked
- **THEN** the Knightly category shows a "???" entry in its place
