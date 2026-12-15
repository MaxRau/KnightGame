# hired-hands Specification

## Purpose

Defines hired hands: workers that run one plot's whole crop cycle without the player, so the farm keeps producing while the player is elsewhere. In the shipped content, hands can work fields, garden plots and orchards.

## Requirements

### Requirement: Hand capacity
The number of hired hands SHALL be the effective value of the `hired_hands` special attribute, which starts at 0 and is raised by upgrades. No more plots than that SHALL be worked by hands at once.

#### Scenario: No hands yet
- **WHEN** no hire-a-hand upgrade is built and the player tries to assign a hand
- **THEN** the command is rejected with a no-free-hands reason

### Requirement: Assign a hand
The player SHALL be able to assign a free hand to an unlocked plot with a crop of the plot's kind, from any location. Assigning a hand to a plot the player is working SHALL stop the player's action on it. Assigning a hand to a plot that already has one SHALL replace its crop choice. Hands SHALL only work plots whose kind allows hands (`hiredHands`); other plots SHALL be rejected.

#### Scenario: Assign to Field 1
- **WHEN** the player has 1 hired hand and assigns it to Field 1 with wheat
- **THEN** Field 1 is worked by a hand growing wheat, and no free hands remain

#### Scenario: Kind without hands
- **WHEN** the player tries to assign a hand to a plot whose kind does not allow hands
- **THEN** the command is rejected

### Requirement: Release a hand
The player SHALL be able to release the hand from a field. The field SHALL keep its current stage and crop, and the hand becomes free.

#### Scenario: Release mid-growth
- **WHEN** the hand on a growing field is released
- **THEN** the field is still growing and the player can tend it

### Requirement: Automatic field cycle
A field worked by a hand SHALL advance through its cycle on its own. Each step SHALL take its step action's base duration, unaffected by the player's attributes and levels:
- an unprepared field is prepared
- a prepared field is sown with the hand's crop
- a growing field grows without tending
- a ready field is harvested

Hand steps SHALL always succeed, award no XP, roll no step drops, and run while the player is anywhere or offline.

#### Scenario: Unattended harvest
- **WHEN** a hand is assigned to an unprepared field with wheat, the player owns seeds and enough ticks pass for prepare, sow, growth and harvest
- **THEN** the harvest's kept items are added to the inventory and the field is unprepared again

### Requirement: Hand harvests are tithed
A hand's harvest SHALL roll yields and pay the tithe exactly as a player's harvest of the same field does, including its tithe event.

#### Scenario: Hand in the garden
- **WHEN** a hand is assigned to a built garden plot with sage and the player owns one sage
- **THEN** the hand prepares, plants, and harvests the sage without tending, and replants from the harvest

#### Scenario: Hand in the orchard
- **WHEN** a hand is assigned to a built orchard with apple trees and the player owns one sapling
- **THEN** the hand plants the sapling once, harvests when ripe, and the trees regrow

#### Scenario: Tithe on hand harvest
- **WHEN** a hand harvests wheat
- **THEN** a tithe event is emitted and the player keeps only the untaken share

### Requirement: Hands use the player's seeds
A hand SHALL sow with planting items from the player's inventory. When the player does not own enough, the hand SHALL wait with the field prepared and emit one hand-idle event. It SHALL sow as soon as enough planting items are owned when the game next processes a command or timed occurrence.

#### Scenario: Out of seeds
- **WHEN** a hand's field is prepared and the player owns no wheat seeds
- **THEN** a hand-idle event is emitted once, and the field stays prepared

#### Scenario: Seeds arrive
- **WHEN** an idle hand's player gains a handful of wheat seeds
- **THEN** the hand starts sowing at that tick

### Requirement: Player cannot work a hand's field
Player-started plot steps on a field worked by a hand SHALL be rejected with a hand-busy reason.

#### Scenario: Busy field
- **WHEN** the player tries to tend a field worked by a hand
- **THEN** the command is rejected with a hand-busy reason

### Requirement: Hand status reporting
The game SHALL report, for each field, whether a hand works it, the hand's crop, and the step it is performing with its progress. It SHALL also report the number of free hands.

#### Scenario: Hand progress
- **WHEN** a hand has been preparing for half of the prepare base duration
- **THEN** the field reports the hand preparing at 50% progress
