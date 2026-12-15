import { describe, expect, test } from "bun:test";
import { loadContent } from "../../src/content/loader.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { growTicks, plotStatus, plotsAt, sowOptions } from "../../src/sim/plots.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";
import { eventsOf, runAll, step } from "../helpers/sim.ts";

const content = fixtureContent();
const run = (s: GameState, ...cmds: Command[]) => runAll(content, s, ...cmds);
const prepare = (plot = "fx.strip_1"): Command => ({ type: "startAction", action: "fx.prepare", plot });
const sow = (crop = "fx.grain", plot = "fx.strip_1"): Command => ({ type: "startAction", action: "fx.sow", plot, crop });
const tend = (plot = "fx.strip_1"): Command => ({ type: "startAction", action: "fx.tend", plot });
const harvest = (plot = "fx.strip_1"): Command => ({ type: "startAction", action: "fx.harvest", plot });

function withSeeds(n = 8): GameState {
  const s = newGame(content, 1);
  s.inventory["fx.seed"] = n;
  return s;
}

/** Prepared and sown at the end of the returned state (sow completes at tick 1500). */
function sown(s = withSeeds()): GameState {
  s = step(content, run(s, prepare()), 1000).state;
  return step(content, run(s, sow()), 500).state;
}

function rejection(s: GameState, cmd: Command): string | undefined {
  const r = dispatch(s, content, cmd);
  return r.ok ? undefined : r.rejection.code;
}

