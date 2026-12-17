# ui-shell Specification

## Purpose

Defines the page layout that frames every view: six fixed regions, the persistent top bar, tab navigation, and app-level dialogs such as the offline catch-up summary.

## Requirements

### Requirement: Six-region layout
The page SHALL consist of:
- a full-width top bar
- a tab bar directly below it, the same width as the main panel
- a main panel taking about the middle half of the width
- a left panel and a right panel of about one quarter of the width each
- a bottom panel

The bottom panel SHALL be an empty placeholder in stage 1.

#### Scenario: Regions present
- **WHEN** the game loads in a 1280-pixel-wide window
- **THEN** all six regions are visible, and the tab bar's horizontal extent matches the main panel's

### Requirement: Top bar with save controls
The top bar SHALL show the character name, Save and Load buttons, and the game version. The Save button SHALL open the export dialog and the Load button SHALL open the import dialog.

#### Scenario: Save opens export
- **WHEN** the player clicks Save
- **THEN** a dialog shows the exported save string with Copy and Download buttons

#### Scenario: Load opens import
- **WHEN** the player clicks Load
- **THEN** a dialog offers a text box for a save string and a file picker

### Requirement: Export dialog
The export dialog SHALL show the save string in a read-only text box, a Copy button that copies it to the clipboard, and a Download button that saves it as a text file named with the character name and date. The string SHALL be taken when the dialog opens.

#### Scenario: Copy
- **WHEN** the player clicks Copy in the export dialog
- **THEN** the save string is on the clipboard and the button confirms it was copied

#### Scenario: Download
- **WHEN** the player clicks Download
- **THEN** a `.txt` file containing the save string is downloaded

### Requirement: Import dialog
The import dialog SHALL accept a pasted string or a chosen file, report a rejected import inline without closing, and for a valid save show its save time and character name with Confirm and Cancel buttons. Confirming SHALL close the dialog and show the imported game.

#### Scenario: Rejected paste
- **WHEN** the player pastes an invalid string and clicks Load
- **THEN** the dialog stays open and shows why the save was rejected

#### Scenario: Confirmed import
- **WHEN** the player loads a valid save and clicks Confirm
- **THEN** the dialog closes and the views show the imported game's location, inventory and skills

### Requirement: Dev speed control
In development builds only, the top bar SHALL offer a speed multiplier control (at least 1x, 10x, 100x and pause). It SHALL NOT appear in production builds.

#### Scenario: Speed up in dev
- **WHEN** a developer selects 100x in a development build
- **THEN** the simulation advances 100,000 ticks per real second

### Requirement: Main tab bar
The tab bar SHALL switch the main panel between the Location view and the Map view. The Location view is the default.

#### Scenario: Switch to map
- **WHEN** the player clicks the Map tab
- **THEN** the main panel shows the known places list

### Requirement: Side panel tabs
The left panel SHALL have tabs for Inventory, Equipment, Stats, Skills and Improvements. The right panel SHALL have tabs for Log, Quests and Factions, with Factions shown disabled until factions exist.

#### Scenario: Left tab switch
- **WHEN** the player clicks the Skills tab in the left panel
- **THEN** the left panel shows the skill view, and the main panel is unchanged

#### Scenario: Improvements tab
- **WHEN** the player clicks the Improvements tab in the left panel
- **THEN** the left panel lists the built upgrades

#### Scenario: Quests tab
- **WHEN** the player clicks the Quests tab in the right panel
- **THEN** the right panel shows the quest view

### Requirement: Offline summary dialog
After offline catch-up, the game SHALL show a dismissible dialog summarising the time simulated, XP gained per subskill, levels gained, items gained and coins gained. No dialog SHALL appear when no catch-up was simulated.

#### Scenario: Returning player
- **WHEN** the game loads after 2 hours away with an action active
- **THEN** a dialog shows "2h 0m" simulated and the gains during that time
