## MODIFIED Requirements

### Requirement: Location view sections
The Location view SHALL show, in order:
1. the location header
2. the People section, if any NPC is present
3. the plot cards, if the location has plots
4. the action grid
5. the Improvements section, if the location has unbuilt upgrades

While a conversation is open, the dialogue panel SHALL replace sections 2–5.

#### Scenario: Field layout
- **WHEN** the player is at Kleinacker Field
- **THEN** the People section appears above the field cards, the field cards above the action and travel buttons, and the Improvements section below them

#### Scenario: Conversation replaces sections
- **WHEN** the player opens a conversation with Ulrich at Kleinacker Field
- **THEN** the location header stays, and the field cards, action grid and Improvements section are replaced by the dialogue panel
