## ADDED Requirements

### Requirement: Save export
The player SHALL be able to export the complete current game state as a single text string: the same versioned save the autosave writes, as UTF-8 JSON encoded in base64. The export SHALL include everything the autosave includes, and SHALL NOT change the game state.

#### Scenario: Export round trip
- **WHEN** the player exports a save, then imports that string into a new game
- **THEN** the imported state equals the exported state, including inventory, skills, location and every other saved field

#### Scenario: Non-ASCII text survives
- **WHEN** the character name contains "ä" and the save is exported and imported
- **THEN** the imported character name is unchanged

### Requirement: Save import
The player SHALL be able to import a save from a pasted string or from a text file. Surrounding whitespace SHALL be ignored. The decoded save SHALL be loaded under the same rules as a stored save: older versions are migrated, and references to removed content are dropped with a warning.

#### Scenario: Import from file
- **WHEN** the player picks a file holding an exported save string
- **THEN** the save is loaded as if the string had been pasted

#### Scenario: Older version imported
- **WHEN** the player imports a save exported at an older save version
- **THEN** it is migrated to the current version and loaded

### Requirement: Rejected imports leave the game unchanged
An import that isn't valid base64, doesn't decode to a save, or comes from a newer, unknown save version SHALL be rejected with a message saying why. The current game and the stored save SHALL be unchanged.

#### Scenario: Garbage string
- **WHEN** the player pastes "hello" as a save
- **THEN** the import is rejected as not a save, and the current game continues unchanged

#### Scenario: Newer version
- **WHEN** the player imports a save whose version is newer than the game's
- **THEN** the import is rejected, saying the save comes from a newer version of the game

### Requirement: Imports replace the game only after confirmation
A valid import SHALL show the time it was saved and the character name, and SHALL replace the current game only after the player confirms. Once confirmed, the imported state SHALL become the current game and SHALL be written to local storage immediately.

#### Scenario: Cancel import
- **WHEN** the player pastes a valid save and cancels at the confirmation
- **THEN** the current game and the stored save are unchanged

#### Scenario: Confirmed import persists
- **WHEN** the player confirms an import and reloads the page straight away
- **THEN** the game resumes from the imported save

### Requirement: Imports skip offline catch-up
An imported save SHALL resume at the moment it was saved: no offline catch-up SHALL be simulated for the time since it was exported, and no offline summary SHALL be shown.

#### Scenario: Old export
- **WHEN** the player imports a save exported three days ago with an action active
- **THEN** the game resumes at the exported tick with that action active, and no catch-up summary appears
