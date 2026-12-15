## ADDED Requirements

### Requirement: Faction leaf types
The following leaf types SHALL be supported:
- `faction`, a faction id with `minRank`, a rank id, which holds when the player is a member at that rank or higher
- `reputation`, a faction id with `min`, which holds when reputation with that faction is at least `min`

Their labels SHALL read like "Huntsman of the Wardens of the Dornwald" and "25 reputation with the Wardens of the Dornwald".

#### Scenario: Rank leaf
- **WHEN** a leaf is `{ "faction": "wardens", "minRank": "wardens.huntsman" }` and the player is a Forester, a higher rank
- **THEN** the leaf holds

#### Scenario: Not a member
- **WHEN** the player has 40 Wardens reputation but hasn't joined
- **THEN** a `faction` leaf for the Wardens' first rank does not hold
