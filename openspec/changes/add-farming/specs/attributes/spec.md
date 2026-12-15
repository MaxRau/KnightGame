# Spec Delta

## MODIFIED Requirements

### Requirement: Effective attribute value
A core or special attribute's effective value SHALL be its base value plus the sum of all active modifiers from earned subskill level rewards, items equipped in the active loadout, active buffs and built upgrades.

#### Scenario: Sources stack additively
- **WHEN** Perception has base 5, a subskill reward of +1, an equipped companion giving +2, and an active buff of +1
- **THEN** effective Perception is 9

#### Scenario: Unequipping removes the modifier
- **WHEN** the companion giving +2 Perception is unequipped
- **THEN** effective Perception drops by 2 immediately

#### Scenario: Built upgrade adds a modifier
- **WHEN** `field_yield` has base 0 and Scarecrows (+0.2) and Fertilize Soil (+0.15) are built
- **THEN** effective `field_yield` is 0.35

### Requirement: Attributes are the only influence channel
Subskill rewards, equipment, buffs and built upgrades SHALL affect game systems only by modifying attributes. Systems such as actions and plots SHALL read attributes (and their own subskill level), not equipment, buffs or upgrades directly. Upgrades MAY additionally satisfy conditions that unlock content.

#### Scenario: Tool affects action through attribute
- **WHEN** an axe grants `woodcutting_power` +3 and the chop action reads `woodcutting_power`
- **THEN** equipping the axe changes the chop action's duration, while an action that doesn't read `woodcutting_power` is unaffected

#### Scenario: Upgrade affects growth through attribute
- **WHEN** Irrigation grants `field_growth` +1.0
- **THEN** field growth durations change, while garden growth, which reads `garden_growth`, is unaffected
