# quests Specification

## Purpose

Defines quests: short-term goals given by NPCs, what they ask of the player, how progress is tracked, and the rewards for completing them.

## Requirements

### Requirement: Quest definition
Each quest SHALL have an id, a name, a description, a giver NPC, a turn-in NPC and dialogue node (by default the giver), an optional offer condition, one or more objectives, and a list of rewards. Quest names, descriptions and objective labels SHALL be display text.

#### Scenario: Quest loaded from data
- **WHEN** content defines quest `farm.land_1` given by Ulrich
- **THEN** the quest can be looked up by id with its giver, objectives and rewards

### Requirement: Quest lifecycle
A quest SHALL be locked while its offer condition doesn't hold, available when it does and the quest hasn't been started, active once started, ready while active with every objective met, and completed once turned in. A completed quest SHALL stay completed. Only available quests SHALL be startable and only ready quests SHALL be turned in.

#### Scenario: Becomes available
- **WHEN** Ulrich's first quest requires Farming level 3 and Farming reaches level 3
- **THEN** the quest becomes available

#### Scenario: Not ready
- **WHEN** an active quest has an unmet objective and the player tries to turn it in
- **THEN** the turn-in is rejected and the quest stays active

### Requirement: Item objectives
An item objective SHALL name an item and a count, and SHALL be met while the player owns at least that many free (unequipped) items. If marked `deliver`, the items SHALL be removed when the quest is turned in.

#### Scenario: Deliver grain
- **WHEN** a quest asks to deliver 40 wheat grain, the player owns 55, and turns it in
- **THEN** 15 wheat grain remain

#### Scenario: Item objective falls back
- **WHEN** a ready quest's only objective is 40 wheat grain and the player sows enough grain to drop below 40
- **THEN** the quest is active again, not ready

### Requirement: Action objectives
An action objective SHALL name an action, a count and optionally a location, and SHALL count successful completions of that action (at that location, if given) since the quest was started. Its progress SHALL never exceed its count.

#### Scenario: Chop count
- **WHEN** a quest asks for 10 successful chops and the player completes 12 chops, 2 of them before starting the quest
- **THEN** the objective shows 10/10 and is met

#### Scenario: Failures don't count
- **WHEN** an action objective's action fails
- **THEN** its progress is unchanged

### Requirement: Visit and condition objectives
A visit objective SHALL be met once the player has entered the named location since starting the quest. A condition objective SHALL be met while its condition holds and SHALL show the condition's labels.

#### Scenario: Visit after start
- **WHEN** a quest asks to visit Hart's Run and the player visited it before, but not since starting the quest
- **THEN** the objective is unmet until the player enters Hart's Run again

### Requirement: Abandoning
The player SHALL be able to abandon an active or ready quest. It SHALL return to available, with its progress reset.

#### Scenario: Abandon and restart
- **WHEN** the player abandons a quest with 6/10 chops and starts it again
- **THEN** the objective shows 0/10

### Requirement: Rewards
Turning in a quest SHALL first remove delivered items, then apply its rewards in order, then mark it completed, emitting events for each. Supported rewards SHALL be: items, coins, XP to a subskill, rapport with an NPC, setting a flag, and unlocking a subskill. The list of reward types SHALL be extensible.

#### Scenario: Subskill unlock reward
- **WHEN** a quest rewards unlocking Hunting → Trapping, whose own unlock condition doesn't hold
- **THEN** Trapping becomes unlocked at level 0 and a subskill-unlocked event is emitted

#### Scenario: Turn-in order
- **WHEN** a quest delivers 40 wheat grain and rewards 10 wheat grain
- **THEN** the 40 are removed before the 10 are given

### Requirement: Quest query
The game SHALL report each quest's status, and for active, ready and completed quests each objective's label, progress (current/required) and whether it is met.

#### Scenario: Progress report
- **WHEN** a quest asking for 10 chops has 4 counted
- **THEN** the report shows that objective as 4/10, unmet
