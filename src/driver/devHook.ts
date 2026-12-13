/**
 * Development/test-only hook exposed as window.__game. Installed only when the build sets
 * process.env.DEV_HOOKS to "true"; production builds compile the call (and this module) out.
 */
import type { Command, DispatchResult, GameState } from "../sim/types.ts";
import type { Driver } from "./driver.ts";

export interface DevHook {
  getState(): GameState;
  loadState(state: GameState): void;
  dispatch(cmd: Command): DispatchResult;
  advance(ticks: number): void;
  setSpeed(multiplier: number): void;
}

declare global {
  interface Window {
    __game?: DevHook;
  }
}

export function installDevHook(driver: Driver, target: Window): void {
  target.__game = {
    getState: () => driver.getState(),
    loadState: (state) => driver.loadState(state),
    dispatch: (cmd) => driver.dispatch(cmd),
    advance: (ticks) => driver.advanceTicks(ticks),
    setSpeed: (multiplier) => driver.setSpeed(multiplier),
  };
}
