# test-harness Specification

## Purpose

Defines the automated testing contract for gameplay: scenario files that drive the simulation through scripted playthroughs and assert outcomes almost instantly, plus a browser smoke test that checks the real application loads and runs cleanly.

## Requirements

### Requirement: Scenario files
Scenarios SHALL be JSON files in a `test_data` folder alongside the tests. Each SHALL declare a random seed and an ordered list of steps. Each step is one of:
- a command (the same commands the player can issue)
- advance N ticks
- advance until a condition holds, with a required tick limit
- an expectation, which is a condition that must hold

Conditions SHALL use the shared condition format.

#### Scenario: Valid scenario
- **WHEN** a scenario file contains a seed, a start-action command, an advance-until step with a limit, and an expectation
- **THEN** the harness accepts and runs it

### Requirement: Headless scenario runs
Scenarios SHALL run against the simulation core without a browser or real time, and use the shipped `data/` content unless a scenario names a fixture content set.

#### Scenario: Fast playthrough
- **WHEN** a scenario simulates 10 in-game hours
- **THEN** it completes in a few seconds or less

### Requirement: Clear failures
A scenario SHALL fail when:
- a command is rejected, unless the step marks rejection as expected
- an expectation does not hold
- an advance-until step reaches its tick limit without its condition holding

A failure SHALL report the step index, the unmet condition labels and the current tick.

#### Scenario: Progression blocker
- **WHEN** an advance-until step waits for a level that can never be reached within its limit
- **THEN** the scenario fails at that step, reporting the unmet label and the tick limit reached

### Requirement: Happy-path playthrough
The test suite SHALL include a happy-path scenario that unlocks all content shipped so far, and SHALL run it on every test run to catch progression-breaking regressions.

#### Scenario: Regression caught
- **WHEN** a content change makes a required unlock unreachable
- **THEN** the happy-path scenario fails

### Requirement: Browser smoke test
An end-to-end test SHALL load the built application in a real browser and fail on any console error.

#### Scenario: Console error fails the test
- **WHEN** the application logs a console error during load
- **THEN** the end-to-end test fails

### Requirement: Test hook
In development and test builds only, the application SHALL expose a hook that can read the current game state, load a given state, issue commands, advance ticks and set the speed multiplier. The hook SHALL NOT exist in production builds.

#### Scenario: Hook drives the game
- **WHEN** an end-to-end test loads a state through the hook and advances 5000 ticks
- **THEN** reading the state through the hook shows the tick counter 5000 ticks later

#### Scenario: Hook absent in production
- **WHEN** the production build is loaded
- **THEN** the test hook is not available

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
