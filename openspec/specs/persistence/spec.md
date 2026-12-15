# persistence Specification

## Purpose

Defines how a game survives page reloads in stage 1: automatic saving to browser storage, a versioned save format, and catch-up simulation for time spent away.

## Requirements

### Requirement: Autosave
The game SHALL automatically save the complete game state to browser local storage at least every 10 seconds of real time while running, and when the page is hidden or unloaded.

#### Scenario: Reload keeps progress
- **WHEN** the player gains items, waits for an autosave, and reloads the page
- **THEN** the game resumes with those items

### Requirement: Load on start
On start, the game SHALL load the saved state if one exists, and otherwise start a new game.

#### Scenario: No save
- **WHEN** the game starts with no save in local storage
- **THEN** a new game begins at the start location

### Requirement: Versioned save format
Every save SHALL record a save-format version and the real time at which it was written. Loading a save from an older version SHALL migrate it to the current version. A save that is corrupt or from a newer, unknown version SHALL NOT be loaded; the player SHALL be told, and the stored save SHALL be preserved, not overwritten, until the player chooses to start a new game.

#### Scenario: Corrupt save
- **WHEN** local storage holds an unreadable save
- **THEN** the game reports the problem and doesn't overwrite the stored save without the player's confirmation

### Requirement: Saves reference content by id
Saves SHALL reference content only by id. On load, references to content that no longer exists SHALL be dropped with a warning instead of failing the load.

#### Scenario: Removed item
- **WHEN** a save contains 5 units of an item id that was removed from content
- **THEN** the save loads without that item and a warning is logged

### Requirement: Offline catch-up
After loading a save, the game SHALL advance the simulation by the real time elapsed since the save was written, converted to ticks at 1x speed and capped at 24 hours. The player SHALL be shown a summary of what happened during the catch-up.

#### Scenario: Away for two hours
- **WHEN** the player reloads 2 hours after the last save with an action active
- **THEN** the simulation advances 7,200,000 ticks and the player sees a summary of XP and items gained

#### Scenario: Away for three days
- **WHEN** the player returns 72 hours after the last save
- **THEN** only 24 hours (86,400,000 ticks) are simulated

#### Scenario: Clock moved backwards
- **WHEN** the save's timestamp is in the future relative to the current clock
- **THEN** no catch-up is simulated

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
