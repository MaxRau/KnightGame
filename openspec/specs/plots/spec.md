# plots Specification

## Purpose

Defines plots (fields, garden plots and orchards): plots the player works through a crop cycle of preparing, sowing, tending and harvesting, while crops grow on their own over game time.

## Requirements

### Requirement: Plot kinds
Content SHALL define plot kinds, each with an id and name. Each kind SHALL also name:
- the subskill that drives it
- one action per step: prepare, sow, tend and harvest, plus an optional clear action
- the attribute that speeds its growth, and the one that raises its yield
- a growth bonus per subskill level
- the ticks of growth each successful tend removes
- whether its harvests are tithed
- whether its crops are perennial

#### Scenario: Field kind
- **WHEN** content defines the `field` kind with subskill Farming, growth attribute `field_growth` and tithed harvests
- **THEN** fields use Farming for growth bonuses and pay the tithe on harvest

### Requirement: Plot definition
Content SHALL define each plot with an id, a name, its kind, the location where it is worked and an optional unlock condition. A plot whose unlock condition does not hold SHALL be locked. A locked plot SHALL report its requirement labels, marked met or unmet.

#### Scenario: Locked plot reports requirements
- **WHEN** Field 2 requires the Clear Field I upgrade and it has not been built
- **THEN** Field 2 is reported as locked, with "Built Clear Field I" unmet

### Requirement: Plot state
The game state SHALL hold every plot defined in content. Each plot SHALL be in exactly one stage: unprepared, prepared, growing or ready. A growing or ready plot SHALL record its crop and the tick at which it is or was ready. A new game SHALL start with every plot unprepared.

#### Scenario: New game plots
- **WHEN** a new game starts
- **THEN** every plot is unprepared and has no crop

### Requirement: Crop definition
Content SHALL define crops, each with:
- an id, a name and the plot kind it grows in
- the item and count consumed to plant it
- a base growth duration in ticks
- a yield table of entries, each with an item, chance, min and max, and whether it is tithed

#### Scenario: Wheat crop
- **WHEN** content defines wheat for fields, planted with 1 handful of wheat seeds, growing in 600,000 ticks and yielding wheat grain and straw
- **THEN** wheat can be sown in any unlocked field by a player who owns a handful of wheat seeds

### Requirement: Plot step actions
Each plot step SHALL be an action started with a target plot, and for sowing a crop. A step SHALL be startable only if:
- the player is at the plot's location
- the plot is unlocked and not worked by a hired hand
- the plot is in the step's stage: prepare needs unprepared, sow needs prepared, tend needs growing and harvest needs ready

A step that is not startable SHALL be rejected with a reason.

#### Scenario: Wrong stage
- **WHEN** the player tries to harvest a field that is still growing
- **THEN** the command is rejected with a wrong-stage reason

#### Scenario: Plot elsewhere
- **WHEN** the player is at the croft and tries to prepare Field 1
- **THEN** the command is rejected

### Requirement: Prepare
A successful prepare SHALL move its plot from unprepared to prepared. Prepare SHALL then stop with a "done" reason instead of looping.

#### Scenario: Prepare a field
- **WHEN** prepare on Field 1 completes successfully
- **THEN** Field 1 is prepared and no action is active

### Requirement: Sow
Sowing SHALL require a crop of the plot's kind, and the player SHALL own enough free planting items. Otherwise it SHALL be rejected. A successful sow SHALL consume the planting items, make the plot growing with that crop, set its ready tick, emit a crop-sown event, and stop with a "done" reason.

#### Scenario: Sow wheat
- **WHEN** the player owns 8 handfuls of wheat seeds and sowing wheat in Field 1 succeeds
- **THEN** the player owns 7 handfuls and Field 1 is growing wheat

#### Scenario: No seeds
- **WHEN** the player owns no flax seeds and tries to sow flax
- **THEN** the command is rejected with a no-seeds reason

### Requirement: Growth duration
At sowing, a crop's growth duration SHALL be `baseGrowTicks / (1 + effective growth attribute + subskill level × growth per level)`, rounded, minimum 1 tick. It uses the plot kind's growth attribute, subskill and bonus. A later attribute or level change SHALL NOT alter a crop already growing.

