import { describe, expect, test } from "bun:test";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { freeHands } from "../../src/sim/hands.ts";
import { plotStatus } from "../../src/sim/plots.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { loadContent } from "../../src/content/loader.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";
import { eventsOf, runAll, step } from "../helpers/sim.ts";

const content = fixtureContent();
const run = (s: GameState, ...cmds: Command[]) => runAll(content, s, ...cmds);
const assign = (plot = "fx.strip_1", crop = "fx.grain"): Command => ({ type: "assignHand", plot, crop });

/** A game with one hired hand and some seeds. */
function withHand(seeds = 8): GameState {
  const s = newGame(content, 1);
  s.inventory["fx.seed"] = seeds;
  s.upgrades["fx.hand"] = true;
  return s;
}

function rejection(s: GameState, cmd: Command): string | undefined {
  const r = dispatch(s, content, cmd);
  return r.ok ? undefined : r.rejection.code;
}

describe("hired hands: capacity and assignment", () => {
  test("no hands without a hire-a-hand upgrade", () => {
    const s = newGame(content, 1);
    expect(freeHands(s, content)).toBe(0);
    expect(rejection(s, assign())).toBe("noFreeHands");
  });

  test("assigning uses up a free hand", () => {
    const s = run(withHand(), assign());
    expect(s.plots["fx.strip_1"]!.hand).toMatchObject({ crop: "fx.grain" });
    expect(freeHands(s, content)).toBe(0);
    expect(rejection(s, assign("fx.far_strip"))).toBe("noFreeHands");
  });

  test("hands can be assigned from any location", () => {
    const s = withHand();
    s.location = "grove";
    expect(rejection(s, assign())).toBeUndefined();
  });

  test("reassigning a hand's field replaces its crop choice without using another hand", () => {
    const s = run(withHand(), assign());
    s.plots["fx.strip_1"]!.hand!.crop = "fx.other"; // pretend an earlier choice
    const again = run(s, assign());
    expect(again.plots["fx.strip_1"]!.hand?.crop).toBe("fx.grain");
    expect(freeHands(again, content)).toBe(0);
  });

  test("only kinds that allow hands, unlocked plots and matching crops", () => {
    expect(rejection(withHand(), assign("fx.bed_1", "fx.berry"))).toBe("noHandsHere");
    expect(rejection(withHand(), assign("fx.strip_2"))).toBe("locked");
    expect(rejection(withHand(), assign("fx.strip_1", "fx.berry"))).toBe("wrongCrop");
    expect(rejection(withHand(), assign("nope"))).toBe("noPlot");
  });

  test("assigning a hand stops the player's action on that field", () => {
    let s = run(withHand(), { type: "startAction", action: "fx.prepare", plot: "fx.strip_1" });
    s = run(s, assign());
    expect(s.activeAction).toBeNull();
  });

  test("the player cannot work a hand's field", () => {
    const s = run(withHand(), assign());
    expect(rejection(s, { type: "startAction", action: "fx.prepare", plot: "fx.strip_1" })).toBe("handBusy");
  });

  test("releasing keeps the field's stage and frees the hand", () => {
    let s = step(content, run(withHand(), assign()), 5000).state; // growing by now
    expect(s.plots["fx.strip_1"]!.stage).toBe("growing");
    s = run(s, { type: "releaseHand", plot: "fx.strip_1" });
    expect(s.plots["fx.strip_1"]).toMatchObject({ stage: "growing", crop: "fx.grain", hand: null });
    expect(freeHands(s, content)).toBe(1);
    expect(rejection(s, { type: "startAction", action: "fx.tend", plot: "fx.strip_1" })).toBeUndefined();
    expect(rejection(s, { type: "releaseHand", plot: "fx.strip_1" })).toBe("noHand");
  });

  test("releasing mid-sow returns the seeds", () => {
    let s = step(content, run(withHand(1), assign()), 1200).state; // sowing 1000-1500
    expect(s.inventory["fx.seed"]).toBeUndefined();
    s = run(s, { type: "releaseHand", plot: "fx.strip_1" });
    expect(s.inventory["fx.seed"]).toBe(1);
    expect(s.plots["fx.strip_1"]).toMatchObject({ stage: "prepared", crop: null, hand: null });
  });
});

