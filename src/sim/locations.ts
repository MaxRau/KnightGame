/** Location graph, offered actions/moves, fast-travel routing (see specs/locations). */
import type { Content } from "../content/loader.ts";
import type { ExitDef } from "../content/schema.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { freeCount } from "./inventory.ts";
import type { GameState } from "./types.ts";

export interface Availability {
  locked: boolean;
  requirements: LeafResult[];
}

/** Combined availability of an action at the current location (action + location conditions). */
export function actionAvailability(state: GameState, content: Content, actionId: string): (Availability & { offered: boolean }) | null {
  const action = content.actions[actionId];
  if (!action) return null;
  const entry = content.locations[state.location]?.actions.find((a) => a.action === actionId);
  const own = evaluateCondition(action.unlock, state, content);
  const local = evaluateCondition(entry?.unlock, state, content);
  // Per-loop inputs must be on hand as free items (see specs/actions "Action inputs").
  const inputs: LeafResult[] = action.inputs.map(({ item, count }) => ({ leaf: { item, count }, met: freeCount(state, item) >= count }));
  return {
    offered: entry !== undefined,
    locked: !(own.met && local.met && inputs.every((i) => i.met)),
    requirements: [...own.leaves, ...local.leaves, ...inputs],
  };
}

export function exitFrom(content: Content, from: string, to: string): ExitDef | undefined {
  return content.locations[from]?.exits.find((e) => e.to === to);
}

export function exitAvailability(state: GameState, content: Content, exit: ExitDef): Availability {
  const r = evaluateCondition(exit.unlock, state, content);
  return { locked: !r.met, requirements: r.leaves };
}

export type OfferedEntry =
  | ({ kind: "action"; action: string } & Availability)
  | ({ kind: "move"; to: string; travelTicks: number } & Availability);

/** Everything offered at the current location: its actions, then a move per exit. */
export function offeredHere(state: GameState, content: Content): OfferedEntry[] {
  const loc = content.locations[state.location];
  if (!loc) return [];
  const actions: OfferedEntry[] = loc.actions.map(({ action }) => {
    const a = actionAvailability(state, content, action)!;
    return { kind: "action", action, locked: a.locked, requirements: a.requirements };
  });
  const moves: OfferedEntry[] = loc.exits.map((exit) => ({ kind: "move", to: exit.to, travelTicks: exit.travelTicks, ...exitAvailability(state, content, exit) }));
  return [...actions, ...moves];
}

export interface Route {
  hops: string[];
  totalTicks: number;
}

/**
 * Lowest-total-duration route from the current location to `to`, using only unlocked exits
 * between visited locations (Dijkstra; ties broken by location id for determinism).
 */
export function findRoute(state: GameState, content: Content, to: string): Route | null {
  const visited = new Set(state.visited);
  if (!visited.has(to) || !visited.has(state.location)) return null;
  const dist = new Map<string, number>([[state.location, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  while (true) {
    let current: string | undefined;
    for (const [id, d] of dist) {
      if (done.has(id)) continue;
      if (current === undefined || d < dist.get(current)! || (d === dist.get(current)! && id < current)) current = id;
    }
    if (current === undefined) return null;
    if (current === to) break;
    done.add(current);
    for (const exit of content.locations[current]?.exits ?? []) {
      if (!visited.has(exit.to) || done.has(exit.to)) continue;
      if (!evaluateCondition(exit.unlock, state, content).met) continue;
      const nd = dist.get(current)! + exit.travelTicks;
      const old = dist.get(exit.to);
      if (old === undefined || nd < old) {
        dist.set(exit.to, nd);
        prev.set(exit.to, current);
      }
    }
  }
  const hops: string[] = [];
  for (let at = to; at !== state.location; at = prev.get(at)!) hops.unshift(at);
  return { hops, totalTicks: dist.get(to)! };
}

export interface KnownPlace {
  location: string;
  current: boolean;
  reachable: boolean;
  travelTicks: number | null;
}

export function knownPlaces(state: GameState, content: Content): KnownPlace[] {
  return [...state.visited].sort().map((location) => {
    if (location === state.location) return { location, current: true, reachable: false, travelTicks: 0 };
    const route = findRoute(state, content, location);
    return { location, current: false, reachable: route !== null, travelTicks: route?.totalTicks ?? null };
  });
}