#### Scenario: Unupgraded wheat
- **WHEN** wheat (600,000 ticks) is sown with `field_growth` 0 and Farming level 0
- **THEN** it becomes ready 600,000 ticks later

### Requirement: Growth runs in the background
A growing plot SHALL become ready when its ready tick is reached, whatever the player is doing or wherever they are, including during offline catch-up. Becoming ready SHALL emit a crop-ready event at that tick.

#### Scenario: Away from the field
- **WHEN** the player sows wheat, travels to the forest and 600,000 ticks pass
- **THEN** Field 1 is ready and a crop-ready event was emitted at the ready tick

### Requirement: Tend
Tend SHALL repeat while its plot is growing. Each successful tend SHALL move the ready tick earlier by the plot kind's tend ticks, but never before the current tick. When the plot becomes ready, the tend loop SHALL stop with a "done" reason.

#### Scenario: Tending speeds growth
- **WHEN** a field crop's ready tick is 400,000, field tend ticks are 5,000 and a tend completes successfully at tick 200,000
- **THEN** the crop's ready tick is 395,000

#### Scenario: Tend ends when ready
- **WHEN** a tend brings the ready tick to the current tick
- **THEN** the plot becomes ready and the tend loop stops

### Requirement: Clear
A kind with a clear action SHALL let the player clear a growing or ready plot of that kind. A successful clear SHALL roll the clear action's drops, return the plot to unprepared with no crop, and emit a plot-cleared event. Clearing an unprepared or prepared plot SHALL be rejected as the wrong stage.

#### Scenario: Fell an orchard
- **WHEN** the player fells a growing apple orchard
- **THEN** the orchard is unprepared and empty, ready for a different sapling, and the player gains fruitwood

### Requirement: Harvest yields
A successful harvest SHALL roll each yield entry independently. On a hit, the quantity SHALL be a uniform roll between min and max, multiplied by `1 + effective yield attribute` and rounded down. Each hit SHALL grant its items.

#### Scenario: Scarecrows raise yield
- **WHEN** a yield entry rolls 30 and `field_yield` is 0.2
- **THEN** the harvest produces 36 of that item before any tithe

### Requirement: Field tithe
For a tithed plot kind, each tithed yield entry SHALL be split. The player SHALL keep `floor(quantity × (1 − tithe fraction))` and the rest is taken. The tithe fraction SHALL come from content. Untithed entries SHALL be kept whole. Each tithed harvest SHALL emit one tithe event listing, per item, the amount taken and the amount kept.

#### Scenario: The Count's share
- **WHEN** a wheat harvest produces 30 wheat grain and 20 straw, and the tithe fraction is 0.9
- **THEN** the player gains 3 wheat grain and 2 straw
- **AND** a tithe event reports 27 grain and 18 straw taken

#### Scenario: Gardens are not tithed
- **WHEN** a garden harvest produces 4 sage
- **THEN** the player gains 4 sage and no tithe event is emitted

### Requirement: After harvest
After a successful harvest, the harvest action SHALL stop with a "done" reason. An annual plot SHALL return to unprepared and its crop is cleared. A perennial plot SHALL return to growing the same crop, with a new ready tick computed as at sowing.

#### Scenario: Field after harvest
- **WHEN** Field 1's wheat is harvested
- **THEN** Field 1 is unprepared and can be prepared again

#### Scenario: Orchard regrows
- **WHEN** an apple orchard is harvested
- **THEN** it is growing apples again, without being prepared or planted again

### Requirement: Plot status reporting
The game SHALL report each plot's lock state and requirement labels, stage, crop, and for growing plots the ticks elapsed and remaining until ready. It SHALL also report the crops that can be sown in a plot, each with the planting items the player owns.

#### Scenario: Growth progress
- **WHEN** a 600,000-tick wheat crop was sown 150,000 ticks ago with no tending
- **THEN** the plot reports 150,000 elapsed and 450,000 remaining
