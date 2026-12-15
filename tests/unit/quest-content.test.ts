import { describe, expect, test } from "bun:test";
import { loadContent } from "../../src/content/loader.ts";
import { nodeView } from "../../src/sim/dialogue.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import { actionAvailability } from "../../src/sim/locations.ts";
import { plotLock } from "../../src/sim/plots.ts";
import { questStatus } from "../../src/sim/quests.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { dataFiles } from "../helpers/content.ts";

const content = loadContent(dataFiles());
const LAND = ["farm.land_1", "farm.land_2", "farm.land_3", "farm.land_4"];

function ok(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  if (!r.ok) throw new Error(`rejected ${JSON.stringify(cmd)}: ${r.rejection.code}`);
  return r;
}

function with_(edit: (s: GameState) => void): GameState {
  const s = newGame(content, 1);
  edit(s);
  return s;
}

const completed = (s: GameState, ...quests: string[]) => {
  for (const q of quests) s.quests[q] = { status: "completed", startedAt: 0, counts: content.quests[q]!.objectives.map(() => 0), visited: content.quests[q]!.objectives.map(() => false) };
};
const active = (s: GameState, quest: string) => {
  s.quests[quest] = { status: "active", startedAt: 0, counts: content.quests[quest]!.objectives.map(() => 0), visited: content.quests[quest]!.objectives.map(() => false) };
};
const choose = (npc: string, option: string, node = "work"): Command => ({ type: "chooseOption", npc, node, option });

describe("quest-content: Land for the Willing", () => {
  test("Land for the Willing I is offered after meeting Ulrich at Farming 3", () => {
    const s = with_((x) => void (x.npcs["npc.ulrich"]!.met = true));
    expect(questStatus(s, content, "farm.land_1")).toBe("locked");
    s.subskills["herbalism.farming"] = { xp: 700, level: 3, unlocked: true };
    expect(questStatus(s, content, "farm.land_1")).toBe("available");
  });

  test("Chain order: after I is completed, II is available and III and IV are locked", () => {
    const s = with_((x) => completed(x, "farm.land_1"));
    expect(LAND.map((q) => questStatus(s, content, q))).toEqual(["completed", "available", "locked", "locked"]);
  });

  test("IV also needs Friendly affinity with Ulrich", () => {
    const s = with_((x) => completed(x, "farm.land_1", "farm.land_2", "farm.land_3"));
    expect(questStatus(s, content, "farm.land_4")).toBe("locked");
    s.npcs["npc.ulrich"]!.rapport = 15; // 45 + 15 = 60, Friendly
    expect(questStatus(s, content, "farm.land_4")).toBe("available");
  });

  test("the chain asks for a wheat grain delivery and uses farm, forest and riverbank output", () => {
    const items = LAND.flatMap((q) => content.quests[q]!.objectives.flatMap((o) => (o.type === "item" ? [o.item] : [])));
    expect(content.quests["farm.land_1"]!.objectives).toContainEqual({ type: "item", item: "crop.wheat_grain", count: 40, deliver: true });
    expect(items).toEqual(expect.arrayContaining(["crop.wheat_grain", "material.clay", "fish.roach", "game.rabbit_pelt", "crop.flax_fiber"]));
  });

  test("Quest unlocks a field: turning in Land for the Willing I unlocks Field 5", () => {
    const s = with_((x) => {
      x.location = "farm.field";
      x.npcs["npc.ulrich"]!.met = true;
      x.subskills["herbalism.farming"] = { xp: 700, level: 3, unlocked: true };
      x.inventory["crop.wheat_grain"] = 55;
    });
    expect(plotLock(s, content, "farm.field_5").locked).toBe(true);
    let r = ok(s, choose("npc.ulrich", "take_land_1"));
    expect(r.reply).toEqual({ npc: "npc.ulrich", node: "land_1" });
    r = ok(r.state, choose("npc.ulrich", "give_land_1"));
    expect(r.state.inventory["crop.wheat_grain"]).toBe(15);
    expect(plotLock(r.state, content, "farm.field_5").locked).toBe(false);
    expect(plotLock(r.state, content, "farm.field_6").locked).toBe(true);
  });

  test("accept options show only while on offer; turn-in options only while the quest is in progress", () => {
    const shown = (s: GameState) => nodeView(s, content, "npc.ulrich", "work")!.options.map((o) => o.id);
    const fresh = with_((x) => void (x.npcs["npc.ulrich"]!.met = true));
    expect(shown(fresh)).toEqual(["work_back"]);
    const offered = with_((x) => { x.npcs["npc.ulrich"]!.met = true; x.subskills["herbalism.farming"] = { xp: 700, level: 3, unlocked: true }; });
    expect(shown(offered)).toEqual(["take_land_1", "work_back"]);
    const started = with_((x) => active(x, "farm.land_1"));
    expect(shown(started)).toEqual(["give_land_1", "work_back"]);
  });
});

