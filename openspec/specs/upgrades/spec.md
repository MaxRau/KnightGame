# upgrades Specification

## Purpose

Defines upgrades: permanent improvements the player builds once through a dedicated action that consumes materials. Built upgrades affect the game through attribute modifiers and by unlocking content.

## Requirements

### Requirement: Upgrade definition
Content SHALL define each upgrade with:
- an id, a name and a description
- the location where it is built
- the action that builds it
- an optional requirement condition
- a list of material costs (item and count)
- a set of attribute modifiers that apply once it is built

Each build action SHALL belong to exactly one upgrade.

#### Scenario: Scarecrows authored in data
- **WHEN** content defines Scarecrows at Kleinacker Field, costing pine logs, straw and flax fiber and giving `field_yield` +0.2
- **THEN** Scarecrows can be built there without code changes

### Requirement: Built upgrades are permanent
The game state SHALL record which upgrades are built. A built upgrade SHALL stay built for the rest of the game. Each upgrade SHALL be built at most once.

#### Scenario: Build once
- **WHEN** Scarecrows is built
- **THEN** it is recorded as built, and its build action is no longer offered

### Requirement: Build availability
An upgrade's build action SHALL be offered only at the upgrade's location and only while the upgrade is unbuilt. It SHALL be locked unless the upgrade's requirement holds and the player owns its full cost in free items. A locked build action SHALL report each requirement and cost as a labelled requirement, marked met or unmet.

#### Scenario: Missing materials
- **WHEN** Scarecrows costs 20 straw and the player owns 5
- **THEN** its build action is locked, reporting "20 × Straw" unmet

### Requirement: Building
A build action SHALL take time like any other action. When it completes successfully, it SHALL consume the cost, mark the upgrade built, emit an upgrade-built event, and stop with a "done" reason. If the cost is no longer owned when it completes, it SHALL build nothing, consume nothing, and stop with a "locked" reason.

#### Scenario: Complete a build
- **WHEN** the Scarecrows build completes successfully while the player owns its cost
- **THEN** the cost is removed from the inventory, Scarecrows is built and an upgrade-built event is emitted

### Requirement: Upgrade chains
An upgrade that can be taken several times SHALL be modelled as a chain of separate upgrades. Each later upgrade SHALL require the previous one to be built. Each may set its own, stricter requirements and costs.

#### Scenario: Clear Field chain
- **WHEN** Clear Field I is built and Clear Field II requires Clear Field I and Woodcutting level 5
- **THEN** Clear Field II is offered, locked until Woodcutting reaches level 5

### Requirement: Upgrade effects
A built upgrade's attribute modifiers SHALL apply to the player's effective attributes for as long as it is built. Content conditions SHALL be able to require a built upgrade, so that upgrades can unlock plots, subskills and other upgrades.

#### Scenario: Irrigation speeds growth
- **WHEN** Irrigation, giving `field_growth` +1.0, is built
- **THEN** effective `field_growth` rises by 1.0, and crops sown after that grow faster

### Requirement: Built upgrade reporting
The game SHALL report every built upgrade with its name, description and attribute modifiers, in content order.

#### Scenario: List built upgrades
- **WHEN** Scarecrows and Clear Field I are built
- **THEN** the built-upgrade list contains exactly those two with their effects
