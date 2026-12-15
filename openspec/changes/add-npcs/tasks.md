# Tasks

## 1. Content schema and loading

- [x] 1.1 Add the `met` and `affinity` condition leaves (validation in `src/content/condition.ts`, evaluation in `src/sim/conditions.ts`, labels "Met {npc}" and "Affinity {min} with {npc}" in `src/text/conditions.ts` and `data/text/en.json`); verify with new cases in `tests/unit/conditions.test.ts` (met/not met, affinity at and below `min`, labels, unknown NPC id rejected at load)
- [x] 1.2 Add `dialogueEffectSchema` (`setFlag`, `giveItem`, `takeItem`, `gainCoins`, `payCoins`, `rapport`, `xp`) and the NPC schema (name, description, `baseAffinity` 0–100, `talk` condition, `greetings`, `nodes` with options `id`/`text`/`condition`/`hidden`/`once`/`effects`/`next`), and `npcs: [{ npc, presence? }]` on locations; wire `data/npcs/` into `readDirs.ts`/`loader.ts`/`Content`; verify with schema cases in `tests/unit/content-loader.test.ts`
- [x] 1.3 Add the NPC cross-reference checks from the game-data spec (location NPC ids, leaf NPC ids, greeting and next-node ids, effect items/flags/subskills/NPCs, unique option ids, last greeting unconditional) and the once-only rule for free rewards; verify with a failing-content test per check, including "dangling next node `ask_bears`", "unknown NPC `forest.hermit`" and "repeatable free XP"

## 2. Engine

- [x] 2.1 Add `GameState.npcs`, the `openConversation` and `chooseOption` commands, the `npcMet` and `rapportChanged` events and the reject codes (`npcNotHere`, `npcLocked`, `noOption`, `optionLocked`) in `src/sim/types.ts`; `newGame` initialises every NPC; verify in `tests/unit/engine.test.ts` that a new game has every NPC unmet with rapport 0
- [x] 2.2 Create `src/sim/npcs.ts`: presence at a location, talk lock with requirement leaves, rapport clamping, affinity and tier, and the present-NPCs query; add the `npc_affinity` special attribute; verify every npcs-spec scenario (presence condition, locked NPC, rapport clamp +5, affinity 59 Neutral, clamp to 100) in a new `tests/unit/npcs.test.ts`
- [x] 2.3 Create `src/sim/dialogue.ts`: greeting selection, option visibility (hidden, once-used) and lock check including implicit cost leaves, the node view query, and applying effects in order with their events; wire both commands into `engine.ts`; verify every dialogue-spec scenario (next node, end, first greeting, locked option, once-only, talk while working leaves Chop's progress unchanged, NPC not here, gift, can't afford) in a new `tests/unit/dialogue.test.ts`
- [x] 2.4 Make `openConversation` mark met and emit `npcMet` only the first time; verify the "First conversation" and "Second conversation" scenarios, and that a subskill unlocked by a `met` leaf unlocks on that command

## 3. Persistence

- [x] 3.1 Bump `SAVE_VERSION` to 3 and add `MIGRATIONS[2]` (adds `npcs`); sanitise NPC state (drop unknown NPCs and option ids, clamp rapport, fill missing NPCs); verify in `tests/unit/persistence.test.ts` that a v2 save loads with every NPC unmet, and that a save naming a removed NPC loads with a warning

## 4. Shipped content

- [x] 4.1 Add Rhetoric → Persuasion (unlock on meeting any starter NPC, XP overrides, `npc_affinity` rewards, Charisma +1 at levels 3 and 7) and the `npc_affinity` attribute data; verify the "Persuasion unlocks" and "Persuasion raises affinity" scenarios in a new `tests/unit/npc-content.test.ts`
- [x] 4.2 Write `data/npcs/` for Ulrich (Kleinacker Field), Old Wendel (Trapper's Hut) and Marthe (Charcoaler's Glade), with first/later greetings, two or more lore topics using `design_docs/setting.md`, a farewell, a once-only gift for Wendel and Marthe using forest drops, persuasive once-only options granting Persuasion XP, and one affinity-gated option each; list them on their locations; verify in `tests/unit/npc-content.test.ts` the "Meet the reeve", "Gift to Marthe" and "Reachable gate" scenarios, and that every node is reachable from a greeting
- [x] 4.3 Add `tests/test_data/npcs.json` (meet Ulrich, choose a lore topic and a persuasive option, check Persuasion unlocked with XP), extending the scenario harness `commandSchema` with `openConversation`/`chooseOption`; verify that it passes in `tests/scenarios/scenarios.test.ts`

## 5. UI

- [x] 5.1 Add the text-catalog entries (People heading, affinity tiers, Leave, NPC-met and rapport messages, dialogue cost messages, new reject reasons) and map the new events in `src/ui/log.ts`; verify in `tests/ui/log.test.tsx` the "Rapport message" scenario and that each new event renders
- [x] 5.2 Build `PeopleSection` (present NPCs with tier, locked NPCs greyed with requirement tooltip) and add it to `LocationView` in the new section order; verify the "People at the hut", "No people" and "Field layout" scenarios in `tests/ui/main.test.tsx`
- [x] 5.3 Build `DialoguePanel` (name, description, tier, node text, option buttons with locked state and requirement labels, Leave, active-action progress with stop) and the conversation UI state, closing on end, tab switch and location change; verify every ui-dialogue-view scenario and "Conversation replaces sections" in a new `tests/ui/dialogue.test.tsx`
- [x] 5.4 Add an e2e conversation to `e2e/ui.e2e.ts` (talk to Ulrich, pick a topic, leave); verify with `bun run e2e`

## 6. Integration

- [x] 6.1 Run `bun run typecheck`, `bun run lint`, `bun test` and `bun run build`, and verify that all pass
