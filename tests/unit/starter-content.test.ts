/** The shipped farm-and-forest content slice (see specs/starter-content). */
import { describe, expect, test } from "bun:test";
import { parseScenario, runScenario, scenarioContent } from "../harness/scenario.ts";
import { successChance } from "../../src/sim/actions.ts";
import { computeAttributes } from "../../src/sim/attributes.ts";
import { advance, advanceUntil, dispatch, newGame } from "../../src/sim/engine.ts";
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

/** Walks a path of adjacent locations, one move at a time. */
function walk(state: GameState, path: string[]): GameState {
  let s = state;
  for (const to of path) s = until(run(s, { type: "move", to }), { visited: to }, 10_000);
  return s;
}

/** A fresh game, walked from the croft to the field where Till and Weed are offered. */
function atField(): GameState {
  return walk(newGame(content, 1), ["farm.field"]);
}

/** A fresh game already standing at the Forest Outskirts (arrived by the gated route). */
function inForest(): GameState {
  let s = run(atField(), { type: "startAction", action: "farm.till" });
  s = until(s, { subskill: "herbalism.farming", minLevel: 2 }, 1_000_000);
  return walk(s, ["forest.outskirts"]);
}

describe("starter content: new game", () => {
  test("starts at the croft with Farming unlocked at 0 and the forest subskills locked", () => {
    const s = newGame(content, 1);
    expect(s.location).toBe("farm.croft");
    expect(s.subskills["herbalism.farming"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(s.subskills["hunting.tracking"]?.unlocked).toBe(false);
    expect(s.subskills["silvestria.woodcutting"]?.unlocked).toBe(false);
    expect(s.inventory).toEqual({});
    expect(s.coins).toBe(0);
  });
});

describe("starter content: route", () => {
  test("the Farm-to-Forest move is rejected at Farming 1, reporting Farming level 2", () => {
    let s = run(atField(), { type: "startAction", action: "farm.till" });
    s = until(s, { subskill: "herbalism.farming", minLevel: 1 }, 500_000);
    expect(s.subskills["herbalism.farming"]!.level).toBe(1);
    const r = dispatch(s, content, { type: "move", to: "forest.outskirts" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.rejection.code).toBe("locked");
    const unmet = requirementLabels(r.rejection.requirements ?? [], createText(content)).filter((x) => !x.met).map((x) => x.label);
    expect(unmet).toEqual(["Farming level 2"]);
  });

  test("arriving in the Forest unlocks Tracking and Woodcutting at level 0", () => {
    const s = inForest();
    expect(s.location).toBe("forest.outskirts");
    expect(s.subskills["hunting.tracking"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(s.subskills["silvestria.woodcutting"]).toEqual({ xp: 0, level: 0, unlocked: true });
  });
});

describe("starter content: farm actions", () => {
  test("Till and Weed are offered in the field, not in the croft", () => {
    expect(dispatch(newGame(content, 1), content, { type: "startAction", action: "farm.till" }).ok).toBe(false);
    expect(dispatch(atField(), content, { type: "startAction", action: "farm.weed" }).ok).toBe(true);
  });

  test("tilling raises Farming XP and weeding drops weeds", () => {
    let s = run(atField(), { type: "startAction", action: "farm.till" });
    s = advance(s, content, 20_000).state;
    expect(s.subskills["herbalism.farming"]!.xp).toBeGreaterThan(0);
    s = run(s, { type: "startAction", action: "farm.weed" });
    s = until(s, { item: "farm.weeds", count: 1 }, 50_000);
    expect(s.inventory["farm.weeds"]).toBeGreaterThan(0);
  });

  test("Farming level 1 applies its Endurance reward", () => {
    const s = structuredClone(newGame(content, 1));
    const before = computeAttributes(s, content).endurance!;
    s.subskills["herbalism.farming"] = { xp: 100, level: 1, unlocked: true };
    expect(computeAttributes(s, content).endurance).toBe(before + 1);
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
  test("ends in the field with a Sparrowhawk equipped and the Sorrel buff active", async () => {
    const scenario = parseScenario(await Bun.file(`${import.meta.dir}/../test_data/happy_path.json`).json());
    const r = runScenario(scenario);
    expect(r.ok).toBe(true);
    expect(r.state.location).toBe("farm.field");
    expect(r.state.loadouts[r.state.activeLoadout]!.gear.companion).toBe("animal.sparrowhawk");
    expect(r.state.buffs.map((b) => b.source)).toEqual(["herb.sorrel"]);
    expect(r.state.buffs[0]!.expiresAt).toBeGreaterThan(r.state.tick);
  });
});
