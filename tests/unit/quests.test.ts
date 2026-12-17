import { describe, expect, test } from "bun:test";
import { loadContent, type Content } from "../../src/content/loader.ts";
import { catchUp, TICKS_PER_MS } from "../../src/persistence/save.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { queryQuests, questStatus, turnInRoute } from "../../src/sim/quests.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";
import { eventsOf } from "../helpers/sim.ts";

const content = fixtureContent();
const say = (option: string, node = "work", npc = "fx.elder"): Command => ({ type: "chooseOption", npc, node, option });

function ok(state: GameState, cmd: Command, c: Content = content) {
  const r = dispatch(state, c, cmd);
  if (!r.ok) throw new Error(`rejected ${JSON.stringify(cmd)}: ${r.rejection.code}`);
  return r;
}

function with_(edit: (s: GameState) => void, c: Content = content): GameState {
  const s = newGame(c, 1);
  edit(s);
  return s;
}

const met = (s: GameState) => void (s.npcs["fx.elder"]!.met = true);
const progress = (s: GameState, quest: string, c: Content = content) => queryQuests(s, c).find((q) => q.quest === quest)!;
const gatherTicks = (n: number) => n * 2000;

describe("quests: lifecycle", () => {
  test("a new game has no started quests", () => {
    expect(newGame(content, 1).quests).toEqual({});
  });

  test("Becomes available: a locked quest becomes available when its offer condition holds", () => {
    const s = newGame(content, 1);
    expect(questStatus(s, content, "fx.sticks")).toBe("locked");
    expect(questStatus(ok(s, { type: "openConversation", npc: "fx.elder" }).state, content, "fx.sticks")).toBe("available");
  });

  test("a quest without an offer condition is available from the start; a chained one waits for the previous", () => {
    const s = with_(met);
    expect(questStatus(s, content, "fx.rounds")).toBe("available");
    expect(questStatus(s, content, "fx.errand")).toBe("locked");
  });

  test("Accept a quest: the startQuest option makes it active and emits quest-started", () => {
    const r = ok(with_(met), say("take_sticks"));
    expect(questStatus(r.state, content, "fx.sticks")).toBe("active");
    expect(r.state.quests["fx.sticks"]).toEqual({ status: "active", startedAt: 0, counts: [0], visited: [false] });
    expect(eventsOf(r.events, "questStarted")).toEqual([expect.objectContaining({ quest: "fx.sticks" })]);
  });

  test("a quest that is already started can't be started again", () => {
    const s = ok(with_(met), say("take_sticks")).state;
    expect(dispatch(s, content, say("take_sticks")).ok).toBe(false);
  });

  test("Not ready: turning in with an unmet objective is rejected and the quest stays active", () => {
    const s = ok(with_((x) => { met(x); x.inventory.stick = 4; }), say("take_sticks")).state;
    const r = dispatch(s, content, say("give_sticks"));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.rejection.code).toBe("optionLocked");
    expect(questStatus(r.state, content, "fx.sticks")).toBe("active");
  });

  test("a completed quest stays completed and can't be started again", () => {
    let s = ok(with_((x) => { met(x); x.inventory.stick = 5; }), say("take_sticks")).state;
    s = ok(s, say("give_sticks")).state;
    expect(questStatus(s, content, "fx.sticks")).toBe("completed");
    s = advance(s, content, 10_000).state;
    expect(questStatus(s, content, "fx.sticks")).toBe("completed");
    expect(dispatch(s, content, say("take_sticks")).ok).toBe(false);
    expect(dispatch(s, content, say("give_sticks")).ok).toBe(false);
  });
});

