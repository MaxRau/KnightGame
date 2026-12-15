# Design: Save export and import

## Context

`src/persistence/save.ts` already has the whole pipeline for a stored save: `serializeSave` writes `{ saveVersion, savedAt, state }` as JSON, and `parseSave` validates it, migrates it through `MIGRATIONS` and sanitises it against content. `startSession` adds offline catch-up. The top bar renders disabled Save/Load buttons with "coming later" tooltips.

## Goals / Non-Goals

**Goals:**
- Export and import reuse the existing save format and parser exactly, so later changes that add state (NPCs, quests, factions) only need their usual migration and sanitising.
- Import can never damage the current game or the stored save unless the player confirms.

**Non-Goals:**
- Multiple save slots, cloud saves, compression or encryption. The string isn't tamper-proof. Editing it is the player's business, and sanitising keeps the result valid.
- Exporting the event log (it isn't saved, see ui-event-log).

## Decisions

- **Encoding: base64 of UTF-8 JSON.** `btoa` only handles Latin-1, so encode through `TextEncoder` and decode with `TextDecoder`. A plain JSON paste isn't accepted. One format keeps the import path simple, and the design doc asks for base64. *Alternative:* compress first (e.g. deflate). Rejected for now: saves are small, and it would make the format depend on a compression API.
- **Pure functions in `save.ts`:** `exportSave(state, now): string` and `importSave(text, content): ParseResult | { status: "notBase64" }`. The UI does the confirmation and the storage write, so the logic stays testable without a DOM.
- **No catch-up on import.** The export captures a moment. Simulating up to 24 h from an old export would surprise the player and make round trips non-deterministic. The imported `savedAt` is kept only for display. The local-storage write uses the current time, so the next session's catch-up counts from the import.
- **Replacing state:** the store gets a `replaceState(state)` path that stops nothing and emits nothing: it swaps the state, clears the event log, writes local storage immediately and resets the autosave timer. If the stored save was broken and is awaiting confirmation (see persistence "Versioned save format"), confirming an import counts as that confirmation. The broken save is already backed up under its backup key.
- **Download:** a Blob with an object URL and a temporary `<a download>`. Named `knightgame-<character>-<yyyy-mm-dd>.txt`, with the character name reduced to safe filename characters.
- **File import:** `<input type="file" accept=".txt,text/plain">` read with `File.text()`, then the same path as a paste.

## Risks / Trade-offs

- [Clipboard API unavailable (non-secure context, permissions)] → fall back to selecting the text box contents and telling the player to copy manually.
- [Very old exports that predate a removed content id] → already handled by sanitising, which drops them with warnings. The import confirmation also shows the warning count.
- [Import while an action runs] → the action stops with the old state. The imported state carries its own active action, if any.
