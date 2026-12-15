# Design: NPCs and dialogue

## Context

Content is JSON validated with zod (`src/content/schema.ts`) and cross-checked in `loader.ts`. The simulation is pure (`src/sim/`): commands apply at the current tick and return events; the UI reads state through query functions. Conditions are a fixed set of leaf kinds in `src/content/condition.ts`, each with a catalog label. Effects already exist in two shapes: subskill reward effects (attribute modifier, set flag) and consumable item effects (coins, items, flag, buff). Rhetoric has no subskills yet. `SAVE_VERSION` is 2.

## Goals / Non-Goals

**Goals:**
- A dialogue format that quests and factions can extend by adding effect types and leaf kinds, without changing existing dialogue files.
- Keep the sim the single authority: every option choice is validated and applied by a command, never by the UI.

**Non-Goals:**
- Quests, factions, merchants/shops, NPC schedules or movement, portraits, voice. Quest and faction hooks come in their own changes.
- Free-text or procedurally generated dialogue.
- Dialogue that takes game time.

## Decisions

- **Dialogue lives inside the NPC file.** One file per NPC (`data/npcs/<region>.<name>.json` or grouped per region like other content) holds identity, greetings and nodes, matching the design doc ("NPCs have a json representation, including all dialogue"). *Alternative:* separate dialogue files referenced by id. Rejected for now: every graph belongs to exactly one NPC.
- **Conversation position is UI state; the sim is stateless about it.** The `chooseOption { npc, node, option }` command checks presence, talk condition, that the node and option exist, the `once` record and the option condition, then applies effects. The sim returns the next node id (or end) in the command result for the UI to show. Saving the open node was considered and rejected: there's nothing to resume after a reload, and it would need sanitising. A cheating UI could jump to any node, but this is single-player, and every option's own condition is still enforced.
- **Opening a conversation is also a command** (`openConversation { npc }`). It marks met, emits `npcMet` on the first time, and returns the greeting node. Met status has to change state, so it can't be a pure query.
- **One shared effect union.** A `dialogueEffectSchema` discriminated union: `setFlag`, `giveItem`, `takeItem`, `gainCoins`, `payCoins`, `rapport { npc?, amount }`, `xp { subskill, amount }`. It lives next to the consumable item effects. Quests and factions add members (`startQuest`, `turnInQuest`, `joinFaction`, `promote`, `reputation`). Cost effects (`takeItem`, `payCoins`) automatically add implicit requirement leaves to the option's lock check (free-item count and a coins leaf), reported like the upgrade cost leaves in `upgrades.ts`. A new `coins` leaf label is internal to effects and not a content leaf kind.
- **Affinity through the attribute channel.** The subskill influence ("Persuasion makes people like you") goes through a new special attribute `npc_affinity`, per the attributes spec ("Attributes are the only influence channel"). The formula is fixed in rules code: `clamp(base + rapport + 2*(CHA-5) + npc_affinity, 0, 100)`. Later changes add terms (quests completed for this NPC via rapport rewards; shared faction membership). Affinity is computed on read, never stored.
- **State:** `GameState.npcs: Record<npcId, { met: boolean; rapport: number; usedOptions: string[] }>`, initialised for every NPC by `newGame`. `SAVE_VERSION` 3, with `MIGRATIONS[2]` adding an empty `npcs`. Sanitising drops unknown NPCs and unknown option ids, and clamps rapport.
- **Persuasion XP** comes only from once-only dialogue options, so it is finite in this change. That's acceptable: quests in `add-quests` add more sources. Its XP overrides are set so the shipped options reach about level 2 to 3. The unlock is `{ any: [met ulrich, met wendel, met marthe] }`.
- **UI:** `LocationView` holds an `openConversation` UI state `{ npc, node }`. `PeopleSection` is a list of buttons styled like the action grid. `DialoguePanel` renders text and options, plus a compact active-action bar reusing the action button's progress component. A location-change effect clears the conversation.

## Risks / Trade-offs

- [Dialogue JSON is verbose and easy to break] → loader checks for node references, unique option ids and the once-only rule; a content test walks every node from the greetings and fails on unreachable nodes.
- [Affinity tiers could feel meaningless before quests exist] → each starter NPC has an affinity-gated option, so the system pays off in this change.
- [Charisma term makes some content trivially unlocked later] → the 2× factor is small (Charisma 10 gives +10). Tune when faction and quest terms arrive.

## Migration Plan

Save v2 → v3: add `npcs: {}`; sanitising fills in every NPC as not met with rapport 0. No content ids are removed.