describe("hired hands: the automatic cycle", () => {
  test("unattended: prepare, sow, grow and harvest at base durations, with the tithe and no XP", () => {
    const s0 = run(withHand(1), assign());
    expect(s0.plots["fx.strip_1"]!.hand).toMatchObject({ step: "prepare", until: 1000 });
    const r = step(content, s0, 12500);
    const s = r.state;
    expect(eventsOf(r.events, "cropSown")).toEqual([{ tick: 1500, type: "cropSown", plot: "fx.strip_1", crop: "fx.grain" }]);
    expect(eventsOf(r.events, "cropReady")[0]?.tick).toBe(11500);
    expect(eventsOf(r.events, "tithePaid")).toEqual([{ tick: 12500, type: "tithePaid", plot: "fx.strip_1", taken: { "fx.grain": 27, stick: 18 }, kept: { "fx.grain": 3, stick: 2 } }]);
    expect(s.inventory).toMatchObject({ "fx.grain": 3, stick: 2, "fx.seed": 1 });
    expect(eventsOf(r.events, "xpGained")).toEqual([]);
    // the field went straight back to work
    expect(s.plots["fx.strip_1"]).toMatchObject({ stage: "unprepared", hand: { step: "prepare", until: 13500 } });
  });

  test("hand steps ignore the player's speed", () => {
    const s = withHand();
    s.buffs.push({ source: "gem", modifiers: { till_speed: 1 }, expiresAt: 1e9 });
    expect(run(s, assign()).plots["fx.strip_1"]!.hand?.until).toBe(1000);
  });

  test("a crop ready mid-advance is harvested by the hand at that tick", () => {
    const r = step(content, run(withHand(), assign()), 11500);
    expect(r.state.plots["fx.strip_1"]).toMatchObject({ stage: "ready", hand: { step: "harvest", startedAt: 11500, until: 12500 } });
  });

  test("ten cycles in one long advance, identical to split advances", () => {
    const s0 = run(withHand(1), assign());
    const once = advance(s0, content, 125000).state;
    expect(once.inventory["fx.grain"]).toBe(30);
    const split = advance(advance(s0, content, 61234).state, content, 63766).state;
    expect(split).toEqual(once);
  });
});

describe("hired hands: seeds", () => {
  test("out of seeds: one hand-idle event, the field stays prepared", () => {
    const r = step(content, run(withHand(0), assign()), 50000);
    expect(eventsOf(r.events, "handIdle")).toEqual([{ tick: 1000, type: "handIdle", plot: "fx.strip_1", crop: "fx.grain" }]);
    expect(r.state.plots["fx.strip_1"]).toMatchObject({ stage: "prepared", hand: { step: null, idle: true } });
  });

  test("seeds arriving restart sowing at that tick", () => {
    // Gathering drops a seed every 2000 ticks in this content.
    const c = loadContent(editFile(fixtureFiles(), "actions/fixture.json", (d) => void (d[0].drops = [{ item: "fx.seed", chance: 1, min: 1, max: 1 }])));
    let s = newGame(c, 1);
    s.upgrades["fx.hand"] = true;
    s = runAll(c, s, assign());
    s = advance(s, c, 2000).state; // idle since 1000
    s = runAll(c, s, { type: "startAction", action: "field.gather" });
    const r = advance(s, c, 2000); // gather completes at 4000 with a seed
    expect(r.state.plots["fx.strip_1"]!.hand).toMatchObject({ step: "sow", startedAt: 4000, until: 4500, idle: false });
    expect(r.state.inventory["fx.seed"]).toBeUndefined();
  });

  test("hand status reports the step and its progress", () => {
    const s = step(content, run(withHand(), assign()), 500).state;
    expect(plotStatus(s, content, "fx.strip_1").hand).toEqual({ crop: "fx.grain", step: "prepare", fraction: 0.5, idle: false });
  });
});
