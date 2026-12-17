import { describe, expect, test } from "bun:test";
import type { Condition } from "../../src/content/condition.ts";
import { evaluateCondition } from "../../src/sim/conditions.ts";
import { newGame } from "../../src/sim/engine.ts";
import type { GameState } from "../../src/sim/types.ts";
import { requirementLabels } from "../../src/text/conditions.ts";
import { createText } from "../../src/text/text.ts";
import { fixtureContent } from "../helpers/content.ts";

const content = fixtureContent();

function stateWith(edit: (s: GameState) => void): GameState {
  const s = newGame(content, 1);
  edit(s);
  return s;
}

const A: Condition = { visited: "field" }; // holds on a new game
const B: Condition = { item: "stick", count: 1 }; // doesn't
const C: Condition = { attribute: "strength", min: 5 }; // holds (base 5)

describe("conditions: evaluation", () => {
  test("absent condition holds", () => {
    expect(evaluateCondition(undefined, newGame(content, 1), content)).toEqual({ met: true, leaves: [] });
  });

  test("nested all/any", () => {
    const r = evaluateCondition({ all: [A, { any: [B, C] }] }, newGame(content, 1), content);
    expect(r.met).toBe(true);
    expect(r.leaves.map((l) => l.met)).toEqual([true, false, true]);
  });

  test("all fails when one child fails", () => {
    expect(evaluateCondition({ all: [A, B] }, newGame(content, 1), content).met).toBe(false);
  });

  test("subskill leaf requires unlocked and level", () => {
    const leaf = { subskill: "herbalism.gathering", minLevel: 2 };
    expect(evaluateCondition(leaf, stateWith((s) => { s.subskills["herbalism.gathering"]!.level = 2; }), content).met).toBe(true);
    expect(evaluateCondition(leaf, stateWith((s) => { s.subskills["herbalism.gathering"]!.level = 1; }), content).met).toBe(false);
    // tracking is locked on a new game: even minLevel 0 fails
    expect(evaluateCondition({ subskill: "hunting.tracking", minLevel: 0 }, newGame(content, 1), content).met).toBe(false);
  });

  test("item leaf with none owned", () => {
    expect(evaluateCondition({ item: "sickle", count: 1 }, newGame(content, 1), content).met).toBe(false);
  });

  test("flag leaf never set", () => {
    expect(evaluateCondition({ flag: "met_hermit" }, newGame(content, 1), content).met).toBe(false);
    expect(evaluateCondition({ flag: "met_hermit" }, stateWith((s) => { s.flags.met_hermit = true; }), content).met).toBe(true);
  });

  test("attribute leaf uses effective value", () => {
    const withHat = stateWith((s) => {
      s.inventory.hat = 1;
      s.loadouts[0]!.gear.head = "hat";
    });
    expect(evaluateCondition({ attribute: "strength", min: 6 }, withHat, content).met).toBe(true);
    expect(evaluateCondition({ attribute: "strength", min: 6 }, newGame(content, 1), content).met).toBe(false);
  });
});

describe("conditions: labels", () => {
  const text = createText(content, { onMissing: (w) => { throw new Error(`missing ${w}`); } });

  test("reports met and unmet leaves with display names, never ids", () => {
    const s = stateWith((st) => { st.subskills["herbalism.gathering"]!.level = 1; });
    const cond: Condition = { all: [{ subskill: "herbalism.gathering", minLevel: 2 }, { visited: "field" }, { item: "herb.berry", count: 2 }, { flag: "met_hermit" }, { attribute: "consumable_slots", min: 2 }] };
    const labels = requirementLabels(evaluateCondition(cond, s, content).leaves, text);
    expect(labels).toEqual([
      { label: "Gathering level 2", met: false },
      { label: "Visited Field", met: true },
      { label: "2 × Berry", met: false },
      { label: "Met the hermit", met: false },
      { label: "Consumable Slots 2+", met: false },
    ]);
    for (const { label } of labels) {
      for (const id of ["herbalism.gathering", "herb.berry", "met_hermit", "consumable_slots"]) expect(label).not.toContain(id);
    }
  });

  test("level-0 subskill renders as unlocked", () => {
    const labels = requirementLabels(evaluateCondition({ subskill: "hunting.tracking", minLevel: 0 }, newGame(content, 1), content).leaves, text);
    expect(labels).toEqual([{ label: "Tracking unlocked", met: false }]);
  });
});

describe("conditions: upgrade leaf", () => {
  const text = createText(content, { onMissing: (w) => { throw new Error(`missing ${w}`); } });

  test("holds only once the upgrade is built, labelled with the upgrade's name", () => {
    const leaf = { upgrade: "fx.clear" };
    const before = evaluateCondition(leaf, newGame(content, 1), content);
    expect(before.met).toBe(false);
    const after = evaluateCondition(leaf, stateWith((s) => { s.upgrades["fx.clear"] = true; }), content);
    expect(after.met).toBe(true);
    expect(requirementLabels(after.leaves, text)).toEqual([{ label: "Built Clear Ground", met: true }]);
  });
});

