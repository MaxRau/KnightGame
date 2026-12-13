# Proposal

## Why

The engine and UI need real content to be played and to prove the data-driven design. `design_docs/start.md` asks for a first slice: a farm and a forest, with two actions each, a gated route between them, and some interesting drops. Writing it purely in JSON also tests that new content needs no code.

## What Changes

- Two locations: **Farm** (start) and **Forest**, linked both ways. The move from Farm to Forest is gated on Farming level 2.
- Three subskills:
  - **Herbalism → Farming**, unlocked from the start
  - **Hunting → Tracking**, unlocked when the Forest is first visited
  - **Silvestria → Woodcutting**, unlocked when the Forest is first visited

  Each has attribute rewards at selected levels.
- Farm actions:
  - **Till** gives Farming XP and drops coins and earthworms.
  - **Weed** gives Farming XP and drops weeds, plus a chance of two valuable herbs: Sorrel, a consumable Perception buff, and Feverfew, a rare material.
- Forest actions:
  - **Hunt** gives Tracking XP and drops game and feathers, with a small chance of a **Sparrowhawk**, equippable in the Animal Companion slot.
  - **Chop** gives Woodcutting XP and drops pine logs, branches, and occasionally bird eggs and mushrooms.
- A new special attribute `hunting_power` (raised by the Sparrowhawk), read by Hunt.
- A happy-path scenario that plays through all of this content.
- All numbers (durations, XP, chances, rewards) are first-pass values, to be tuned in playtesting.

## Capabilities

### New Capabilities

- `starter-content`: The farm-and-forest content slice. Its locations, route gating, actions, subskills, items and the guarantees the happy-path playthrough relies on.

### Modified Capabilities

None.

## Impact

- JSON files only, under `data/` (locations, actions, items, skills, attributes), plus `tests/test_data/happy_path.json`.
- Depends on `add-core-engine` (content schemas and harness). `add-prototype-ui` is needed only for manual play.
