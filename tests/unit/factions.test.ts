import { describe, expect, test } from "bun:test";
import { attributeBreakdown, computeAttributes } from "../../src/sim/attributes.ts";
import { npcAffinity } from "../../src/sim/affinity.ts";
import { nodeView } from "../../src/sim/dialogue.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import { changeReputation, joinStep, promotionStep, queryFactions } from "../../src/sim/factions.ts";
import type { Command, GameEvent, GameState } from "../../src/sim/types.ts";
import { fixtureContent } from "../helpers/content.ts";
import { eventsOf } from "../helpers/sim.ts";

const content = fixtureContent();
const say = (option: string): Command => ({ type: "chooseOption", npc: "fx.elder", node: "work", option });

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

const met = (s: GameState) => void (s.npcs["fx.elder"]!.met = true);
const guild = (s: GameState) => s.factions["fx.guild"]!;
const gatherer = (level: number) => (s: GameState) => void (s.subskills["herbalism.gathering"] = { xp: 0, level, unlocked: true });
const option = (s: GameState, id: string) => nodeView(s, content, "fx.elder", "work")!.options.find((o) => o.id === id);

describe("factions: reputation and joining", () => {
  test("a new game knows every faction, unjoined, with no reputation", () => {
    expect(newGame(content, 1).factions).toEqual({ "fx.guild": { reputation: 0, rank: null } });
  });

  test("Reputation before joining: a reputation effect counts for a non-member", () => {
    const r = ok(with_((s) => { met(s); s.inventory.stick = 1; }), say("donate"));
    expect(guild(r.state)).toEqual({ reputation: 5, rank: null });
    expect(eventsOf(r.events, "reputationChanged")).toEqual([{ tick: 0, type: "reputationChanged", faction: "fx.guild", amount: 5 }]);
  });

  test("Join: the join option makes the player a member at the first rank and emits factionJoined", () => {
    const r = ok(with_(met), say("join_guild"));
    expect(guild(r.state).rank).toBe(0);
    expect(eventsOf(r.events, "factionJoined")).toEqual([{ tick: 0, type: "factionJoined", faction: "fx.guild", rank: "fx.guild.hand" }]);
  });

  test("Join locked: joining is rejected, reporting the unmet requirements", () => {
    // The join condition is having met the Elder; a fresh game hasn't, so the option is locked.
    const s = newGame(content, 1);
    expect(joinStep(s, content, "fx.guild")).toEqual({ rank: "fx.guild.hand", requirements: [{ leaf: { met: "fx.elder" }, met: false }], allowed: false });
    const r = dispatch(s, content, say("join_guild"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection).toEqual({ code: "optionLocked", requirements: [{ leaf: { met: "fx.elder" }, met: false }] });
  });

  test("a member can't join again: the join option is locked", () => {
    const s = ok(with_(met), say("join_guild")).state;
    expect(option(s, "join_guild")!.locked).toBe(true);
    expect(dispatch(s, content, say("join_guild")).ok).toBe(false);
  });
});

describe("factions: promotion", () => {
  const member = (rank: number, reputation: number) => (s: GameState) => { met(s); s.factions["fx.guild"] = { reputation, rank }; };

  test("Promotion available: reputation and the rank's condition both hold", () => {
    const s = with_((x) => { member(0, 30)(x); gatherer(1)(x); });
    const step = promotionStep(s, content, "fx.guild")!;
    expect(step.rank).toBe("fx.guild.reaper");
    expect(step.allowed).toBe(true);
    expect(step.requirements).toEqual([
      { leaf: { reputation: "fx.guild", min: 15 }, met: true },
      { leaf: { subskill: "herbalism.gathering", minLevel: 1 }, met: true },
    ]);
  });

  test("promotion is locked while a requirement is unmet, listing it", () => {
    const s = with_((x) => { member(0, 10)(x); gatherer(1)(x); });
    expect(promotionStep(s, content, "fx.guild")!.allowed).toBe(false);
    const view = option(s, "promote")!;
    expect(view.locked).toBe(true);
    expect(view.requirements).toContainEqual({ leaf: { reputation: "fx.guild", min: 15 }, met: false });
  });

  test("Promotion needs a request: meeting the requirements doesn't change the rank until asked", () => {
    let s = with_((x) => { member(0, 10)(x); gatherer(1)(x); x.inventory.stick = 1; });
    s = ok(s, say("donate")).state; // 15 reputation
    expect(guild(s).rank).toBe(0);
    const r = ok(s, say("promote"));
    expect(guild(r.state).rank).toBe(1);
    expect(eventsOf(r.events, "rankAdvanced")).toEqual([{ tick: 0, type: "rankAdvanced", faction: "fx.guild", rank: "fx.guild.reaper" }]);
  });

  test("non-members and top-rank members have no promotion; the option is locked", () => {
    expect(promotionStep(with_(met), content, "fx.guild")).toBeNull();
    const top = with_(member(2, 99));
    expect(promotionStep(top, content, "fx.guild")).toBeNull();
    expect(option(top, "promote")!.locked).toBe(true);
  });

  test("rank reward flags are set on reaching the rank", () => {
    const r = ok(with_(member(1, 40)), say("promote"));
    expect(r.state.flags.met_hermit).toBe(true);
  });
});

describe("factions: rank rewards", () => {
  test("Cumulative rank rewards: every rank held applies, shown per rank in the breakdown", () => {
    const base = computeAttributes(newGame(content, 1), content).perception!;
    const s = with_((x) => void (x.factions["fx.guild"] = { reputation: 20, rank: 1 }));
    expect(computeAttributes(s, content).perception).toBe(base + 2);
    expect(attributeBreakdown(s, content, "perception").factions).toEqual([
      { rank: "fx.guild.hand", amount: 1 },
      { rank: "fx.guild.reaper", amount: 1 },
    ]);
    expect(attributeBreakdown(s, content, "perception").total).toBe(base + 2);
  });

  test("Fellow member: a member NPC likes members of their faction more", () => {
    const outsider = with_(met);
    const fellow = with_((x) => { met(x); x.factions["fx.guild"]!.rank = 0; });
    // Hand also grants +1 perception, which may move affinity; compare with the attribute set held fixed.
    const attrs = computeAttributes(outsider, content);
    expect(npcAffinity(fellow, content, "fx.elder", attrs) - npcAffinity(outsider, content, "fx.elder", attrs)).toBe(10);
  });
});

describe("factions: query", () => {
  test("unknown factions aren't reported", () => {
    expect(queryFactions(newGame(content, 1), content)).toEqual([]);
  });

  test("Known but not joined: meeting a member NPC reports the faction with its join requirements", () => {
    const [report] = queryFactions(with_(met), content);
    expect(report).toMatchObject({ faction: "fx.guild", member: false, rank: null, reputation: 0, held: [] });
    expect(report!.next).toEqual({ rank: "fx.guild.hand", requirements: [{ leaf: { met: "fx.elder" }, met: true }], allowed: true });
  });

  test("reputation alone makes a faction known", () => {
    expect(queryFactions(with_((x) => void (x.factions["fx.guild"]!.reputation = 3)), content).map((r) => r.faction)).toEqual(["fx.guild"]);
  });

  test("a member reports rank, held ranks and the next promotion; the top rank reports none", () => {
    const [member] = queryFactions(with_((x) => void (x.factions["fx.guild"] = { reputation: 20, rank: 1 })), content);
    expect(member).toMatchObject({ member: true, rank: "fx.guild.reaper", held: ["fx.guild.hand", "fx.guild.reaper"] });
    expect(member!.next!.rank).toBe("fx.guild.steward");
    const [top] = queryFactions(with_((x) => void (x.factions["fx.guild"] = { reputation: 50, rank: 2 })), content);
    expect(top!.next).toBeNull();
  });

  test("reputation never drops below 0; the event reports the change applied", () => {
    const ctx = { content, state: with_((x) => void (x.factions["fx.guild"]!.reputation = 3)), events: [] as GameEvent[] };
    changeReputation(ctx, "fx.guild", -10);
    expect(guild(ctx.state).reputation).toBe(0);
    expect(ctx.events).toEqual([{ tick: 0, type: "reputationChanged", faction: "fx.guild", amount: -3 }]);
    changeReputation(ctx, "fx.guild", -1);
    expect(ctx.events).toHaveLength(1);
  });
});
