In addition to writing unit tests for all libraries/components, write an E2E test framework that uses playwright to load the actual application and confirm there are no console errors. Then there should be a test_data folder alongside tests that contains a structured description of a series of performed actions. Tests should be able to be written to confirm if a set of actions are taken to completion or for set amounts of time that you end up in a particular game state with particular activities unlocked.

The test should be able to leverage the ticks architecture to run through a playthrough almost instantly.

As we develop the game we can have a "happy path" playthrough file that unlocks all content and beats the game, catching progression breaking regressions.

