## Purpose

Defines factions (guilds, orders, fellowships) that the player joins through NPCs and rises through by rank, earning reputation and unlocking content.

## ADDED Requirements

### Requirement: Faction definition
Each faction SHALL have an id, a name, a description, an optional join condition, and an ordered list of at least one rank. Each rank SHALL have an id, a name, a minimum reputation, an optional condition and a list of rank rewards. The first rank's minimum reputation SHALL be met by the join requirements.

#### Scenario: Faction loaded from data
- **WHEN** content defines the Wardens of the Dornwald with four ranks
- **THEN** the faction can be looked up by id with its ranks in order

### Requirement: Reputation
The game SHALL keep a reputation value per faction, starting at 0, never below 0. Reputation SHALL change only through effects and rewards, each emitting a reputation-changed event. Reputation SHALL be kept whether or not the player is a member.

#### Scenario: Reputation before joining
- **WHEN** a quest rewards 10 Wardens reputation to a player who hasn't joined
- **THEN** Wardens reputation is 10

### Requirement: Membership
Joining a faction SHALL make the player a member at its first rank. Joining SHALL require the join condition and the first rank's requirements to hold. A member SHALL stay a member. Membership and rank SHALL be saved.

#### Scenario: Join
- **WHEN** the join condition holds and the player joins the Wardens
- **THEN** the player is a member at rank Beater and a joined event is emitted

#### Scenario: Join locked
- **WHEN** the join condition does not hold
- **THEN** joining is rejected, reporting the unmet requirements

### Requirement: Promotion
A member SHALL be able to advance one rank at a time when the next rank's minimum reputation and condition both hold. Promotion SHALL happen only on request (through dialogue), never automatically. Ranks SHALL never be lost.

#### Scenario: Promotion available
- **WHEN** a Beater has 30 reputation and the next rank needs 25 reputation and Tracking level 3, which the player has
- **THEN** promotion to that rank is allowed

#### Scenario: Promotion needs a request
- **WHEN** a member meets the next rank's requirements
- **THEN** their rank is unchanged until they ask for promotion

### Requirement: Rank rewards
Each rank SHALL define rewards as attribute modifiers or flags. The rewards of the player's current rank and every rank below it SHALL apply for as long as the player holds them.

#### Scenario: Cumulative rank rewards
- **WHEN** rank 1 grants Perception +1 and rank 2 grants Perception +1 and the player is rank 2
- **THEN** effective Perception includes +2 from that faction

### Requirement: Faction query
The game SHALL report every known faction (joined, with reputation above 0, or with a met member NPC) with name, description, membership, current rank, reputation, the rank rewards held, and the next rank's requirement labels marked met or unmet.

#### Scenario: Known but not joined
- **WHEN** the player has met Marthe, a Fellowship member, but hasn't joined
- **THEN** the Fellowship is reported as known, not joined, with its join requirements
