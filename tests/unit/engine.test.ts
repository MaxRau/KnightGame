import { describe, expect, test } from "bun:test";
import { effectiveAttributes } from "../../src/sim/attributes.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import type { GameState } from "../../src/sim/types.ts";
import { fixtureContent } from "../helpers/content.ts";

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
