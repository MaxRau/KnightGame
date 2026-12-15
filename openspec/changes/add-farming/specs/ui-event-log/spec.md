# Spec Delta

## MODIFIED Requirements

### Requirement: Event messages
The Log tab SHALL show a human-readable message for each simulation event, newest first. Messages SHALL name plots, crops and upgrades by their display names. The events covered are:
- item gained, coins gained, level up, subskill unlocked, item used
- action failed, action stopped with reason, location entered, buff expired
- crop sown, crop ready, upgrade built, hired hand idle
- the tithe, phrased as the Count's reeve taking his share, with amounts taken and kept

#### Scenario: Drop message
- **WHEN** a successful chop grants 2 pine logs
- **THEN** the log shows a message like "+2 Pine Log"

#### Scenario: Tithe message
- **WHEN** a wheat harvest pays a tithe of 27 wheat grain and 18 straw and the player keeps 3 and 2
- **THEN** the log shows a message like "The Count's reeve takes 27 Wheat Grain and 18 Straw. You keep 3 Wheat Grain and 2 Straw."
