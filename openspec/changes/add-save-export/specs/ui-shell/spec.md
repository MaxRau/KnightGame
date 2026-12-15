## REMOVED Requirements

### Requirement: Top bar contents
**Reason**: Its disabled Save/Load placeholders become working buttons; the requirement is replaced by "Top bar with save controls" so the outdated "Disabled save buttons" scenario goes with it.
**Migration**: See "Top bar with save controls" below.

## ADDED Requirements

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
