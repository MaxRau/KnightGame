# ui-plots-view Specification

## Purpose

Defines how plots appear in the Location view: one card per plot, whose single button always shows the plot's next step. Sowing has a crop selector, growth has a visible timer, and locked plots show what they need.

## Requirements

### Requirement: Plot cards
At a location with plots, the Location view SHALL show one card per plot defined there, grouped under a heading per plot kind (for example Fields, Garden, Orchard). Groups SHALL appear in the order of their first plot, and cards SHALL keep content order within a group. Each card SHALL show the plot's name, its stage, and its crop, if any.

#### Scenario: Field cards at the field
- **WHEN** the player is at Kleinacker Field in a new game
- **THEN** eight field cards are shown under a Fields heading, with Field 1 unprepared, followed by the Garden and Orchard groups

### Requirement: Locked plot cards
A locked plot's card SHALL be greyed out. It SHALL list its unlock requirement labels on the card itself, each marked met or unmet, and it SHALL offer no step button.

#### Scenario: Locked field
- **WHEN** Clear Field I has not been built
- **THEN** Field 2's card is greyed out and lists "Built Clear Field I" as unmet

### Requirement: Step button follows the stage
An unlocked card SHALL show one step button for the plot's current stage:
- Prepare when unprepared
- Sow when prepared
- Tend when growing
- Harvest when ready

Clicking it SHALL start that step on that plot. Clicking it while that step is active SHALL stop it. When the stage changes, the button SHALL change to match.

#### Scenario: Button changes after preparing
- **WHEN** Prepare on Field 1 completes
- **THEN** Field 1's button changes from Prepare to Sow

### Requirement: Clear button
An unlocked card of a kind with a clear action SHALL show a second button for that action while the plot is growing or ready, and no hand works it. Clicking it SHALL start clearing that plot; clicking it while active SHALL stop it.

#### Scenario: Change an orchard's trees
- **WHEN** an apple orchard is growing and the player clicks Fell Trees
- **THEN** felling starts, and when it finishes the card shows Prepare again

### Requirement: Crop selector
A prepared plot's card SHALL show a drop-down of the crops for its kind. Each option SHALL show the crop's name and how many planting items the player owns. Crops the player cannot afford SHALL be disabled. Sow SHALL use the selected crop and SHALL be disabled when no crop is affordable.

#### Scenario: Choose flax
- **WHEN** the player owns 8 wheat seeds and 2 flax seeds, selects flax and clicks Sow
- **THEN** flax is sown in that plot

### Requirement: Growth timer
A growing plot's card SHALL show a growth bar that fills as the crop approaches ready, and the time remaining at 1x speed. When the Tend step is active on that plot, the card SHALL also show the current tend loop's progress.

#### Scenario: Half grown
- **WHEN** a crop is 300,000 ticks into a 600,000-tick growth
- **THEN** its growth bar is half filled and shows 5:00 remaining

### Requirement: Ready highlight
A ready plot's Harvest button SHALL be shown in a distinct "ready" colour, visibly different from the other step buttons.

#### Scenario: Crop ready
- **WHEN** Field 1's crop becomes ready
- **THEN** its card shows a Harvest button in the ready colour

### Requirement: Step details
Each step button SHALL offer the same details as other actions: duration, success chance, XP and drop table. The Sow details SHALL also list the selected crop's growth time. The Harvest details SHALL list the crop's yield table and, for tithed kinds, the share the player keeps.

#### Scenario: Harvest details show tithe
- **WHEN** the player opens Harvest details on a ready wheat field
- **THEN** the yields are listed with a note that the player keeps one tenth of tithed items

### Requirement: Hired hand controls
When the player has a free hand, each unlocked card of a kind that allows hands, not already worked by a hand, SHALL offer an Assign Hand control with a crop choice. A card worked by a hand SHALL show "Worked by a hired hand" with the hand's crop, its current step and progress, and a Release button, in place of the step button.

#### Scenario: Assign from card
- **WHEN** the player has a free hand and clicks Assign Hand with wheat on Field 2
- **THEN** Field 2's card shows it is worked by a hired hand growing wheat

### Requirement: Hands available
Once the player has at least one hired hand, the plot section SHALL show "X/Y hired hands available" above the plot groups, where X is the number of free hands and Y the total. It SHALL update as hands are assigned and released. With no hands, it SHALL NOT be shown.

#### Scenario: One of two hands free
- **WHEN** the player has 2 hired hands and one works Field 1
- **THEN** the field shows "1/2 hired hands available" above the plot cards
