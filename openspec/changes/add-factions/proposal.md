# Proposal: Factions

## Why

`design_docs/stage_2/factions.md` describes guilds and orders the player joins through NPCs, rising through ranks by reputation and quests, Morrowind-style. Membership unlocks places and skills. With NPCs (`add-npcs`) and quests (`add-quests`) in place, factions give those systems a long-term arc. They also fill the right panel's last disabled tab.

## What Changes

- **Faction content type** (`data/factions/*.json`): id, name, description, join condition, and an ordered list of ranks. Each rank has a name, a reputation threshold, an optional extra condition (for example a subskill level or a completed quest), and rank rewards (attribute modifiers and flags, held while the rank is held, like subskill level rewards).
- **Reputation**: a per-faction number that dialogue effects and quest rewards change. Reputation can be earned before joining and counts once the player joins.
- **Joining and promotion through NPCs**: new dialogue effects `joinFaction` and `advanceRank`. Options using them are locked until the join condition, or the next rank's requirements, are met. Promotion has to be asked for, as in Morrowind, so quest givers can congratulate the player.
- **NPC membership**: NPCs can belong to a faction. Affinity gains a term when the player belongs to the same faction.
- **New condition leaves**: `faction` (member at a minimum rank) and `reputation` (minimum reputation with a faction). These gate locations, actions, subskills, quests and dialogue.
- **Faction quest rewards and offers**: a `reputation` reward type, and faction-gated quest offers using the new leaves.
- **Factions tab** (right panel, enabled): known factions, with joined ones first, showing rank, reputation, rank rewards and the next rank's requirements.
- **Shipped factions**:
  - **Wardens of the Dornwald**: heirs of the old royal huntsmen, led locally by Old Wendel. Four ranks. Rank-gated access to the White Ruins, and a new Hunting → Falconry subskill (a nod to the Falkenried falcon) at Hart's Run for Huntsmen and above.
  - **Charcoal-burners' Fellowship**: Marthe's people. Four ranks. Rank-gated Make Charcoal action (a new charcoal item) at Charcoaler's Glade, and woodcutting bonuses.
  - Two reputation quests per faction.
- **Action inputs**: actions can consume items at the start of each loop, a general mechanism first used by Make Charcoal.
- **Out of scope**: merchants and faction shops (no trading system exists yet; the `faction` leaf is ready to gate them), expulsion, rival or exclusive factions, and faction-wide crime.
- **BREAKING (save format)**: game state gains faction membership, rank and reputation. The save version goes to 5.

## Capabilities

### New Capabilities
- `factions`: the faction content type, reputation, membership, ranks with requirements and rewards, and the faction query.
- `faction-content`: the two shipped factions, their quests, Falconry and Make Charcoal, and their guarantees.
- `ui-factions-view`: the Factions tab.

### Modified Capabilities
- `npcs` (from `add-npcs`): NPCs can belong to a faction; shared membership raises affinity.
- `dialogue` (from `add-npcs`): `joinFaction`, `advanceRank` and `reputation` effects.
- `quests` (from `add-quests`): the `reputation` reward type.
- `conditions`: `faction` and `reputation` leaf types.
- `game-data`: the faction content type and its cross-references.
- `attributes`: faction rank rewards become a modifier source.
- `actions`: actions can consume input items each loop (needed for Make Charcoal, reusable for crafting).
- `ui-shell`: the Factions tab is enabled.
- `ui-event-log`: messages for reputation changes, joining and promotion.

## Impact

- **Sim**: `src/sim/types.ts` (state `factions`, events); new `src/sim/factions.ts`; `attributes.ts` (rank reward source); `npcs.ts` (affinity term); `dialogue.ts`/`quests.ts` (effects and rewards); `conditions.ts` (two leaves).
- **Content**: faction schema, cross-references, `faction` on NPCs; new `data/factions/`; four faction quests; Falconry subskill and action; Make Charcoal action and charcoal item; exit and action gates; dialogue for Wendel and Marthe.
- **Persistence**: `SAVE_VERSION` 4→5, migration and sanitising.
- **UI**: new `src/ui/right/FactionsView.tsx`; Stats breakdown shows faction rank as a source; log messages.
- **Tests**: unit tests for factions and the leaves; content tests; `tests/test_data/factions.json`; UI and e2e tests.

## Order

Builds on `add-npcs` and `add-quests`, which must be applied (and preferably archived) first.
