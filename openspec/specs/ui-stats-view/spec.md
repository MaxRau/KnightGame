# ui-stats-view Specification

## Purpose

Defines the stats view in the left panel, which shows the player's current attributes and where their bonuses come from.

## Requirements

### Requirement: Attribute list
The stats view SHALL list the seven core attributes, then every special attribute marked visible, each with its effective value. Values SHALL update live as equipment, levels and buffs change.

#### Scenario: Live update
- **WHEN** the player equips an item granting Perception +2
- **THEN** the displayed Perception rises by 2 without reloading the view

### Requirement: Value breakdown
Hovering an attribute SHALL show its breakdown: base value, subskill rewards, equipment and buffs, with buffs showing their remaining time.

#### Scenario: Breakdown with buff
- **WHEN** Perception is 9 from base 5, rewards +1, equipment +2 and a buff +1 with 30 s left
- **THEN** the tooltip lists each source and the buff's remaining 30 s
