import { describe, expect, test } from "bun:test";
import { attachPageLifecycle, createDriver, type Clock } from "../../src/driver/driver.ts";
import { SAVE_KEY, parseSave } from "../../src/persistence/save.ts";
import { newGame } from "../../src/sim/engine.ts";
import { fixtureContent } from "../helpers/content.ts";
import { memoryStorage } from "../helpers/storage.ts";

const content = fixtureContent();

function fakeClock() {
  let now = 0;
  let frames: (() => void)[] = [];
  const clock: Clock = {
    now: () => now,
    requestFrame: (cb) => frames.push(cb),
    cancelFrame: () => void (frames = []),
  };
  return {
    clock,
    /** Advance real time by ms, running one animation frame. */
    step(ms: number) {
      now += ms;
      const pending = frames;
      frames = [];
      for (const f of pending) f();
    },
  };
}

describe("driver", () => {
  test("real time converts to ticks at 1000/s, scaled by speed", () => {
    const fc = fakeClock();
    const d = createDriver({ content, state: newGame(content, 1), storage: memoryStorage(), clock: fc.clock });
    d.start();
    fc.step(2000);
    expect(d.getState().tick).toBe(2000);
    d.setSpeed(2);
    fc.step(1000);
    expect(d.getState().tick).toBe(4000);
    d.setSpeed(0);
    fc.step(1000);
    expect(d.getState().tick).toBe(4000);
  });

  test("fractional ticks carry over between frames", () => {
    const fc = fakeClock();
    const d = createDriver({ content, state: newGame(content, 1), storage: memoryStorage(), clock: fc.clock });
    d.setSpeed(0.5);
    d.start();
    for (let i = 0; i < 4; i++) fc.step(1);
    expect(d.getState().tick).toBe(2);
  });

  test("commands notify subscribers; events reach event listeners", () => {
    const fc = fakeClock();
    const d = createDriver({ content, state: newGame(content, 1), storage: memoryStorage(), clock: fc.clock });
    let notified = 0;
    const events: string[] = [];
    d.subscribe(() => notified++);
    d.onEvents((es) => events.push(...es.map((e) => e.type)));
    expect(d.dispatch({ type: "startAction", action: "field.gather" }).ok).toBe(true);
    d.start();
    fc.step(2000);
    expect(notified).toBe(2);
    expect(events).toContain("actionCompleted");
  });

  test("autosaves every 10 seconds of real time", () => {
    const fc = fakeClock();
    const storage = memoryStorage();
    const d = createDriver({ content, state: newGame(content, 1), storage, clock: fc.clock });
    d.start();
    fc.step(9000);
    expect(storage.data[SAVE_KEY]).toBeUndefined();
    fc.step(1000);
    const parsed = parseSave(storage.data[SAVE_KEY]!, content);
    expect(parsed.status).toBe("loaded");
    if (parsed.status === "loaded") {
      expect(parsed.state.tick).toBe(10_000);
      expect(parsed.savedAt).toBe(10_000);
    }
  });

  test("saves on page hide and visibility hidden", () => {
    const fc = fakeClock();
    const storage = memoryStorage();
    const d = createDriver({ content, state: newGame(content, 1), storage, clock: fc.clock });
    const handlers: Record<string, () => void> = {};
    const target = { addEventListener: (t: string, h: () => void) => void (handlers[t] = h), removeEventListener: () => {} };
    const doc = { ...target, visibilityState: "hidden" as DocumentVisibilityState };
    attachPageLifecycle(d, target as any, doc as any);
    handlers.visibilitychange!();
    expect(storage.data[SAVE_KEY]).toBeDefined();
    delete storage.data[SAVE_KEY];
    handlers.pagehide!();
    expect(storage.data[SAVE_KEY]).toBeDefined();
  });

  test("autosave stays off until enabled (protects a broken save)", () => {
    const fc = fakeClock();
    const storage = memoryStorage({ [SAVE_KEY]: "broken" });
    const d = createDriver({ content, state: newGame(content, 1), storage, clock: fc.clock, autosaveEnabled: false });
    d.start();
    fc.step(20_000);
    d.saveNow();
    expect(storage.data[SAVE_KEY]).toBe("broken");
    d.enableAutosave();
    d.saveNow();
    expect(storage.data[SAVE_KEY]).not.toBe("broken");
  });
});
