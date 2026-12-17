import { describe, expect, test } from "bun:test";
import { loadContent } from "../../src/content/loader.ts";
import { forEachLeaf } from "../../src/content/condition.ts";
import { attributeBreakdown, computeAttributes } from "../../src/sim/attributes.ts";
import { npcAffinity } from "../../src/sim/affinity.ts";
import { nodeView } from "../../src/sim/dialogue.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import { actionAvailability, exitAvailability, exitFrom } from "../../src/sim/locations.ts";
import { questStatus } from "../../src/sim/quests.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { dataFiles } from "../helpers/content.ts";
import { eventsOf } from "../helpers/sim.ts";

const content = loadContent(dataFiles());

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
const level = (s: GameState, subskill: string, lvl: number) => void (s.subskills[subskill] = { xp: 0, level: lvl, unlocked: true });
const at = (s: GameState, location: string, npc: string) => {
  s.location = location;
  s.visited.push(location);
  s.npcs[npc]!.met = true;
};
const choose = (npc: string, node: string, option: string): Command => ({ type: "chooseOption", npc, node, option });
const options = (s: GameState, npc: string, node: string) => nodeView(s, content, npc, node)!.options.map((o) => o.id);

describe("faction-content: the Wardens of the Dornwald", () => {
  test("the Wardens have four ranks in order, and Wendel belongs to them", () => {
    expect(content.factions.wardens!.ranks.map((r) => r.name)).toEqual(["Beater", "Huntsman", "Forester", "Warden"]);
    expect(content.factions.wardens!.ranks.map((r) => r.minReputation)).toEqual([0, 15, 35, 60]);
    expect(content.npcs["npc.wendel"]!.faction).toBe("wardens");
  });

  test("the join option is hidden until Snares and Patience is completed", () => {
    const s = with_((x) => at(x, "forest.trappers_hut", "npc.wendel"));
    expect(options(s, "npc.wendel", "wardens")).not.toContain("join_wardens");
  });

  test("Join the Wardens: after Snares and Patience, asking Wendel makes the player a Beater", () => {
    const s = with_((x) => { at(x, "forest.trappers_hut", "npc.wendel"); completed(x, "forest.snares"); });
    const r = ok(s, choose("npc.wendel", "wardens", "join_wardens"));
    expect(r.state.factions.wardens!.rank).toBe(0);
    expect(eventsOf(r.events, "factionJoined")).toEqual([expect.objectContaining({ faction: "wardens", rank: "wardens.beater" })]);
    expect(options(r.state, "npc.wendel", "wardens")).not.toContain("join_wardens");
  });

  test("Rank modifier: a Beater's Perception is 6, the breakdown naming the rank", () => {
    const s = with_((x) => void (x.factions.wardens!.rank = 0));
    expect(computeAttributes(s, content).perception).toBe(6);
    expect(attributeBreakdown(s, content, "perception").factions).toEqual([{ rank: "wardens.beater", amount: 1 }]);
  });

  test("Fellow member: Wendel's affinity rises by 10 when the player joins the Wardens", () => {
    const outsider = newGame(content, 1);
    const member = with_((x) => void (x.factions.wardens!.rank = 0));
    const attrs = computeAttributes(outsider, content);
    expect(npcAffinity(member, content, "npc.wendel", attrs) - npcAffinity(outsider, content, "npc.wendel", attrs)).toBe(10);
  });

  test("Falconry at Huntsman: promotion unlocks Falconry and Fly the Hawk at Hart's Run", () => {
    const s = with_((x) => {
      at(x, "forest.trappers_hut", "npc.wendel");
      x.factions.wardens = { reputation: 15, rank: 0 };
      level(x, "hunting.tracking", 3);
    });
    expect(s.subskills["hunting.falconry"]!.unlocked).toBe(false);
    const r = ok(s, choose("npc.wendel", "wardens", "promote_huntsman"));
    expect(r.state.factions.wardens!.rank).toBe(1);
    expect(r.state.subskills["hunting.falconry"]!.unlocked).toBe(true);
    r.state.location = "forest.harts_run";
    expect(actionAvailability(r.state, content, "forest.fly_hawk")).toMatchObject({ offered: true, locked: false });
    expect(content.actions["forest.fly_hawk"]!.drops.map((d) => ("item" in d ? d.item : null))).toEqual(expect.arrayContaining(["game.pheasant_feather", "game.heron_plume"]));
  });

  test("Ruins gated: travel from King's Steps to the White Ruins needs Wardens membership", () => {
    const exit = exitFrom(content, "forest.kings_steps", "forest.white_ruins")!;
    const outsider = exitAvailability(newGame(content, 1), content, exit);
    expect(outsider.locked).toBe(true);
    expect(outsider.requirements).toEqual([{ leaf: { faction: "wardens", minRank: "wardens.beater" }, met: false }]);
    expect(exitAvailability(with_((x) => void (x.factions.wardens!.rank = 0)), content, exit).locked).toBe(false);
    expect(exitFrom(content, "forest.white_ruins", "forest.kings_steps")!.unlock).toBeUndefined();
  });

  test("each promotion option appears once the rank below is held, and is used up", () => {
    const s = with_((x) => { at(x, "forest.trappers_hut", "npc.wendel"); x.factions.wardens = { reputation: 0, rank: 0 }; });
    expect(options(s, "npc.wendel", "wardens").filter((o) => o.startsWith("promote_"))).toEqual(["promote_huntsman"]);
    s.factions.wardens!.rank = 1;
    s.npcs["npc.wendel"]!.usedOptions.push("promote_huntsman");
    expect(options(s, "npc.wendel", "wardens").filter((o) => o.startsWith("promote_"))).toEqual(["promote_forester"]);
  });
});

