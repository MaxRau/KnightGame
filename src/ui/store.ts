/**
 * UI-side game store (design D1): wraps the driver, coalesces its notifications to at most one
 * per animation frame, and exposes `useGame(selector)` so components re-render only when the
 * slice they select changes.
 */
import { createContext, useContext, useRef, useSyncExternalStore } from "react";
import type { Content } from "../content/loader.ts";
import type { Driver } from "../driver/driver.ts";
import type { Command, DispatchResult, GameState } from "../sim/types.ts";
import type { Text } from "../text/text.ts";
import type { LogStore } from "./log.ts";

export type Schedule = (cb: () => void) => void;

export const frameSchedule: Schedule = (cb) => void requestAnimationFrame(() => cb());
/** Notifies immediately; used by tests. */
export const syncSchedule: Schedule = (cb) => cb();

export interface GameStore {
  getState(): GameState;
  subscribe(listener: () => void): () => void;
}

export function createGameStore(driver: Driver, schedule: Schedule = frameSchedule): GameStore {
  const listeners = new Set<() => void>();
  let state = driver.getState();
  let pending = false;
  const flush = () => {
    pending = false;
    state = driver.getState();
    for (const l of listeners) l();
  };
  driver.subscribe(() => {
    if (pending) return;
    pending = true;
    schedule(flush);
  });
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export interface GameContextValue {
  driver: Driver;
  store: GameStore;
  content: Content;
  text: Text;
  log: LogStore;
  /**
   * Makes an imported state the current game (specs/persistence "Imports replace the game
   * only after confirmation"): no catch-up, the log is cleared, the save is written at once,
   * and listeners (the app's broken-save notice and offline dialog) are told.
   */
  replaceGame(state: GameState): void;
  onReplaced(listener: () => void): () => void;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGameContext(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGameContext outside GameContext");
  return ctx;
}

export const useText = () => useGameContext().text;
export const useContent = () => useGameContext().content;

/** Structural equality for plain serialisable data (selector results). */
export function dataEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!Object.hasOwn(b, k) || !dataEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  }
  return true;
}

/**
 * Subscribes to a slice of the game state. The selector may build new objects: the previous
 * result is kept while `isEqual` says nothing changed, so the component doesn't re-render.
 */
export function useGame<T>(selector: (state: GameState, content: Content) => T, isEqual: (a: T, b: T) => boolean = dataEqual): T {
  const { store, content } = useGameContext();
  const memo = useRef<{ state: GameState; selector: typeof selector; value: T } | null>(null);
  const getSnapshot = () => {
    const state = store.getState();
    const prev = memo.current;
    if (prev && prev.state === state && prev.selector === selector) return prev.value;
    const next = selector(state, content);
    const value = prev && isEqual(prev.value, next) ? prev.value : next;
    memo.current = { state, selector, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, getSnapshot);
}

/** Dispatches a command; a rejection is reported in the log. */
export function useCommand(): (cmd: Command) => DispatchResult {
  const { driver, log, text } = useGameContext();
  return (cmd) => {
    const r = driver.dispatch(cmd);
    if (!r.ok) {
      const { code, free } = r.rejection;
      log.push(code === "exceedsFree" ? text.t("reject.exceedsFree", { free: free ?? 0 }) : text.t(`reject.${code}`));
    }
    return r;
  };
}
