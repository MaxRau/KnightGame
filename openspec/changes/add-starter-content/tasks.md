# Tasks

## 1. Attributes and skills

- [ ] 1.1 Add the `hunting_power` special attribute to `data/attributes.json`; verify the content-validation test passes
- [ ] 1.2 Add subskills `herbalism.farming`, `hunting.tracking` and `silvestria.woodcutting` with the unlocks and rewards from design D5; verify the content-validation test passes and a unit test confirms Farming starts unlocked and the other two start locked

## 2. Items

- [ ] 2.1 Add the twelve items from design D4, including the Sorrel buff and the Sparrowhawk modifiers; verify the content-validation test passes

## 3. Locations and actions

- [ ] 3.1 Add `farm` (start) and `forest`, with themes and exits per design D2; verify the content-validation test and a scenario check that the Farm-to-Forest move is rejected at Farming 1
- [ ] 3.2 Add `farm.till` and `farm.weed` per design D3; verify with a short scenario that tilling raises Farming XP and weeding drops weeds
- [ ] 3.3 Add `forest.hunt` and `forest.chop` per design D3; verify with a short scenario that chop yields pine logs and that equipping a Sparrowhawk raises Hunt's success chance
- [ ] 3.4 Add `farm` and `forest` theme styles to the UI stylesheet (if `add-prototype-ui` is implemented); verify visually in `bun run dev` that travelling changes the theme

## 4. Playthrough

- [ ] 4.1 Write `tests/test_data/happy_path.json` per design D6; verify it passes in `bun test`
- [ ] 4.2 Add a multi-seed run of the happy path (5 seeds); verify all seeds pass
- [ ] 4.3 Play the slice manually at 1x for about 10 minutes and note any tuning changes in the JSON; verify the happy path still passes afterwards
