# Design: Factions

## Context

After `add-npcs` and `add-quests`: NPCs have dialogue with an extensible effect union, quests have an extensible reward union (the same union plus quest-only members), and conditions have `met`, `affinity` and `quest` leaves. Attributes are computed from base values plus subskill rewards, equipment, buffs and upgrades (`computeAttributes`/`attributeBreakdown`). `SAVE_VERSION` is 4.

## Goals / Non-Goals

**Goals:**
- Factions are pure data plus one small sim module. Everything they unlock goes through condition leaves, and everything they grant goes through attributes and flags.
- Morrowind-style progression: reputation from deeds, promotion on request from a faction NPC.

**Non-Goals:**
- Merchants and faction shops (no trading system yet). Expulsion, rival or exclusive factions, faction-wide disposition beyond the +10 member affinity term, faction tax or dues.

## Decisions

- **State:** `GameState.factions: Record<factionId, { reputation: number; rank: number | null }>` (rank index, null = not a member), initialised for every faction. *Alternative:* store rank ids. Rejected: indices make "at least rank X" a comparison. Sanitising maps out-of-range indices to the highest valid rank, with a warning.
- **Promotion is an explicit effect**, not automatic on reaching the threshold. This matches the design doc's Morrowind reference and gives each promotion a dialogue moment. The faction query still reports "promotion available" so the UI can nudge the player ("Speak to Old Wendel to advance").
- **Join requirement = join condition AND first-rank requirements.** This lets content express "needs 10 reputation to join" either way, and the loader guarantees the first rank is meaningful.
- **Rank rewards reuse `rewardEffectSchema`** (attribute modifier or set flag) from subskill level rewards. Flags from rank rewards stay set (flags are monotonic in this game), and attribute modifiers are computed from the current rank in `computeAttributes` as a new source, labelled by rank name in the breakdown.
- **NPC faction term:** `faction?: string` on NPCs. The affinity formula gains `+10 if member of npc.faction`. Kept constant, not rank-scaled, to stay readable. Tuning can come later.
- **Reputation budget:** ranks at 0 / 15 / 35 / 60 reputation (tuned in content). Sources: the entry quest's reputation reward (10, added to Snares and Patience and Wood for the Kiln), two faction quests per faction (about 20 and 30), and once-only dialogue options. A content test sums all reputation sources per faction and checks it reaches the top rank's threshold, so finite quests can't strand a player.
- **Falconry** unlocks on `{ faction: "wardens", minRank: "wardens.huntsman" }`. Its Fly the Hawk action at Hart's Run drops pheasant feathers and a new rare item.
- **Action inputs (new, general).** Actions today can't consume items per loop: only upgrade builds and sowing consume items. Make Charcoal needs it, and crafting will later, so actions gain `inputs: [{ item, count }]`. They are consumed at loop start, checked as implicit free-item leaves in `actionAvailability` (the same leaves as upgrade costs), and re-checked before each next loop, stopping with "locked" when short. Charging at loop start rather than at completion keeps offline catch-up simple: a loop that started has paid. *Alternative:* a one-shot upgrade-style action. Rejected: charcoal should be a repeating trade. **Make Charcoal** has a location unlock `{ faction: "fellowship", minRank: <rank 2> }`.
- **White Ruins gate:** the existing exit gains `unlock: { faction: "wardens", minRank: "wardens.beater" }`. Saves of players already standing in the White Ruins stay valid: exits only gate moves, and leaving is ungated.

## Risks / Trade-offs

- [Gating an existing location surprises current players] → the White Ruins currently has only a forage action, and the gate is reachable mid-game. Call it out in the release notes.
- [Faction content needs many dialogue nodes] → joining and promotion use a shared node pattern per faction NPC (ask about the faction → join / ask for promotion), documented in the content files.
- [Action inputs touch the core action loop] → covered by the existing split-advance equality tests plus new input cases. Actions without `inputs` behave exactly as before.

## Migration Plan

Save v4 → v5: add `factions: {}`; sanitising fills every faction with reputation 0 and no membership. Content: Wendel and Marthe gain `faction` and new dialogue nodes; Snares and Patience and Wood for the Kiln gain reputation rewards (players who already completed them don't get it retroactively: the migration grants 10 reputation per already-completed entry quest).
