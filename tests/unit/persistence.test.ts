import { describe, expect, test } from "bun:test";
import { SAVE_KEY, catchUp, exportSave, importSave, parseSave, serializeSave, startSession } from "../../src/persistence/save.ts";
import { memoryStorage } from "../helpers/storage.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { SAVE_VERSION, type GameState } from "../../src/sim/types.ts";
import { loadContent } from "../../src/content/loader.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";

const content = fixtureContent();
const HOUR = 3_600_000;

function playedState(): GameState {
  let s = newGame(content, 11);
  const r = dispatch(s, content, { type: "startAction", action: "field.gather" });
  if (!r.ok) throw new Error();
  s = advance(r.state, content, 30_000).state;
  return s;
}

describe("persistence: save format", () => {
  test("round trip preserves the state exactly", () => {
    const s = playedState();
    const parsed = parseSave(serializeSave(s, 1234), content);
    expect(parsed).toEqual({ status: "loaded", state: s, savedAt: 1234, warnings: [] });
  });

  test("records version and time", () => {
    const file = JSON.parse(serializeSave(newGame(content, 1), 99));
    expect(file.saveVersion).toBe(SAVE_VERSION);
    expect(file.savedAt).toBe(99);
  });

  test("older saves are migrated step by step", () => {
    const s = newGame(content, 1);
    const old = JSON.stringify({ saveVersion: 0, savedAt: 5, state: { ...s, characterName: undefined, name: "Old Name" } });
    const migrations = { 0: (st: any) => ({ ...st, characterName: st.name }) };
    const parsed = parseSave(old, content, migrations, 1);
    expect(parsed.status).toBe("loaded");
    if (parsed.status === "loaded") expect(parsed.state.characterName).toBe("Old Name");
  });

  test("corrupt and newer saves are not loaded", () => {
    expect(parseSave("{not json", content).status).toBe("corrupt");
    expect(parseSave(JSON.stringify({ hello: 1 }), content).status).toBe("corrupt");
    expect(parseSave(JSON.stringify({ saveVersion: 99, savedAt: 1, state: {} }), content)).toEqual({ status: "newer", saveVersion: 99 });
  });

  test("references to removed content are dropped with warnings", () => {
    const s = newGame(content, 1);
    const raw = { ...s, inventory: { stick: 2, "old.item": 5 }, flags: { gone_flag: true }, subskills: { ...s.subskills, "old.sub": { xp: 1, level: 0, unlocked: true } } };
    raw.loadouts[0]!.gear.head = "old.helm";
    const parsed = parseSave(JSON.stringify({ saveVersion: SAVE_VERSION, savedAt: 1, state: raw }), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.inventory).toEqual({ stick: 2 });
    expect(parsed.state.flags).toEqual({});
    expect("old.sub" in parsed.state.subskills).toBe(false);
    expect(parsed.state.loadouts[0]!.gear.head).toBeUndefined();
    expect(parsed.warnings).toEqual(expect.arrayContaining(['dropped item "old.item"', 'dropped flag "gone_flag"', 'dropped subskill "old.sub"', 'dropped equipped item "old.helm"']));
  });
});

