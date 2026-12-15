/** The shipped farming content: fields, crops, forage, gardens, orchards and upgrades (see specs/farming-content). */
import { describe, expect, test } from "bun:test";
import { scenarioContent } from "../harness/scenario.ts";
import { actionDuration, successChance } from "../../src/sim/actions.ts";
import { computeAttributes, effectiveAttributes } from "../../src/sim/attributes.ts";
import { advance, advanceUntil, dispatch, newGame } from "../../src/sim/engine.ts";
import { growTicks, plotLock, plotStatus } from "../../src/sim/plots.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { requirementLabels } from "../../src/text/conditions.ts";
import { createText } from "../../src/text/text.ts";

const content = scenarioContent("data");

function run(state: GameState, cmd: Command): GameState {
  const r = dispatch(state, content, cmd);
  if (!r.ok) throw new Error(`${cmd.type} rejected: ${r.rejection.code}`);
  return r.state;
}

function until(state: GameState, cond: Parameters<typeof advanceUntil>[2], maxTicks: number): GameState {
  const r = advanceUntil(state, content, cond, maxTicks);
  if (!r.met) throw new Error(`not reached within ${maxTicks} ticks: ${JSON.stringify(cond)}`);
  return r.state;
}

/** Advances until the active action stops on its own. */
function finish(state: GameState): GameState {
  let s = state;
  for (let i = 0; i < 10_000 && s.activeAction; i++) {
    s = advance(s, content, s.activeAction.startedAt + s.activeAction.duration - s.tick).state;
  }
  return s;
}

/** A fresh game placed at a location, with optional built upgrades; unlocks are refreshed on the next dispatch. */
function at(location: string, upgrades: string[] = []): GameState {
  const s = structuredClone(newGame(content, 1));
  s.location = location;
  if (!s.visited.includes(location)) s.visited.push(location);
  for (const u of upgrades) s.upgrades[u] = true;
  return s;
}

function count(s: GameState, item: string): number {
  return s.inventory[item] ?? 0;
}

describe("farming content: fields and crops", () => {
  test("Quest fields locked: 8 fields; Field 1 is open, 2–4 need clearing and 5–8 need Land for the Willing I–IV", () => {
    const s = newGame(content, 1);
    const fields = content.plotOrder.filter((id) => content.plots[id]!.kind === "field");
    expect(fields).toHaveLength(8);
    expect(plotLock(s, content, "farm.field_1").locked).toBe(false);
    for (const n of [2, 3, 4]) {
      expect(content.plots[`farm.field_${n}`]!.unlock).toEqual({ upgrade: `farm.clear_field_${n - 1}` });
    }
    const text = createText(content);
    const roman = ["I", "II", "III", "IV"];
    for (const n of [5, 6, 7, 8]) {
      const lock = plotLock(s, content, `farm.field_${n}`);
      expect(lock.locked).toBe(true);
      expect(requirementLabels(lock.requirements, text).map((r) => r.label)).toEqual([`Completed Land for the Willing ${roman[n - 5]}`]);
    }
  });

  test("wheat sown at Farming 0 with no upgrades is ready ten minutes later", () => {
    // At level 0 the growth time is exactly ten minutes.
    expect(growTicks(at("farm.field"), content, "farm.field_1", "crop.wheat")).toBe(600_000);
    // Sowing earns XP (and may level Farming, which only shortens growth), so away for ten minutes it's ready.
    let s = finish(run(at("farm.field"), { type: "startAction", action: "farm.prepare", plot: "farm.field_1" }));
    s = finish(run(s, { type: "startAction", action: "farm.sow", plot: "farm.field_1", crop: "crop.wheat" }));
    expect(s.plots["farm.field_1"]!.stage).toBe("growing");
    s = advance(s, content, 600_000).state;
    expect(s.plots["farm.field_1"]!.stage).toBe("ready");
  });

  test("a new game holds exactly 8 wheat seeds and no flax seeds", () => {
    const s = newGame(content, 1);
    expect(count(s, "seed.wheat")).toBe(8);
    expect(count(s, "seed.flax")).toBe(0);
  });

  test("Tend's expected drops over 300,000 ticks at Farming 0 are fewer than 5", () => {
    const s = at("farm.field");
    const tends = 300_000 / actionDuration(s, content, "farm.tend");
    const perTend = content.actions["farm.tend"]!.drops.reduce((sum, d) => sum + d.chance * ((d.min + d.max) / 2), 0);
    const expected = tends * successChance(s, content, "farm.tend") * perTend;
    expect(expected).toBeGreaterThan(0);
    expect(expected).toBeLessThan(5);
  });

  test("tending over several wheat cycles eventually finds both Sorrel and Feverfew", () => {
    let s = at("farm.field");
    s.inventory["seed.wheat"] = 100;
    for (let cycle = 0; cycle < 40 && !(count(s, "herb.sorrel") && count(s, "herb.feverfew")); cycle++) {
      s = finish(run(s, { type: "startAction", action: "farm.prepare", plot: "farm.field_1" }));
      s = finish(run(s, { type: "startAction", action: "farm.sow", plot: "farm.field_1", crop: "crop.wheat" }));
      s = finish(run(s, { type: "startAction", action: "farm.tend", plot: "farm.field_1" }));
      expect(s.plots["farm.field_1"]!.stage).toBe("ready");
      s = finish(run(s, { type: "startAction", action: "farm.harvest", plot: "farm.field_1" }));
    }
    expect(count(s, "herb.sorrel")).toBeGreaterThan(0);
    expect(count(s, "herb.feverfew")).toBeGreaterThan(0);
  });
});

