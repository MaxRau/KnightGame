/**
 * Hired hands: each runs one plot's whole crop cycle without the player (see specs/hired-hands).
 * Steps take their action's base duration; hands never tend, roll no step drops and earn no XP.
 */
import type { Content } from "../content/loader.ts";
import { computeAttributes } from "./attributes.ts";
import { freeCount, removeItem } from "./inventory.ts";
import { emptyPlot, harvestPlot, plotLock, sortedPlotIds, startGrowing } from "./plots.ts";
import { emit, type Ctx } from "./skills.ts";
import type { GameState, HandState, Rejection } from "./types.ts";

export const HAND_ATTRIBUTE = "hired_hands";

export function handCapacity(state: GameState, content: Content): number {
  return Math.max(0, Math.floor(computeAttributes(state, content)[HAND_ATTRIBUTE] ?? 0));
}

export function assignedHands(state: GameState): number {
  return Object.values(state.plots).filter((p) => p.hand !== null).length;
}

export function freeHands(state: GameState, content: Content): number {
  return Math.max(0, handCapacity(state, content) - assignedHands(state));
}

export function assignHand(ctx: Ctx, plotId: string, cropId: string): Rejection | null {
  const { state, content } = ctx;
  const def = content.plots[plotId];
  if (!def) return { code: "noPlot" };
  if (!content.plotKinds[def.kind]!.hiredHands) return { code: "noHandsHere" };
  const lock = plotLock(state, content, plotId);
  if (lock.locked) return { code: "locked", requirements: lock.requirements };
  const crop = content.crops[cropId];
  if (!crop || crop.kind !== def.kind) return { code: "wrongCrop" };
  const ps = (state.plots[plotId] ??= emptyPlot());
  if (ps.hand) {
    ps.hand.crop = cropId;
    ps.hand.idle = false;
    return null;
  }
  if (freeHands(state, content) < 1) return { code: "noFreeHands" };
  ps.hand = { crop: cropId, step: null, startedAt: state.tick, until: null, idle: false };
  const a = state.activeAction;
  if (a?.kind === "action" && a.target?.plot === plotId) state.activeAction = null;
  return null;
}

export function releaseHand(ctx: Ctx, plotId: string): Rejection | null {
  const { state, content } = ctx;
  if (!content.plots[plotId]) return { code: "noPlot" };
  const ps = state.plots[plotId];
  if (!ps?.hand) return { code: "noHand" };
  if (ps.hand.step === "sow" && ps.crop) {
    // The seeds were taken when sowing started: give them back.
    const plant = content.crops[ps.crop]!.plant;
    state.inventory[plant.item] = (state.inventory[plant.item] ?? 0) + plant.count;
    ps.crop = null;
  }
  ps.hand = null;
  return null;
}

function startStep(ctx: Ctx, plotId: string, hand: HandState, step: "prepare" | "sow" | "harvest"): void {
  const kind = ctx.content.plotKinds[ctx.content.plots[plotId]!.kind]!;
  hand.step = step;
  hand.startedAt = ctx.state.tick;
  hand.until = ctx.state.tick + ctx.content.actions[kind.steps[step]]!.duration.baseTicks;
}

/** Completes every hand step due at the current tick, in plot id order. */
export function completeHandSteps(ctx: Ctx): void {
  for (const id of sortedPlotIds(ctx.state)) {
    const ps = ctx.state.plots[id]!;
    const hand = ps.hand;
    if (!hand || hand.until === null || hand.until > ctx.state.tick) continue;
    if (hand.step === "prepare") ps.stage = "prepared";
    else if (hand.step === "sow") {
      startGrowing(ctx, id, ps.crop!);
      emit(ctx, { type: "cropSown", plot: id, crop: ps.crop! });
    } else if (hand.step === "harvest") harvestPlot(ctx, id);
    hand.step = null;
    hand.until = null;
  }
}

/** Starts the next step for every waiting hand that can work; idle hands without seeds notify once. */
export function driveHands(ctx: Ctx): void {
  const { state, content } = ctx;
  for (const id of sortedPlotIds(state)) {
    const ps = state.plots[id]!;
    const hand = ps.hand;
    if (!hand || hand.step !== null) continue;
    if (ps.stage === "unprepared") startStep(ctx, id, hand, "prepare");
    else if (ps.stage === "ready") startStep(ctx, id, hand, "harvest");
    else if (ps.stage === "prepared") {
      const crop = content.crops[hand.crop]!;
      if (freeCount(state, crop.plant.item) >= crop.plant.count) {
        removeItem(state, crop.plant.item, crop.plant.count);
        ps.crop = crop.id;
        hand.idle = false;
        startStep(ctx, id, hand, "sow");
      } else if (!hand.idle) {
        hand.idle = true;
        emit(ctx, { type: "handIdle", plot: id, crop: hand.crop });
      }
    }
  }
}

/** Earliest completion tick of any hand step in progress. */
export function nextHandTick(state: GameState): number | undefined {
  let next: number | undefined;
  for (const ps of Object.values(state.plots)) {
    const u = ps.hand?.until;
    if (u !== null && u !== undefined && (next === undefined || u < next)) next = u;
  }
  return next;
}
