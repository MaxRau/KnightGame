/**
 * Real-time driver: converts wall-clock time into ticks (x speed) on animation frames,
 * applies commands, notifies subscribers and autosaves. The sim core never sees real time.
 */
import type { Content } from "../content/loader.ts";
import { SAVE_KEY, TICKS_PER_MS, serializeSave, type StorageLike } from "../persistence/save.ts";
import { advance, dispatch } from "../sim/engine.ts";
import type { Command, DispatchResult, GameEvent, GameState } from "../sim/types.ts";

export interface Clock {
  now(): number;
  requestFrame(cb: () => void): number;
  cancelFrame(id: number): void;
}

export const browserClock: Clock = {
  now: () => Date.now(),
  requestFrame: (cb) => requestAnimationFrame(() => cb()),
  cancelFrame: (id) => cancelAnimationFrame(id),
};

export interface DriverOptions {
  content: Content;
  state: GameState;
  storage: StorageLike;
  clock: Clock;
  autosaveIntervalMs?: number;
  /** False while a broken save must not be overwritten (until the player confirms). */
  autosaveEnabled?: boolean;
}

export type Listener = (state: GameState) => void;
export type EventListener = (events: GameEvent[]) => void;

export interface Driver {
  getState(): GameState;
  readonly content: Content;
  subscribe(listener: Listener): () => void;
  onEvents(listener: EventListener): () => void;
  dispatch(cmd: Command): DispatchResult;
  /** Advance immediately by a number of ticks (used by dev hooks and tests). */
  advanceTicks(ticks: number): void;
  /** Replace the whole state (dev hooks). */
  loadState(state: GameState): void;
  /**
   * Replace the whole state with an imported save: no catch-up, autosave re-enabled (this
   * counts as confirming that a broken stored save may be overwritten), saved immediately.
   */
  replaceState(state: GameState): void;
  getSpeed(): number;
  setSpeed(multiplier: number): void;
  start(): void;
  stop(): void;
  saveNow(): void;
  enableAutosave(): void;
}

export function createDriver(opts: DriverOptions): Driver {
  const { content, storage, clock } = opts;
  const autosaveIntervalMs = opts.autosaveIntervalMs ?? 10_000;
  let state = opts.state;
  let autosave = opts.autosaveEnabled ?? true;
  let speed = 1;
  let carry = 0;
  let last = clock.now();
  let lastSave = last;
  let frame: number | null = null;
  const listeners = new Set<Listener>();
  const eventListeners = new Set<EventListener>();

  const publish = (events: GameEvent[]) => {
    if (events.length > 0) for (const l of eventListeners) l(events);
    for (const l of listeners) l(state);
  };

  const advanceBy = (ticks: number) => {
    if (ticks <= 0) return;
    const r = advance(state, content, ticks);
    state = r.state;
    publish(r.events);
  };

  const saveNow = () => {
    if (!autosave) return;
    storage.setItem(SAVE_KEY, serializeSave(state, clock.now()));
    lastSave = clock.now();
  };

  const tick = () => {
    const now = clock.now();
    const dt = Math.max(0, now - last);
    last = now;
    carry += dt * TICKS_PER_MS * speed;
    const whole = Math.floor(carry);
    carry -= whole;
    advanceBy(whole);
    if (now - lastSave >= autosaveIntervalMs) saveNow();
  };

  const loop = () => {
    tick();
    frame = clock.requestFrame(loop);
  };

  return {
    content,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onEvents(listener) {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    dispatch(cmd) {
      const r = dispatch(state, content, cmd);
      if (r.ok) {
        state = r.state;
        publish(r.events);
      }
      return r;
    },
    advanceTicks: advanceBy,
    loadState(next) {
      state = next;
      publish([]);
    },
    replaceState(next) {
      state = next;
      carry = 0;
      last = clock.now();
      autosave = true;
      saveNow();
      publish([]);
    },
    getSpeed: () => speed,
    setSpeed(multiplier) {
      speed = Math.max(0, multiplier);
    },
    start() {
      if (frame !== null) return;
      last = clock.now();
      frame = clock.requestFrame(loop);
    },
    stop() {
      if (frame !== null) clock.cancelFrame(frame);
      frame = null;
    },
    saveNow,
    enableAutosave() {
      autosave = true;
    },
  };
}

/** Saves when the page is hidden or unloaded. Returns a detach function. */
export function attachPageLifecycle(driver: Driver, win: Pick<Window, "addEventListener" | "removeEventListener">, doc: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">) {
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") driver.saveNow();
  };
  const onPageHide = () => driver.saveNow();
  doc.addEventListener("visibilitychange", onVisibility);
  win.addEventListener("pagehide", onPageHide);
  return () => {
    doc.removeEventListener("visibilitychange", onVisibility);
    win.removeEventListener("pagehide", onPageHide);
  };
}
