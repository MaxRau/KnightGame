/** The repeating action loop: duration, success, XP and drops (see specs/actions). */
import type { Content } from "../content/loader.ts";
import { computeAttributes } from "./attributes.ts";
import { addCoins, addItem } from "./inventory.ts";
import { actionAvailability, exitAvailability, exitFrom } from "./locations.ts";
import { nextFloat, nextInt } from "./rng.ts";
import { emit, gainXp, refreshUnlocks, type Ctx } from "./skills.ts";
import type { GameState, StopReason } from "./types.ts";

function weighted(weights: Record<string, number>, attrs: Record<string, number>): number {
  let sum = 0;
  for (const [a, w] of Object.entries(weights)) sum += w * (attrs[a] ?? 0);
  return sum;
}

function primaryLevel(state: GameState, content: Content, actionId: string): number {
  const sub = content.actions[actionId]?.subskill;
  return sub ? (state.subskills[sub]?.level ?? 0) : 0;
}

/** baseTicks / (1 + Σ weight × attribute + level × perLevel), rounded, minimum 1 tick. */
export function actionDuration(state: GameState, content: Content, actionId: string): number {
  const action = content.actions[actionId]!;
  const attrs = computeAttributes(state, content);
  const { baseTicks, speedFrom, perSubskillLevel } = action.duration;
  const divisor = 1 + weighted(speedFrom, attrs) + primaryLevel(state, content, actionId) * perSubskillLevel;
  return Math.max(1, Math.round(baseTicks / Math.max(divisor, 0.01)));
}

/** clamp(base + Σ weight × attribute + level × perLevel, min, max). */
export function successChance(state: GameState, content: Content, actionId: string): number {
  const action = content.actions[actionId]!;
  const attrs = computeAttributes(state, content);
  const { base, from, perSubskillLevel, min, max } = action.success;
  const raw = base + weighted(from, attrs) + primaryLevel(state, content, actionId) * perSubskillLevel;
  return Math.min(max, Math.max(min, raw));
}

export function beginActionLoop(ctx: Ctx, actionId: string): void {
  ctx.state.activeAction = { kind: "action", id: actionId, startedAt: ctx.state.tick, duration: actionDuration(ctx.state, ctx.content, actionId) };
}

export function beginMove(ctx: Ctx, to: string, travelTicks: number): void {
  ctx.state.activeAction = { kind: "move", to, startedAt: ctx.state.tick, duration: travelTicks };
}

function stop(ctx: Ctx, what: { action: string } | { to: string }, reason: StopReason): void {
  ctx.state.activeAction = null;
  ctx.state.travelQueue = [];
  emit(ctx, { type: "actionStopped", ...what, reason });
}

/** Resolves the active action/move completing at the current tick. */
export function completeActive(ctx: Ctx): void {
  const active = ctx.state.activeAction;
  if (!active) return;
  const { state, content } = ctx;

  if (active.kind === "move") {
    state.location = active.to;
    if (!state.visited.includes(active.to)) state.visited = [...state.visited, active.to].sort();
    state.activeAction = null;
    emit(ctx, { type: "locationEntered", location: active.to });
    refreshUnlocks(ctx);
    const next = state.travelQueue.shift();
    if (next !== undefined) {
      const exit = exitFrom(content, state.location, next);
      if (!exit || exitAvailability(state, content, exit).locked) stop(ctx, { to: next }, "routeBlocked");
      else beginMove(ctx, next, exit.travelTicks);
    }
    return;
  }

  const action = content.actions[active.id]!;
  const success = nextFloat(state.rng) < successChance(state, content, active.id);
  emit(ctx, { type: "actionCompleted", action: active.id, success });
  for (const { subskill, amount } of action.xp) {
    gainXp(ctx, subskill, success ? amount : Math.floor(amount * content.game.failureXpFraction));
  }
  if (success) {
    for (const drop of action.drops) {
      const hit = nextFloat(state.rng) < drop.chance;
      if (!hit) continue;
      const qty = nextInt(state.rng, drop.min, drop.max);
      if ("item" in drop) addItem(ctx, drop.item, qty);
      else addCoins(ctx, qty);
    }
  } else {
    emit(ctx, { type: "actionFailed", action: active.id });
  }
  refreshUnlocks(ctx);

  const availability = actionAvailability(state, content, active.id);
  if (!availability?.offered || availability.locked) stop(ctx, { action: active.id }, "locked");
  else beginActionLoop(ctx, active.id);
}

export interface ActionProgress {
  kind: "action" | "move";
  /** Action id, or destination location id for moves. */
  id: string;
  elapsed: number;
  duration: number;
}

export function activeProgress(state: GameState): ActionProgress | null {
  const a = state.activeAction;
  if (!a) return null;
  return { kind: a.kind, id: a.kind === "action" ? a.id : a.to, elapsed: state.tick - a.startedAt, duration: a.duration };
}

export interface ActionDetails {
  durationTicks: number;
  successChance: number;
  xp: { subskill: string; amount: number }[];
  drops: { item: string | null; coins: boolean; chance: number; min: number; max: number }[];
}

/** Displayable details for an action: current duration, success chance, XP and drop table. */
export function actionDetails(state: GameState, content: Content, actionId: string): ActionDetails {
  const action = content.actions[actionId]!;
  return {
    durationTicks: actionDuration(state, content, actionId),
    successChance: successChance(state, content, actionId),
    xp: action.xp.map((x) => ({ ...x })),
    drops: action.drops.map((d) => ({ item: "item" in d ? d.item : null, coins: "coins" in d, chance: d.chance, min: d.min, max: d.max })),
  };
}
