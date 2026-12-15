## ADDED Requirements

### Requirement: NPC leaf types
The following leaf types SHALL be supported:
- `met`, an NPC id, which holds once the player has met that NPC
- `affinity`, an NPC id with `min`, which holds when that NPC's current affinity is at least `min`

Their labels SHALL read like "Met Old Wendel" and "Affinity 60 with Old Wendel".

#### Scenario: Met leaf
- **WHEN** a leaf is `{ "met": "forest.wendel" }` and the player has talked to Wendel
- **THEN** the leaf holds, and its label reads "Met Old Wendel"

#### Scenario: Affinity leaf
- **WHEN** a leaf is `{ "affinity": "forest.wendel", "min": 60 }` and his affinity is 52
- **THEN** the leaf does not hold