describe("faction-content: the Charcoal-burners' Fellowship", () => {
  test("the Fellowship has four ranks in order, and Marthe belongs to it", () => {
    expect(content.factions.fellowship!.ranks.map((r) => r.minReputation)).toEqual([0, 15, 35, 60]);
    expect(content.npcs["npc.marthe"]!.faction).toBe("fellowship");
  });

  test("Join the Fellowship: after Wood for the Kiln, asking Marthe makes the player a member at the first rank", () => {
    const s = with_((x) => { at(x, "forest.charcoalers_glade", "npc.marthe"); completed(x, "forest.kiln_wood"); });
    const r = ok(s, choose("npc.marthe", "fellowship", "join_fellowship"));
    expect(r.state.factions.fellowship!.rank).toBe(0);
    expect(eventsOf(r.events, "factionJoined")).toEqual([expect.objectContaining({ faction: "fellowship", rank: "fellowship.carrier" })]);
  });

  test("Make Charcoal: a Collier with pine logs can start it at Charcoaler's Glade; a Wood-carrier can't", () => {
    const s = with_((x) => {
      x.location = "forest.charcoalers_glade";
      x.factions.fellowship = { reputation: 20, rank: 0 };
      x.inventory["wood.pine_log"] = 7;
    });
    expect(actionAvailability(s, content, "forest.make_charcoal")!.locked).toBe(true);
    s.factions.fellowship!.rank = 1;
    const r = ok(s, { type: "startAction", action: "forest.make_charcoal" });
    expect(r.state.inventory["wood.pine_log"]).toBe(4);
    expect(content.actions["forest.make_charcoal"]!.inputs).toEqual([{ item: "wood.pine_log", count: 3 }]);
  });
});

describe("faction-content: quests and reputation budget", () => {
  test("the entry quests reward 10 reputation with their giver's faction", () => {
    expect(content.quests["forest.snares"]!.rewards).toContainEqual({ type: "reputation", faction: "wardens", amount: 10 });
    expect(content.quests["forest.kiln_wood"]!.rewards).toContainEqual({ type: "reputation", faction: "fellowship", amount: 10 });
  });

  test.each([["wardens"], ["fellowship"]])("%s offers two rank-gated quests from its member NPC", (faction) => {
    const gated = Object.values(content.quests).filter((q) => {
      let ranked = false;
      forEachLeaf(q.offer, (leaf) => void (ranked ||= "faction" in leaf && leaf.faction === faction));
      return ranked;
    });
    expect(gated).toHaveLength(2);
    for (const q of gated) expect(content.npcs[q.giver]!.faction).toBe(faction);
    const s = newGame(content, 1);
    expect(gated.map((q) => questStatus(s, content, q.id))).toEqual(["locked", "locked"]);
  });

  test.each([["wardens"], ["fellowship"]])("%s: finite reputation sources reach the top rank's threshold", (faction) => {
    let total = 0;
    for (const q of Object.values(content.quests)) for (const r of q.rewards) if (r.type === "reputation" && r.faction === faction) total += r.amount;
    for (const npc of Object.values(content.npcs)) {
      for (const node of Object.values(content.npcNodes[npc.id]!)) {
        for (const o of node.options) {
          for (const e of o.effects) {
            if (e.type !== "reputation" || e.faction !== faction || e.amount <= 0) continue;
            expect(o.once).toBe(true);
            total += e.amount;
          }
        }
      }
    }
    expect(total).toBeGreaterThanOrEqual(content.factions[faction]!.ranks.at(-1)!.minReputation);
  });
});
