import { describe, expect, test } from "bun:test";
import { SAVE_KEY, catchUp, parseSave, serializeSave, startSession } from "../../src/persistence/save.ts";
import { memoryStorage } from "../helpers/storage.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { SAVE_VERSION, type GameState } from "../../src/sim/types.ts";
import { fixtureContent } from "../helpers/content.ts";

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
