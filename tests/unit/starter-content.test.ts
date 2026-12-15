/** The shipped farm-and-forest content slice (see specs/starter-content). */
import { describe, expect, test } from "bun:test";
import { parseScenario, runScenario, scenarioContent } from "../harness/scenario.ts";
import { actionDuration, successChance } from "../../src/sim/actions.ts";
import { computeAttributes } from "../../src/sim/attributes.ts";
import { advance, advanceUntil, dispatch, newGame } from "../../src/sim/engine.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { requirementLabels } from "../../src/text/conditions.ts";
import { createText } from "../../src/text/text.ts";

const content = scenarioContent("data");
const FIELD = "farm.field_1";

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

/** Advances until the active action stops on its own (a one-shot step finishing). */
function finish(state: GameState): GameState {
  let s = state;
  for (let i = 0; i < 10_000 && s.activeAction; i++) {
    s = advance(s, content, s.activeAction.startedAt + s.activeAction.duration - s.tick).state;
  }
  return s;
}

/** Walks a path of adjacent locations, one move at a time. */
function walk(state: GameState, path: string[]): GameState {
  let s = state;
  for (const to of path) s = until(run(s, { type: "move", to }), { visited: to }, 10_000);
  return s;
}

/** A fresh game, walked from the croft to the field, with Field 1 prepared and sown with wheat. */
function sownField(): GameState {
  let s = walk(newGame(content, 1), ["farm.field"]);
  s = finish(run(s, { type: "startAction", action: "farm.prepare", plot: FIELD }));
  return finish(run(s, { type: "startAction", action: "farm.sow", plot: FIELD, crop: "crop.wheat" }));
}

/** A fresh game already standing at the Forest Outskirts (arrived by the gated route). */
function inForest(): GameState {
  const s = until(run(sownField(), { type: "startAction", action: "farm.tend", plot: FIELD }), { subskill: "herbalism.farming", minLevel: 2 }, 600_000);
  return walk(s, ["forest.outskirts"]);
}

