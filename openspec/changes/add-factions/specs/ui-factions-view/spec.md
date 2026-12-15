## Purpose

Defines the Factions tab in the right panel, where the player sees the factions they know, their standing in each, and what the next rank needs.

## ADDED Requirements

### Requirement: Faction list
The Factions tab SHALL list every known faction, joined factions first. Each entry SHALL show the faction's name and description, the player's rank (or "Not a member"), reputation, the rank rewards held, and the requirements of the next rank (or of joining), marked met or unmet. With no known factions, the tab SHALL say so.

#### Scenario: Member entry
- **WHEN** the player is a Beater of the Wardens with 18 reputation and the next rank needs 25
- **THEN** the Wardens entry shows "Beater", "18 reputation" and "25 reputation with the Wardens of the Dornwald" unmet

#### Scenario: Top rank
- **WHEN** the player holds the Wardens' highest rank
- **THEN** the entry says the highest rank is reached instead of listing next-rank requirements

### Requirement: Rank ladder
Each faction entry SHALL be expandable to show every rank in order with its name, reputation threshold and rewards, marking ranks already held.

#### Scenario: Expand ranks
- **WHEN** the player expands the Fellowship entry
- **THEN** all four Fellowship ranks are listed, with held ranks marked
