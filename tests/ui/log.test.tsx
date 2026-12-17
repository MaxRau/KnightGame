import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createDriver } from "../../src/driver/driver.ts";
import { serializeSave, startSession } from "../../src/persistence/save.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import type { GameEvent, GameEventBody } from "../../src/sim/types.ts";
import { createText } from "../../src/text/text.ts";
import { App } from "../../src/ui/App.tsx";
import { formatEvent } from "../../src/ui/format.ts";
import { COLLAPSE_ABOVE, createLogStore, LOG_CAP } from "../../src/ui/log.ts";
import { OfflineDialog } from "../../src/ui/OfflineDialog.tsx";
import { LogView } from "../../src/ui/right/LogView.tsx";
import { syncSchedule } from "../../src/ui/store.ts";
import { memoryStorage } from "../helpers/storage.ts";
import { content, manualClock, mount } from "./helpers.tsx";

afterEach(cleanup);

const text = createText(content, { onMissing: (m) => { throw new Error(`missing ${m}`); } });
const ev = (body: GameEventBody): GameEvent => ({ tick: 0, ...body });

describe("formatEvent", () => {
  const cases: [GameEventBody, string | null][] = [
    [{ type: "itemGained", item: "stick", count: 2 }, "+2 Stick"],
    [{ type: "coinsGained", amount: 4 }, "+4 coins"],
    [{ type: "levelUp", subskill: "herbalism.gathering", level: 2 }, "Gathering reached level 2"],
    [{ type: "subskillUnlocked", subskill: "hunting.tracking" }, "New subskill unlocked: Tracking"],
    [{ type: "actionFailed", action: "grove.track" }, "Track failed"],
    [{ type: "actionStopped", action: "field.dig", reason: "locked" }, "Dig stopped: requirements no longer met"],
    [{ type: "actionStopped", to: "glade", reason: "routeBlocked" }, "Travel to Glade stopped: the way ahead is blocked"],
    [{ type: "locationEntered", location: "grove" }, "You arrive at Grove"],
    [{ type: "buffApplied", source: "herb.berry", expiresAt: 60_000 }, "Berry Sharpness is active"],
    [{ type: "buffExpired", source: "herb.berry" }, "Berry Sharpness has worn off"],
    [{ type: "itemUsed", item: "herb.berry" }, "Used Berry"],
    [{ type: "itemDeleted", item: "stick", count: 3 }, "Discarded 3 Stick"],
    [{ type: "loadoutSwitched", index: 1, missing: [] }, "Switched to loadout 2"],
    [{ type: "loadoutSwitched", index: 0, missing: [{ gear: "head" }, { gear: "companion" }] }, "Switched to loadout 1; missing: Head, Animal Companion"],
    [{ type: "xpGained", subskill: "herbalism.gathering", amount: 20 }, null],
    [{ type: "actionCompleted", action: "field.gather", success: true }, null],
    [{ type: "flagSet", flag: "met_hermit" }, null],
    [{ type: "actionStopped", action: "fx.prepare", plot: "fx.strip_1", reason: "done" }, "Prepare on Strip 1 finished"],
    [{ type: "actionStopped", action: "fx.build_clear", reason: "done" }, "Clear Ground finished"],
    [{ type: "actionStopped", action: "fx.tend", plot: "fx.strip_1", reason: "locked" }, "Tend on Strip 1 stopped: requirements no longer met"],
    [{ type: "cropSown", plot: "fx.strip_1", crop: "fx.grain" }, "Sowed Grain in Strip 1"],
    [{ type: "cropReady", plot: "fx.strip_1", crop: "fx.grain" }, "Grain in Strip 1 is ready to harvest"],
    [{ type: "tithePaid", plot: "fx.strip_1", taken: { "fx.grain": 27 }, kept: { "fx.grain": 3 } }, "The Count's reeve takes 27 Grain. You keep 3 Grain."],
    [{ type: "plotCleared", plot: "fx.tree_1", crop: "fx.apple" }, "Cleared the Apple from Tree 1"],
    [{ type: "upgradeBuilt", upgrade: "fx.clear" }, "Built Clear Ground"],
    [{ type: "handIdle", plot: "fx.strip_1", crop: "fx.grain" }, "The hired hand on Strip 1 has no planting stock for Grain"],
    [{ type: "npcMet", npc: "fx.elder" }, "You meet The Elder."],
    [{ type: "rapportChanged", npc: "fx.hermit", amount: 10 }, "The Hermit thinks better of you."],
    [{ type: "rapportChanged", npc: "fx.hermit", amount: -5 }, "The Hermit thinks less of you."],
    [{ type: "itemTaken", npc: "fx.elder", item: "stick", count: 3 }, "You give 3 Stick to The Elder."],
    [{ type: "coinsPaid", npc: "fx.elder", amount: 20 }, "You pay The Elder 20 coins."],
    [{ type: "questStarted", quest: "fx.sticks" }, "Quest accepted: Kindling."],
    [{ type: "questObjectiveMet", quest: "fx.rounds", objective: 1 }, "Rounds: Visit Grove done."],
    [{ type: "questReady", quest: "fx.errand" }, "The Hermit's Errand is ready to turn in to The Hermit."],
    [{ type: "questCompleted", quest: "fx.sticks" }, "Quest complete: Kindling."],
    [{ type: "questAbandoned", quest: "fx.rounds" }, "Quest abandoned: Rounds."],
  ];
  for (const [body, expected] of cases) {
    test(`${body.type} → ${expected ?? "(not shown)"}`, () => {
      expect(formatEvent(ev(body), text)).toBe(expected);
    });
  }

  test("templates come from the catalog", () => {
    const reworded = createText({ ...content, text: { ...content.text, "event.itemGained": "Found {count}× {item}" } });
    expect(formatEvent(ev({ type: "itemGained", item: "stick", count: 2 }), reworded)).toBe("Found 2× Stick");
  });
});

