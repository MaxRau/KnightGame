# dialogue Specification

## Purpose

Defines conversations with NPCs: dialogue graphs of NPC lines and player options, what options require, and the effects choosing them has on the game.

## Requirements

### Requirement: Dialogue graph
An NPC's dialogue SHALL be a set of nodes, each with an id, the NPC's text and a list of options. Each option SHALL have an id unique within the NPC, the player's text, an optional condition, an optional `hidden` marker, an optional `once` marker, a list of effects, and either a next node or the end of the conversation.

#### Scenario: Option leads on
- **WHEN** the player chooses an option whose next node is `ask_forest`
- **THEN** the conversation continues at node `ask_forest`

#### Scenario: Option ends
- **WHEN** the player chooses an option that ends the conversation
- **THEN** the conversation closes

### Requirement: Greetings
An NPC SHALL define an ordered list of greetings, each a node id with an optional condition. Opening a conversation SHALL start at the first greeting whose condition holds. The last greeting SHALL have no condition.

#### Scenario: First meeting greeting
- **WHEN** Ulrich's greetings are `first` (condition: not met) then `again`, and the player has never met him
- **THEN** the conversation opens at `first`

### Requirement: Option availability
An option whose condition doesn't hold SHALL be shown locked with its requirement labels, or omitted when marked `hidden`. A `once` option that has been chosen before SHALL be omitted. Choosing a locked, omitted or unknown option SHALL be rejected without changing the state.

#### Scenario: Locked option
- **WHEN** an option requires affinity 60 with Wendel and affinity is 52
- **THEN** the option is shown locked with "Affinity 60 with Old Wendel" unmet

#### Scenario: Once-only option
- **WHEN** the player has chosen Wendel's once-only gift option
- **THEN** that option no longer appears in his dialogue

### Requirement: Choosing an option is a command
Choosing an option SHALL be a command naming the NPC, node and option, applied instantly at the current tick. It SHALL be rejected unless the NPC is present and unlocked at the current location. It SHALL NOT stop or change the active action.

#### Scenario: Talk while working
- **WHEN** the player chooses an option while Chop is active
- **THEN** Chop stays active with its progress unchanged

#### Scenario: NPC not here
- **WHEN** the player chooses an option of an NPC who isn't present at the current location
- **THEN** the command is rejected

### Requirement: Dialogue effects
Choosing an option SHALL apply its effects in order. Supported effects SHALL be: set a flag, give items, take items, gain coins, pay coins, change rapport with an NPC (by default the speaker), and grant XP to a subskill. An option that takes items or pays coins SHALL be locked unless the player has enough free items or coins. The list of effect types SHALL be extensible by later content types.

#### Scenario: Gift
- **WHEN** the player chooses an option with effects "take 3 Rabbit Pelt" and "rapport +10" and owns 5 free pelts
- **THEN** 3 pelts are removed, rapport with the speaker rises by 10, and the events say so

#### Scenario: Can't afford
- **WHEN** an option pays 20 coins and the player has 12
- **THEN** the option is locked, showing "20 coins" as unmet

### Requirement: Free rewards are once-only
Content loading SHALL fail if an option grants items, coins, XP or positive rapport without taking items or paying coins, and isn't marked `once`, so dialogue can't be repeated for free gains.

#### Scenario: Repeatable free XP
- **WHEN** an option grants 50 Persuasion XP and isn't marked `once`
- **THEN** content loading fails, naming the NPC and option

### Requirement: Conversation view state
The game SHALL report, for an NPC and node, the NPC's text and each visible option with its text and lock status. The current node of an open conversation SHALL NOT be saved: after a reload, no conversation is open.

#### Scenario: Reload closes conversation
- **WHEN** the player reloads the page in the middle of a conversation
- **THEN** no conversation is open, and once-only options chosen before the reload stay used

### Requirement: Quest dialogue effects
Dialogue options SHALL support a `startQuest` effect, which starts an available quest, and a `turnInQuest` effect, which turns in a ready quest. An option with `startQuest` SHALL be locked unless the quest is available, and an option with `turnInQuest` SHALL be locked unless the quest is ready; their requirement labels SHALL name the quest.

#### Scenario: Accept a quest
- **WHEN** the player chooses Ulrich's option with `startQuest` for an available quest
- **THEN** the quest becomes active and a quest-started event is emitted

#### Scenario: Turn-in option locked
- **WHEN** the quest is active but not ready
- **THEN** the turn-in option is shown locked, listing the quest as not ready
