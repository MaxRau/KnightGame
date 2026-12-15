# ui-quests-view Specification

## Purpose

Defines the Quests tab in the right panel, where the player tracks active quests and turns them in quickly.

## Requirements

### Requirement: Quest list
The Quests tab SHALL list active and ready quests, ready ones first, each with its name, giver, description and every objective with its progress (for example "Wheat Grain 32/40"). Completed quests SHALL be listed in a collapsed section. With no active quests, the tab SHALL say so.

#### Scenario: Active quest shown
- **WHEN** the player has accepted Land for the Willing I and owns 32 wheat grain
- **THEN** the Quests tab shows the quest with "Wheat Grain 32/40"

#### Scenario: Empty
- **WHEN** no quest is active
- **THEN** the tab shows a message that there are no active quests

### Requirement: Fast turn-in
A ready quest SHALL have a Turn in button. Clicking it SHALL fast-travel to the nearest reachable location where the turn-in NPC is present and, on arrival, open the conversation at the quest's turn-in node. If the player is already there, it SHALL open the conversation at once. If no such location is reachable, the button SHALL be disabled with a tooltip saying why.

#### Scenario: Turn in from afar
- **WHEN** the player is in the Forest Depths with Land for the Willing I ready and clicks Turn in
- **THEN** fast travel to Kleinacker Field starts, and on arrival the dialogue panel opens at Ulrich's turn-in node

#### Scenario: Travel interrupted
- **WHEN** the player stops the fast travel before arriving
- **THEN** no conversation opens

### Requirement: Abandon from the tab
Each active or ready quest SHALL have an Abandon button that asks for confirmation before abandoning.

#### Scenario: Abandon
- **WHEN** the player clicks Abandon and confirms
- **THEN** the quest leaves the list and its progress is reset
