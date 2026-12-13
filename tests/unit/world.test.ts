import { describe, expect, test } from "bun:test";
import { loadContent } from "../../src/content/loader.ts";
import { actionDetails, actionDuration, activeProgress, successChance } from "../../src/sim/actions.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { knownPlaces, offeredHere } from "../../src/sim/locations.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";

const content = fixtureContent();

function ok(state: GameState, cmd: Command, c = content): GameState {
  const r = dispatch(state, c, cmd);
  if (!r.ok) throw new Error(`rejected: ${r.rejection.code}`);
  return r.state;
}
function rejection(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  return r.ok ? null : r.rejection;
}
function gathering(level: number): GameState {
  const s = newGame(content, 1);
  s.subskills["herbalism.gathering"] = { xp: [0, 100, 300, 700, 1500, 3100, 6300, 12700][level]!, level, unlocked: true };
  return s;
}

describe("locations", () => {
  test("offers exactly the location's actions plus moves", () => {
    const offered = offeredHere(newGame(content, 1), content);
    expect(offered.map((o) => (o.kind === "action" ? o.action : `move:${o.to}`))).toEqual(["field.gather", "field.dig", "move:grove"]);
    expect(offered.find((o) => o.kind === "move")).toMatchObject({ locked: true, travelTicks: 3000 });
  });

  test("locked move reports its unmet requirement", () => {
    expect(rejection(gathering(0), { type: "move", to: "grove" })).toEqual({
      code: "locked",
      requirements: [{ leaf: { subskill: "herbalism.gathering", minLevel: 1 }, met: false }],
    });
  });

  test("completing a move sets location, visited, emits, and leaves the player idle", () => {
    const s = ok(gathering(1), { type: "move", to: "grove" });
    const mid = advance(s, content, 2999).state;
    expect(mid.location).toBe("field");
    const { state, events } = advance(s, content, 3000);
    expect(state.location).toBe("grove");
    expect(state.visited).toEqual(["field", "grove"]);
    expect(state.activeAction).toBeNull();
    expect(events.some((e) => e.type === "locationEntered" && e.location === "grove")).toBe(true);
    expect(events.some((e) => e.type === "xpGained")).toBe(false);
  });

  test("actions elsewhere are rejected; moving stops the active action", () => {
    let s = ok(gathering(1), { type: "startAction", action: "field.gather" });
    s = ok(s, { type: "move", to: "grove" });
    expect(s.activeAction?.kind).toBe("move");
    s = advance(s, content, 3000).state;
    expect(rejection(s, { type: "startAction", action: "field.gather" })?.code).toBe("notHere");
  });

  test("fast travel takes the cheapest multi-hop route through visited places", () => {
    // field -> grove (3000) -> glade (2000)
    let s = ok(gathering(1), { type: "move", to: "grove" });
    s = advance(s, content, 3000).state;
    s = ok(s, { type: "move", to: "glade" });
    s = advance(s, content, 2000).state;
    // glade -> field direct is 9000; via grove is 2000 + 3000 = 5000
    expect(knownPlaces(s, content).find((p) => p.location === "field")).toMatchObject({ reachable: true, travelTicks: 5000 });
    s = ok(s, { type: "fastTravel", to: "field" });
    expect(advance(s, content, 4999).state.location).toBe("grove");
    const arrived = advance(s, content, 5000).state;
    expect(arrived.location).toBe("field");
    expect(arrived.activeAction).toBeNull();
  });

  test("fast travel rejections: unvisited, already here, unreachable", () => {
    expect(rejection(gathering(1), { type: "fastTravel", to: "grove" })?.code).toBe("notVisited");
    expect(rejection(gathering(1), { type: "fastTravel", to: "field" })?.code).toBe("alreadyHere");
    // Visited grove earlier but the only way back (field -> grove) needs gathering 1 which we "lost"
    const s = gathering(0);
    s.visited = ["field", "grove"];
    expect(rejection(s, { type: "fastTravel", to: "grove" })?.code).toBe("noRoute");
    expect(knownPlaces(s, content)).toEqual([
      { location: "field", current: true, reachable: false, travelTicks: 0 },
      { location: "grove", current: false, reachable: false, travelTicks: null },
    ]);
  });
});

