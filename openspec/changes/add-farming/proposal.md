# Proposal: Farming

## Why

Farming is the Serf's starting trade, but today it is just two repeating buttons (Till, Weed) with no crops, no harvest and nothing to build toward. The design in `design_docs/farming.md` turns the farm into the game's first real loop: prepare a field, sow, tend, harvest, give the Count his share, and reinvest in permanent improvements until hired hands run the land for you. It also gives the forest a purpose beyond XP (seeds, herbs, building materials) and sets up later systems (village, quests, cooking, alchemy).

## What Changes

- **Plots**: a new per-plot crop cycle (`unprepared → prepared → growing → ready`) for three plot kinds: **fields** (1 at start, up to 8), **garden plots** (up to 4) and **orchards** (up to 2). Each plot step is an action targeted at one plot: Prepare, Sow (with a chosen crop), Tend, Harvest. Crops grow on their own, in the background and offline. The default is 10 minutes for field crops and 1 hour for orchards. Tending, skill level and upgrades shorten growth.
- **Crops and seeds**: wheat and flax for fields, herbs and vegetables for gardens, apple and pear trees for orchards. New seed items ("handful of wheat seeds", "handful of flax seeds"). A new game starts with 8 handfuls of wheat seeds. Harvests yield straw + wheat grain, or straw + flax fiber, plus a little seed back.
- **The Count's share**: field harvests are tithed: the Count's reeve takes 9/10 and the event log says so. Gardens and orchards are not tithed. The fraction is content tuning so later content can reduce it.
- **Upgrades (permanent improvements)**: a new content type, built through long one-time actions that consume materials. Built upgrades vanish from the action list and appear in a new Improvements view. Their effects reach game systems only through attributes. Upgrades in this change: Clear Field ×3, Scarecrows, Fertilize Soil, Irrigation, Hire a Hand ×4, Build Garden Plot ×4, Plant Orchard ×2, Compost Heap and Wattle Fence (gardens), Beehive Skeps and Grafting (orchards).
- **Hired hands**: once Farming is maxed (level 7), hands can be bought with large amounts of wheat grain. Each hand is assigned to one plot (field, garden plot or orchard) and a crop and runs that plot's whole loop automatically, using seeds from the inventory.
- **Foraging**: a new Foraging subskill, with forage actions at five forest locations. Forest Outskirts gives wheat and flax seeds and common herbs. Deeper locations give medieval medicinal herbs, vegetable stock, orchard saplings and fertilizer materials.
- **Stand-ins for missing systems**:
  - A new Riverbank location with Fish (new Angling subskill) and Dig Clay (new Mining subskill), for fertilizer and irrigation materials.
  - Fields 5–8 are locked behind quest flags labelled "coming later".
  - Vegetables, eaten raw, give a short Endurance buff until health exists.
- **BREAKING (content)**: `farm.till` and `farm.weed` are removed and replaced by plot actions (Prepare covers tilling; Tend covers weeding, and Tend now drops Sorrel and Feverfew). Farming's level rewards change to Strength/Endurance on alternating levels, with a new `till_speed` attribute at level 7 that halves Prepare's duration.
- **BREAKING (save format)**: game state gains plots, upgrades and hired-hand assignments; the save version goes to 2 with a migration.
- New subskills: Herbalism → Gardening, Herbalism → Orcharding, Herbalism → Foraging, Hunting → Angling, Silvestria → Mining.

## Capabilities

### New Capabilities
- `plots`: plot kinds and per-plot state, the crop cycle and its step actions, growth timing and tending, harvest yields and the field tithe, and the crop content type.
- `upgrades`: permanent improvements: content definition, one-time build actions with material costs, ordered chains (e.g. Clear Field 1→2→3), effects as attribute modifiers, and plot unlocks.
- `hired-hands`: buying hands, assigning them to plots with a crop, and automatic, unattended running of an assigned plot's loop.
- `farming-content`: the shipped farming content contract (crops, seeds, foraging tables, herbs, produce, orchard fruit, fish/clay stand-ins, the upgrade list with costs, new subskills and the Riverbank location) and its playthrough guarantees.
- `ui-plots-view`: the plot cards in the Location view: one card per plot showing its current step, a crop selector for sowing, a growth timer, a "ready" highlight, and greyed-out locked plots with their unlock requirements.
- `ui-improvements-view`: the upgrade-action section in the Location view and the Improvements tab listing built upgrades and their effects.

### Modified Capabilities
- `actions`: plot-targeted actions (startAction carries a plot and crop), one-shot steps that end with a "done" stop reason instead of looping, and a multiplicative duration term (`multiplyFrom`) for capstone speed attributes.
- `attributes`: built upgrades become an additional modifier source.
- `conditions`: a new `upgrade` leaf type ("Built <upgrade>").
- `tick-engine`: crop readiness and hired-hand work become timed occurrences. New commands assign and release hands.
- `game-data`: new content types (crops, plots, upgrades) with cross-reference checks; game config gains starting items and the tithe fraction.
- `starter-content`: farm actions, herb sources, starting inventory, Farming rewards and the happy-path playthrough change to the new loop.
- `ui-main-view`: the Location view gains plot and improvement sections; plot step actions are not shown in the generic action grid.
- `ui-event-log`: messages for crop sown/ready, the Count's share, upgrades built and idle hired hands.
- `ui-shell`: the left panel gains an Improvements tab.

## Impact

- **Sim**: `src/sim/types.ts` (state, commands, events, reject codes), `engine.ts` (timed occurrences, new commands), `actions.ts` (plot-targeted loop, one-shot steps, multiplier), `attributes.ts` (upgrade source), `conditions.ts`; new `src/sim/plots.ts`, `upgrades.ts`, `hands.ts`.
- **Content**: `src/content/schema.ts`, `condition.ts` and `loader.ts`: new content types and cross-references. New `data/crops/`, `data/plots.json` and `data/upgrades/`. New items, actions, skills/subskills and the Riverbank location. `data/actions/farm.json` is rewritten. Text catalog entries.
- **Persistence**: `SAVE_VERSION` 1→2, migration and sanitising of plots, upgrades and hands.
- **UI**: new plot cards and improvements components, a crop dropdown, growth progress, an Improvements tab and log messages.
- **Tests**: starter-content unit tests and `tests/test_data/happy_path.json` are rewritten for the new loop. New unit tests cover plots, upgrades, hands and the migration. Test fixtures under `tests/fixtures/data` change. UI tests and e2e tests are updated.
