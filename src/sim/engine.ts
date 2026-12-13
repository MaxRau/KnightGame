/**
 * The simulation core (see specs/tick-engine):
 *   dispatch(state, content, command) applies a player intent instantly (no ticks pass).
 *   advance(state, content, ticks) lets time pass, jumping from event to event.
 * Both are pure with respect to their input: they work on a copy and return a new state.
 */
import type { Condition } from "../content/condition.ts";
import type { Content } from "../content/loader.ts";
import { beginActionLoop, beginMove, completeActive } from "./actions.ts";
import { evaluateCondition } from "./conditions.ts";
import { expireBuffs, useItem, useQuickSlot } from "./consumables.ts";
import { equip, switchLoadout, unequip, unlockedQuickSlots } from "./equipment.ts";
import { freeCount, owned, removeItem } from "./inventory.ts";
import { actionAvailability, exitAvailability, exitFrom, findRoute } from "./locations.ts";
import { seedRng } from "./rng.ts";
import { emit, refreshUnlocks, type Ctx } from "./skills.ts";
import {
  LOADOUT_COUNT,
  QUICK_SLOT_COUNT,
  SAVE_VERSION,
  type AdvanceResult,
  type Command,
  type DispatchResult,
  type GameEvent,
  type GameState,
  type Rejection,
} from "./types.ts";

export function newGame(content: Content, seed: number): GameState {
  const start = content.game.startLocation;
  const state: GameState = {
    version: SAVE_VERSION,
    tick: 0,
    rng: seedRng(seed),
    characterName: content.game.characterName,
    location: start,
    visited: [start],
    activeAction: null,
    travelQueue: [],
    subskills: Object.fromEntries(Object.keys(content.subskills).sort().map((id) => [id, { xp: 0, level: 0, unlocked: false }])),
    inventory: {},
    coins: 0,
    loadouts: Array.from({ length: LOADOUT_COUNT }, () => ({ gear: {}, quick: Array<string | null>(QUICK_SLOT_COUNT).fill(null) })),
    activeLoadout: 0,
    buffs: [],
    flags: {},
  };
  refreshUnlocks({ content, state, events: [] }, true);
  return state;
}

function handle(ctx: Ctx, cmd: Command): Rejection | null {
  const { state, content } = ctx;
  switch (cmd.type) {
    case "startAction": {
      const availability = actionAvailability(state, content, cmd.action);
      if (!availability) return { code: "unknown" };
      if (!availability.offered) return { code: "notHere" };
      if (availability.locked) return { code: "locked", requirements: availability.requirements };
      state.travelQueue = [];
      beginActionLoop(ctx, cmd.action);
      return null;
    }
    case "stopAction":
      if (!state.activeAction) return { code: "notActive" };
      state.activeAction = null;
      state.travelQueue = [];
      return null;
    case "move": {
      if (!content.locations[cmd.to]) return { code: "unknown" };
      const exit = exitFrom(content, state.location, cmd.to);
      if (!exit) return { code: "noExit" };
      const availability = exitAvailability(state, content, exit);
      if (availability.locked) return { code: "locked", requirements: availability.requirements };
      state.travelQueue = [];
      beginMove(ctx, cmd.to, exit.travelTicks);
      return null;
    }
    case "fastTravel": {
      if (!content.locations[cmd.to]) return { code: "unknown" };
      if (cmd.to === state.location) return { code: "alreadyHere" };
      if (!state.visited.includes(cmd.to)) return { code: "notVisited" };
      const route = findRoute(state, content, cmd.to);
      if (!route) return { code: "noRoute" };
      const [first, ...rest] = route.hops;
      beginMove(ctx, first!, exitFrom(content, state.location, first!)!.travelTicks);
      state.travelQueue = rest;
      return null;
    }
    case "equip":
      return equip(ctx, cmd.slot, cmd.item);
    case "unequip":
      return unequip(ctx, cmd.slot);
    case "switchLoadout":
      return switchLoadout(ctx, cmd.index);
    case "useItem":
      return useItem(ctx, cmd.item);
    case "useQuickSlot":
      return useQuickSlot(ctx, cmd.index, unlockedQuickSlots(state, content));
    case "deleteItem": {
      if (!content.items[cmd.item]) return { code: "unknown" };
      if (!Number.isInteger(cmd.count) || cmd.count < 1) return { code: "invalidCount" };
      if (owned(state, cmd.item) < 1) return { code: "notOwned" };
      const free = freeCount(state, cmd.item);
      if (cmd.count > free) return { code: "exceedsFree", free };
      removeItem(state, cmd.item, cmd.count);
      emit(ctx, { type: "itemDeleted", item: cmd.item, count: cmd.count });
      return null;
    }
  }
}

/** Applies a command at the current tick. Rejected commands leave the state unchanged. */
export function dispatch(input: GameState, content: Content, cmd: Command): DispatchResult {
  const ctx: Ctx = { content, state: structuredClone(input), events: [] };
  const rejection = handle(ctx, cmd);
  if (rejection) return { ok: false, state: input, events: [], rejection };
  refreshUnlocks(ctx);
  return { ok: true, state: ctx.state, events: ctx.events };
}

/** Tick of the next timed occurrence (buff expiry or action/move completion), if any. */
export function nextEventTick(state: GameState): number | undefined {
  let next: number | undefined;
  for (const b of state.buffs) if (next === undefined || b.expiresAt < next) next = b.expiresAt;
  const a = state.activeAction;
  if (a) {
    const done = a.startedAt + a.duration;
    if (next === undefined || done < next) next = done;
  }
  return next;
}

/** Processes everything due at exactly the current tick: buff expiries first, then completion. */
function resolveDue(ctx: Ctx): void {
  expireBuffs(ctx);
  const a = ctx.state.activeAction;
  if (a && a.startedAt + a.duration <= ctx.state.tick) completeActive(ctx);
  refreshUnlocks(ctx);
}

function advanceCtx(ctx: Ctx, ticks: number): void {
  const target = ctx.state.tick + Math.max(0, Math.floor(ticks));
  while (true) {
    const due = nextEventTick(ctx.state);
    if (due === undefined || due > target) break;
    ctx.state.tick = Math.max(ctx.state.tick, due);
    resolveDue(ctx);
  }
  ctx.state.tick = target;
}

/** Advances the simulation by `ticks`, resolving every timed occurrence in order. */
export function advance(input: GameState, content: Content, ticks: number): AdvanceResult {
  const ctx: Ctx = { content, state: structuredClone(input), events: [] };
  advanceCtx(ctx, ticks);
  return { state: ctx.state, events: ctx.events };
}

export interface AdvanceUntilResult extends AdvanceResult {
  met: boolean;
}

/**
 * Advances event by event until the condition holds or `maxTicks` pass. When the condition
 * becomes true at an event, the state stops at that event's tick.
 */
export function advanceUntil(input: GameState, content: Content, cond: Condition, maxTicks: number): AdvanceUntilResult {
  const ctx: Ctx = { content, state: structuredClone(input), events: [] };
  const holds = () => evaluateCondition(cond, ctx.state, content).met;
  const limit = ctx.state.tick + Math.max(0, Math.floor(maxTicks));
  while (!holds()) {
    const due = nextEventTick(ctx.state);
    if (due === undefined || due > limit) {
      ctx.state.tick = limit;
      return { state: ctx.state, events: ctx.events, met: false };
    }
    ctx.state.tick = Math.max(ctx.state.tick, due);
    resolveDue(ctx);
  }
  return { state: ctx.state, events: ctx.events, met: true };
}

export type { GameEvent };
