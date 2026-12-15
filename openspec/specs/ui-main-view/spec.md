# ui-main-view Specification

## Purpose

Defines the main panel's views: the Location view, where the player sees where they are and starts actions, and the Map view, which lists known places for fast travel.

## Requirements

### Requirement: Location header
The Location view SHALL show the current location's name and description. When the location defines a theme, the view SHALL apply it as a subtle background and border styling, so that changing location is visible without using screen space.

#### Scenario: Theme changes with location
- **WHEN** the player arrives in the forest, whose theme differs from the farm's
- **THEN** the main panel's background and border styling change to the forest theme

### Requirement: Action grid
The Location view SHALL show a grid of buttons, one per action offered at the current location that is neither a plot step nor an upgrade build, followed by one per exit labelled "Travel to <destination>". Clicking an unlocked button SHALL start that action or move.

#### Scenario: Start an action
- **WHEN** the player clicks the unlocked Forage button at the Forest Outskirts
- **THEN** Forage becomes the active action

#### Scenario: Plot steps not in the grid
- **WHEN** the player is at Kleinacker Field
- **THEN** the action grid shows no Prepare, Sow, Tend or Harvest buttons; those appear on the plot cards

### Requirement: Locked buttons show requirements
A locked action or move SHALL be shown greyed out and SHALL NOT start when clicked. Hovering or focusing it SHALL list its requirement labels, marked met or unmet.

#### Scenario: Locked travel
- **WHEN** the player hovers over the locked "Travel to Forest" with farming at level 1
- **THEN** a tooltip shows "Farming level 2" marked as unmet

### Requirement: Active action display
The active action's button SHALL be visibly highlighted, and SHALL show a progress bar filling left to right in step with the current loop's progress. Clicking the active button SHALL stop the action.

#### Scenario: Progress bar
- **WHEN** a 2000-tick action has run 1000 ticks of its current loop
- **THEN** its button's progress bar is half filled

#### Scenario: Stop by clicking again
- **WHEN** the player clicks the active action's button
- **THEN** the action stops and the highlight and progress bar disappear

### Requirement: Action details
Each action button SHALL make available, on hover or through a details affordance: its current duration in seconds at 1x speed, its success chance, the XP it awards, and its drop table with chances.

#### Scenario: Drop table visible
- **WHEN** the player opens Weed's details
- **THEN** each possible drop is listed with its chance as a percentage

### Requirement: Map view lists known places
The Map view SHALL list every visited location, marking the current one. Every other place SHALL have a Travel button showing the total travel time. A Travel button SHALL be disabled when no route is available.

#### Scenario: Fast travel from map
- **WHEN** the player is in the forest and clicks Travel next to the farm
- **THEN** fast travel to the farm starts, and the move shows as the active action in the Location view

### Requirement: Location view sections
The Location view SHALL show, in order:
1. the location header
2. the People section, if any NPC is present
3. the plot cards, if the location has plots
4. the action grid
5. the Improvements section, if the location has unbuilt upgrades

While a conversation is open, the dialogue panel SHALL replace sections 2–5.

#### Scenario: Field layout
- **WHEN** the player is at Kleinacker Field
- **THEN** the People section appears above the field cards, the field cards above the action and travel buttons, and the Improvements section below them

#### Scenario: Conversation replaces sections
- **WHEN** the player opens a conversation with Ulrich at Kleinacker Field
- **THEN** the location header stays, and the field cards, action grid and Improvements section are replaced by the dialogue panel
