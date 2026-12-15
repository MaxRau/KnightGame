# Design: Farming

## Context

See proposal.md for motivation. The current engine (`src/sim/`) works as follows:
- One player action at a time, of kind `action` or `move`.
- Static actions are listed per location. Each repeats until stopped or locked.
- `advance` jumps from event to event using `nextEventTick`, which covers buff expiry and active completion.
- Attributes are the only channel by which rewards, gear and buffs influence systems.
- Content is Zod-validated JSON with cross-reference checks in `loader.ts`.
- Saves are at version 1, with a sanitiser that rebuilds state against current content.

Farming adds the first state that changes **without the player acting**: crop growth and hired hands. It also adds the first actions that need a **parameter**: which plot, and which crop.

## Goals / Non-Goals

**Goals:**
- Plot steps reuse the existing action machinery (duration, success, XP, drops, progress UI) rather than a parallel system.
- Growth and hands stay deterministic, event-to-event and split-advance-invariant (tick-engine spec).
- All tuning lives in data. Upgrade effects flow only through attributes.

**Non-Goals:**
- Quests, the village, NPC hiring, cooking, alchemy and health. These get stand-ins only (see the farming-content spec).
- Seasons or weather. Crop failure and rot (ready crops wait forever).
- Rebalancing non-farming content beyond what the Farming reward change forces.
- A scenario-harness leaf for plot stages. Scenarios use `advanceTicks`, because plot steps stop on their own when done.

## Decisions

### 1. Plot steps are ordinary actions with a target

`Command.startAction` gains optional `plot` and `crop`. `ActiveAction` (`kind: "action"`) gains an optional `target: { plot: string; crop?: string }`. Action content gains an optional `plotStep: "prepare" | "sow" | "tend" | "harvest"` and an optional `duration.multiplyFrom` (attribute → weight).

- Availability for a plot-step action is computed against its plot: location, lock, stage, hand, and seeds for sow. It is not computed against `location.actions`. Plot-step actions are not listed in `location.actions`; they are reached through `plotKind.steps`.
- On completion, `completeActive` calls a plot hook (`applyPlotStep`) on success. One-shot steps then stop with `StopReason "done"`. Tend loops and checks for ready at each completion.
- *Alternative considered:* a separate `kind: "plot"` active-work type with its own timing. Rejected, because it duplicates duration, success, XP, drops and the progress UI, and the user wants plot steps to feel like actions.
- *Alternative considered:* generating one action id per plot (`farm.prepare.field_3`). Rejected: it explodes content and the plot/crop pair is still needed for sow.

### 2. Plot state shape

```ts
type PlotStage = "unprepared" | "prepared" | "growing" | "ready";
interface PlotState {
  stage: PlotStage;
  crop?: string;
  sownAt?: number;
  readyAt?: number;       // growing/ready only
  hand?: HandState;       // kinds with hiredHands (fields, gardens, orchards)
}
interface HandState { crop: string; step?: "prepare" | "sow" | "harvest"; startedAt?: number; until?: number; idleNotified?: boolean }
GameState.plots: Record<string, PlotState>;   // every content plot, sorted keys
GameState.upgrades: Record<string, true>;
```

`growing → ready` is a timed occurrence at `readyAt`. `nextEventTick` takes the minimum over: buffs, the active action, `readyAt` of every growing plot, and `hand.until` of every busy hand. All of these are O(plots ≤ 14) per step.

**Same-tick order** (documented in `resolveDue`):
1. buff expiry
2. crops becoming ready, in plot id order
3. hand step completions, in plot id order
4. the player's active completion
5. idle hands re-check seeds
6. `refreshUnlocks`

This keeps split advances identical, because everything is keyed on absolute ticks.

### 3. Growth and tending