describe("plots: starting steps", () => {
  test("wrong stage is rejected", () => {
    expect(rejection(withSeeds(), harvest())).toBe("wrongStage");
    expect(rejection(withSeeds(), tend())).toBe("wrongStage");
    expect(rejection(withSeeds(), sow())).toBe("wrongStage");
  });

  test("a plot at another location is rejected", () => {
    expect(rejection(withSeeds(), prepare("fx.far_strip"))).toBe("notHere");
  });

  test("a locked plot is rejected with its requirements", () => {
    const r = dispatch(withSeeds(), content, prepare("fx.strip_2"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection).toEqual({ code: "locked", requirements: [{ leaf: { upgrade: "fx.clear" }, met: false }] });
  });

  test("missing target, unknown plot, wrong crop and no seeds are rejected", () => {
    const prepared = step(content, run(withSeeds(0), prepare()), 1000).state;
    expect(rejection(prepared, { type: "startAction", action: "fx.sow", plot: "fx.strip_1" })).toBe("needsTarget");
    expect(rejection(prepared, { type: "startAction", action: "fx.sow", plot: "nope", crop: "fx.grain" })).toBe("noPlot");
    expect(rejection(prepared, sow("fx.berry"))).toBe("wrongCrop");
    expect(rejection(prepared, sow("fx.grain"))).toBe("noSeeds");
  });
});

describe("plots: the crop cycle", () => {
  test("prepare makes the plot prepared and stops", () => {
    const s = step(content, run(withSeeds(), prepare()), 1000).state;
    expect(s.plots["fx.strip_1"]!.stage).toBe("prepared");
    expect(s.activeAction).toBeNull();
  });

  test("sowing consumes the planting item, sets the crop growing and emits crop-sown", () => {
    let s = step(content, run(withSeeds(8), prepare()), 1000).state;
    const r = step(content, run(s, sow()), 500);
    s = r.state;
    expect(s.inventory["fx.seed"]).toBe(7);
    expect(s.plots["fx.strip_1"]).toEqual({ stage: "growing", crop: "fx.grain", sownAt: 1500, readyAt: 11500, hand: null });
    expect(eventsOf(r.events, "cropSown")).toEqual([{ tick: 1500, type: "cropSown", plot: "fx.strip_1", crop: "fx.grain" }]);
    expect(eventsOf(r.events, "actionStopped")[0]?.reason).toBe("done");
  });

  test("growth duration uses the kind's growth attribute and subskill level, fixed at sowing", () => {
    const s = withSeeds();
    expect(growTicks(s, content, "fx.strip_1", "fx.grain")).toBe(10000);
    s.subskills["herbalism.gathering"]!.level = 2; // +0.1
    s.upgrades["fx.ditch"] = true; // field_growth +1
    expect(growTicks(s, content, "fx.strip_1", "fx.grain")).toBe(Math.round(10000 / 2.1));
    // garden plots read garden_growth, so the ditch doesn't help them
    expect(growTicks(s, content, "fx.bed_1", "fx.berry")).toBe(5000);
  });

  test("a later attribute change does not alter a crop already growing", () => {
    const s = sown();
    s.upgrades["fx.ditch"] = true;
    expect(advance(s, content, 1).state.plots["fx.strip_1"]!.readyAt).toBe(11500);
  });

  test("growth runs in the background, wherever the player is", () => {
    let s = sown();
    s.subskills["herbalism.gathering"] = { xp: 100, level: 1, unlocked: true };
    s = run(s, { type: "move", to: "grove" });
    const r = step(content, s, 20000);
    expect(r.state.location).toBe("grove");
    expect(r.state.plots["fx.strip_1"]!.stage).toBe("ready");
    expect(eventsOf(r.events, "cropReady")).toEqual([{ tick: 11500, type: "cropReady", plot: "fx.strip_1", crop: "fx.grain" }]);
  });

  test("split advances equal one advance with a growing crop", () => {
    const s = run(sown(), tend());
    const once = advance(s, content, 9000).state;
    const split = advance(advance(s, content, 3333).state, content, 5667).state;
    expect(split).toEqual(once);
  });

  test("tending moves the ready tick earlier by the kind's tend ticks", () => {
    const s = step(content, run(sown(), tend()), 1000).state; // tend completes at 2500
    expect(s.plots["fx.strip_1"]!.readyAt).toBe(10500);
    expect(s.activeAction).toMatchObject({ id: "fx.tend", startedAt: 2500 });
  });

  test("tending ends the loop with done when the crop becomes ready", () => {
    const r = step(content, run(sown(), tend()), 20000);
    // each 1000-tick tend removes 1000 more ticks: ready at 1500 + 5000 = 6500
    expect(r.state.plots["fx.strip_1"]!.stage).toBe("ready");
    expect(eventsOf(r.events, "cropReady")[0]?.tick).toBe(6500);
    expect(r.state.activeAction).toBeNull();
    expect(eventsOf(r.events, "actionStopped")).toEqual([{ tick: 6500, type: "actionStopped", action: "fx.tend", plot: "fx.strip_1", reason: "done" }]);
  });

  test("a crop ripening on its own stops a tend loop on that plot", () => {
    const files = editFile(fixtureFiles(), "plots.json", (d) => void (d.kinds[0].tendTicks = 0));
    const c = loadContent(files);
    let s = newGame(c, 1);
    s.inventory["fx.seed"] = 1;
    s = runAll(c, s, prepare());
    s = advance(s, c, 1000).state;
    s = runAll(c, s, sow());
    s = advance(s, c, 500).state;
    s = runAll(c, s, tend());
    const r = advance(s, c, 20000);
    expect(eventsOf(r.events, "actionStopped")).toEqual([{ tick: 11500, type: "actionStopped", action: "fx.tend", plot: "fx.strip_1", reason: "done" }]);
  });
});

describe("plots: harvest", () => {
  function ready(s: GameState = withSeeds()): GameState {
    return step(content, sown(s), 10000).state;
  }

  test("the Count's share: tithed entries keep a tenth, untithed are kept whole", () => {
    const r = step(content, run(ready(withSeeds(1)), harvest()), 1000);
    const s = r.state;
    expect(s.inventory["fx.grain"]).toBe(3);
    expect(s.inventory.stick).toBe(2);
    expect(s.inventory["fx.seed"]).toBe(1);
    const tithes = eventsOf(r.events, "tithePaid");
    expect(tithes).toEqual([{ tick: 12500, type: "tithePaid", plot: "fx.strip_1", taken: { "fx.grain": 27, stick: 18 }, kept: { "fx.grain": 3, stick: 2 } }]);
    // the tithe event comes before the item gains
    const types = r.events.map((e) => e.type);
    expect(types.indexOf("tithePaid")).toBeLessThan(types.indexOf("itemGained"));
  });

  test("the yield attribute multiplies before the tithe", () => {
    const s = ready();
    s.upgrades["fx.scarecrow"] = true; // field_yield +0.2: 30 -> 36, 20 -> 24
    const r = step(content, run(s, harvest()), 1000);
    expect(eventsOf(r.events, "tithePaid")[0]).toMatchObject({ taken: { "fx.grain": 33, stick: 22 }, kept: { "fx.grain": 3, stick: 2 } });
  });

  test("an annual plot returns to unprepared after harvest", () => {
    const s = step(content, run(ready(), harvest()), 1000).state;
    expect(s.plots["fx.strip_1"]).toEqual({ stage: "unprepared", crop: null, sownAt: null, readyAt: null, hand: null });
    expect(s.activeAction).toBeNull();
  });

  test("gardens are not tithed", () => {
    let s = withSeeds();
    s.inventory["herb.berry"] = 1;
    s = step(content, run(s, prepare("fx.bed_1")), 1000).state;
    s = step(content, run(s, { type: "startAction", action: "fx.sow", plot: "fx.bed_1", crop: "fx.berry" }), 500).state;
    s = step(content, s, 5000).state;
    const r = step(content, run(s, harvest("fx.bed_1")), 1000);
    expect(r.state.inventory["herb.berry"]).toBe(4);
    expect(eventsOf(r.events, "tithePaid")).toEqual([]);
  });

  test("a perennial plot regrows the same crop after harvest", () => {
    let s = withSeeds();
    s.inventory.stick = 1;
    s = step(content, run(s, prepare("fx.tree_1")), 1000).state;
    s = step(content, run(s, { type: "startAction", action: "fx.sow", plot: "fx.tree_1", crop: "fx.apple" }), 500).state;
    s = step(content, s, 20000).state;
    s = step(content, run(s, harvest("fx.tree_1")), 1000).state;
    expect(s.inventory.gem).toBe(2);
    expect(s.plots["fx.tree_1"]).toEqual({ stage: "growing", crop: "fx.apple", sownAt: 22500, readyAt: 42500, hand: null });
  });
});

describe("plots: status reporting", () => {
  test("growth progress of an untended crop", () => {
    const s = step(content, sown(), 2500).state;
    expect(plotStatus(s, content, "fx.strip_1")).toMatchObject({
      stage: "growing",
      crop: "fx.grain",
      stepAction: "fx.tend",
      growth: { elapsed: 2500, remaining: 7500, total: 10000 },
    });
  });

  test("plots at a location in content order, with lock state", () => {
    const list = plotsAt(withSeeds(), content, "field");
    expect(list.map((p) => [p.plot, p.locked, p.stepAction])).toEqual([
      ["fx.strip_1", false, "fx.prepare"],
      ["fx.strip_2", true, "fx.prepare"],
      ["fx.bed_1", false, "fx.prepare"],
      ["fx.tree_1", false, "fx.prepare"],
    ]);
  });

  test("sowable crops report the planting items owned", () => {
    expect(sowOptions(withSeeds(2), content, "fx.strip_1")).toEqual([{ crop: "fx.grain", plantItem: "fx.seed", plantCount: 1, owned: 2, affordable: true }]);
    expect(sowOptions(withSeeds(0), content, "fx.bed_1")).toEqual([{ crop: "fx.berry", plantItem: "herb.berry", plantCount: 1, owned: 0, affordable: false }]);
  });
});

describe("plots: clearing a planted crop", () => {
  const fell: Command = { type: "startAction", action: "fx.fell", plot: "fx.tree_1" };
  /** Tree 1 (a perennial grove) planted with fx.apple; planting completes at tick 1500. */
  function planted(): GameState {
    let s = newGame(content, 1);
    s.inventory.stick = 1;
    s = step(content, run(s, prepare("fx.tree_1")), 1000).state;
    return step(content, run(s, { type: "startAction", action: "fx.sow", plot: "fx.tree_1", crop: "fx.apple" }), 500).state;
  }

  test("is only possible while something is planted", () => {
    const s = newGame(content, 1);
    expect(rejection(s, fell)).toBe("wrongStage");
    expect(rejection(step(content, run(s, prepare("fx.tree_1")), 1000).state, fell)).toBe("wrongStage");
  });

  test("is only offered by kinds with a clear step", () => {
    expect(rejection(sown(), { type: "startAction", action: "fx.fell", plot: "fx.strip_1" })).toBe("notHere");
    expect(plotStatus(sown(), content, "fx.strip_1").clearAction).toBeNull();
  });

  test("felling a growing grove returns it to unprepared, rolls the action's drops and logs the clearing", () => {
    const s = planted();
    expect(plotStatus(s, content, "fx.tree_1").clearAction).toBe("fx.fell");
    const r = step(content, run(s, fell), 2000);
    expect(r.state.plots["fx.tree_1"]).toMatchObject({ stage: "unprepared", crop: null, sownAt: null, readyAt: null });
    expect(r.state.inventory.stick).toBe(3);
    expect(eventsOf(r.events, "plotCleared")).toEqual([expect.objectContaining({ plot: "fx.tree_1", crop: "fx.apple" })]);
    expect(r.state.activeAction).toBeNull();
    expect(plotStatus(r.state, content, "fx.tree_1").clearAction).toBeNull();
  });

  test("a ready grove can be felled too, so a different crop can be planted", () => {
    let s = step(content, planted(), 20_000).state;
    expect(s.plots["fx.tree_1"]!.stage).toBe("ready");
    s = step(content, run(s, fell), 2000).state;
    expect(s.plots["fx.tree_1"]!.stage).toBe("unprepared");
  });
});