describe("persistence: export and import", () => {
  test("export round trip restores the exact state", () => {
    const s = playedState();
    const exported = exportSave(s, 4321);
    expect(exported).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(importSave(exported, content)).toEqual({ status: "loaded", state: s, savedAt: 4321, warnings: [] });
    expect(playedState()).toEqual(s); // exporting doesn't change the state
  });

  test("non-ASCII text survives", () => {
    const s = { ...newGame(content, 1), characterName: "Jörg Bäcker" };
    const r = importSave(exportSave(s, 1), content);
    expect(r.status === "loaded" && r.state.characterName).toBe("Jörg Bäcker");
  });

  test("surrounding whitespace and line breaks are ignored", () => {
    const exported = exportSave(newGame(content, 1), 1);
    const wrapped = `  \n${exported.slice(0, 10)}\n${exported.slice(10)}\n  `;
    expect(importSave(wrapped, content).status).toBe("loaded");
  });

  test("garbage strings are not saves", () => {
    for (const bad of ["hello", "", "   ", "aGVsbG8=", btoa("{\"x\":1}"), "%%%%"]) {
      expect(importSave(bad, content)).toEqual({ status: "notSave" });
    }
  });

  test("a newer save version is reported as newer", () => {
    const exported = btoa(JSON.stringify({ saveVersion: SAVE_VERSION + 1, savedAt: 1, state: {} }));
    expect(importSave(exported, content)).toEqual({ status: "newer", saveVersion: SAVE_VERSION + 1 });
  });

  test("an older (v1) export is migrated", () => {
    const { plots: _p, upgrades: _u, ...v1 } = { ...newGame(content, 1), version: 1 };
    const exported = btoa(JSON.stringify({ saveVersion: 1, savedAt: 5, state: v1 }));
    const r = importSave(exported, content);
    expect(r.status).toBe("loaded");
    if (r.status === "loaded") {
      expect(r.state.version).toBe(SAVE_VERSION);
      expect(r.state.plots).toEqual(newGame(content, 1).plots);
    }
  });
});

describe("persistence: sessions and catch-up", () => {
  test("no save starts a new game at the start location", () => {
    const r = startSession(memoryStorage(), content, 1000, 1);
    expect(r.status).toBe("new");
    expect(r.state.location).toBe("field");
  });

  test("away for two hours simulates 7,200,000 ticks and summarises gains", () => {
    const s = playedState();
    const storage = memoryStorage({ [SAVE_KEY]: serializeSave(s, 0) });
    const r = startSession(storage, content, 2 * HOUR, 1);
    expect(r.status).toBe("loaded");
    if (r.status !== "loaded") return;
    expect(r.state.tick).toBe(s.tick + 7_200_000);
    expect(r.catchUp?.ticks).toBe(7_200_000);
    expect(r.catchUp?.xp["herbalism.gathering"]).toBe(3600 * 20);
    expect(r.catchUp?.items.stick).toBe(3600);
    expect(r.catchUp!.levels.length).toBeGreaterThan(0);
  });

  test("away for three days only simulates 24 hours", () => {
    const s = newGame(content, 1);
    const r = catchUp(s, content, 0, 72 * HOUR);
    expect(r.summary.ticks).toBe(86_400_000);
    expect(r.state.tick).toBe(86_400_000);
  });

  test("clock moved backwards simulates nothing", () => {
    const s = newGame(content, 1);
    const r = catchUp(s, content, 10 * HOUR, 5 * HOUR);
    expect(r.summary.ticks).toBe(0);
    expect(r.state.tick).toBe(0);
  });

  test("a corrupt save is backed up, kept, and reported", () => {
    const storage = memoryStorage({ [SAVE_KEY]: "garbage" });
    const r = startSession(storage, content, 777, 1);
    expect(r.status).toBe("broken");
    if (r.status !== "broken") return;
    expect(r.reason).toBe("corrupt");
    expect(storage.data[SAVE_KEY]).toBe("garbage");
    expect(storage.data[r.backupKey]).toBe("garbage");
  });
});