describe("log store", () => {
  test("newest first, displayable events only", () => {
    const log = createLogStore(text);
    log.pushEvents([ev({ type: "itemGained", item: "stick", count: 1 }), ev({ type: "xpGained", subskill: "herbalism.gathering", amount: 20 }), ev({ type: "coinsGained", amount: 2 })]);
    log.pushEvents([ev({ type: "itemUsed", item: "herb.berry" })]);
    expect(log.entries().map((e) => e.text)).toEqual(["Used Berry", "+2 coins", "+1 Stick"]);
  });

  test(`keeps at most ${LOG_CAP} messages`, () => {
    const log = createLogStore(text);
    for (let i = 0; i < LOG_CAP + 50; i++) log.pushEvents([ev({ type: "coinsGained", amount: i })]);
    expect(log.entries().length).toBe(LOG_CAP);
    expect(log.entries()[0]!.text).toBe(`+${LOG_CAP + 49} coins`);
  });

  test(`up to ${COLLAPSE_ABOVE} messages from one advance are kept individually`, () => {
    const log = createLogStore(text);
    log.pushEvents(Array.from({ length: COLLAPSE_ABOVE }, () => ev({ type: "itemGained", item: "stick", count: 1 })));
    expect(log.entries().length).toBe(COLLAPSE_ABOVE);
  });

  test("500 item-gained events in one advance collapse into one summary line", () => {
    const log = createLogStore(text);
    log.pushEvents([
      ...Array.from({ length: 500 }, () => ev({ type: "itemGained", item: "stick", count: 2 })),
      ev({ type: "coinsGained", amount: 7 }),
      ev({ type: "levelUp", subskill: "herbalism.gathering", level: 3 }),
    ]);
    expect(log.entries().map((e) => e.text)).toEqual(["502 events: +1000 Stick, +7 coins, Gathering reached level 3"]);
  });

  test("a collapsed batch without gains still yields one line", () => {
    const log = createLogStore(text);
    log.pushEvents(Array.from({ length: 30 }, () => ev({ type: "actionFailed", action: "grove.track" })));
    expect(log.entries().map((e) => e.text)).toEqual(["30 events"]);
  });

  test("the log view shows simulation events from the driver", () => {
    const m = mount(<LogView />);
    expect(m.getByText("Nothing has happened yet.")).toBeTruthy();
    m.run(() => void m.driver.dispatch({ type: "startAction", action: "field.gather" }));
    m.run(() => m.driver.advanceTicks(2000));
    expect(m.getByTestId("event-log").textContent).toContain("+1 Stick");
  });
});