- `growTicks = round(crop.growTicks / (1 + attr[kind.growthAttribute] + level(kind.subskill) × kind.growthPerLevel))`, with a minimum of 1. It is fixed at sow time: `readyAt = tick + growTicks`.
- A successful tend sets `readyAt = max(tick, readyAt − kind.tendTicks)`. If `readyAt ≤ tick`, the plot becomes ready immediately and emits `cropReady`.
- Hands never tend.
- The UI's remaining time is `readyAt − tick`. The growth fraction is `(tick − sownAt) / (readyAt − sownAt)`, recomputed after tends so the bar never jumps backwards past 100%.

### 4. Yields and tithe

Each yield entry has `{ item, chance, min, max, tithed }`, and the roll order is the entry order.

- `qty = floor(nextInt(min, max) × (1 + attr[kind.yieldAttribute]))`
- If `kind.tithed && entry.tithed`: `kept = floor(qty × (1 − game.harvestTithe))` and `taken = qty − kept`.

There is one `tithePaid { plot, taken: Record<item, n>, kept: Record<item, n> }` event per harvest, emitted before the `itemGained` events. Gardens and orchards have `tithed: false`. `harvestTithe` lives in `game.json` (0.9), so a later attribute such as `tithe_relief` can subtract from it without changing the format.

### 5. Upgrades are content that points at a build action

```jsonc
{ "id": "farm.scarecrows", "name": "...", "description": "...", "location": "farm.field",
  "action": "upgrade.farm.scarecrows", "requires": { ... },
  "cost": [{ "item": "crop.straw", "count": 20 }], "effects": { "field_yield": 0.2 } }
```

- Build actions are normal action entries, marked one-shot because an upgrade references them.
- Availability is `!built && requires && cost (free count) && action.unlock`.
- Cost requirements are reported as synthetic `item` leaves, so the existing `Requirements` UI and labels work unchanged.
- The cost is consumed at successful completion, not at start, so stopping or replacing a build never loses materials.
- `computeAttributes` and `attributeBreakdown` add an `upgrades` source.
- New condition leaf: `{ "upgrade": id }`, label template `condition.upgrade` = "Built {upgrade}".
- *Alternative considered:* repeatable upgrades with a count (`repeat: 3`). Rejected in favour of explicit chains. Each step needs its own requirement, cost and text anyway, and conditions stay boolean.

### 6. Hired hands

`hired_hands` is a special attribute (base 0); each Hire a Hand upgrade adds +1.

- New commands: `assignHand { plot, crop }` and `releaseHand { plot }`.
- New reject codes: `noPlot`, `plotLocked`, `wrongStage`, `noSeeds`, `wrongCrop`, `noHandsHere`, `handBusy`, `noFreeHands`, `needsTarget`.

The hand state machine runs on `hand.until`:

| Field stage | Hand does |
|---|---|
| unprepared | prepare for `prepareAction.duration.baseTicks`, then the field is prepared |
| prepared | if seeds are free: consume them at step **start** (so seeds are not double-spent while the player also sows elsewhere), sow for `sow.baseTicks`, then set growing with `readyAt` from the growth formula. Otherwise go idle and emit `handIdle` once. |
| growing | wait (no `until`; woken by `cropReady`) |
| ready | harvest for `harvest.baseTicks`, roll yields and tithe, then set unprepared |

- The step chains to the next at the same tick. Hand steps emit no XP or drop events, only `itemGained` and `tithePaid`.
- Idle hands re-check after every dispatch and every resolved tick (step 5 above). This is deterministic and cheap.
- *Alternative considered:* hands simulated as player-like actions with attribute speeds. Rejected, because the player's stats should reward the player's own work, and base durations keep hand throughput predictable for balance.

### 7. Plot kinds and plots in content

- `data/plots.json` holds `{ "kinds": [...], "plots": [...] }`. Crops live in `data/crops/*.json` and upgrades in `data/upgrades/*.json`.
- Plot kinds are content entries (not a code enum), so a later "vineyard" is data-only. Code only knows the four step names.
- Plots carry `location` and appear in the Location view of that location. Fields, garden plots and orchards are all at `farm.field`. The Croft is kept free for later indoor upgrades and actions.
- Garden crops use the harvested item itself as planting stock. This avoids a seed item per herb or vegetable; fields keep explicit seed items as the farming doc asks.