describe("persistence: farming state", () => {
  const seeded = loadContent(editFile(fixtureFiles(), "game.json", (d) => void (d.startingItems = [{ item: "fx.seed", count: 8 }])));

  test("a v1 save migrates: plots and upgrades added, starting seeds granted, a removed action dropped", () => {
    const v2 = newGame(seeded, 1);
    const { plots: _p, upgrades: _u, ...v1 } = { ...v2, version: 1, inventory: { stick: 3 }, activeAction: { kind: "action", id: "farm.till", startedAt: 0, duration: 2000 } };
    const parsed = parseSave(JSON.stringify({ saveVersion: 1, savedAt: 5, state: v1 }), seeded);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.version).toBe(SAVE_VERSION);
    expect(parsed.state.inventory).toEqual({ stick: 3, "fx.seed": 8 });
    expect(parsed.state.plots).toEqual(newGame(seeded, 1).plots);
    expect(parsed.state.upgrades).toEqual({});
    expect(parsed.state.activeAction).toBeNull();
    expect(parsed.warnings).toContain("dropped active action");
  });

  test("plots, hands, upgrades and a targeted action survive a round trip", () => {
    let s = newGame(content, 1);
    s.inventory["fx.seed"] = 3;
    s.upgrades["fx.hand"] = true;
    s = dispatch(s, content, { type: "assignHand", plot: "fx.strip_1", crop: "fx.grain" }).state;
    s = dispatch(s, content, { type: "startAction", action: "fx.prepare", plot: "fx.bed_1" }).state;
    s = advance(s, content, 1200).state;
    s = dispatch(s, content, { type: "startAction", action: "fx.prepare", plot: "fx.tree_1" }).state;
    const parsed = parseSave(serializeSave(s, 1), content);
    expect(parsed).toEqual({ status: "loaded", state: s, savedAt: 1, warnings: [] });
  });

  test("removed plots, crops and upgrades are dropped with warnings", () => {
    const s = newGame(content, 1);
    const raw: any = structuredClone(s);
    raw.upgrades = { "fx.clear": true, "old.upgrade": true };
    raw.plots["old.plot"] = { stage: "prepared", crop: null, sownAt: null, readyAt: null, hand: null };
    raw.plots["fx.strip_1"] = { stage: "growing", crop: "old.crop", sownAt: 0, readyAt: 10, hand: null };
    const parsed = parseSave(JSON.stringify({ saveVersion: SAVE_VERSION, savedAt: 1, state: raw }), content);
    if (parsed.status !== "loaded") throw new Error(parsed.status);
    expect(parsed.state.upgrades).toEqual({ "fx.clear": true });
    expect("old.plot" in parsed.state.plots).toBe(false);
    expect(parsed.state.plots["fx.strip_1"]).toEqual({ stage: "unprepared", crop: null, sownAt: null, readyAt: null, hand: null });
    expect(parsed.warnings).toEqual(expect.arrayContaining(['dropped upgrade "old.upgrade"', 'dropped plot "old.plot"', 'dropped crop in plot "fx.strip_1"']));
  });

  test("hands beyond the built capacity are released", () => {
    const raw: any = structuredClone(newGame(content, 1));
    raw.upgrades = { "fx.hand": true, "fx.clear": true };
    const hand = { crop: "fx.grain", step: null, startedAt: 0, until: null, idle: false };
    raw.plots["fx.strip_1"].hand = hand;
    raw.plots["fx.strip_2"].hand = hand;
    const parsed = parseSave(JSON.stringify({ saveVersion: SAVE_VERSION, savedAt: 1, state: raw }), content);
    if (parsed.status !== "loaded") throw new Error(parsed.status);
    expect(parsed.state.plots["fx.strip_1"]!.hand).not.toBeNull();
    expect(parsed.state.plots["fx.strip_2"]!.hand).toBeNull();
    expect(parsed.warnings).toContain('dropped hired hand on plot "fx.strip_2" (over capacity)');
  });

  test("an active plot step whose plot is gone is dropped", () => {
    const raw: any = structuredClone(newGame(content, 1));
    raw.activeAction = { kind: "action", id: "fx.prepare", startedAt: 0, duration: 1000, target: { plot: "old.plot" } };
    const parsed = parseSave(JSON.stringify({ saveVersion: SAVE_VERSION, savedAt: 1, state: raw }), content);
    if (parsed.status !== "loaded") throw new Error(parsed.status);
    expect(parsed.state.activeAction).toBeNull();
    expect(parsed.warnings).toContain("dropped active action target");
  });

  test("offline catch-up with a growing crop and a busy hand matches a direct advance", () => {
    let s = newGame(content, 1);
    s.inventory["fx.seed"] = 2;
    s.upgrades["fx.hand"] = true;
    s = dispatch(s, content, { type: "assignHand", plot: "fx.strip_1", crop: "fx.grain" }).state;
    const loaded = parseSave(serializeSave(s, 1000), content);
    if (loaded.status !== "loaded") throw new Error(loaded.status);
    const caught = catchUp(loaded.state, content, 1000, 1000 + 2 * HOUR);
    expect(caught.state).toEqual(advance(s, content, 2 * HOUR).state);
    expect(caught.summary.items["fx.grain"]).toBeGreaterThan(0);
  });
});

