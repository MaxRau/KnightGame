# farming-content Specification

## Purpose

Defines the shipped farming content: crops, seeds, plots, foraging, upgrades, new subskills and the Riverbank stand-in. It also defines the guarantees the farming playthrough tests check.

## Requirements

### Requirement: Fields
Kleinacker Field SHALL have 8 fields:
- Field 1 is unlocked from the start
- Fields 2–4 are unlocked by Clear Field I, II and III
- Fields 5–8 are each unlocked by completing the matching quest of Ulrich's "Land for the Willing" chain (I–IV)

#### Scenario: Quest fields locked
- **WHEN** a new game starts
- **THEN** Fields 5–8 are locked, each showing "Completed Land for the Willing I" through "IV" as its requirement

#### Scenario: Quest unlocks a field
- **WHEN** the player turns in Land for the Willing I
- **THEN** Field 5 is unlocked

### Requirement: Field crops
Fields SHALL grow wheat and flax, each planted with 1 handful of its seeds, with a base growth of 600,000 ticks (10 minutes).
- Wheat SHALL yield wheat grain and straw.
- Flax SHALL yield flax fiber and straw.

Both SHALL be tithed at 9/10. Each harvest SHALL also have an untithed chance to give back a handful of its seeds.

#### Scenario: Ten-minute crop
- **WHEN** wheat is sown at Farming level 0 with no upgrades and the player is away for 10 minutes
- **THEN** the field is ready to harvest on return

### Requirement: Starting seeds
A new game SHALL start with 8 handfuls of wheat seeds.

#### Scenario: New game seeds
- **WHEN** a new game starts
- **THEN** the inventory holds exactly 8 handfuls of wheat seeds

### Requirement: Field step actions
- Prepare, Sow, Tend and Harvest SHALL all award Farming XP.
- Prepare SHALL rarely drop stone.
- Tend SHALL have rare drops: Sorrel, Feverfew and a crow feather. Their combined expected count over 5 minutes of continuous tending at Farming level 0 SHALL be below 5.
- Field tend ticks SHALL be such that continuous tending at least halves an unupgraded crop's growth time.

#### Scenario: Tending finds herbs
- **WHEN** the player tends long enough
- **THEN** both Sorrel and Feverfew are eventually obtained

#### Scenario: Rare tend drops
- **WHEN** Tend's drop table is evaluated at Farming level 0
- **THEN** its expected drops over 300,000 ticks of continuous tending are fewer than 5

### Requirement: Farming rewards
Farming SHALL grant +1 Strength at levels 1, 3 and 5, +1 Endurance at levels 2, 4 and 6, and +1 `till_speed` at level 7. `till_speed` SHALL be a special attribute, base 0, that divides Prepare's duration by `1 + till_speed`, so the level-7 reward halves it.

#### Scenario: Till speed capstone
- **WHEN** Farming reaches level 7
- **THEN** Prepare takes half the time it would without the level-7 reward

### Requirement: Foraging subskill
A Foraging subskill under Herbalism SHALL unlock when the Forest Outskirts is first visited. Every forage action SHALL award Foraging XP.

#### Scenario: Foraging unlocks
- **WHEN** the player arrives at the Forest Outskirts for the first time
- **THEN** Foraging is unlocked at level 0

### Requirement: Forage locations
Forage actions SHALL be offered at:
- **Forest Outskirts**: unlocked from the start. Wheat and flax seeds, and common herbs including Sorrel.
- **Forest Depths**: Foraging 1. Valerian, mushrooms and leaf mould.
- **Charcoaler's Glade**: Foraging 2. Mugwort, St John's wort and wood ash.
- **King's Steps**: Foraging 3. Foxglove and betony.
- **White Ruins**: Foraging 4. Sage, rue, hyssop, vegetables, and apple and pear saplings.
- **Blackwater Pond**: Foraging 5. Henbane and comfrey.

#### Scenario: Seeds from the forest edge
- **WHEN** the player forages at the Forest Outskirts long enough
- **THEN** both wheat and flax seeds are obtained

### Requirement: Gardens
Up to 4 garden plots SHALL be built at Kleinacker Field through a chain of Build Garden Plot upgrades. A Gardening subskill under Herbalism SHALL unlock when the first is built and SHALL drive garden growth. Every foraged herb and vegetable SHALL be a garden crop, planted with one of the item itself and yielding more of it. Garden harvests SHALL NOT be tithed.