### 8. Farming rewards and `till_speed`

Farming's level rewards become, by level:

| Level | Reward |
|---|---|
| 1 | +1 STR |
| 2 | +1 END |
| 3 | +1 STR |
| 4 | +1 END |
| 5 | +1 STR |
| 6 | +1 END |
| 7 | +1 `till_speed` |

`farm.prepare` has `multiplyFrom: { "till_speed": 1 }`, so the capstone halves Prepare exactly. The additive formula alone could not give an exact doubling. The previous rewards (+1 DEX, +1 PER and +1 consumable slot at level 7) are dropped.

### 9. UI composition

- `LocationView` renders: header, `PlotCards` (new), `ActionGrid` (now filtering out plot-step and build actions), and `ImprovementsSection` (new).
- `PlotCard` reuses `ProgressBar`, `WithTip`, `Requirements` and `ActionDetailsPanel`.
- The sow selection is per-plot UI state in `uiState` and is not saved. It defaults to the first affordable crop.
- The growth bar is a second, non-interactive bar with `role="progressbar"` and an accessible label "Growth".
- The ready colour is a CSS class `step-ready` with a theme-aware colour.
- The Improvements tab is a new `left/ImprovementsView.tsx`. The Stats breakdown gains an "Improvements" source line.
- Log text keys: `event.cropSown`, `event.cropReady`, `event.tithePaid`, `event.upgradeBuilt`, `event.handIdle`, `stopReason.done`.

### 10. Initial tuning

All values below live in data and are expected to be tuned during apply.

**Field actions** (subskill Farming, success as current farm actions):

| Action | Base ticks | XP | Drops |
|---|---|---|---|
| farm.prepare | 20,000, STR 0.01, ×till_speed | 15 | stone 0.04; earthworm 0.15; weeds 0.5 (1–3) |
| farm.sow | 8,000 | 10 | none |
| farm.tend | 5,000, DEX 0.01 | 8 | sorrel 0.03, feverfew 0.01, crow feather 0.02 |
| farm.harvest | 15,000 | 20 | none (yields come from the crop) |

`tendTicks` for fields is 5,000, so continuous tending roughly halves growth. At about 0.85 success over 60 tends, expected rare drops are about 3, under the "< 5 in 5 minutes" target.

**Gardens** (Gardening) use about half the field durations, growth 900,000 ticks and `tendTicks` 4,000. **Orchards** (Orcharding) have prepare 30,000, plant 15,000, tend 6,000 and harvest 30,000, with `tendTicks` 6,000 and growth 3,600,000.

**Crops:**

| Crop | Planting | Yields |
|---|---|---|
| Wheat | 1 handful of wheat seeds | grain 30–40 (T), straw 20–30 (T), seeds 1 @0.5 |
| Flax | 1 handful of flax seeds | flax fiber 20–30 (T), straw 10–20 (T), seeds 1 @0.5 |
| Garden herb or vegetable | 1 of the item | same item 3–5 |
| Apple / pear orchard | 1 apple or pear sapling | fruit 8–12, fruitwood 1–3 |

(T) = tithed.

**Upgrades:**

| Upgrade | Requires | Cost | Effect |
|---|---|---|---|
| Clear Field I / II / III | Woodcutting 3 / 5 / 7 | none; 30 / 45 / 60 min base; drops logs and stones; Woodcutting XP | unlocks Field 2 / 3 / 4 |
| Scarecrows | none | 10 pine log, 20 straw, 10 flax fiber | field_yield +0.2 |
| Fertilize Soil | none | 10 fish, 10 leaf mould, 10 wood ash, 20 weeds | field_yield +0.15, field_growth +0.25 |
| Irrigation | Strength 12 | 40 stone, 30 clay | field_growth +1.0 |
| Hire a Hand I–VIII | Farming 7 | 100 / 150 / 200 / 300 / 400 / 500 / 650 / 800 wheat grain | hired_hands +1 each |
| Garden Plot I–IV | Farming 3, then Gardening 2 / 4 / 6 | logs and branches | unlocks the garden plot |
| Orchard I–II | Woodcutting 4, then Orcharding 3 | 10 stone, 5 logs | unlocks the orchard |
| Compost Heap | Gardening 2 | 30 weeds, 5 logs | garden_growth +0.3 |
| Wattle Fence | Gardening 4 | 20 branches, 5 logs | garden_yield +0.25 |
| Grafting | Orcharding 4 | 2 apple + 2 pear saplings | orchard_growth +0.5 |
| Beehive Skeps | Orcharding 2 | 30 straw, 5 clay | orchard_yield +0.25 |