describe("persistence: NPC state", () => {
  test("a v2 save loads with every NPC not met", () => {
    const { npcs: _n, ...v2 } = { ...newGame(content, 1), version: 2 };
    const parsed = parseSave(JSON.stringify({ saveVersion: 2, savedAt: 5, state: v2 }), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.version).toBe(SAVE_VERSION);
    expect(parsed.state.npcs).toEqual(newGame(content, 1).npcs);
    expect(parsed.warnings).toEqual([]);
  });

  test("met status, rapport and used options survive a round trip", () => {
    let s = newGame(content, 1);
    s = dispatch(s, content, { type: "openConversation", npc: "fx.elder" }).state;
    s = dispatch(s, content, { type: "chooseOption", npc: "fx.elder", node: "hello", option: "flatter" }).state;
    expect(s.npcs["fx.elder"]).toEqual({ met: true, rapport: 5, usedOptions: ["flatter"] });
    expect(parseSave(serializeSave(s, 1), content)).toEqual({ status: "loaded", state: s, savedAt: 1, warnings: [] });
  });

  test("a removed NPC or option is dropped with a warning; rapport is clamped", () => {
    const s = newGame(content, 1) as GameState & { npcs: Record<string, unknown> };
    s.npcs["old.npc"] = { met: true, rapport: 3, usedOptions: [] };
    s.npcs["fx.elder"] = { met: true, rapport: 99, usedOptions: ["flatter", "old_option"] };
    const parsed = parseSave(serializeSave(s, 1), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.npcs["old.npc"]).toBeUndefined();
    expect(parsed.state.npcs["fx.elder"]).toEqual({ met: true, rapport: 50, usedOptions: ["flatter"] });
    expect(parsed.warnings).toEqual(expect.arrayContaining([expect.stringContaining("old.npc"), expect.stringContaining("old_option")]));
  });
});

describe("persistence: quest state", () => {
  test("a v3 save loads with no started quests", () => {
    const { quests: _q, ...v3 } = { ...newGame(content, 1), version: 3 };
    const parsed = parseSave(JSON.stringify({ saveVersion: 3, savedAt: 5, state: v3 }), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.version).toBe(SAVE_VERSION);
    expect(parsed.state.quests).toEqual({});
    expect(parsed.warnings).toEqual([]);
  });

  test("a v3 save with the old quest-field flags drops them with a warning (shipped content)", async () => {
    const { dataFiles } = await import("../helpers/content.ts");
    const shipped = loadContent(dataFiles());
    const { quests: _q, ...v3 } = { ...newGame(shipped, 1), version: 3, flags: { "quest.field_5": true } };
    const parsed = parseSave(JSON.stringify({ saveVersion: 3, savedAt: 5, state: v3 }), shipped);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.flags).toEqual({});
    expect(parsed.warnings).toContain('dropped flag "quest.field_5"');
  });

  test("started and completed quests survive a round trip", () => {
    let s = newGame(content, 1);
    s = dispatch(s, content, { type: "openConversation", npc: "fx.elder" }).state;
    s = dispatch(s, content, { type: "chooseOption", npc: "fx.elder", node: "work", option: "take_rounds" }).state;
    s = dispatch(s, content, { type: "startAction", action: "field.gather" }).state;
    s = advance(s, content, 4000).state;
    s.quests["fx.sticks"] = { status: "completed", startedAt: 0, counts: [0], visited: [false] };
    expect(s.quests["fx.rounds"]!.counts).toEqual([2, 0]);
    expect(parseSave(serializeSave(s, 1), content)).toEqual({ status: "loaded", state: s, savedAt: 1, warnings: [] });
  });

  test("a removed quest is dropped; a quest that lost an objective keeps progress of the ones that remain", () => {
    const s = newGame(content, 1) as GameState;
    s.quests["old.quest"] = { status: "active", startedAt: 0, counts: [1], visited: [false] };
    // fx.rounds has 2 objectives; this save was written when it had 3.
    s.quests["fx.rounds"] = { status: "active", startedAt: 0, counts: [2, 0, 7], visited: [false, true, false] };
    const parsed = parseSave(serializeSave(s, 1), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.quests).toEqual({ "fx.rounds": { status: "active", startedAt: 0, counts: [2, 0], visited: [false, true] } });
    expect(parsed.warnings).toEqual(expect.arrayContaining(['dropped quest "old.quest"', 'dropped progress of quest "fx.rounds" for changed objectives']));
  });

  test("counts are capped at the objective's count", () => {
    const s = newGame(content, 1);
    s.quests["fx.rounds"] = { status: "active", startedAt: 0, counts: [99, 0], visited: [false, false] };
    const parsed = parseSave(serializeSave(s, 1), content);
    expect(parsed.status === "loaded" && parsed.state.quests["fx.rounds"]!.counts).toEqual([3, 0]);
  });
});

