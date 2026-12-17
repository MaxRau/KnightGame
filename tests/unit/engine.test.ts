import { describe, expect, test } from "bun:test";
import { effectiveAttributes } from "../../src/sim/attributes.ts";
import { loadContent } from "../../src/content/loader.ts";
import { activeProgress } from "../../src/sim/actions.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import type { GameState } from "../../src/sim/types.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";

const content = fixtureContent();

function run(state: GameState, ...cmds: Parameters<typeof dispatch>[2][]): GameState {
  for (const cmd of cmds) {
    const r = dispatch(state, content, cmd);
    if (!r.ok) throw new Error(`rejected ${JSON.stringify(cmd)}: ${r.rejection.code}`);
    state = r.state;
  }
  return state;
}

describe("tick-engine: new game", () => {
  test("starts at the start location with base attributes", () => {
    const s = newGame(content, 7);
    expect(s.tick).toBe(0);
    expect(s.location).toBe("field");
    expect(s.visited).toEqual(["field"]);
    expect(s.characterName).toBe("Tester");
    const attrs = effectiveAttributes(s, content);
    expect(attrs.strength).toBe(5);
    expect(attrs.luck).toBe(5);
    expect(attrs.consumable_slots).toBe(1);
    expect(s.subskills["herbalism.gathering"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(s.subskills["hunting.tracking"]?.unlocked).toBe(false);
  });

  test("no quest is started", () => {
    expect(newGame(content, 7).quests).toEqual({});
  });

  test("every NPC starts unmet with no rapport", () => {
    const s = newGame(content, 7);
    expect(s.npcs).toEqual({
      "fx.elder": { met: false, rapport: 0, usedOptions: [] },
      "fx.hermit": { met: false, rapport: 0, usedOptions: [] },
    });
  });
});

describe("tick-engine: dispatch", () => {
  test("valid command applies at the current tick without consuming ticks", () => {
    const s0 = advance(newGame(content, 1), content, 5000).state;
    const r = dispatch(s0, content, { type: "startAction", action: "field.gather" });
    expect(r.ok).toBe(true);
    expect(r.state.tick).toBe(5000);
    expect(r.state.activeAction).toMatchObject({ kind: "action", id: "field.gather", startedAt: 5000 });
  });

  test("rejected command returns a reason with requirements and leaves state unchanged", () => {
    const s0 = newGame(content, 1);
    const snapshot = structuredClone(s0);
    const r = dispatch(s0, content, { type: "startAction", action: "field.dig" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.rejection.code).toBe("locked");
    expect(r.rejection.requirements).toEqual([{ leaf: { subskill: "herbalism.gathering", minLevel: 2 }, met: false }]);
    expect(r.state).toBe(s0);
    expect(s0).toEqual(snapshot);
  });

  test("dispatch never mutates its input", () => {
    const s0 = newGame(content, 1);
    const snapshot = structuredClone(s0);
    dispatch(s0, content, { type: "startAction", action: "field.gather" });
    expect(s0).toEqual(snapshot);
  });
});

describe("tick-engine: advance", () => {
  test("split advance equals single advance", () => {
    const s0 = run(newGame(content, 3), { type: "startAction", action: "field.gather" });
    const single = advance(s0, content, 10000);
    const a = advance(s0, content, 3000);
    const b = advance(a.state, content, 7000);
    expect(b.state).toEqual(single.state);
    expect([...a.events, ...b.events]).toEqual(single.events);
  });

  test("advance never mutates its input", () => {
    const s0 = run(newGame(content, 3), { type: "startAction", action: "field.gather" });
    const snapshot = structuredClone(s0);
    advance(s0, content, 10000);
    expect(s0).toEqual(snapshot);
  });

  test("buff expiring before a completion is removed before that completion is calculated", () => {
    // Berry buff: +2 PER for 60000 ticks. Start tracking in the grove; it reads perception.
    let s = newGame(content, 5);
    s = { ...s, location: "grove", visited: ["field", "grove"], inventory: { "herb.berry": 1 } };
    s = run(s, { type: "useItem", item: "herb.berry" });
    s = { ...s, buffs: [{ ...s.buffs[0]!, expiresAt: 1500 }] };
    s = run(s, { type: "startAction", action: "grove.track" });
    const { events } = advance(s, content, 4000);
    const expiry = events.findIndex((e) => e.type === "buffExpired");
    const completion = events.findIndex((e) => e.type === "actionCompleted");
    expect(expiry).toBeGreaterThanOrEqual(0);
    expect(completion).toBeGreaterThan(expiry);
  });

  test("events carry the tick they happened at", () => {
    const s0 = run(newGame(content, 3), { type: "startAction", action: "field.gather" });
    const { events } = advance(s0, content, 4500);
    const completions = events.filter((e) => e.type === "actionCompleted").map((e) => e.tick);
    expect(completions).toEqual([2000, 4000]);
  });

  test("a 24h idle advance is event-to-event (fast)", () => {
    const s0 = newGame(content, 1);
    const t0 = performance.now();
    const { state } = advance(s0, content, 86_400_000);
    const ms = performance.now() - t0;
    expect(state.tick).toBe(86_400_000);
    expect(ms).toBeLessThan(50);
  });

  test("24h with an active action costs one step per completion", () => {
    const s0 = run(newGame(content, 1), { type: "startAction", action: "field.gather" });
    const t0 = performance.now();
    const { state } = advance(s0, content, 86_400_000);
    const ms = performance.now() - t0;
    expect(state.subskills["herbalism.gathering"]?.level).toBe(7);
    expect(ms).toBeLessThan(5000);
  });
});

describe("tick-engine: determinism", () => {
  function script(seed: number) {
    let s = newGame(content, seed);
    const events = [];
    s = run(s, { type: "startAction", action: "field.gather" });
    let r = advance(s, content, 50_000);
    events.push(...r.events);
    s = run(r.state, { type: "move", to: "grove" });
    r = advance(s, content, 3000);
    events.push(...r.events);
    s = run(r.state, { type: "startAction", action: "grove.track" });
    r = advance(s, content, 200_000);
    events.push(...r.events);
    return { state: r.state, events };
  }

  test("same seed and inputs give identical state and events", () => {
    const a = script(42);
    const b = script(42);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
  });

  test("different seeds diverge", () => {
    expect(JSON.stringify(script(1).state.inventory)).not.toBe(JSON.stringify(script(2).state.inventory));
  });
});

describe("tick-engine: farming state", () => {
  test("a new game has every plot unprepared and no upgrades", () => {
    const s = newGame(content, 1);
    expect(Object.keys(s.plots)).toEqual(["fx.bed_1", "fx.far_strip", "fx.strip_1", "fx.strip_2", "fx.tree_1"]);
    for (const p of Object.values(s.plots)) expect(p).toEqual({ stage: "unprepared", crop: null, sownAt: null, readyAt: null, hand: null });
    expect(s.upgrades).toEqual({});
  });

  test("a new game starts with the content's starting items", () => {
    const files = editFile(fixtureFiles(), "game.json", (d) => void (d.startingItems = [{ item: "fx.seed", count: 8 }]));
    const c = loadContent(files);
    expect(newGame(c, 1).inventory).toEqual({ "fx.seed": 8 });
  });
});

describe("actions: one-shot and targeted actions", () => {
  test("a one-shot step stops with done after success", () => {
    let s = run(newGame(content, 1), { type: "startAction", action: "fx.prepare", plot: "fx.strip_1" });
    const r = advance(s, content, 1000);
    expect(r.state.activeAction).toBeNull();
    expect(r.events.filter((e) => e.type === "actionStopped")).toEqual([{ tick: 1000, type: "actionStopped", action: "fx.prepare", plot: "fx.strip_1", reason: "done" }]);
  });

  test("a one-shot step retries after a failed roll", () => {
    const files = editFile(fixtureFiles(), "actions/plots.json", (d) => void (d[0].success = { base: 0, min: 0, max: 0 }));
    const c = loadContent(files);
    let s = dispatch(newGame(c, 1), c, { type: "startAction", action: "fx.prepare", plot: "fx.strip_1" }).state;
    s = advance(s, c, 1000).state;
    expect(s.plots["fx.strip_1"]!.stage).toBe("unprepared");
    expect(s.activeAction).toMatchObject({ id: "fx.prepare", startedAt: 1000, target: { plot: "fx.strip_1" } });
  });

  test("a plot step without a target is rejected", () => {
    const r = dispatch(newGame(content, 1), content, { type: "startAction", action: "fx.prepare" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection.code).toBe("needsTarget");
  });

  test("progress reports the target plot", () => {
    const s = advance(run(newGame(content, 1), { type: "startAction", action: "fx.prepare", plot: "fx.bed_1" }), content, 400).state;
    expect(activeProgress(s)).toEqual({ kind: "action", id: "fx.prepare", target: { plot: "fx.bed_1" }, elapsed: 400, duration: 1000 });
  });

  test("starting the same step on another plot replaces the active one", () => {
    let s = run(newGame(content, 1), { type: "startAction", action: "fx.prepare", plot: "fx.strip_1" });
    s = advance(s, content, 500).state;
    s = run(s, { type: "startAction", action: "fx.prepare", plot: "fx.bed_1" });
    expect(s.activeAction).toMatchObject({ startedAt: 500, target: { plot: "fx.bed_1" } });
  });
});

describe("actions: inputs", () => {
  const atGlade = (sticks: number) => {
    const s = newGame(content, 5);
    s.location = "glade";
    s.visited.push("glade");
    s.inventory.stick = sticks;
    return s;
  };

  test("a new game has every faction's state", () => {
    expect(Object.keys(newGame(content, 1).factions)).toEqual(content.factionOrder);
  });

  test("Charcoal loop: each loop consumes its inputs at the start; the loop stops, locked, when they run short", () => {
    const s0 = run(atGlade(7), { type: "startAction", action: "glade.burn" });
    expect(s0.inventory.stick).toBe(4);
    const { state, events } = advance(s0, content, 20_000);
    expect(state.inventory.stick).toBe(1);
    expect(state.inventory["herb.berry"]).toBe(2);
    expect(state.activeAction).toBeNull();
    expect(events.filter((e) => e.type === "actionStopped")).toEqual([expect.objectContaining({ action: "glade.burn", reason: "locked" })]);
  });

  test("Locked without inputs: starting is rejected with the missing input as a requirement", () => {
    const r = dispatch(atGlade(2), content, { type: "startAction", action: "glade.burn" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection).toEqual({ code: "locked", requirements: [{ leaf: { item: "stick", count: 3 }, met: false }] });
  });

  test("split advance with inputs equals one advance", () => {
    const s0 = run(atGlade(10), { type: "startAction", action: "glade.burn" });
    let split = s0;
    for (let i = 0; i < 9; i++) split = advance(split, content, 1_111).state;
    expect(split).toEqual(advance(s0, content, 9_999).state);
  });
});