describe("log is not saved", () => {
  test("a reload with no offline time starts with an empty log and no dialog", () => {
    const storage = memoryStorage();
    let state = newGame(content, 1);
    state = dispatch(state, content, { type: "startAction", action: "field.gather" }).state;
    storage.setItem("knightgame.save", serializeSave(state, 1000));
    const session = startSession(storage, content, 1000, 1);
    expect(session.status).toBe("loaded");
    const driver = createDriver({ content, state: session.state, storage, clock: manualClock, autosaveEnabled: false });
    const r = render(<App driver={driver} session={session} schedule={syncSchedule} />);
    expect(r.getByText("Nothing has happened yet.")).toBeTruthy();
    expect(r.queryByRole("dialog")).toBeNull();
    expect(storage.getItem("knightgame.save")).not.toContain("Nothing has happened");
  });
});

describe("offline summary dialog", () => {
  function sessionAfter(ms: number) {
    const storage = memoryStorage();
    let state = newGame(content, 1);
    state = dispatch(state, content, { type: "startAction", action: "field.gather" }).state;
    storage.setItem("knightgame.save", serializeSave(state, 0));
    const session = startSession(storage, content, ms, 1);
    const driver = createDriver({ content, state: session.state, storage, clock: manualClock, autosaveEnabled: false });
    return { session, driver };
  }

  test("after 2 hours away with an action active, shows time simulated and the gains", () => {
    const { session, driver } = sessionAfter(2 * 3600 * 1000);
    const r = render(<App driver={driver} session={session} schedule={syncSchedule} />);
    const dialog = r.getByRole("dialog");
    expect(r.getByTestId("offline-time").textContent).toBe("Time simulated: 2h 0m");
    expect(dialog.textContent).toContain("+3600 Stick"); // one per 2 s loop
    expect(dialog.textContent).toContain("Gathering XP");
    expect(dialog.textContent).toContain("Gathering reached level 7");
    expect(dialog.textContent).toMatch(/Coins: \+\d+/);
    // The catch-up summary is the only log line.
    expect(r.getByTestId("event-log").children.length).toBe(1);
    expect(r.getByTestId("event-log").textContent).toContain("While you were away (2h 0m)");
    fireEvent.click(r.getByRole("button", { name: "Close" }));
    expect(r.queryByRole("dialog")).toBeNull();
  });

  test("no dialog when no catch-up was simulated", () => {
    const m = mount(<OfflineDialog summary={null} onClose={() => {}} />);
    expect(m.queryByRole("dialog")).toBeNull();
    const { session, driver } = sessionAfter(0);
    expect(session.status === "loaded" && session.catchUp).toBeNull();
    const r = render(<App driver={driver} session={session} schedule={syncSchedule} />);
    expect(r.queryByRole("dialog")).toBeNull();
  });
});

describe("farming log messages with the shipped content", () => {
  test("the tithe message matches the spec example", async () => {
    const { scenarioContent } = await import("../harness/scenario.ts");
    const shipped = scenarioContent("data");
    const t = createText(shipped, { onMissing: (m) => { throw new Error(`missing ${m}`); } });
    const message = formatEvent(ev({
      type: "tithePaid",
      plot: "farm.field_1",
      taken: { "crop.wheat_grain": 27, "crop.straw": 18 },
      kept: { "crop.wheat_grain": 3, "crop.straw": 2 },
    }), t);
    expect(message).toBe("The Count's reeve takes 27 Wheat Grain and 18 Straw. You keep 3 Wheat Grain and 2 Straw.");
  });
});

describe("event log: factions", () => {
  test.each([
    [{ type: "reputationChanged", faction: "fx.guild", amount: 5 }, "+5 reputation with the Field Guild."],
    [{ type: "factionJoined", faction: "fx.guild", rank: "fx.guild.hand" }, "You join the Field Guild as a Hand."],
    [{ type: "rankAdvanced", faction: "fx.guild", rank: "fx.guild.reaper" }, "You are now a Reaper of the Field Guild."],
  ] as const)("%o", (body, expected) => {
    expect(formatEvent(ev(body as any), text)).toBe(expected);
  });
});

test("Promotion message (shipped content): names the rank and the faction", async () => {
  const { loadContent } = await import("../../src/content/loader.ts");
  const { dataFiles } = await import("../helpers/content.ts");
  const shipped = createText(loadContent(dataFiles()));
  expect(formatEvent(ev({ type: "rankAdvanced", faction: "wardens", rank: "wardens.huntsman" }), shipped)).toBe("You are now a Huntsman of the Wardens of the Dornwald.");
});