describe("starter content: new game", () => {
  test("starts at the croft with Farming unlocked at 0, the forest subskills locked and 8 handfuls of wheat seeds", () => {
    const s = newGame(content, 1);
    expect(s.location).toBe("farm.croft");
    expect(s.subskills["herbalism.farming"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(s.subskills["hunting.tracking"]?.unlocked).toBe(false);
    expect(s.subskills["silvestria.woodcutting"]?.unlocked).toBe(false);
    expect(s.inventory).toEqual({ "seed.wheat": 8 });
    expect(s.coins).toBe(0);
  });
});

describe("starter content: route", () => {
  test("the Farm-to-Forest move is rejected at Farming 1, reporting Farming level 2", () => {
    const s = until(run(sownField(), { type: "startAction", action: "farm.tend", plot: FIELD }), { subskill: "herbalism.farming", minLevel: 1 }, 500_000);
    expect(s.subskills["herbalism.farming"]!.level).toBe(1);
    const r = dispatch(s, content, { type: "move", to: "forest.outskirts" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.rejection.code).toBe("locked");
    const unmet = requirementLabels(r.rejection.requirements ?? [], createText(content)).filter((x) => !x.met).map((x) => x.label);
    expect(unmet).toEqual(["Farming level 2"]);
  });

  test("arriving in the Forest unlocks Tracking, Woodcutting and Foraging at level 0", () => {
    const s = inForest();
    expect(s.location).toBe("forest.outskirts");
    expect(s.subskills["hunting.tracking"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(s.subskills["silvestria.woodcutting"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(s.subskills["herbalism.foraging"]).toEqual({ xp: 0, level: 0, unlocked: true });
  });
});

describe("starter content: farm actions", () => {
  test("the field offers its plot steps and no other farm actions; they can't be worked from the croft", () => {
    expect(content.locations["farm.field"]!.actions).toEqual([]);
    expect(dispatch(newGame(content, 1), content, { type: "startAction", action: "farm.prepare", plot: FIELD }).ok).toBe(false);
    expect(dispatch(walk(newGame(content, 1), ["farm.field"]), content, { type: "startAction", action: "farm.prepare", plot: FIELD }).ok).toBe(true);
  });

  test("working the field progresses Farming, and Prepare can drop earthworms and stone", () => {
    const s = until(run(sownField(), { type: "startAction", action: "farm.tend", plot: FIELD }), { subskill: "herbalism.farming", minLevel: 1 }, 500_000);
    expect(s.subskills["herbalism.farming"]!.xp).toBeGreaterThan(0);
    const drops = content.actions["farm.prepare"]!.drops.map((d) => ("item" in d ? d.item : "coins"));
    expect(drops).toEqual(expect.arrayContaining(["farm.earthworm", "material.stone"]));
    const stone = content.actions["farm.prepare"]!.drops.find((d) => "item" in d && d.item === "material.stone");
    expect(stone!.chance).toBeLessThanOrEqual(0.05);
  });

  test("Farming rewards Strength at 1, 3 and 5, Endurance at 2, 4 and 6", () => {
    const s = structuredClone(newGame(content, 1));
    const before = computeAttributes(s, content);
    s.subskills["herbalism.farming"] = { xp: 3100, level: 6, unlocked: true };
    const after = computeAttributes(s, content);
    expect(after.strength).toBe(before.strength! + 3);
    expect(after.endurance).toBe(before.endurance! + 3);
    s.subskills["herbalism.farming"] = { xp: 100, level: 1, unlocked: true };
    expect(computeAttributes(s, content).strength).toBe(before.strength! + 1);
  });

  test("the level-7 till_speed capstone halves Prepare", () => {
    const s = structuredClone(newGame(content, 1));
    s.subskills["herbalism.farming"] = { xp: 12700, level: 7, unlocked: true };
    const attrs = computeAttributes(s, content);
    expect(attrs.till_speed).toBe(1);
    // The additive part of the formula at level 7, then halved by the capstone.
    const additive = 20000 / (1 + 0.01 * attrs.strength! + 7 * 0.05);
    expect(actionDuration(s, content, "farm.prepare")).toBe(Math.round(additive / 2));
  });
});

describe("starter content: forest actions", () => {
  test("chop in the Forest Depths yields pine logs", () => {
    let s = run(walk(inForest(), ["forest.depths"]), { type: "startAction", action: "forest.chop" });
    s = until(s, { item: "wood.pine_log", count: 1 }, 50_000);
    expect(s.inventory["wood.pine_log"]).toBeGreaterThan(0);
  });

  test("equipping a Sparrowhawk raises Hunt's success chance, Perception and hunting_power", () => {
    const s = structuredClone(walk(inForest(), ["forest.kings_steps", "forest.harts_run"]));
    s.inventory["animal.sparrowhawk"] = 1;
    const chanceBefore = successChance(s, content, "forest.hunt");
    const perBefore = computeAttributes(s, content).perception!;
    const after = run(s, { type: "equip", slot: { gear: "companion" }, item: "animal.sparrowhawk" });
    expect(after.loadouts[after.activeLoadout]!.gear.companion).toBe("animal.sparrowhawk");
    expect(successChance(after, content, "forest.hunt")).toBeGreaterThan(chanceBefore);
    expect(computeAttributes(after, content).perception).toBe(perBefore + 2);
    expect(computeAttributes(after, content).hunting_power).toBe(2);
  });

  test("the Sparrowhawk drop chance is at most 2%", () => {
    const drop = content.actions["forest.hunt"]!.drops.find((d) => "item" in d && d.item === "animal.sparrowhawk");
    expect(drop?.chance).toBeLessThanOrEqual(0.02);
  });
});

describe("starter content: happy path end state", () => {
  test("ends in the field with a Sparrowhawk equipped, wheat harvested and the Sorrel buff active", async () => {
    const scenario = parseScenario(await Bun.file(`${import.meta.dir}/../test_data/happy_path.json`).json());
    const r = runScenario(scenario);
    expect(r.ok).toBe(true);
    expect(r.state.location).toBe("farm.field");
    expect(r.state.loadouts[r.state.activeLoadout]!.gear.companion).toBe("animal.sparrowhawk");
    expect(r.state.inventory["crop.wheat_grain"]).toBeGreaterThan(0);
    expect(r.state.buffs.map((b) => b.source)).toEqual(["herb.sorrel"]);
    expect(r.state.buffs[0]!.expiresAt).toBeGreaterThan(r.state.tick);
  });
});
