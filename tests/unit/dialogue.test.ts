import { describe, expect, test } from "bun:test";
import { greetingNode, nodeView } from "../../src/sim/dialogue.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { fixtureContent } from "../helpers/content.ts";
import { eventsOf, runAll } from "../helpers/sim.ts";

const content = fixtureContent();
const open: Command = { type: "openConversation", npc: "fx.elder" };
const choose = (option: string, node = "hello"): Command => ({ type: "chooseOption", npc: "fx.elder", node, option });

function ok(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  if (!r.ok) throw new Error(`rejected: ${r.rejection.code}`);
  return r;
}

function rejected(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  if (r.ok) throw new Error("expected a rejection");
  return r.rejection;
}

function with_(edit: (s: GameState) => void): GameState {
  const s = newGame(content, 1);
  edit(s);
  return s;
}

const optionIds = (s: GameState, node = "hello") => nodeView(s, content, "fx.elder", node)!.options.map((o) => o.id);

describe("dialogue: opening", () => {
  test("the first greeting whose condition holds is used; met greetings mean met before", () => {
    const s = newGame(content, 1);
    expect(greetingNode(s, content, "fx.elder")).toBe("hello");
    const first = ok(s, open);
    expect(first.reply).toEqual({ npc: "fx.elder", node: "hello" });
    expect(ok(first.state, open).reply).toEqual({ npc: "fx.elder", node: "again" });
  });

  test("an NPC who is not here cannot be talked to", () => {
    expect(rejected(newGame(content, 1), { type: "openConversation", npc: "fx.hermit" }).code).toBe("npcNotHere");
  });

  test("a locked NPC is rejected with its requirements", () => {
    const s = with_((x) => void (x.location = "grove"));
    const r = rejected(s, { type: "openConversation", npc: "fx.hermit" });
    expect(r.code).toBe("npcLocked");
  });

  test("talking does not interrupt the action in progress", () => {
    const s0 = runAll(content, newGame(content, 1), { type: "startAction", action: "field.gather" });
    const mid = advance(s0, content, 500).state;
    const r = ok(ok(mid, open).state, choose("ask_field"));
    expect(r.state.activeAction).toEqual(mid.activeAction);
    expect(r.state.tick).toBe(mid.tick);
  });
});

describe("dialogue: choosing", () => {
  test("an option with a next node replies with it; one without ends the conversation", () => {
    const s = ok(newGame(content, 1), open).state;
    expect(ok(s, choose("ask_field")).reply).toEqual({ npc: "fx.elder", node: "lore" });
    expect(ok(s, choose("bye")).reply).toEqual({ npc: "fx.elder", node: null });
  });

  test("an unmet condition locks the option; a hidden one stays out of view until met", () => {
    const s = newGame(content, 1);
    const secret = nodeView(s, content, "fx.elder", "hello")!.options.find((o) => o.id === "secret")!;
    expect(secret.locked).toBe(true);
    expect(rejected(s, choose("secret")).code).toBe("optionLocked");
    expect(optionIds(s)).not.toContain("grove_news");
    expect(rejected(s, choose("grove_news")).code).toBe("noOption");
    expect(optionIds(with_((x) => x.visited.push("grove")))).toContain("grove_news");
  });

  test("an unknown option or node is rejected", () => {
    expect(rejected(newGame(content, 1), choose("nope")).code).toBe("noOption");
    expect(rejected(newGame(content, 1), choose("bye", "nowhere")).code).toBe("noOption");
  });

  test("a once-only option disappears after it is chosen", () => {
    const r = ok(newGame(content, 1), choose("flatter"));
    expect(r.state.npcs["fx.elder"]!.usedOptions).toEqual(["flatter"]);
    expect(optionIds(r.state)).not.toContain("flatter");
    expect(rejected(r.state, choose("flatter")).code).toBe("noOption");
  });

  test("a gift takes the items and raises rapport", () => {
    const s = with_((x) => void (x.inventory.stick = 4));
    const r = ok(s, choose("gift_sticks"));
    expect(r.state.inventory.stick).toBe(1);
    expect(r.state.npcs["fx.elder"]!.rapport).toBe(10);
    expect(eventsOf(r.events, "itemTaken")).toEqual([expect.objectContaining({ npc: "fx.elder", item: "stick", count: 3 })]);
    expect(eventsOf(r.events, "rapportChanged")).toEqual([expect.objectContaining({ npc: "fx.elder", amount: 10 })]);
  });

  test("a gift the player cannot make is locked with the item requirement", () => {
    const s = with_((x) => void (x.inventory.stick = 2));
    const r = rejected(s, choose("gift_sticks"));
    expect(r.code).toBe("optionLocked");
    expect(r.code === "optionLocked" && r.requirements).toEqual([{ leaf: { item: "stick", count: 3 }, met: false }]);
  });

  test("paying coins: locked when short, deducted when affordable", () => {
    const poor = with_((x) => void (x.coins = 19));
    const r = rejected(poor, choose("buy_tea"));
    expect(r.code === "optionLocked" && r.requirements).toEqual([{ leaf: { coins: 20 }, met: false }]);
    const paid = ok(with_((x) => void (x.coins = 25)), choose("buy_tea"));
    expect(paid.state.coins).toBe(5);
    expect(eventsOf(paid.events, "coinsPaid")).toEqual([expect.objectContaining({ npc: "fx.elder", amount: 20 })]);
  });

  test("effects give items, set flags, give coins and XP", () => {
    const r = ok(newGame(content, 1), choose("ask_berry"));
    expect(r.state.inventory["herb.berry"]).toBe(1);
    expect(r.state.flags.met_hermit).toBe(true);
    expect(r.state.coins).toBe(3);
    const met = ok(newGame(content, 1), open).state;
    const xp = ok(met, choose("flatter"));
    expect(xp.state.subskills["rhetoric.persuasion"]!.level).toBe(1);
  });

  test("rapport going negative lowers affinity", () => {
    const r = ok(newGame(content, 1), choose("insult"));
    expect(r.state.npcs["fx.elder"]!.rapport).toBe(-50);
    expect(eventsOf(r.events, "rapportChanged")).toEqual([expect.objectContaining({ amount: -50 })]);
  });
});

