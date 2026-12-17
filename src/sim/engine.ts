/**
 * The simulation core (see specs/tick-engine):
 *   dispatch(state, content, command) applies a player intent instantly (no ticks pass).
 *   advance(state, content, ticks) lets time pass, jumping from event to event.
 * Both are pure with respect to their input: they work on a copy and return a new state.
 */
import type { Condition } from "../content/condition.ts";
import type { Content } from "../content/loader.ts";
import { beginActionLoop, beginMove, completeActive, stop, workRejection } from "./actions.ts";
import { evaluateCondition } from "./conditions.ts";
import { expireBuffs, useItem, useQuickSlot } from "./consumables.ts";
import { chooseOption, openConversation } from "./dialogue.ts";
import { equip, switchLoadout, unequip, unlockedQuickSlots } from "./equipment.ts";
import { assignHand, completeHandSteps, driveHands, nextHandTick, releaseHand } from "./hands.ts";
import { freeCount, owned, removeItem } from "./inventory.ts";
import { exitAvailability, exitFrom, findRoute } from "./locations.ts";
import { emptyFaction } from "./factions.ts";
import { emptyNpc } from "./npcs.ts";
import { emptyPlot, nextRipeTick, ripenDue } from "./plots.ts";
import { abandonQuest, emitQuestTransitions, questSnapshot, trackQuestEvents } from "./quests.ts";
import { seedRng } from "./rng.ts";
import { emit, refreshUnlocks, type Ctx } from "./skills.ts";
import {
  LOADOUT_COUNT,
  QUICK_SLOT_COUNT,
  SAVE_VERSION,
  type ActionTarget,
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
    plots: Object.fromEntries([...content.plotOrder].sort().map((id) => [id, emptyPlot()])),
    upgrades: {},
    npcs: Object.fromEntries(Object.keys(content.npcs).sort().map((id) => [id, emptyNpc()])),
    quests: {},
    factions: Object.fromEntries(Object.keys(content.factions).sort().map((id) => [id, emptyFaction()])),
  };
  for (const { item, count } of content.game.startingItems) state.inventory[item] = (state.inventory[item] ?? 0) + count;
  refreshUnlocks({ content, state, events: [] }, true);
  return state;
}

function handle(ctx: Ctx, cmd: Command): Rejection | null {
  const { state, content } = ctx;
  switch (cmd.type) {
    case "startAction": {
      const action = content.actions[cmd.action];
      const target: ActionTarget | undefined = action?.plotStep && cmd.plot
        ? (action.plotStep === "sow" && cmd.crop !== undefined ? { plot: cmd.plot, crop: cmd.crop } : { plot: cmd.plot })
        : undefined;
      const rejection = workRejection(state, content, cmd.action, { plot: cmd.plot, crop: cmd.crop });
      if (rejection) return rejection;
      state.travelQueue = [];
      beginActionLoop(ctx, cmd.action, target);
      return null;
    }
    case "assignHand":
      return assignHand(ctx, cmd.plot, cmd.crop);
    case "releaseHand":
      return releaseHand(ctx, cmd.plot);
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
    case "openConversation":
      return openConversation(ctx, cmd.npc);
    case "chooseOption":
      return chooseOption(ctx, cmd.npc, cmd.node, cmd.option);
    case "abandonQuest":
      return abandonQuest(ctx, cmd.quest);
  }
}

/** Applies a command at the current tick. Rejected commands leave the state unchanged. */
export function dispatch(input: GameState, content: Content, cmd: Command): DispatchResult {
  const ctx: Ctx = { content, state: structuredClone(input), events: [] };
  const before = questSnapshot(ctx.state, content);
  const rejection = handle(ctx, cmd);
  if (rejection) return { ok: false, state: input, events: [], rejection };
  driveHands(ctx);
  refreshUnlocks(ctx);
  emitQuestTransitions(ctx, before);
  return ctx.reply ? { ok: true, state: ctx.state, events: ctx.events, reply: ctx.reply } : { ok: true, state: ctx.state, events: ctx.events };
}

/**
 * Tick of the next timed occurrence, if any: buff expiry, a crop becoming ready, a hired-hand
 * step completing, or the player's action/move completing.
 */
export function nextEventTick(state: GameState): number | undefined {
  let next: number | undefined;
  const consider = (t: number | undefined) => {
    if (t !== undefined && (next === undefined || t < next)) next = t;
  };
  for (const b of state.buffs) consider(b.expiresAt);
  consider(nextRipeTick(state));
  consider(nextHandTick(state));
  const a = state.activeAction;
  if (a) consider(a.startedAt + a.duration);
  return next;
}

/**
 * Processes everything due at exactly the current tick, in this fixed order:
 * 1. buff expiries
 * 2. crops becoming ready (plot id order); a tend loop on a ripened plot stops with "done"
 * 3. hired-hand step completions (plot id order)
 * 4. the player's action or move completion
 * 5. waiting hands start their next step (or notify that they have no seeds)
 * 6. quest counters from the action/move just resolved
 * 7. subskill unlocks
 * 8. quest objective/ready events for what changed
 */
function resolveDue(ctx: Ctx): void {
  const before = questSnapshot(ctx.state, ctx.content);
  const from = ctx.events.length;
  expireBuffs(ctx);
  for (const plot of ripenDue(ctx)) {
    const a = ctx.state.activeAction;
    if (a?.kind === "action" && a.target?.plot === plot) stop(ctx, { action: a.id, plot }, "done");
  }
  completeHandSteps(ctx);
  const a = ctx.state.activeAction;
  if (a && a.startedAt + a.duration <= ctx.state.tick) completeActive(ctx);
  driveHands(ctx);
  trackQuestEvents(ctx, ctx.events.slice(from));
  refreshUnlocks(ctx);
  emitQuestTransitions(ctx, before);
}

function advanceCtx(ctx: Ctx, ticks: number): void {
  driveHands(ctx);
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
  driveHands(ctx);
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
