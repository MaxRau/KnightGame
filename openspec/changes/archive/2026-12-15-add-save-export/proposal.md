# Proposal: Save export and import

## Why

Progress lives only in the browser's local storage, so the player can't back it up, move it to another browser or machine, or recover from cleared site data. `design_docs/stage_2/saves.md` asks for the whole save state as one base64 string that can be exported and loaded again from a string or a file. The Save and Load buttons in the top bar have been disabled placeholders since stage 1. This change is independent of the other stage 2 changes, so it goes first: every later change (NPCs, quests, factions) then only has to add its state to the save format.

## What Changes

- **Export**: the Save button opens a dialog with the complete current game state as a single base64 string (the same versioned save the autosave writes), with Copy and Download buttons. Download saves it as a `.txt` file.
- **Import**: the Load button opens a dialog where the player pastes a save string or picks a file. The string is base64-decoded and loaded through the same versioning, migration and sanitising rules as the autosave. A bad string is reported and leaves the current game untouched.
- **Confirm before replacing**: a valid import shows when it was saved and asks for confirmation, because it replaces current progress. Once confirmed, it becomes the current game and is written to local storage at once.
- **No catch-up on import**: an imported save resumes at the moment it was exported. Offline catch-up applies only to the autosave.
- The top bar's disabled Save and Load placeholders and their "coming later" tooltips are removed.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `persistence`: adds save export as a base64 string, save import from a string or file, and the rule that imports skip offline catch-up.
- `ui-shell`: the top bar requirement is replaced: Save and Load become working buttons that open the new export and import dialogs.

## Impact

- **Persistence**: `src/persistence/save.ts` gains encode/decode functions (UTF-8 safe base64 around `serializeSave`/`parseSave`). The save format and `SAVE_VERSION` don't change.
- **UI**: `src/ui/TopBar.tsx` and new export/import dialog components; the store gains a "replace state" path that also writes local storage. Text catalog entries replace `app.saveSoon`/`app.loadSoon`.
- **Tests**: unit tests in `tests/unit/persistence.test.ts`; UI tests in `tests/ui/shell.test.tsx`; an e2e round trip (export, start a new game, import).