describe("dialogue: quest effects", () => {
  const work = (option: string): Command => ({ type: "chooseOption", npc: "fx.elder", node: "work", option });

  test("Accept a quest: the startQuest option is locked until the quest is available", () => {
    const fresh = nodeView(newGame(content, 1), content, "fx.elder", "work")!.options.find((o) => o.id === "take_sticks")!;
    expect(fresh.locked).toBe(true);
    expect(fresh.requirements).toEqual([{ leaf: { quest: "fx.sticks", status: "available" }, met: false }]);
    const met = ok(newGame(content, 1), open).state;
    const r = ok(met, work("take_sticks"));
    expect(r.state.quests["fx.sticks"]?.status).toBe("active");
    expect(eventsOf(r.events, "questStarted")).toEqual([expect.objectContaining({ quest: "fx.sticks" })]);
    expect(r.reply).toEqual({ npc: "fx.elder", node: "work" });
  });

  test("Turn-in option locked: while the quest is active but not ready, it lists the quest as not ready", () => {
    const s = ok(ok(newGame(content, 1), open).state, work("take_sticks")).state;
    const give = nodeView(s, content, "fx.elder", "work")!.options.find((o) => o.id === "give_sticks")!;
    expect(give.locked).toBe(true);
    expect(give.requirements).toEqual([{ leaf: { quest: "fx.sticks", status: "ready" }, met: false }]);
    expect(rejected(s, work("give_sticks")).code).toBe("optionLocked");
  });
});

describe("dialogue: faction effects", () => {
  const member = (reputation: number) => {
    const s = newGame(content, 1);
    s.npcs["fx.elder"]!.met = true;
    s.subskills["herbalism.gathering"] = { xp: 0, level: 1, unlocked: true };
    s.factions["fx.guild"] = { reputation, rank: 0 };
    return s;
  };

  test("Ask for promotion: with the next rank's requirements met, the option promotes one rank", () => {
    const r = ok(member(20), choose("promote", "work"));
    expect(r.state.factions["fx.guild"]!.rank).toBe(1);
    expect(eventsOf(r.events, "rankAdvanced")).toEqual([expect.objectContaining({ faction: "fx.guild", rank: "fx.guild.reaper" })]);
  });

  test("Not yet: without the reputation, the option is locked showing the unmet requirement", () => {
    const s = member(10);
    const promote = nodeView(s, content, "fx.elder", "work")!.options.find((o) => o.id === "promote")!;
    expect(promote.locked).toBe(true);
    expect(promote.requirements).toEqual([
      { leaf: { reputation: "fx.guild", min: 15 }, met: false },
      { leaf: { subskill: "herbalism.gathering", minLevel: 1 }, met: true },
    ]);
    expect(rejected(s, choose("promote", "work")).code).toBe("optionLocked");
  });
});
