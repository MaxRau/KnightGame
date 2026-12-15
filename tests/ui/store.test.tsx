import { afterEach, describe, expect, test } from "bun:test";
import { cleanup } from "@testing-library/react";
import { createDriver } from "../../src/driver/driver.ts";
import { newGame } from "../../src/sim/engine.ts";
import { SAVE_KEY, parseSave } from "../../src/persistence/save.ts";
import { createGameContext } from "../../src/ui/App.tsx";
import { createGameStore, syncSchedule, useGame } from "../../src/ui/store.ts";
import { memoryStorage } from "../helpers/storage.ts";
import { content, manualClock, mount } from "./helpers.tsx";

afterEach(cleanup);

describe("useGame store", () => {
  test("a component subscribed to an unchanged slice doesn't re-render", () => {
    let coinRenders = 0;
    let tickRenders = 0;
    function Coins() {
      coinRenders++;
      return <span>{useGame((s) => s.coins)}</span>;
    }
    function Tick() {
      tickRenders++;
      return <span>{useGame((s) => s.tick)}</span>;
    }
    const m = mount(<><Coins /><Tick /></>);
    expect(coinRenders).toBe(1);
    m.run(() => m.driver.advanceTicks(100));
    m.run(() => m.driver.advanceTicks(100));
    expect(tickRenders).toBe(3);
    expect(coinRenders).toBe(1);
  });

  test("derived selectors returning equal new objects don't re-render", () => {
    let renders = 0;
    function Inventory() {
      renders++;
      const keys = useGame((s) => Object.keys(s.inventory));
      return <span>{keys.length}</span>;
    }
    const m = mount(<Inventory />);
    m.run(() => m.driver.advanceTicks(10));
    expect(renders).toBe(1);
  });

  test("notifications are coalesced to one per scheduled frame", () => {
    const driver = createDriver({ content, state: newGame(content, 1), storage: memoryStorage(), clock: manualClock });
    const frames: (() => void)[] = [];
    const store = createGameStore(driver, (cb) => frames.push(cb));
    let notified = 0;
    store.subscribe(() => notified++);
    driver.advanceTicks(10);
    driver.advanceTicks(10);
    driver.dispatch({ type: "startAction", action: "field.gather" });
    expect(frames.length).toBe(1);
    expect(store.getState().tick).toBe(0);
    frames.shift()!();
    expect(notified).toBe(1);
    expect(store.getState().tick).toBe(20);
    expect(store.getState().activeAction?.kind).toBe("action");
  });
});

describe("replacing the game with an import", () => {
  test("swaps the state without catch-up, clears the log, saves at once and re-enables autosave", () => {
    // A broken stored save: autosave starts disabled so the bad save isn't overwritten.
    const storage = memoryStorage({ [SAVE_KEY]: "garbage" });
    const clock = { ...manualClock, now: () => 5 * 3_600_000 };
    const driver = createDriver({ content, state: newGame(content, 1), storage, clock, autosaveEnabled: false });
    driver.saveNow();
    expect(storage.data[SAVE_KEY]).toBe("garbage");

    const ctx = createGameContext(driver, syncSchedule);
    ctx.log.push("old message");
    let notified = 0;
    ctx.onReplaced(() => notified++);
    const imported = { ...newGame(content, 7), tick: 98_765, coins: 42 };
    ctx.replaceGame(imported);

    expect(driver.getState()).toEqual(imported); // tick unchanged: no catch-up
    expect(ctx.log.entries()).toEqual([]);
    expect(notified).toBe(1);
    expect(parseSave(storage.data[SAVE_KEY]!, content)).toEqual({ status: "loaded", state: imported, savedAt: 5 * 3_600_000, warnings: [] });
    // Autosave is back on.
    driver.advanceTicks(10);
    driver.saveNow();
    const again = parseSave(storage.data[SAVE_KEY]!, content);
    expect(again.status === "loaded" && again.state.tick).toBe(98_775);
  });
});