describe("persistence: faction state", () => {
  test("a v4 save loads with every faction unjoined", () => {
    const { factions: _f, ...v4 } = { ...newGame(content, 1), version: 4 };
    const parsed = parseSave(JSON.stringify({ saveVersion: 4, savedAt: 5, state: v4 }), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.factions).toEqual({ "fx.guild": { reputation: 0, rank: null } });
    expect(parsed.warnings).toEqual([]);
  });

  test("reputation and rank survive a round trip", () => {
    const s = newGame(content, 1);
    s.factions["fx.guild"] = { reputation: 22, rank: 1 };
    expect(parseSave(serializeSave(s, 1), content)).toEqual({ status: "loaded", state: s, savedAt: 1, warnings: [] });
  });

  test("an unknown faction is dropped, a rank above the top is clamped, bad reputation is floored at 0", () => {
    const s = newGame(content, 1) as any;
    s.factions["old.faction"] = { reputation: 5, rank: 0 };
    s.factions["fx.guild"] = { reputation: -4, rank: 7 };
    const parsed = parseSave(serializeSave(s, 1), content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.factions).toEqual({ "fx.guild": { reputation: 0, rank: 2 } });
    expect([...parsed.warnings].sort()).toEqual(['dropped faction "old.faction"', 'dropped rank of faction "fx.guild" above its highest rank']);
  });
});

describe("persistence: v4 migration (shipped content)", () => {
  test("a v4 save that completed Snares and Patience and Wood for the Kiln gets 10 reputation with each faction", async () => {
    const { dataFiles } = await import("../helpers/content.ts");
    const shipped = loadContent(dataFiles());
    const done = { status: "completed", startedAt: 0, counts: [0, 0], visited: [false, false] };
    const { factions: _f, ...v4 } = { ...newGame(shipped, 1), version: 4, quests: { "forest.snares": done, "forest.kiln_wood": { ...done, counts: [0], visited: [false] } } };
    const parsed = parseSave(JSON.stringify({ saveVersion: 4, savedAt: 5, state: v4 }), shipped);
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.state.factions).toEqual({ wardens: { reputation: 10, rank: null }, fellowship: { reputation: 10, rank: null } });
    expect(parsed.warnings).toEqual([]);
  });

  test("a v4 save with no entry quest done starts every faction at 0", async () => {
    const { dataFiles } = await import("../helpers/content.ts");
    const shipped = loadContent(dataFiles());
    const { factions: _f, ...v4 } = { ...newGame(shipped, 1), version: 4 };
    const parsed = parseSave(JSON.stringify({ saveVersion: 4, savedAt: 5, state: v4 }), shipped);
    if (parsed.status !== "loaded") throw new Error(parsed.status);
    expect(parsed.state.factions).toEqual({ wardens: { reputation: 0, rank: null }, fellowship: { reputation: 0, rank: null } });
  });
});
