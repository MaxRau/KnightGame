# Tasks

## 1. Persistence

- [x] 1.1 Add `exportSave(state, now)` and `importSave(text, content)` to `src/persistence/save.ts` (UTF-8 safe base64 around `serializeSave`/`parseSave`, trimming whitespace, a distinct "not a save" result for bad base64); verify in `tests/unit/persistence.test.ts` the export round trip (deep-equal state), the "ä" character name, the "hello" garbage string, a newer-version export, and a v1 export migrating to the current version

## 2. Store and UI

- [x] 2.1 Add a `replaceState` path to the UI store that swaps the state, clears the log, writes local storage immediately, resets the autosave timer and clears any pending broken-save confirmation, with no catch-up; verify in `tests/ui/store.test.tsx` that after replacing, local storage holds the new state and no offline summary is shown
- [x] 2.2 Build the export dialog (read-only text box, Copy with clipboard fallback and a "copied" confirmation, Download as `knightgame-<name>-<date>.txt`) and wire the Save button; verify the "Save opens export", "Copy" and "Download" scenarios in `tests/ui/shell.test.tsx`
- [x] 2.3 Build the import dialog (paste box, file picker, inline rejection message, confirmation showing save time, character name and dropped-content warning count) and wire the Load button; verify the "Load opens import", "Rejected paste", "Cancel import" and "Confirmed import" scenarios in `tests/ui/shell.test.tsx`
- [x] 2.4 Replace the `app.saveSoon`/`app.loadSoon` catalog entries with the dialog texts (titles, buttons, rejection reasons, confirmation); verify that `tests/unit/text.test.ts` passes, with no missing keys
- [x] 2.5 Add an e2e round trip to `e2e/ui.e2e.ts`: gain an item, export, start a new game, import the string, confirm, reload and see the item; verify with `bun run e2e`

## 3. Integration

- [x] 3.1 Run `bun run typecheck`, `bun run lint`, `bun test` and `bun run build`, and verify that all pass