describe("quests: objectives", () => {
  test("Item objective falls back: a ready quest becomes active again when items drop below the count", () => {
    const s = ok(with_((x) => { met(x); x.inventory.stick = 5; }), say("take_sticks")).state;
    expect(questStatus(s, content, "fx.sticks")).toBe("ready");
    const r = ok(s, { type: "deleteItem", item: "stick", count: 1 });
    expect(questStatus(r.state, content, "fx.sticks")).toBe("active");
    expect(progress(r.state, "fx.sticks").objectives).toEqual([{ current: 4, required: 5, met: false }]);
  });

  test("item objectives count only free items", () => {
    const s = with_((x) => {
      met(x);
      x.inventory.charm = 1;
      x.loadouts[0]!.gear.companion = "charm";
    });
    const c = loadContent(editFile(fixtureFiles(), "quests/fixture.json", (d) => void (d[0].objectives[0] = { type: "item", item: "charm", count: 1 })));
    const started = ok(s, say("take_sticks"), c).state;
    expect(progress(started, "fx.sticks", c).objectives[0]).toEqual({ current: 0, required: 1, met: false });
  });

  test("Chop count: only completions after accepting count, and progress is capped", () => {
    // Gather always succeeds, 2000 ticks a loop; the objective asks for 3 at the field.
    let s = ok(with_(met), { type: "startAction", action: "field.gather" }).state;
    s = advance(s, content, gatherTicks(2)).state; // 2 before accepting
    s = ok(s, say("take_rounds")).state;
    s = advance(s, content, gatherTicks(5)).state;
    expect(s.quests["fx.rounds"]!.counts[0]).toBe(3);
    expect(progress(s, "fx.rounds").objectives[0]).toEqual({ current: 3, required: 3, met: true });
  });

  test("Failures don't count: only successful completions advance an action objective", () => {
    const c = loadContent(editFile(fixtureFiles(), "quests/fixture.json", (d) => void (d[1].objectives[0] = { type: "action", action: "field.dig", count: 500 })));
    let s = with_((x) => { met(x); x.subskills["herbalism.gathering"] = { xp: 1000, level: 2, unlocked: true }; }, c);
    s = ok(s, say("take_rounds"), c).state;
    s = ok(s, { type: "startAction", action: "field.dig" }, c).state;
    const r = advance(s, c, 300_000);
    const completed = eventsOf(r.events, "actionCompleted");
    const successes = completed.filter((e) => e.success).length;
    expect(successes).toBeGreaterThan(0);
    expect(successes).toBeLessThan(completed.length);
    expect(r.state.quests["fx.rounds"]!.counts[0]).toBe(successes);
  });

  test("an action objective with a location counts only there", () => {
    const c = loadContent(editFile(fixtureFiles(), "quests/fixture.json", (d) => void (d[1].objectives[0].location = "grove")));
    let s = ok(with_(met, c), say("take_rounds"), c).state;
    s = ok(s, { type: "startAction", action: "field.gather" }, c).state;
    s = advance(s, c, gatherTicks(3)).state;
    expect(s.quests["fx.rounds"]!.counts[0]).toBe(0);
  });

  test("Visit after start: a visit before accepting doesn't count; entering again does", () => {
    const traveller = (x: GameState) => {
      met(x);
      x.subskills["herbalism.gathering"] = { xp: 20, level: 1, unlocked: true };
      x.visited.push("grove");
    };
    let s = ok(with_(traveller), say("take_rounds")).state;
    expect(progress(s, "fx.rounds").objectives[1]).toEqual({ current: 0, required: 1, met: false });
    s = ok(s, { type: "move", to: "grove" }).state;
    s = advance(s, content, 3000).state;
    expect(progress(s, "fx.rounds").objectives[1]).toEqual({ current: 1, required: 1, met: true });
  });

  test("a condition objective holds while its condition does", () => {
    let s = with_((x) => { met(x); x.quests["fx.sticks"] = { status: "completed", startedAt: 0, counts: [0], visited: [false] }; });
    s = ok(s, say("take_errand")).state;
    expect(questStatus(s, content, "fx.errand")).toBe("active");
    s.subskills["herbalism.gathering"] = { xp: 100, level: 2, unlocked: true };
    expect(questStatus(s, content, "fx.errand")).toBe("ready");
  });

  test("Progress report: an action objective with some completions shows current/required, unmet", () => {
    let s = ok(with_(met), say("take_rounds")).state;
    s = ok(s, { type: "startAction", action: "field.gather" }).state;
    s = advance(s, content, gatherTicks(2)).state;
    expect(progress(s, "fx.rounds")).toEqual({
      quest: "fx.rounds",
      status: "active",
      objectives: [{ current: 2, required: 3, met: false }, { current: 0, required: 1, met: false }],
    });
    expect(progress(s, "fx.sticks")).toEqual({ quest: "fx.sticks", status: "available", objectives: [] });
  });
});

describe("quests: counters from events", () => {
  const working = () => {
    const s = ok(with_(met), say("take_rounds")).state;
    return ok(s, { type: "startAction", action: "field.gather" }).state;
  };

  test("a split advance and offline catch-up count the same as one advance", () => {
    const one = advance(working(), content, 5000).state;
    const split = advance(advance(working(), content, 1999).state, content, 3001).state;
    const offline = catchUp(working(), content, 0, 5000 / TICKS_PER_MS).state;
    expect(split.quests).toEqual(one.quests);
    expect(offline.quests).toEqual(one.quests);
    expect(one.quests["fx.rounds"]!.counts[0]).toBe(2);
  });

  test("hired hands' work doesn't count", () => {
    const c = loadContent(editFile(fixtureFiles(), "quests/fixture.json", (d) => void (d[1].objectives[0] = { type: "action", action: "fx.prepare", count: 5 })));
    let s = with_((x) => {
      met(x);
      x.inventory["fx.seed"] = 3;
      x.upgrades["fx.hand"] = true;
    }, c);
    s = ok(s, say("take_rounds"), c).state;
    s = ok(s, { type: "assignHand", plot: "fx.strip_1", crop: "fx.grain" }, c).state;
    const r = advance(s, c, 200_000);
    expect(eventsOf(r.events, "cropSown").length).toBeGreaterThan(0); // the hand prepared and sowed
    expect(r.state.quests["fx.rounds"]!.counts[0]).toBe(0);
  });
});