describe("quest-content: Snares and Patience and Trapping", () => {
  test("offered once Wendel is met and Tracking is level 2", () => {
    const s = with_((x) => void (x.npcs["npc.wendel"]!.met = true));
    expect(questStatus(s, content, "forest.snares")).toBe("locked");
    s.subskills["hunting.tracking"] = { xp: 300, level: 2, unlocked: true };
    expect(questStatus(s, content, "forest.snares")).toBe("available");
    const objectives = content.quests["forest.snares"]!.objectives;
    expect(objectives).toContainEqual({ type: "visit", location: "forest.harts_run" });
    expect(objectives.some((o) => o.type === "item" && o.item.startsWith("game."))).toBe(true);
  });

  test("Locked before the quest: Trapping and Set Snares are locked", () => {
    const s = with_((x) => void (x.location = "forest.trappers_hut"));
    expect(s.subskills["hunting.trapping"]!.unlocked).toBe(false);
    expect(actionAvailability(s, content, "forest.set_snares")!.locked).toBe(true);
  });

  test("Trapping unlocked by quest: turning in Snares and Patience unlocks Trapping and Set Snares", () => {
    const s = with_((x) => {
      x.location = "forest.trappers_hut";
      x.visited.push("forest.trappers_hut", "forest.harts_run");
      x.npcs["npc.wendel"]!.met = true;
      x.inventory["game.rabbit_pelt"] = 4;
      active(x, "forest.snares");
      x.quests["forest.snares"]!.visited[1] = true;
    });
    const r = ok(s, choose("npc.wendel", "give_snares"));
    expect(r.state.subskills["hunting.trapping"]).toMatchObject({ unlocked: true, level: 0 });
    expect(actionAvailability(r.state, content, "forest.set_snares")!.locked).toBe(false);
    const snares = content.actions["forest.set_snares"]!;
    expect(snares.subskill).toBe("hunting.trapping");
    expect(snares.drops.map((d) => ("item" in d ? d.item : null))).toEqual(expect.arrayContaining(["game.rabbit_pelt", "game.pheasant_feather"]));
  });
});

describe("quest-content: Wood for the Kiln", () => {
  test("Deliver wood: the logs are removed and the player gains coins, rapport with Marthe and Persuasion XP", () => {
    const s = with_((x) => {
      x.location = "forest.charcoalers_glade";
      x.npcs["npc.marthe"]!.met = true;
      x.subskills["rhetoric.persuasion"]!.unlocked = true;
      x.inventory["wood.pine_log"] = 35;
    });
    let r = ok(s, choose("npc.marthe", "take_kiln"));
    r = ok(r.state, choose("npc.marthe", "give_kiln"));
    expect(r.state.inventory["wood.pine_log"]).toBe(5);
    expect(r.state.coins).toBe(40);
    expect(r.state.npcs["npc.marthe"]!.rapport).toBe(10);
    expect(r.state.subskills["rhetoric.persuasion"]!.xp).toBe(60);
  });
});

describe("quest-content: completable", () => {
  test("every quest objective item appears in some drop, yield, starting item or reward table", () => {
    const sources = new Set<string>([
      ...Object.values(content.actions).flatMap((a) => a.drops.flatMap((d) => ("item" in d ? [d.item] : []))),
      ...Object.values(content.crops).flatMap((c) => c.yields.map((y) => y.item)),
      ...content.game.startingItems.map((i) => i.item),
      ...Object.values(content.quests).flatMap((q) => q.rewards.flatMap((r) => (r.type === "giveItem" ? [r.item] : []))),
    ]);
    for (const q of Object.values(content.quests)) {
      for (const o of q.objectives) if (o.type === "item") expect(`${q.id}: ${o.item} ${sources.has(o.item)}`).toBe(`${q.id}: ${o.item} true`);
    }
  });

  test("every quest has accept and turn-in options at its NPCs", () => {
    for (const q of Object.values(content.quests)) {
      const giverOptions = content.npcs[q.giver]!.nodes.flatMap((n) => n.options);
      expect(giverOptions.some((o) => o.effects.some((e) => e.type === "startQuest" && e.quest === q.id))).toBe(true);
    }
  });
});
