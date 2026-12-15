# Proposal: NPCs and dialogue

## Why

The world so far is places and actions, with nobody in it. `design_docs/stage_2/npcs.md` adds people: NPCs at locations, with dialogue, interaction conditions and an affinity toward the player. NPCs are the foundation of stage 2. Quests are given by NPCs and factions are joined through them, so NPCs come before `add-quests` and `add-factions`.

## What Changes

- **NPC content type** (`data/npcs/*.json`): id, name, short description, a base affinity, an optional talk condition and a dialogue graph. Locations list the NPCs present there, each with an optional presence condition. One NPC can appear in several locations.
- **Dialogue**: a graph of nodes (NPC text) and options (player replies). Options can have conditions (shown greyed with requirements, or hidden), can be marked once-only, and can lead to another node or end the conversation. Options apply **dialogue effects**: set a flag, give or take items, gain or pay coins, change rapport with an NPC, grant XP. The effect list is extensible, so quests and factions can add their own. Greetings pick the opening node by condition (for example, a first meeting versus later visits).
- **Talking is instant**: choosing an option is a command at the current tick and doesn't stop the active action. Moving away ends the conversation.
- **Affinity**: each NPC's affinity toward the player (0–100, shown as a tier such as Wary or Friendly) is computed from the NPC's base affinity, the rapport earned with that NPC, Charisma, and a new `npc_affinity` attribute that subskill rewards can raise. Quests and factions add more sources later.
- **New condition leaves**: `met` (has talked to an NPC) and `affinity` (minimum affinity with an NPC).
- **Persuasion**: a new Rhetoric → Persuasion subskill, unlocked on meeting the first NPC. It gains XP from persuasive dialogue options and raises `npc_affinity` and Charisma as it levels.
- **Starter NPCs**: Ulrich the reeve (Kleinacker Field, who collects the Count's share), Old Wendel the trapper (Trapper's Hut) and Marthe the charcoal-burner (Charcoaler's Glade), each with greetings, a few lore topics, a once-only gift that builds rapport, and one option that needs some affinity. Their dialogue leaves room for the quests that `add-quests` hangs on them.
- **UI**: a People section in the Location view lists the NPCs present. Clicking one opens a dialogue panel in the main panel showing the NPC's name, affinity tier, current text and the options.
- **BREAKING (save format)**: game state gains per-NPC met status, rapport and used once-only options. The save version goes to 3 with a migration.

## Capabilities

### New Capabilities
- `npcs`: the NPC content type, presence at locations, talk conditions, met status and affinity.
- `dialogue`: dialogue graphs, greetings, options with conditions and once-only use, dialogue effects and the choose-option command.
- `npc-content`: the shipped NPCs, their placement and dialogue guarantees, and the Persuasion subskill.
- `ui-dialogue-view`: the People section and the dialogue panel.

### Modified Capabilities
- `conditions`: new `met` and `affinity` leaf types.
- `game-data`: NPC content type and its cross-reference checks.
- `ui-main-view`: the Location view gains a People section.
- `ui-event-log`: messages for meeting an NPC and changes in rapport.

## Impact

- **Sim**: `src/sim/types.ts` (state `npcs`, the `chooseOption` command, events, reject codes); new `src/sim/npcs.ts` (presence, affinity) and `src/sim/dialogue.ts` (greeting, option availability, effects); `conditions.ts` gains the two leaves.
- **Content**: `src/content/schema.ts`, `condition.ts`, `loader.ts`, `readDirs.ts`: NPC schema, dialogue effect schema, `npcs` on locations, cross-references and the once-only rule. New `data/npcs/`, the `npc_affinity` attribute, the Persuasion subskill in `data/skills/rhetoric.json`, location entries and text catalog keys.
- **Persistence**: `SAVE_VERSION` 2→3, migration and sanitising of NPC state.
- **UI**: new `src/ui/main/PeopleSection.tsx` and `DialoguePanel.tsx`; `LocationView` layout; `log.ts` messages.
- **Tests**: unit tests for NPCs, dialogue and the new leaves; content tests for the shipped NPCs; a scenario file talking to Ulrich; UI tests and an e2e conversation.
