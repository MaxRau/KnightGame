/** Helpers for driving the simulation core in unit tests. */
import type { Content } from "../../src/content/loader.ts";
import { advance, dispatch } from "../../src/sim/engine.ts";
import type { Command, GameEvent, GameState } from "../../src/sim/types.ts";

/** Applies commands in order, throwing on any rejection. */
export function runAll(content: Content, state: GameState, ...cmds: Command[]): GameState {
  for (const cmd of cmds) {
    const r = dispatch(state, content, cmd);
    if (!r.ok) throw new Error(`rejected ${JSON.stringify(cmd)}: ${r.rejection.code}`);
    state = r.state;
  }
  return state;
}

/** Advances and returns the new state and the events produced. */
export function step(content: Content, state: GameState, ticks: number): { state: GameState; events: GameEvent[] } {
  return advance(state, content, ticks);
}

export function eventsOf<T extends GameEvent["type"]>(events: GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}
