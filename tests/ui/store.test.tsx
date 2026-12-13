import { afterEach, describe, expect, test } from "bun:test";
import { cleanup } from "@testing-library/react";
import { createDriver } from "../../src/driver/driver.ts";
import { newGame } from "../../src/sim/engine.ts";
import { createGameStore, useGame } from "../../src/ui/store.ts";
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