describe("quests: progress events", () => {
  test("questObjectiveMet fires for an objective; questReady fires once when the last is met", () => {
    let s = ok(with_((x) => { met(x); x.subskills["herbalism.gathering"] = { xp: 20, level: 1, unlocked: true }; x.visited.push("grove"); }), say("take_rounds")).state;
    s = ok(s, { type: "startAction", action: "field.gather" }).state;
    const gathered = advance(s, content, gatherTicks(4));
    expect(eventsOf(gathered.events, "questObjectiveMet")).toEqual([expect.objectContaining({ quest: "fx.rounds", objective: 0 })]);
    expect(eventsOf(gathered.events, "questReady")).toEqual([]);
    const moving = ok(gathered.state, { type: "move", to: "grove" }).state;
    const arrived = advance(moving, content, 3000);
    expect(eventsOf(arrived.events, "questReady")).toEqual([expect.objectContaining({ quest: "fx.rounds" })]);
    expect(eventsOf(arrived.events, "questObjectiveMet")).toEqual([]);
    expect(eventsOf(advance(arrived.state, content, 10_000).events, "questReady")).toEqual([]);
  });

  test("ready fires again only after falling back and recovering", () => {
    const s = ok(with_((x) => { met(x); x.inventory.stick = 4; }), say("take_sticks")).state;
    const working = ok(s, { type: "startAction", action: "field.gather" }).state;
    const first = advance(working, content, gatherTicks(3));
    expect(eventsOf(first.events, "questReady")).toHaveLength(1);
    const dropped = ok(first.state, { type: "deleteItem", item: "stick", count: first.state.inventory.stick! - 4 });
    expect(eventsOf(dropped.events, "questReady")).toEqual([]);
    expect(eventsOf(advance(dropped.state, content, gatherTicks(1)).events, "questReady")).toHaveLength(1);
  });
});

describe("quests: turning in", () => {
  test("Deliver: delivered items are removed and the rest stay", () => {
    const s = ok(with_((x) => { met(x); x.inventory.stick = 12; }), say("take_sticks")).state;
    const r = ok(s, say("give_sticks"));
    expect(r.state.inventory.stick).toBe(12 - 5 + 1);
    expect(eventsOf(r.events, "itemTaken")).toEqual([expect.objectContaining({ npc: "fx.elder", item: "stick", count: 5 })]);
  });

  test("Turn-in order: delivery, then rewards in order, then completion", () => {
    const s = ok(with_((x) => { met(x); x.inventory.stick = 5; }), say("take_sticks")).state;
    const r = ok(s, say("give_sticks"));
    expect(r.events.map((e) => e.type)).toEqual(["itemTaken", "itemGained", "coinsGained", "rapportChanged", "questCompleted"]);
    expect(r.state.inventory.stick).toBe(1);
    expect(r.state.coins).toBe(10);
    expect(r.state.npcs["fx.elder"]!.rapport).toBe(5);
  });

  test("Subskill unlock reward: unlocks a subskill whose own condition doesn't hold, at level 0", () => {
    let s = with_((x) => { met(x); x.subskills["herbalism.gathering"] = { xp: 20, level: 1, unlocked: true }; x.visited.push("grove"); });
    s = ok(s, say("take_rounds")).state;
    s.quests["fx.rounds"] = { status: "active", startedAt: 0, counts: [3, 0], visited: [false, true] };
    expect(s.subskills["hunting.falconry"]!.unlocked).toBe(false);
    const r = ok(s, say("done_rounds"));
    expect(r.state.subskills["hunting.falconry"]).toMatchObject({ unlocked: true, level: 0 });
    expect(eventsOf(r.events, "subskillUnlocked")).toEqual([expect.objectContaining({ subskill: "hunting.falconry" })]);
    expect(r.state.flags.met_hermit).toBe(true);
  });

  test("completing a quest makes its follow-up available", () => {
    const s = ok(with_((x) => { met(x); x.inventory.stick = 5; }), say("take_sticks")).state;
    expect(questStatus(ok(s, say("give_sticks")).state, content, "fx.errand")).toBe("available");
  });

  test("a quest is turned in to its turn-in NPC, and rapport rewards go to the named NPC", () => {
    let s = with_((x) => {
      met(x);
      x.quests["fx.sticks"] = { status: "completed", startedAt: 0, counts: [0], visited: [false] };
      x.subskills["herbalism.gathering"] = { xp: 100, level: 2, unlocked: true };
      x.location = "grove";
      x.visited.push("grove");
    });
    s.quests["fx.errand"] = { status: "active", startedAt: 0, counts: [0], visited: [false] };
    const r = ok(s, say("errand_done", "hello", "fx.hermit"));
    expect(questStatus(r.state, content, "fx.errand")).toBe("completed");
    expect(r.state.npcs["fx.hermit"]!.rapport).toBe(10);
  });
});

