# Spec Delta

## ADDED Requirements

### Requirement: UI action smoke test
An end-to-end test SHALL click an unlocked action in the real application and observe its progress bar advancing, and the log receiving an event, without any console error.

#### Scenario: Click and progress
- **WHEN** the test clicks the first unlocked action and sets the speed to 100x through the test hook
- **THEN** the action's progress bar changes and a log message appears within a few seconds

### Requirement: UI reflects simulated state
An end-to-end test SHALL load a state produced by a headless scenario through the test hook, and confirm that the UI shows it.

#### Scenario: Loaded state shown
- **WHEN** the test loads a state in which a second location has been visited and an equipment item is owned
- **THEN** the Map view lists that location and the inventory lists that item under Equipment
