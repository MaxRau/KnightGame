# Tasks

## 1. Content schema and loading

- [x] 1.1 Add the `faction` (`minRank`) and `reputation` (`min`) condition leaves with catalog labels; verify the "Rank leaf" and "Not a member" scenarios in `tests/unit/conditions.test.ts`
- [x] 1.2 Add the faction schema (join condition, ranks with `id`/`name`/`minReputation`/`condition`/`rewards`), `faction` on NPCs, the `joinFaction`/`advanceRank`/`reputation` effects and the `reputation` quest reward; wire `data/factions/` into `readDirs.ts`/`loader.ts`/`Content`; verify with schema cases in `tests/unit/content-loader.test.ts`
- [x] 1.3 Add the faction cross-reference checks (faction and rank ids everywhere, unique rank ids, non-decreasing thresholds, reward attributes and flags); verify with a failing-content test per check, including "unknown rank `wardens.ranger`"

## 2. Engine

- [x] 2.1 Add `GameState.factions`, the events (`reputationChanged`, `factionJoined`, `rankAdvanced`) and reject codes in `src/sim/types.ts`; `newGame` initialises every faction; verify in `tests/unit/engine.test.ts`
- [x] 2.2 Create `src/sim/factions.ts`: reputation changes (floor 0), join check and join, next-rank check and promotion, and the faction query (known factions, held rewards, next-rank labels, promotion available); verify every factions-spec scenario in a new `tests/unit/factions.test.ts`
- [x] 2.3 Add per-loop action `inputs` (schema field, cross-reference to items, implicit free-item leaves in availability, consume at loop start, stop "locked" when the next loop can't pay); verify the "Charcoal loop" and "Locked without inputs" scenarios in `tests/unit/engine.test.ts`, and that a split advance with inputs matches one advance
- [x] 2.4 Wire the dialogue effects with implicit locks and the quest reward; verify the "Ask for promotion", "Not yet" and "Faction quest" scenarios in `tests/unit/dialogue.test.ts` and `tests/unit/quests.test.ts`
- [x] 2.5 Add rank rewards as an attribute source in `computeAttributes`/`attributeBreakdown`, and the +10 member term in NPC affinity; verify the "Cumulative rank rewards", "Rank modifier" and "Fellow member" scenarios

## 3. Persistence

- [x] 3.1 Bump `SAVE_VERSION` to 5 and add `MIGRATIONS[4]` (adds `factions`, grants 10 reputation per already-completed entry quest); sanitise faction state; verify in `tests/unit/persistence.test.ts` with a v4 save that completed Snares and Patience

## 4. Shipped content

- [x] 4.1 Write `data/factions/` for the Wardens of the Dornwald and the Charcoal-burners' Fellowship (four ranks each, thresholds, conditions, rewards); set `faction` on Wendel and Marthe and add their join, faction-lore and promotion dialogue; add reputation rewards to Snares and Patience and Wood for the Kiln; verify the "Join the Wardens" and "Join the Fellowship" scenarios in a new `tests/unit/faction-content.test.ts`
- [x] 4.2 Add Hunting → Falconry with Fly the Hawk at Hart's Run, and gate King's Steps → White Ruins on Wardens membership; verify the "Falconry at Huntsman" and "Ruins gated" scenarios
- [x] 4.3 Add the charcoal item and Make Charcoal at Charcoaler's Glade (3 pine logs per loop); verify the "Make Charcoal" scenario
- [x] 4.4 Add two rank-gated reputation quests per faction with dialogue; add a content test that each faction's total reputation sources reach its top rank's threshold; verify both in `tests/unit/faction-content.test.ts`
- [x] 4.5 Add `tests/test_data/factions.json` (complete Snares and Patience, join the Wardens, complete their quests, ask for promotion up to Warden) with faction assertions in the scenario harness; verify the "Reach top rank" scenario passes in `tests/scenarios/scenarios.test.ts`

## 5. UI

- [x] 5.1 Add the text-catalog entries (Not a member, reputation, highest rank reached, promotion available, faction event messages) and map the events in `src/ui/log.ts`; verify the "Promotion message" scenario in `tests/ui/log.test.tsx`
- [x] 5.2 Enable the Factions tab and build `FactionsView` (joined first, rank, reputation, held rewards, next-rank requirements, top-rank message, expandable rank ladder, empty state); verify the "Factions tab", "Member entry", "Top rank" and "Expand ranks" scenarios in a new `tests/ui/factions.test.tsx` and in `tests/ui/shell.test.tsx`
- [x] 5.3 Show faction ranks as a source in the Stats breakdown; verify in `tests/ui/progress.test.tsx`
- [x] 5.4 Add an e2e test to `e2e/ui.e2e.ts` (dev-hook state with a completed entry quest, join through Wendel, Factions tab shows Beater); verify with `bun run e2e`

## 6. Integration

- [x] 6.1 Run `bun run typecheck`, `bun run lint`, `bun test` and `bun run build`, and verify that all pass