describe("actions", () => {
  test("single active action: starting another replaces it", () => {
    let s = ok(gathering(2), { type: "startAction", action: "field.gather" });
    s = advance(s, content, 1000).state;
    s = ok(s, { type: "startAction", action: "field.dig" });
    expect(activeProgress(s)).toMatchObject({ id: "field.dig", elapsed: 0 });
    s = ok(s, { type: "stopAction" });
    expect(s.activeAction).toBeNull();
    expect(rejection(s, { type: "stopAction" })?.code).toBe("notActive");
  });

  test("continuous loop: 9000 ticks of a 2000-tick action", () => {
    const s = ok(newGame(content, 1), { type: "startAction", action: "field.gather" });
    const { state, events } = advance(s, content, 9000);
    expect(events.filter((e) => e.type === "actionCompleted")).toHaveLength(4);
    expect(activeProgress(state)).toEqual({ kind: "action", id: "field.gather", elapsed: 1000, duration: 2000 });
  });

  test("loop stops when its unlock condition stops holding between loops", () => {
    const c = loadContent(editFile(fixtureFiles(), "actions/fixture.json", (d) => {
      d[0].unlock = { item: "coin_pouch", count: 1 };
      d[0].drops = [];
    }));
    let s: GameState = { ...newGame(c, 1), inventory: { coin_pouch: 1 } };
    s = ok(s, { type: "startAction", action: "field.gather" }, c);
    s = advance(s, c, 500).state;
    s = ok(s, { type: "useItem", item: "coin_pouch" }, c);
    const { state, events } = advance(s, c, 5000);
    expect(state.activeAction).toBeNull();
    expect(events.filter((e) => e.type === "actionCompleted")).toHaveLength(1);
    expect(events.find((e) => e.type === "actionStopped")).toEqual({ tick: 2000, type: "actionStopped", action: "field.gather", reason: "locked" });
  });

  test("duration formula with attributes and level", () => {
    // dig: base 3000, STR weight 0.01, perLevel 0.05. STR 10 (5 + helm 3 + hat... use helm 3 + base 5 = 8)
    const s = gathering(2);
    s.inventory.helm = 1;
    s.loadouts[0]!.gear.head = "helm"; // STR 8
    // 3000 / (1 + 0.08 + 0.10) = 2542.37 -> 2542
    expect(actionDuration(s, content, "field.dig")).toBe(2542);
    const c = loadContent(editFile(fixtureFiles(), "attributes.json", (d) => d.map((a: any) => (a.id === "strength" ? { ...a, base: 10 } : a))));
    const s2 = gathering(2);
    // 3000 / (1 + 0.10 + 0.10) = 2500
    expect(actionDuration(s2, c, "field.dig")).toBe(2500);
  });

  test("mid-loop attribute change only affects the next loop", () => {
    let s = gathering(2);
    s.inventory.helm = 1;
    s = ok(s, { type: "startAction", action: "field.dig" });
    const first = s.activeAction!.duration;
    s = advance(s, content, 100).state;
    s = ok(s, { type: "equip", slot: { gear: "head" }, item: "helm" });
    expect(s.activeAction!.duration).toBe(first);
    s = advance(s, content, first - 100).state;
    expect(s.activeAction!.duration).toBeLessThan(first);
  });

  test("success chance is clamped", () => {
    const c = loadContent(editFile(fixtureFiles(), "actions/fixture.json", (d) => {
      d[1].success = { base: 1.0, from: { luck: 0.06 }, min: 0.05, max: 0.98 };
    }));
    expect(successChance(gathering(2), c, "field.dig")).toBe(0.98);
  });

  test("failure gives 25% XP (rounded down) and no drops", () => {
    const c = loadContent(editFile(fixtureFiles(), "actions/fixture.json", (d) => {
      d[0].success = { base: 0, min: 0, max: 0 };
      d[0].xp[0].amount = 22;
    }));
    let s = ok(newGame(c, 1), { type: "startAction", action: "field.gather" }, c);
    const { state, events } = advance(s, c, 2000);
    expect(state.subskills["herbalism.gathering"]?.xp).toBe(5);
    expect(events.some((e) => e.type === "itemGained" || e.type === "coinsGained")).toBe(false);
    expect(events.some((e) => e.type === "actionFailed")).toBe(true);
  });

  test("drops roll independently with the stated chances", () => {
    let s = ok(newGame(content, 99), { type: "startAction", action: "field.gather" });
    const { state, events } = advance(s, content, 2000 * 5000);
    const completions = events.filter((e) => e.type === "actionCompleted").length;
    expect(completions).toBe(5000);
    expect(state.inventory.stick).toBe(5000); // chance 1, qty 1
    const berries = state.inventory["herb.berry"] ?? 0;
    expect(berries / completions).toBeGreaterThan(0.17);
    expect(berries / completions).toBeLessThan(0.23);
    const coinDrops = events.filter((e) => e.type === "coinsGained");
    expect(coinDrops.length / completions).toBeGreaterThan(0.46);
    expect(coinDrops.length / completions).toBeLessThan(0.54);
    expect(coinDrops.every((e) => e.type === "coinsGained" && e.amount >= 1 && e.amount <= 3)).toBe(true);
  });

  test("details expose duration, chance, XP and the drop table", () => {
    expect(actionDetails(newGame(content, 1), content, "field.gather")).toEqual({
      durationTicks: 2000,
      successChance: 1,
      xp: [{ subskill: "herbalism.gathering", amount: 20 }],
      drops: [
        { item: "stick", coins: false, chance: 1, min: 1, max: 1 },
        { item: "herb.berry", coins: false, chance: 0.2, min: 1, max: 1 },
        { item: null, coins: true, chance: 0.5, min: 1, max: 3 },
      ],
    });
  });
});
