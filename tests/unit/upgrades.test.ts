import { describe, expect, test } from "bun:test";
import { attributeBreakdown, effectiveAttributes } from "../../src/sim/attributes.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import { plotLock } from "../../src/sim/plots.ts";
import { buildAvailability, builtUpgrades, visibleUpgradesAt } from "../../src/sim/upgrades.ts";
import type { GameState } from "../../src/sim/types.ts";
import { requirementLabels } from "../../src/text/conditions.ts";
import { createText } from "../../src/text/text.ts";
import { fixtureContent } from "../helpers/content.ts";
import { eventsOf, runAll, step } from "../helpers/sim.ts";

const content = fixtureContent();
const text = createText(content, { onMissing: (w) => { throw new Error(`missing ${w}`); } });

function withSticks(n: number, edit: (s: GameState) => void = () => {}): GameState {
  const s = newGame(content, 1);
  s.inventory.stick = n;
  edit(s);
  return s;
}

describe("upgrades: build availability", () => {
  test("offered at its location while unbuilt", () => {
    expect(buildAvailability(withSticks(2), content, "fx.clear")).toMatchObject({ offered: true, locked: false });
    const elsewhere = withSticks(2, (s) => { s.location = "grove"; });
    expect(buildAvailability(elsewhere, content, "fx.clear").offered).toBe(false);
  });

  test("missing materials lock the build and report the cost as an unmet requirement", () => {
    const a = buildAvailability(withSticks(5, (s) => { s.upgrades["fx.clear"] = true; }), content, "fx.scarecrow");
    expect(a.locked).toBe(true);
    expect(requirementLabels(a.requirements, text)).toEqual([
      { label: "Built Clear Ground", met: true },
      { label: "20 × Stick", met: false },
    ]);
  });

  test("starting a locked build is rejected with its requirements", () => {
    const r = dispatch(withSticks(1), content, { type: "startAction", action: "fx.build_clear" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.rejection.code).toBe("locked");
      expect(requirementLabels(r.rejection.requirements!, text)).toEqual([{ label: "2 × Stick", met: false }]);
    }
  });

  test("equipped items don't count towards a cost", () => {
    const s = withSticks(2, (st) => { st.loadouts[0]!.gear.primary = "stick"; });
    expect(buildAvailability(s, content, "fx.clear").locked).toBe(true);
  });
});

describe("upgrades: building", () => {
  test("a completed build consumes the cost, marks it built, emits upgrade-built and stops with done", () => {
    let s = runAll(content, withSticks(3), { type: "startAction", action: "fx.build_clear" });
    expect(s.inventory.stick).toBe(3); // nothing consumed at start
    const r = step(content, s, 5000);
    s = r.state;
    expect(s.upgrades["fx.clear"]).toBe(true);
    expect(s.inventory.stick).toBe(1);
    expect(eventsOf(r.events, "upgradeBuilt")).toEqual([{ tick: 5000, type: "upgradeBuilt", upgrade: "fx.clear" }]);
    expect(eventsOf(r.events, "actionStopped")).toEqual([{ tick: 5000, type: "actionStopped", action: "fx.build_clear", reason: "done" }]);
    expect(s.activeAction).toBeNull();
  });

  test("built once: no longer offered, and starting it again is rejected", () => {
    const s = step(content, runAll(content, withSticks(4), { type: "startAction", action: "fx.build_clear" }), 5000).state;
    expect(buildAvailability(s, content, "fx.clear").offered).toBe(false);
    expect(dispatch(s, content, { type: "startAction", action: "fx.build_clear" }).ok).toBe(false);
  });

  test("cost gone at completion: nothing built or consumed, stops locked", () => {
    let s = runAll(content, withSticks(2), { type: "startAction", action: "fx.build_clear" });
    s = runAll(content, s, { type: "deleteItem", item: "stick", count: 1 });
    // deleting stops nothing; the build runs to completion and finds the cost missing
    const r = step(content, s, 5000);
    expect(r.state.upgrades["fx.clear"]).toBeUndefined();
    expect(r.state.inventory.stick).toBe(1);
    expect(eventsOf(r.events, "actionStopped")[0]?.reason).toBe("locked");
  });

  test("stopping a build loses no materials", () => {
    let s = runAll(content, withSticks(2), { type: "startAction", action: "fx.build_clear" });
    s = step(content, s, 2500).state;
    s = runAll(content, s, { type: "stopAction" });
    expect(s.inventory.stick).toBe(2);
    expect(s.upgrades["fx.clear"]).toBeUndefined();
  });
});

describe("upgrades: chains and effects", () => {
  test("a chain's next upgrade is shown only once its predecessor is built", () => {
    expect(visibleUpgradesAt(withSticks(0), content, "field")).toEqual(["fx.clear", "fx.ditch", "fx.hand"]);
    const built = withSticks(0, (s) => { s.upgrades["fx.clear"] = true; });
    expect(visibleUpgradesAt(built, content, "field")).toEqual(["fx.scarecrow", "fx.ditch", "fx.hand"]);
  });

  test("a later upgrade stays locked until its own requirement holds", () => {
    const s = withSticks(0, (st) => { st.subskills["herbalism.gathering"]!.level = 1; });
    expect(buildAvailability(s, content, "fx.ditch").locked).toBe(true);
    s.subskills["herbalism.gathering"]!.level = 2;
    expect(buildAvailability(s, content, "fx.ditch").locked).toBe(false);
  });

  test("built upgrades stack as attribute modifiers", () => {
    const s = withSticks(0, (st) => {
      st.upgrades["fx.scarecrow"] = true;
      st.upgrades["fx.ditch"] = true;
    });
    const attrs = effectiveAttributes(s, content);
    expect(attrs.field_yield).toBeCloseTo(0.2);
    expect(attrs.field_growth).toBe(1);
    expect(attributeBreakdown(s, content, "field_yield").upgrades).toEqual([{ upgrade: "fx.scarecrow", amount: 0.2 }]);
  });

  test("a built upgrade satisfies conditions that unlock content", () => {
    const s = withSticks(0);
    expect(plotLock(s, content, "fx.strip_2").locked).toBe(true);
    s.upgrades["fx.clear"] = true;
    expect(plotLock(s, content, "fx.strip_2").locked).toBe(false);
  });

  test("built upgrades are reported in content order", () => {
    const s = withSticks(0, (st) => {
      st.upgrades["fx.hand"] = true;
      st.upgrades["fx.clear"] = true;
    });
    expect(builtUpgrades(s, content)).toEqual(["fx.clear", "fx.hand"]);
  });
});