describe("farming content: forage and the riverbank", () => {
  test("foraging at the Forest Outskirts yields both wheat and flax seeds", () => {
    let s = run(at("forest.outskirts"), { type: "startAction", action: "forest.forage_edge" });
    s = until(s, { item: "seed.flax", count: 1 }, 600_000);
    expect(count(s, "seed.wheat")).toBeGreaterThan(8);
  });

  test("arriving at the Outskirts unlocks Foraging at 0; deeper forage spots are gated by Foraging level", () => {
    let s = at("farm.field");
    expect(s.subskills["herbalism.foraging"]?.unlocked).toBe(false);
    s.subskills["herbalism.farming"] = { xp: 300, level: 2, unlocked: true };
    s = until(run(s, { type: "move", to: "forest.outskirts" }), { visited: "forest.outskirts" }, 10_000);
    expect(s.subskills["herbalism.foraging"]).toEqual({ xp: 0, level: 0, unlocked: true });
    const gates: Record<string, number> = {
      "forest.depths": 1, "forest.charcoalers_glade": 2, "forest.kings_steps": 3, "forest.white_ruins": 4, "forest.blackwater_pond": 5,
    };
    for (const [loc, level] of Object.entries(gates)) {
      const entry = content.locations[loc]!.actions.find((a) => a.action.startsWith("forest.forage"));
      expect(entry?.unlock).toEqual({ subskill: "herbalism.foraging", minLevel: level });
    }
  });

  test("digging clay at the Riverbank yields both clay and stones", () => {
    let s = run(at("farm.riverbank"), { type: "startAction", action: "river.dig_clay" });
    s = until(s, { item: "material.stone", count: 1 }, 600_000);
    expect(count(s, "material.clay")).toBeGreaterThan(0);
  });
});

describe("farming content: gardens and orchards", () => {
  test("every herb and vegetable has a garden crop that plants and yields it untithed", () => {
    const gardenCrops = Object.values(content.crops).filter((c) => c.kind === "garden");
    const growable = Object.values(content.items).filter((i) => i.id.startsWith("herb.") || i.id.startsWith("veg."));
    expect(growable.length).toBeGreaterThan(0);
    for (const item of growable) {
      const crop = gardenCrops.find((c) => c.plant.item === item.id);
      expect(crop, item.id).toBeDefined();
      expect(crop!.yields.some((y) => y.item === item.id)).toBe(true);
    }
    expect(content.plotKinds.garden!.tithed).toBe(false);
  });

  test("sage can be sown in a prepared garden plot and its harvest is not tithed", () => {
    let s = at("farm.field", ["farm.garden_plot_1"]);
    s.inventory["herb.sage"] = 1;
    s = finish(run(s, { type: "startAction", action: "garden.prepare", plot: "farm.garden_1" }));
    s = finish(run(s, { type: "startAction", action: "garden.sow", plot: "farm.garden_1", crop: "garden.sage" }));
    expect(count(s, "herb.sage")).toBe(0);
    s = advance(s, content, 900_000).state;
    const r = dispatch(s, content, { type: "startAction", action: "garden.harvest", plot: "farm.garden_1" });
    if (!r.ok) throw new Error(r.rejection.code);
    s = finish(r.state);
    expect(count(s, "herb.sage")).toBeGreaterThanOrEqual(3);
  });

  test("eating a turnip raises effective Endurance until the buff expires", () => {
    const base = at("farm.field");
    base.inventory["veg.turnip"] = 1;
    const before = effectiveAttributes(base, content).endurance!;
    let s = run(base, { type: "useItem", item: "veg.turnip" });
    expect(effectiveAttributes(s, content).endurance).toBe(before + 1);
    s = advance(s, content, 60_001).state;
    expect(effectiveAttributes(s, content).endurance).toBe(before);
  });

  test("an apple sapling planted at Orcharding 0 is ready 3,600,000 ticks later", () => {
    const s = at("farm.field", ["farm.orchard_1"]);
    expect(s.subskills["herbalism.orcharding"]?.level ?? 0).toBe(0);
    expect(growTicks(s, content, "farm.orchard_1", "orchard.apple")).toBe(3_600_000);
  });
});