describe("conditions: NPC leaves", () => {
  const text = createText(content, { onMissing: (m) => { throw new Error(`missing ${m}`); } });
  const label = (cond: Condition, s: GameState) => requirementLabels(evaluateCondition(cond, s, content).leaves, text)[0];

  test("met leaf holds once the NPC has been met", () => {
    const leaf = { met: "fx.elder" };
    expect(label(leaf, newGame(content, 1))).toEqual({ label: "Met The Elder", met: false });
    expect(label(leaf, stateWith((s) => { s.npcs["fx.elder"]!.met = true; }))).toEqual({ label: "Met The Elder", met: true });
  });

  test("affinity leaf compares the NPC's current affinity", () => {
    // base 40 + rapport; Charisma 5 and no npc_affinity add nothing.
    const leaf = { affinity: "fx.elder", min: 60 };
    expect(label(leaf, stateWith((s) => { s.npcs["fx.elder"]!.rapport = 12; }))).toEqual({ label: "Affinity 60 with The Elder", met: false });
    expect(label(leaf, stateWith((s) => { s.npcs["fx.elder"]!.rapport = 20; }))?.met).toBe(true);
  });

  test("the internal coins leaf has a label", () => {
    expect(requirementLabels([{ leaf: { coins: 20 }, met: false }], text)).toEqual([{ label: "20 coins", met: false }]);
  });
});

describe("conditions: quest leaves", () => {
  const text = createText(content, { onMissing: (m) => { throw new Error(`missing ${m}`); } });
  const label = (cond: Condition, s: GameState) => requirementLabels(evaluateCondition(cond, s, content).leaves, text)[0];
  const started = (s: GameState, quest: string, status: "active" | "completed" = "active") => {
    s.quests[quest] = { status, startedAt: 0, counts: [0, 0], visited: [false, false] };
  };

  test("Completed leaf: holds once the quest has been turned in, labelled with the quest's name", () => {
    const leaf: Condition = { quest: "fx.sticks", status: "completed" };
    expect(label(leaf, newGame(content, 1))).toEqual({ label: "Completed Kindling", met: false });
    expect(label(leaf, stateWith((s) => started(s, "fx.sticks", "completed")))!.met).toBe(true);
  });

  test("Active includes ready: an active leaf holds while the quest is ready", () => {
    const ready = stateWith((s) => {
      started(s, "fx.sticks");
      s.inventory.stick = 5;
    });
    expect(evaluateCondition({ quest: "fx.sticks", status: "ready" }, ready, content).met).toBe(true);
    expect(evaluateCondition({ quest: "fx.sticks", status: "active" }, ready, content).met).toBe(true);
    expect(evaluateCondition({ quest: "fx.sticks", status: "completed" }, ready, content).met).toBe(false);
  });

  test("available holds only while the offer holds and the quest isn't started", () => {
    const leaf: Condition = { quest: "fx.sticks", status: "available" };
    expect(evaluateCondition(leaf, newGame(content, 1), content).met).toBe(false); // offer: met the Elder
    const met = stateWith((s) => void (s.npcs["fx.elder"]!.met = true));
    expect(evaluateCondition(leaf, met, content).met).toBe(true);
    expect(evaluateCondition(leaf, stateWith((s) => { s.npcs["fx.elder"]!.met = true; started(s, "fx.sticks"); }), content).met).toBe(false);
  });

  test("labels for each status", () => {
    const s = newGame(content, 1);
    expect(["available", "active", "ready", "completed"].map((status) => label({ quest: "fx.rounds", status } as Condition, s)!.label))
      .toEqual(["Rounds on offer", "Accepted Rounds", "Rounds ready to turn in", "Completed Rounds"]);
  });
});

describe("conditions: faction leaves", () => {
  const text = createText(content, { onMissing: (m) => { throw new Error(`missing ${m}`); } });
  const label = (cond: Condition, s: GameState) => requirementLabels(evaluateCondition(cond, s, content).leaves, text)[0];

  test("Rank leaf: holds at that rank or higher, labelled with rank and faction", () => {
    const leaf: Condition = { faction: "fx.guild", minRank: "fx.guild.reaper" };
    expect(label(leaf, stateWith((s) => void (s.factions["fx.guild"]!.rank = 0)))).toEqual({ label: "Reaper of the Field Guild", met: false });
    expect(label(leaf, stateWith((s) => void (s.factions["fx.guild"]!.rank = 1)))!.met).toBe(true);
    expect(label(leaf, stateWith((s) => void (s.factions["fx.guild"]!.rank = 2)))!.met).toBe(true);
  });

  test("Not a member: reputation alone doesn't satisfy a rank leaf", () => {
    const s = stateWith((x) => void (x.factions["fx.guild"]!.reputation = 40));
    expect(evaluateCondition({ faction: "fx.guild", minRank: "fx.guild.hand" }, s, content).met).toBe(false);
  });

  test("reputation leaf: holds at the minimum, member or not", () => {
    const leaf: Condition = { reputation: "fx.guild", min: 25 };
    expect(label(leaf, stateWith((s) => void (s.factions["fx.guild"]!.reputation = 24)))).toEqual({ label: "25 reputation with the Field Guild", met: false });
    expect(label(leaf, stateWith((s) => void (s.factions["fx.guild"]!.reputation = 25)))!.met).toBe(true);
  });
});
