# ui-improvements-view Specification

## Purpose

Defines how upgrades appear in the UI: an Improvements section in the Location view for building them, and an Improvements tab listing the ones already built.

## Requirements

### Requirement: Improvements section
At a location that has unbuilt upgrades, the Location view SHALL show an Improvements section. It SHALL hold one button per upgrade that is unbuilt and whose chain predecessor, if any, is built. Built upgrades SHALL NOT appear there.

#### Scenario: Next in chain only
- **WHEN** no Clear Field upgrade is built
- **THEN** the section shows Clear Field I but not Clear Field II or III

#### Scenario: Built upgrade disappears
- **WHEN** Scarecrows finishes building
- **THEN** its button is removed from the Improvements section

### Requirement: Improvement buttons
An improvement button SHALL behave like an action button: locked buttons are greyed out with their requirement and cost labels on hover or focus, clicking starts or stops the build, and the active build shows its progress. Its details SHALL list the build time, the cost and the effects.

#### Scenario: Locked by cost
- **WHEN** the player hovers over Scarecrows without enough straw
- **THEN** the tooltip lists the straw cost as unmet

### Requirement: Improvements tab
The left panel's Improvements tab SHALL list every built upgrade with its name, description and effects, with effects in readable form (for example "+20% field yield"). With nothing built, it SHALL say so.

#### Scenario: View built upgrades
- **WHEN** Scarecrows and Clear Field I are built and the player opens the Improvements tab
- **THEN** both are listed with their descriptions and effects
