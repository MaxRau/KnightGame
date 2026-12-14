# Design

## Context

Content-only change on top of the `add-core-engine` schemas. See proposal.md for motivation and specs/starter-content for the guarantees. All values below are **first-pass tuning values**. Changing them doesn't need a spec change, as long as the spec's guarantees still hold (for example, sparrowhawk ≤ 2%, gate at Farming 2).

## Goals / Non-Goals

**Goals:** a playable 10-20 minute loop at 1x that touches every engine feature: gating, drops, consumables, buffs, equipment, a special attribute, fast travel and subskill unlocks.

**Non-Goals:** tools (axe, sickle) and their items, coins sinks or vendors, any balance beyond "feels okay".

## Decisions

### D1. Ids and files

| File | Entries |
|---|---|
| `data/locations/starter.json` | `farm` (start, theme `farm`), `forest` (theme `forest`) |
| `data/actions/farm.json` | `farm.till`, `farm.weed` |
| `data/actions/forest.json` | `forest.hunt`, `forest.chop` |
| `data/items/starter.json` | the items in D4 |
| `data/skills/*.json` | adds subskills `herbalism.farming`, `hunting.tracking`, `silvestria.woodcutting` |
| `data/attributes.json` | adds special attribute `hunting_power` (visible, base 0, name "Hunting Power") |

Every entry carries its own display text (`name`, `description`, and reward/buff `label`s), as `game-text` requires. The ids above never appear in game.

### D2. Route
- `farm → forest`: `travelTicks` 5000, unlock `{ subskill: herbalism.farming, minLevel: 2 }`.
- `forest → farm`: `travelTicks` 5000, no unlock.

### D3. Actions (durations in ticks; success uses base/weights/perLevel/min/max)

| Action | Subskill / XP | Duration base · speedFrom | Success | Drops (chance, qty) |
|---|---|---|---|---|
| Till | farming 10 | 2000 · STR 0.01, perLevel 0.05 | 0.85 + END 0.005, perLevel 0.02, max 0.98 | coins (0.30, 1-3); earthworm (0.15, 1) |
| Weed | farming 8 | 2500 · DEX 0.01, perLevel 0.05 | 0.80 + PER 0.01, perLevel 0.02, max 0.98 | weeds (1.0, 1-2); sorrel (0.06, 1); feverfew (0.02, 1) |
| Hunt | tracking 15 | 4000 · DEX 0.01, perLevel 0.05 | 0.50 + PER 0.02 + LCK 0.01 + hunting_power 0.05, perLevel 0.04, max 0.95 | rabbit meat (0.6, 1); rabbit pelt (0.4, 1); pheasant feather (0.2, 1-3); sparrowhawk (0.01, 1) |
| Chop | woodcutting 12 | 3000 · STR 0.015, perLevel 0.05 | 0.80 + STR 0.01, perLevel 0.02, max 0.98 | pine log (1.0, 1-2); branch (0.3, 1-2); bird egg (0.02, 1); mushroom (0.03, 1) |

All min values are 0.05. With the XP table `[100, 300, …]`, Farming 2 takes about 30 tills (about 1-1.5 minutes at 1x), and a Sparrowhawk takes about 100 successful hunts on average (roughly 10-12 minutes at 1x).

### D4. Items

| Id | Type / subtype | Rarity | Value | Notes |
|---|---|---|---|---|
| `farm.earthworm` | material / bait | common | 1 | |
| `farm.weeds` | material / compost | common | 0 | |
| `herb.sorrel` | consumable / herb | uncommon | 8 | buff PER +2 for 60000 ticks |
| `herb.feverfew` | material / medicine | rare | 20 | medicine ingredient later |
| `game.rabbit_meat` | material / cooking | common | 3 | |
| `game.rabbit_pelt` | material / tailoring | common | 4 | |
| `game.pheasant_feather` | material / fletching | common | 2 | |
| `animal.sparrowhawk` | equipment / companion | rare | 150 | PER +2, hunting_power +2 |
| `wood.pine_log` | material / carpentry | common | 2 | |
| `wood.branch` | material / carpentry | common | 1 | |
| `forest.bird_egg` | material / cooking | uncommon | 6 | |
| `forest.mushroom` | material / cooking | uncommon | 5 | |

### D5. Subskill unlocks and rewards
- Farming: unlocked at start. Rewards: L1 END +1, L3 DEX +1, L5 PER +1, L7 `consumable_slots` +1.
- Tracking: unlock `{ visited: forest }`. Rewards: L1 PER +1, L4 DEX +1, L7 `loadout_slots` +1.
- Woodcutting: unlock `{ visited: forest }`. Rewards: L1 STR +1, L3 END +1, L5 STR +1, L7 `consumable_slots` +1.

These rewards put both the second consumable slot and the second loadout within reach of the starter content, so the locked UI can be tested in real play.

### D6. Happy-path scenario (`tests/test_data/happy_path.json`, seed 1)
1. Start `farm.till` and advance until Farming ≥ 2 (max 1,000,000 ticks).
2. Start `farm.weed` and advance until owning sorrel ≥ 1 and feverfew ≥ 1 (max 5,000,000).
3. Move to `forest` and advance until visited (max 10,000). Expect Tracking and Woodcutting unlocked.
4. Start `forest.hunt` and advance until owning a sparrowhawk (max 20,000,000). Equip it in companion. Expect PER increased.
5. Start `forest.chop` and advance until Woodcutting ≥ 1 (max 1,000,000).
6. Fast travel to `farm` and advance until at farm. Use `herb.sorrel`. Expect the buff active.

The tick limits are about 10x the expected value, so a lucky or unlucky seed doesn't matter, while an unreachable goal still fails quickly.

## Risks / Trade-offs

- [The happy path passes only because of a lucky seed] → A second test runs the same scenario with 5 different seeds.
- [Values feel off in play] → Tuning only touches JSON, and the happy path guards against breaking progression.
