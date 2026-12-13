/** Mounts UI components against the fixture content with a manual clock and synchronous store. */
import { act, render, type RenderResult } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Content } from "../../src/content/loader.ts";
import { createDriver, type Clock, type Driver } from "../../src/driver/driver.ts";
import { dispatch, newGame } from "../../src/sim/engine.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import type { Text } from "../../src/text/text.ts";
import { createGameContext } from "../../src/ui/App.tsx";
import type { LogStore } from "../../src/ui/log.ts";
import { GameContext, syncSchedule } from "../../src/ui/store.ts";
import { UiStateProvider } from "../../src/ui/uiState.tsx";
import { fixtureContent } from "../helpers/content.ts";
import { memoryStorage } from "../helpers/storage.ts";

export const content: Content = fixtureContent();

export const manualClock: Clock = { now: () => 0, requestFrame: () => 0, cancelFrame: () => {} };

/** Applies commands headlessly, throwing if one is rejected. */
export function applyAll(state: GameState, ...cmds: Command[]): GameState {
  for (const cmd of cmds) {
    const r = dispatch(state, content, cmd);
    if (!r.ok) throw new Error(`${cmd.type} rejected: ${r.rejection.code}`);
    state = r.state;
  }
  return state;
}

export function stateWith(edit: (s: GameState) => void, seed = 1): GameState {
  const s = newGame(content, seed);
  edit(s);
  return s;
}

export interface Mounted extends RenderResult {
  driver: Driver;
  text: Text;
  log: LogStore;
  /** Text-layer misses recorded during rendering. */
  missing: string[];
  run(fn: () => void): void;
  load(state: GameState): void;
}

export function mount(ui: ReactNode, state: GameState = newGame(content, 1)): Mounted {
  const driver = createDriver({ content, state, storage: memoryStorage(), clock: manualClock, autosaveEnabled: false });
  const missing: string[] = [];
  const ctx = createGameContext(driver, syncSchedule, { onMissing: (m) => missing.push(m) });
  const r = render(
    <GameContext.Provider value={ctx}>
      <UiStateProvider>{ui}</UiStateProvider>
    </GameContext.Provider>,
  );
  const run = (fn: () => void) => act(fn);
  return { ...r, driver, text: ctx.text, log: ctx.log, missing, run, load: (s) => run(() => driver.loadState(s)) };
}
