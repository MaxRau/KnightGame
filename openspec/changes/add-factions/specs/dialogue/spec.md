## ADDED Requirements

### Requirement: Faction dialogue effects
Dialogue options SHALL support `joinFaction`, `advanceRank` and `reputation` effects. An option with `joinFaction` SHALL be locked unless the player can join; one with `advanceRank` SHALL be locked unless the player can be promoted in that faction, and its requirement labels SHALL show the next rank's requirements.

#### Scenario: Ask for promotion
- **WHEN** the player meets the next Wardens rank's requirements and chooses Wendel's promotion option
- **THEN** the player advances one rank and a promoted event is emitted

#### Scenario: Not yet
- **WHEN** the player lacks the reputation for the next rank
- **THEN** the promotion option is locked, showing the reputation requirement as unmet