describe("quests: abandoning", () => {
  test("Abandon and restart: progress is reset", () => {
    let s = ok(with_(met), say("take_rounds")).state;
    s = ok(s, { type: "startAction", action: "field.gather" }).state;
    s = advance(s, content, gatherTicks(2)).state;
    expect(s.quests["fx.rounds"]!.counts[0]).toBe(2);
    const r = ok(s, { type: "abandonQuest", quest: "fx.rounds" });
    expect(eventsOf(r.events, "questAbandoned")).toEqual([expect.objectContaining({ quest: "fx.rounds" })]);
    expect(questStatus(r.state, content, "fx.rounds")).toBe("available");
    const again = ok(r.state, say("take_rounds")).state;
    expect(progress(again, "fx.rounds").objectives[0]).toEqual({ current: 0, required: 3, met: false });
  });

  test("only started, uncompleted quests can be abandoned", () => {
    const s = with_(met);
    const r = dispatch(s, content, { type: "abandonQuest", quest: "fx.rounds" });
    expect(!r.ok && r.rejection.code).toBe("questNotActive");
    const done = with_((x) => void (x.quests["fx.rounds"] = { status: "completed", startedAt: 0, counts: [3, 0], visited: [false, true] }));
    expect(dispatch(done, content, { type: "abandonQuest", quest: "fx.rounds" }).ok).toBe(false);
    expect(dispatch(s, content, { type: "abandonQuest", quest: "nope" }).ok).toBe(false);
  });
});

describe("quests: turn-in route", () => {
  const readyErrand = (edit: (s: GameState) => void) => with_((x) => {
    x.quests["fx.sticks"] = { status: "completed", startedAt: 0, counts: [0], visited: [false] };
    x.quests["fx.errand"] = { status: "active", startedAt: 0, counts: [0], visited: [false] };
    x.subskills["herbalism.gathering"] = { xp: 100, level: 2, unlocked: true };
    edit(x);
  });

  test("already there: the current location, no travel", () => {
    const s = readyErrand((x) => { x.location = "grove"; x.visited.push("grove"); });
    expect(turnInRoute(s, content, "fx.errand")).toEqual({ ok: true, location: "grove", npc: "fx.hermit", node: "hello", travelTicks: 0 });
  });

  test("route via fast travel: the cheapest visited location where the NPC is", () => {
    // The Hermit is at the grove, and at the glade once met_hermit is set; from the field the grove is closer.
    const s = readyErrand((x) => { x.visited.push("grove", "glade"); x.flags.met_hermit = true; });
    expect(turnInRoute(s, content, "fx.errand")).toEqual({ ok: true, location: "grove", npc: "fx.hermit", node: "hello", travelTicks: 3000 });
  });

  test("no reachable location, a locked NPC, or a quest that isn't ready", () => {
    expect(turnInRoute(readyErrand(() => {}), content, "fx.errand")).toEqual({ ok: false, reason: "unreachable" });
    const locked = readyErrand((x) => { x.visited.push("grove"); x.subskills["herbalism.gathering"]!.level = 1; x.quests["fx.errand"] = { status: "active", startedAt: 0, counts: [0], visited: [false] }; });
    // Gathering 1 also leaves the errand's own objective unmet, so it reads as not ready first.
    expect(turnInRoute(locked, content, "fx.errand")).toEqual({ ok: false, reason: "notReady" });
    expect(turnInRoute(with_(met), content, "fx.sticks")).toEqual({ ok: false, reason: "notReady" });
  });
});

describe("quests: faction rewards", () => {
  test("Faction quest: turning in a quest that rewards reputation raises it, member or not", () => {
    const s = with_((x) => {
      met(x);
      x.quests["fx.rounds"] = { status: "active", startedAt: 0, counts: [3, 1], visited: [false, true] };
    });
    const r = ok(s, say("done_rounds"));
    expect(r.state.factions["fx.guild"]).toEqual({ reputation: 15, rank: null });
    expect(eventsOf(r.events, "reputationChanged")).toEqual([expect.objectContaining({ faction: "fx.guild", amount: 15 })]);
  });
});