#### Scenario: Plant sage
- **WHEN** a garden plot is prepared and the player owns a sage
- **THEN** sage can be sown there, and its harvest yields sage untithed

### Requirement: Vegetables are edible
Vegetables SHALL be consumables. Eating one SHALL apply a short Endurance buff, standing in until a health system exists.

#### Scenario: Eat a turnip
- **WHEN** the player uses a turnip
- **THEN** effective Endurance rises until the buff expires

### Requirement: Orchards
Up to 2 orchards SHALL be built at Kleinacker Field through a chain of Plant Orchard upgrades. An Orcharding subskill under Herbalism SHALL unlock when the first is built. Orchards SHALL be planted with an apple or pear sapling and SHALL be perennial, with a base growth of 3,600,000 ticks (1 hour). Harvests SHALL yield fruit and fruitwood, untithed. Orchards SHALL have a Fell Trees clear action that yields fruitwood and branches, so the player can replant an orchard with a different sapling.

#### Scenario: One-hour orchard
- **WHEN** an apple sapling is planted at Orcharding level 0 with no upgrades
- **THEN** the orchard is ready 3,600,000 ticks later

### Requirement: Riverbank stand-ins
A Riverbank location SHALL connect to Kleinacker Field, gated by Farming level 2. It SHALL offer:
- Fish, training a new Angling subskill under Hunting and dropping fish
- Dig Clay, training a new Mining subskill under Silvestria and dropping clay and stones

Both subskills SHALL unlock on the first visit.

#### Scenario: Materials for irrigation
- **WHEN** the player digs clay at the Riverbank long enough
- **THEN** both clay and stones are obtained

### Requirement: Field chains
Kleinacker Field SHALL offer two upgrade chains:
- **Clear Field I, II, III**: each requiring a higher Woodcutting level, each unlocking the next field
- **Hire a Hand I–VIII**: each requiring Farming level 7 and a rising amount of wheat grain (100 to 800), each adding one hired hand, for at most 8 hands

#### Scenario: Clearing unlocks a field
- **WHEN** Clear Field I is built
- **THEN** Field 2 is unlocked

### Requirement: Field improvements
Kleinacker Field SHALL offer these upgrades:
- **Scarecrows**: costs wood, straw and flax fiber; field yield +20%
- **Fertilize Soil**: costs fish, leaf mould, wood ash and weeds; raises field yield and growth speed
- **Irrigation**: requires high Strength; costs stones and clay; a large field growth speed increase

#### Scenario: Scarecrow bonus
- **WHEN** Scarecrows is built
- **THEN** effective `field_yield` rises by 0.2

### Requirement: Garden and orchard upgrades
Kleinacker Field SHALL offer the garden plot and orchard chains, and these improvements:
- **Compost Heap**: costs weeds and wood; faster garden growth
- **Wattle Fence**: costs branches and wood; higher garden yield
- **Grafting**: costs saplings; faster orchard growth
- **Beehive Skeps**: costs straw and clay; higher orchard yield

#### Scenario: Compost speeds gardens
- **WHEN** Compost Heap is built
- **THEN** effective `garden_growth` rises, and garden crops sown afterwards grow faster

### Requirement: Pacing
Until a later balance pass:
- No improvement build action SHALL take longer than 120,000 ticks (2 minutes) at 1x.
- Field, garden and orchard step actions SHALL award 10 times their original XP.
- A content test SHALL calculate, for Farming, Gardening and Orcharding, the game time to reach max level from the skill's unlock by working one plot through its step chain (prepare, sow, tend until ripe, harvest), print the times, and check that max level is reached within 12 hours.

#### Scenario: Short builds
- **WHEN** the content tests run
- **THEN** every upgrade's build action takes at most 120,000 base ticks

#### Scenario: Time to max
- **WHEN** the time-to-max test runs
- **THEN** it prints the time to each level for Farming, Gardening and Orcharding, and each reaches max level within 12 hours

### Requirement: Farming playthrough
A farming scenario SHALL, from a fixed seed and within bounded ticks:
- prepare, sow, tend and harvest Field 1, gaining wheat grain and straw
- forage flax seeds at the Forest Outskirts
- sow and harvest flax

#### Scenario: Farming playthrough passes
- **WHEN** the test suite runs
- **THEN** the farming scenario completes all steps within its tick limits
