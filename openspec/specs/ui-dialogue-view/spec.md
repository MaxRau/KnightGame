# ui-dialogue-view Specification

## Purpose

Defines how the player sees who is present at a location and holds conversations with them in the main panel.

## Requirements

### Requirement: People section
The Location view SHALL show a People section listing every NPC present, with name and affinity tier. A locked NPC SHALL be greyed out and list its requirements on hover or focus. Clicking an unlocked NPC SHALL open a conversation.

#### Scenario: People at the hut
- **WHEN** the player is at Trapper's Hut
- **THEN** the People section shows "Old Wendel" with his affinity tier

#### Scenario: No people
- **WHEN** no NPC is present at the current location
- **THEN** no People section is shown

### Requirement: Dialogue panel
An open conversation SHALL replace the Location view's sections in the main panel with a dialogue panel showing the NPC's name, description, affinity tier, the current node's text, and its visible options as buttons. Locked options SHALL be greyed out with their requirement labels.

#### Scenario: Choose an option
- **WHEN** the player clicks an unlocked option that leads to another node
- **THEN** the panel shows that node's text and options

#### Scenario: Locked option
- **WHEN** an option requires affinity the player lacks
- **THEN** its button is greyed out and lists the unmet requirement

### Requirement: Leaving a conversation
The dialogue panel SHALL offer a Leave button that closes it at any node. A conversation SHALL also close when it ends, when the player switches main tabs, or when the player leaves the location, and the Location view SHALL return.

#### Scenario: Leave
- **WHEN** the player clicks Leave
- **THEN** the dialogue panel closes and the Location view is shown

#### Scenario: Travel ends conversation
- **WHEN** a fast-travel move that was already running arrives elsewhere during a conversation
- **THEN** the conversation closes

### Requirement: Active action stays visible
While a conversation is open, the dialogue panel SHALL show the active action's name and progress, with a button to stop it.

#### Scenario: Working while talking
- **WHEN** Chop is active and the player opens a conversation
- **THEN** the dialogue panel shows Chop's progress bar advancing
