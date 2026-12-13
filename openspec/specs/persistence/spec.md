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
