import { describe, expect, test } from "bun:test";
import { loadContent } from "../../src/content/loader.ts";
import { npcAffinity } from "../../src/sim/affinity.ts";
import { nodeView } from "../../src/sim/dialogue.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import { skillProgress } from "../../src/sim/skills.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { dataFiles } from "../helpers/content.ts";

const content = loadContent(dataFiles());
const STARTERS = { "npc.ulrich": "farm.field", "npc.wendel": "forest.trappers_hut", "npc.marthe": "forest.charcoalers_glade" } as const;

function at(location: string, edit?: (s: GameState) => void): GameState {
  const s = newGame(content, 1);
  s.location = location;
  edit?.(s);
  return s;
}

function ok(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  if (!r.ok) throw new Error(`rejected ${JSON.stringify(cmd)}: ${r.rejection.code}`);
  return r;
}

describe("npc-content: starter NPCs", () => {
  test("Ulrich, Wendel and Marthe are present where they live", () => {
    for (const [npc, location] of Object.entries(STARTERS)) {
      expect(content.locations[location]!.npcs.map((n) => n.npc)).toContain(npc);
    }
  });

  test("Meet the reeve: a new game opens at Ulrich's first-meeting greeting", () => {
    const r = ok(at("farm.field"), { type: "openConversation", npc: "npc.ulrich" });
    expect(r.reply).toEqual({ npc: "npc.ulrich", node: "first" });
    expect(ok(r.state, { type: "openConversation", npc: "npc.ulrich" }).reply).toEqual({ npc: "npc.ulrich", node: "again" });
  });

  test.each(Object.keys(STARTERS))("%s has two or more lore topics and a farewell", (npc) => {
    const options = content.npcs[npc]!.nodes.flatMap((n) => n.options);
    const lore = options.filter((o) => o.id.startsWith("ask_") && !o.condition && o.effects.length === 0);
    expect(lore.length).toBeGreaterThanOrEqual(2);
    expect(options.some((o) => !o.next)).toBe(true);
  });

  test.each(Object.keys(STARTERS))("every node of %s is reachable from a greeting", (npc) => {
    const def = content.npcs[npc]!;
    const seen = new Set(def.greetings.map((g) => g.node));
    const queue = [...seen];
    while (queue.length) {
      const node = content.npcNodes[npc]![queue.shift()!]!;
      for (const o of node.options) {
        if (o.next && !seen.has(o.next)) {
          seen.add(o.next);
          queue.push(o.next);
        }
      }
    }
    expect([...seen].sort()).toEqual(def.nodes.map((n) => n.id).sort());
  });
});

describe("npc-content: gifts and gates", () => {
  test("Gift to Marthe: logs are taken, rapport rises and the option is gone", () => {
    const s = at("forest.charcoalers_glade", (x) => void (x.inventory["wood.pine_log"] = 12));
    const r = ok(s, { type: "chooseOption", npc: "npc.marthe", node: "topics", option: "gift_logs" });
    expect(r.state.inventory["wood.pine_log"]).toBe(2);
    expect(r.state.npcs["npc.marthe"]!.rapport).toBeGreaterThan(0);
    expect(nodeView(r.state, content, "npc.marthe", "topics")!.options.map((o) => o.id)).not.toContain("gift_logs");
  });

  test("Wendel's gift takes rabbit pelts from the forest hunt", () => {
    const gift = content.npcNodes["npc.wendel"]!.topics!.options.find((o) => o.id === "gift_pelts")!;
    expect(gift.once).toBe(true);
    expect(gift.effects).toContainEqual({ type: "takeItem", item: "game.rabbit_pelt", count: 2 });
    expect(content.actions["forest.hunt"]!.drops.map((d) => ("item" in d ? d.item : null))).toContain("game.rabbit_pelt");
  });

  test("Reachable gate: after his gift, with base Charisma, Wendel's gated option is unlocked", () => {
    const s = at("forest.trappers_hut", (x) => void (x.inventory["game.rabbit_pelt"] = 2));
    const met = ok(s, { type: "openConversation", npc: "npc.wendel" }).state;
    const gated = () => nodeView(met, content, "npc.wendel", "topics")!.options.find((o) => o.id === "ask_snares")!;
    expect(gated().locked).toBe(true);
    const after = ok(met, { type: "chooseOption", npc: "npc.wendel", node: "topics", option: "gift_pelts" }).state;
    expect(nodeView(after, content, "npc.wendel", "topics")!.options.find((o) => o.id === "ask_snares")!.locked).toBe(false);
  });

  test("Marthe's and Ulrich's gates are reachable with their gift or favour at base Charisma", () => {
    const marthe = at("forest.charcoalers_glade", (x) => void (x.inventory["wood.pine_log"] = 10));
    const m = ok(marthe, { type: "chooseOption", npc: "npc.marthe", node: "topics", option: "gift_logs" }).state;
    expect(nodeView(m, content, "npc.marthe", "topics")!.options.find((o) => o.id === "ask_ruins")!.locked).toBe(false);
    const u = ok(at("farm.field"), { type: "chooseOption", npc: "npc.ulrich", node: "topics", option: "mend_hedge" }).state;
    expect(nodeView(u, content, "npc.ulrich", "topics")!.options.find((o) => o.id === "ask_dues")!.locked).toBe(false);
  });
});

describe("npc-content: Persuasion", () => {
  test("Persuasion unlocks at level 0 on meeting Ulrich, and Rhetoric is discovered", () => {
    const s = at("farm.field");
    expect(s.subskills["rhetoric.persuasion"]!.unlocked).toBe(false);
    const r = ok(s, { type: "openConversation", npc: "npc.ulrich" });
    expect(r.state.subskills["rhetoric.persuasion"]).toMatchObject({ unlocked: true, level: 0 });
    expect(skillProgress(r.state, content).skills.rhetoric!.discovered).toBe(true);
  });

  test("Persuasion raises affinity: level 1 adds npc_affinity +3 to every NPC", () => {
    const s = ok(at("farm.field"), { type: "openConversation", npc: "npc.ulrich" }).state;
    const before = Object.keys(STARTERS).map((npc) => npcAffinity(s, content, npc));
    const r = ok(s, { type: "chooseOption", npc: "npc.ulrich", node: "topics", option: "promise_yield" });
    expect(r.state.subskills["rhetoric.persuasion"]!.level).toBe(1);
    const after = Object.keys(STARTERS).map((npc) => npcAffinity(r.state, content, npc));
    // Ulrich also gains 5 rapport from the option itself.
    expect(after).toEqual([before[0]! + 3 + 5, before[1]! + 3, before[2]! + 3]);
  });

  test("Persuasion raises Charisma at levels 3 and 7", () => {
    const rewards = content.subskills["rhetoric.persuasion"]!.rewards;
    for (const level of [3, 7]) {
      expect(rewards.find((r) => r.level === level)!.effects).toContainEqual({ type: "attribute", attribute: "charisma", add: 1 });
    }
  });

  test("every shipped persuasive option grants Persuasion XP and is once-only", () => {
    const xpOptions = Object.keys(STARTERS).flatMap((npc) =>
      content.npcs[npc]!.nodes.flatMap((n) => n.options).filter((o) => o.effects.some((e) => e.type === "xp")));
    expect(xpOptions.length).toBeGreaterThanOrEqual(3);
    for (const o of xpOptions) expect(o.once).toBe(true);
  });
});
