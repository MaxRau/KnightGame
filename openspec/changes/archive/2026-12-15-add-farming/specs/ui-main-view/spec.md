# Spec Delta

## MODIFIED Requirements

### Requirement: Action grid
The Location view SHALL show a grid of buttons, one per action offered at the current location that is neither a plot step nor an upgrade build, followed by one per exit labelled "Travel to <destination>". Clicking an unlocked button SHALL start that action or move.

#### Scenario: Start an action
- **WHEN** the player clicks the unlocked Forage button at the Forest Outskirts
- **THEN** Forage becomes the active action

#### Scenario: Plot steps not in the grid
- **WHEN** the player is at Kleinacker Field
- **THEN** the action grid shows no Prepare, Sow, Tend or Harvest buttons; those appear on the plot cards

## ADDED Requirements

### Requirement: Location view sections
The Location view SHALL show, in order:
1. the location header
2. the plot cards, if the location has plots
3. the action grid
4. the Improvements section, if the location has unbuilt upgrades

#### Scenario: Field layout
- **WHEN** the player is at Kleinacker Field
- **THEN** the field cards appear above the action and travel buttons, and the Improvements section appears below them