**New special attributes** (all base 0): `till_speed`, `field_growth`, `field_yield`, `garden_growth`, `garden_yield`, `orchard_growth`, `orchard_yield`, `hired_hands`.

### 11. New content summary

- **Items**:
  - seeds: wheat, flax
  - crop products: wheat grain, straw, flax fiber
  - materials: stone, clay, crow feather, leaf mould, wood ash, fruitwood
  - fish: roach, trout
  - herbs (materials): yarrow, chamomile, valerian, mugwort, St John's wort, foxglove, betony, sage, rue, hyssop, henbane, comfrey
  - vegetables (consumables, +1 END buff for 60 s): onion, leek, colewort, parsnip, turnip
  - fruit (consumables): apple, pear
  - saplings: apple, pear
- **Subskills**: `herbalism.foraging` (unlocks on visiting the Outskirts), `herbalism.gardening` and `herbalism.orcharding` (unlock on building the first garden plot or orchard), `hunting.angling` and `silvestria.mining` (unlock on visiting the Riverbank).
- **Location**: `farm.riverbank`, exit from `farm.field` gated by Farming 2. It has a placeholder description that the author may rewrite.
- **Flags**: `quest.field_5` to `quest.field_8`, with label "Quest reward (coming later)".

## Risks / Trade-offs

- **Removing Till and Weed breaks the existing tests, fixtures and happy path.** → These are rewritten as an explicit task group. The happy path drops the Feverfew step, which moves to a unit test because Tend only runs while a crop grows.
- **The happy path is slower.** Reaching Farming 2 now needs a full field cycle. → One cycle of prepare, sow and about 60 tends is roughly 400 XP, above the 300 needed. Tick limits are sized in the scenario.
- **Plot-step availability no longer goes through `location.actions`.** That bypasses the location-unlock path. → Plots have their own unlock conditions; `actionAvailability` dispatches on `plotStep`, and existing actions are untouched.
- **Hand idle re-checks run on every dispatch and resolve.** → At most 8 hands, so this is O(8) per step; it is not a performance concern.
- **Stale saves.** v1 saves may have `farm.till` or `farm.weed` active. → The sanitiser already drops unknown active actions. The migration adds plots, upgrades and the starting seeds.
- **Balance is speculative.** → All numbers are data. The apply phase includes a tuning pass with scenario timings.
- **Losing the Farming consumable slot and DEX/PER rewards changes the existing early game.** → Accepted per the user's choice. Tests asserting consumable slots from Farming are updated to use Woodcutting 7.

## Migration Plan

- `SAVE_VERSION` goes to 2. `MIGRATIONS[1]` adds `plots: {}` and `upgrades: {}`, and adds 8 handfuls of wheat seeds to the inventory, so that existing players can start the loop.
- `sanitizeState` fills missing plots as unprepared. It drops unknown plots, crops, upgrades and hands, and a hand whose crop is no longer valid. It clamps hand count to `hired_hands`, releasing extras in plot id order.
- `activeAction.target` is validated: the plot must exist, and the crop must be valid for sow. Otherwise the active action is dropped with a warning.
- Rollback: a v2 save opened by a v1 build is reported as "newer" and preserved. This is existing behaviour.

## Open Questions

- Exact names and descriptions for the Riverbank, the new items and the forage actions. The author writes the location prose; placeholders ship first.
- Whether hands should eventually tend (for example, a "diligent hand" upgrade). Deferrable, because it only adds data and a branch in the hand state machine.