describe("farming content: upgrades", () => {
  test("building Clear Field I unlocks Field 2", () => {
    let s = at("farm.field");
    s.subskills["silvestria.woodcutting"] = { xp: 0, level: 3, unlocked: true };
    const up = content.upgrades["farm.clear_field_1"]!;
    for (const { item, count: n } of up.cost) s.inventory[item] = n;
    expect(plotLock(s, content, "farm.field_2").locked).toBe(true);
    s = finish(run(s, { type: "startAction", action: up.action }));
    expect(s.upgrades["farm.clear_field_1"]).toBe(true);
    expect(plotStatus(s, content, "farm.field_2").locked).toBe(false);
  });

  test("Scarecrows raises effective field_yield by 0.2", () => {
    const s = at("farm.field");
    const before = computeAttributes(s, content).field_yield!;
    s.upgrades["farm.scarecrows"] = true;
    expect(computeAttributes(s, content).field_yield!).toBeCloseTo(before + 0.2, 9);
  });

  test("Compost Heap raises garden_growth, and garden crops grow faster", () => {
    const s = at("farm.field", ["farm.garden_plot_1"]);
    const before = growTicks(s, content, "farm.garden_1", "garden.sage");
    const growthBefore = computeAttributes(s, content).garden_growth!;
    s.upgrades["farm.compost_heap"] = true;
    expect(computeAttributes(s, content).garden_growth!).toBeGreaterThan(growthBefore);
    expect(growTicks(s, content, "farm.garden_1", "garden.sage")).toBeLessThan(before);
  });

  test("every upgrade cost item appears in some action drop table or crop yield", () => {
    const sources = new Set<string>();
    for (const a of Object.values(content.actions)) for (const d of a.drops) if ("item" in d) sources.add(d.item);
    for (const c of Object.values(content.crops)) for (const y of c.yields) sources.add(y.item);
    for (const u of Object.values(content.upgrades)) {
      for (const { item } of u.cost) expect(sources.has(item), `${u.id} costs ${item}`).toBe(true);
    }
  });
});

describe("farming content: pacing", () => {
  test("no improvement takes longer than 2 minutes to build at 1x", () => {
    for (const u of Object.values(content.upgrades)) {
      expect(content.actions[u.action]!.duration.baseTicks, u.id).toBeLessThanOrEqual(120_000);
    }
  });

  test("felling an orchard clears it for a new sapling and yields fruitwood", () => {
    let s = at("farm.field", ["farm.orchard_1"]);
    s.inventory["sapling.apple"] = 1;
    s = finish(run(s, { type: "startAction", action: "orchard.prepare", plot: "farm.orchard_1" }));
    s = finish(run(s, { type: "startAction", action: "orchard.plant", plot: "farm.orchard_1", crop: "orchard.apple" }));
    s = finish(run(s, { type: "startAction", action: "orchard.fell", plot: "farm.orchard_1" }));
    expect(s.plots["farm.orchard_1"]!.stage).toBe("unprepared");
    expect(count(s, "wood.fruitwood")).toBeGreaterThanOrEqual(6);
  });
});

describe("farming content: hired hands", () => {
  test("the Hire a Hand chain gives up to 8 hands", () => {
    const s = at("farm.field");
    for (const id of content.upgradeOrder.filter((u) => u.startsWith("farm.hire_hand_"))) s.upgrades[id] = true;
    expect(computeAttributes(s, content).hired_hands).toBe(8);
  });

  test("a hand works a garden plot through a whole cycle, replanting from the harvest", () => {
    let s = at("farm.field", ["farm.garden_plot_1", "farm.hire_hand_1"]);
    s.inventory["herb.sage"] = 1;
    s = run(s, { type: "assignHand", plot: "farm.garden_1", crop: "garden.sage" });
    s = advance(s, content, 1_000_000).state;
    // Prepared, planted (using the sage), grown for 15 minutes, harvested, then replanted from the yield.
    expect(count(s, "herb.sage")).toBeGreaterThanOrEqual(2);
    expect(s.plots["farm.garden_1"]!.hand?.crop).toBe("garden.sage");
  });

  test("a hand works an orchard: it plants once, harvests, and the trees regrow", () => {
    let s = at("farm.field", ["farm.orchard_1", "farm.hire_hand_1"]);
    s.inventory["sapling.apple"] = 1;
    s = run(s, { type: "assignHand", plot: "farm.orchard_1", crop: "orchard.apple" });
    s = advance(s, content, 3_800_000).state;
    expect(count(s, "fruit.apple")).toBeGreaterThanOrEqual(8);
    expect(count(s, "sapling.apple")).toBe(0);
    expect(s.plots["farm.orchard_1"]!.stage).toBe("growing");
  });
});
