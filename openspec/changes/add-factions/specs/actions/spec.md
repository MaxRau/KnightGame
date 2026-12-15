## ADDED Requirements

### Requirement: Action inputs
An action SHALL be able to define inputs: items and counts consumed at the start of each loop. The action SHALL be locked, reporting the inputs as unmet requirement labels, unless the player owns enough free items. When a loop ends and the inputs for the next loop are missing, the action SHALL stop with reason "locked". Consumed inputs SHALL NOT be refunded if the loop fails or is stopped.

#### Scenario: Charcoal loop
- **WHEN** Make Charcoal takes 3 pine logs per loop and the player owns 7
- **THEN** two loops run, consuming 6 logs, and the action stops with reason "locked" before a third

#### Scenario: Locked without inputs
- **WHEN** the player owns no pine logs
- **THEN** Make Charcoal is locked, showing "3 Pine Log" as unmet
