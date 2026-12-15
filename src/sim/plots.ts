/**
 * Plots: fields, garden plots and orchards worked through a crop cycle (see specs/plots).
 * Growth runs on absolute ticks (`readyAt`), so it advances in the background and offline.
 */
import type { Content } from "../content/loader.ts";
import type { PlotStep } from "../content/schema.ts";
import { computeAttributes } from "./attributes.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { addItem, freeCount, removeItem } from "./inventory.ts";
import { nextFloat, nextInt } from "./rng.ts";
import { emit, type Ctx } from "./skills.ts";
import type { ActionTarget, GameState, PlotStage, PlotState, Rejection } from "./types.ts";

/** The stages a plot may be in for each step. */
export const STEP_STAGES: Record<PlotStep, readonly PlotStage[]> = {
  prepare: ["unprepared"],
  sow: ["prepared"],
  tend: ["growing"],
  harvest: ["ready"],
  clear: ["growing", "ready"],
};

/** The main step that works a plot in each stage (clearing is offered alongside). */
export const STAGE_STEP: Record<PlotStage, Exclude<PlotStep, "clear">> = {
  unprepared: "prepare",
  prepared: "sow",
  growing: "tend",
  ready: "harvest",
};

export function emptyPlot(): PlotState {
  return { stage: "unprepared", crop: null, sownAt: null, readyAt: null, hand: null };
}

export function sortedPlotIds(state: GameState): string[] {
  return Object.keys(state.plots).sort();
}

export interface PlotLock {
  locked: boolean;
  requirements: LeafResult[];
}

export function plotLock(state: GameState, content: Content, plotId: string): PlotLock {
  const r = evaluateCondition(content.plots[plotId]?.unlock, state, content);
  return { locked: !r.met, requirements: r.leaves };
}

/** Crops that grow in plots of the given kind, in content order. */
export function cropsForKind(content: Content, kindId: string): string[] {
  return content.cropOrder.filter((id) => content.crops[id]!.kind === kindId);
}

/** Growth duration in ticks if the crop were sown in this plot now (see specs/plots "Growth duration"). */
export function growTicks(state: GameState, content: Content, plotId: string, cropId: string, attrs = computeAttributes(state, content)): number {
  const kind = content.plotKinds[content.plots[plotId]!.kind]!;
  const crop = content.crops[cropId]!;
  const level = state.subskills[kind.subskill]?.level ?? 0;
  const divisor = 1 + (attrs[kind.growthAttribute] ?? 0) + level * kind.growthPerLevel;
  return Math.max(1, Math.round(crop.growTicks / Math.max(divisor, 0.01)));
}

/** Why a player-started plot step can't start (null when it can). */
export function checkPlotStep(state: GameState, content: Content, actionId: string, target: Partial<ActionTarget>): Rejection | null {
  const action = content.actions[actionId];
  const step = action?.plotStep;
  if (!action || !step) return { code: "unknown" };
  if (!target.plot) return { code: "needsTarget" };
  const def = content.plots[target.plot];
  if (!def) return { code: "noPlot" };
  if ((content.plotKinds[def.kind]!.steps[step] ?? null) !== actionId) return { code: "notHere" };
  if (def.location !== state.location) return { code: "notHere" };
  const lock = plotLock(state, content, target.plot);
  const own = evaluateCondition(action.unlock, state, content);
  if (lock.locked || !own.met) return { code: "locked", requirements: [...lock.requirements, ...own.leaves] };
  const ps = state.plots[target.plot]!;
  if (ps.hand) return { code: "handBusy" };
  if (!STEP_STAGES[step].includes(ps.stage)) return { code: "wrongStage" };
  if (step === "sow") {
    if (!target.crop) return { code: "needsTarget" };
    const crop = content.crops[target.crop];
    if (!crop || crop.kind !== def.kind) return { code: "wrongCrop" };
    if (freeCount(state, crop.plant.item) < crop.plant.count) return { code: "noSeeds" };
  }
  return null;
}

/** Makes a plot grow the crop from the current tick. Planting items must already be consumed. */
export function startGrowing(ctx: Ctx, plotId: string, cropId: string): void {
  const ps = ctx.state.plots[plotId]!;
  ps.stage = "growing";
  ps.crop = cropId;
  ps.sownAt = ctx.state.tick;
  ps.readyAt = ctx.state.tick + growTicks(ctx.state, ctx.content, plotId, cropId);
}

function ripen(ctx: Ctx, plotId: string): void {
  const ps = ctx.state.plots[plotId]!;
  ps.stage = "ready";
  emit(ctx, { type: "cropReady", plot: plotId, crop: ps.crop! });
}

/** Every growing plot whose ready tick has come becomes ready. Returns the ripened plot ids. */
export function ripenDue(ctx: Ctx): string[] {
  const ripened: string[] = [];
  for (const id of sortedPlotIds(ctx.state)) {
    const ps = ctx.state.plots[id]!;
    if (ps.stage === "growing" && ps.readyAt !== null && ps.readyAt <= ctx.state.tick) {
      ripen(ctx, id);
      ripened.push(id);
    }
  }
  return ripened;
}

/** Earliest ready tick of any growing plot. */
export function nextRipeTick(state: GameState): number | undefined {
  let next: number | undefined;
  for (const ps of Object.values(state.plots)) {
    if (ps.stage === "growing" && ps.readyAt !== null && (next === undefined || ps.readyAt < next)) next = ps.readyAt;
  }
  return next;
}

/**
 * Rolls a ready plot's yields, pays the tithe and grants the kept items. Annual plots return to
 * unprepared; perennial plots start growing the same crop again.
 */
export function harvestPlot(ctx: Ctx, plotId: string): void {
  const { state, content } = ctx;
  const ps = state.plots[plotId]!;
  const kind = content.plotKinds[content.plots[plotId]!.kind]!;
  const cropId = ps.crop!;
  const crop = content.crops[cropId]!;
  const yieldBonus = computeAttributes(state, content)[kind.yieldAttribute] ?? 0;
  const kept: Record<string, number> = {};
  const taken: Record<string, number> = {};
  let tithed = false;
  for (const entry of crop.yields) {
    if (nextFloat(state.rng) >= entry.chance) continue;
    const qty = Math.floor(nextInt(state.rng, entry.min, entry.max) * (1 + yieldBonus) + 1e-9);
    if (qty <= 0) continue;
    if (kind.tithed && entry.tithed) {
      tithed = true;
      // The epsilon keeps 30 × (1 − 0.9) = 2.999… from flooring to 2.
      const keep = Math.floor(qty * (1 - content.game.harvestTithe) + 1e-9);
      kept[entry.item] = (kept[entry.item] ?? 0) + keep;
      taken[entry.item] = (taken[entry.item] ?? 0) + (qty - keep);
    } else {
      kept[entry.item] = (kept[entry.item] ?? 0) + qty;
    }
  }
  if (tithed) {
    const titheKept: Record<string, number> = {};
    for (const item of Object.keys(taken)) titheKept[item] = kept[item] ?? 0;
    emit(ctx, { type: "tithePaid", plot: plotId, taken, kept: titheKept });
  }
  for (const [item, n] of Object.entries(kept)) addItem(ctx, item, n);
  if (kind.perennial) {
    startGrowing(ctx, plotId, cropId);
  } else {
    ps.stage = "unprepared";
    ps.crop = null;
    ps.sownAt = null;
    ps.readyAt = null;
  }
}

/** What happened when a player's plot step succeeded. */
export type StepOutcome = "done" | "continue" | "locked";

/** Applies a successful player plot step to its plot. */
export function applyPlotStep(ctx: Ctx, actionId: string, target: ActionTarget): StepOutcome {
  const { state, content } = ctx;
  const step = content.actions[actionId]!.plotStep!;
  const ps = state.plots[target.plot]!;
  const kind = content.plotKinds[content.plots[target.plot]!.kind]!;
  switch (step) {
    case "prepare":
      ps.stage = "prepared";
      return "done";
    case "sow": {
      const crop = content.crops[target.crop!]!;
      if (freeCount(state, crop.plant.item) < crop.plant.count) return "locked";
      removeItem(state, crop.plant.item, crop.plant.count);
      startGrowing(ctx, target.plot, crop.id);
      emit(ctx, { type: "cropSown", plot: target.plot, crop: crop.id });
      return "done";
    }
    case "tend":
      ps.readyAt = Math.max(state.tick, ps.readyAt! - kind.tendTicks);
      if (ps.readyAt <= state.tick) {
        ripen(ctx, target.plot);
        return "done";
      }
      return "continue";
    case "harvest":
      harvestPlot(ctx, target.plot);
      return "done";
    case "clear": {
      const crop = ps.crop!;
      ps.stage = "unprepared";
      ps.crop = null;
      ps.sownAt = null;
      ps.readyAt = null;
      emit(ctx, { type: "plotCleared", plot: target.plot, crop });
      return "done";
    }
  }
}

// ---------- reporting ----------

export interface PlotStatus {
  plot: string;
  kind: string;
  locked: boolean;
  requirements: LeafResult[];
  stage: PlotStage;
  /** The action for the plot's current step. */
  stepAction: string;
  /** The action that clears the planted crop, when the kind has one and something is planted. */
  clearAction: string | null;
  crop: string | null;
  /** Growth timing for growing and ready plots. */
  growth: { elapsed: number; remaining: number; total: number } | null;
  hand: { crop: string; step: "prepare" | "sow" | "harvest" | null; fraction: number; idle: boolean } | null;
}

export function plotStatus(state: GameState, content: Content, plotId: string): PlotStatus {
  const def = content.plots[plotId]!;
  const kind = content.plotKinds[def.kind]!;
  const ps = state.plots[plotId] ?? emptyPlot();
  const lock = plotLock(state, content, plotId);
  let growth: PlotStatus["growth"] = null;
  if ((ps.stage === "growing" || ps.stage === "ready") && ps.sownAt !== null && ps.readyAt !== null) {
    const total = Math.max(1, ps.readyAt - ps.sownAt);
    const elapsed = Math.min(total, Math.max(0, state.tick - ps.sownAt));
    growth = { elapsed, remaining: Math.max(0, ps.readyAt - state.tick), total };
  }
  let hand: PlotStatus["hand"] = null;
  if (ps.hand) {
    const h = ps.hand;
    const fraction = h.until === null ? 0 : Math.min(1, Math.max(0, (state.tick - h.startedAt) / Math.max(1, h.until - h.startedAt)));
    hand = { crop: h.crop, step: h.step, fraction, idle: h.idle };
  }
  return {
    plot: plotId,
    kind: def.kind,
    locked: lock.locked,
    requirements: lock.requirements,
    stage: ps.stage,
    stepAction: kind.steps[STAGE_STEP[ps.stage]],
    clearAction: kind.steps.clear && STEP_STAGES.clear.includes(ps.stage) ? kind.steps.clear : null,
    crop: ps.crop,
    growth,
    hand,
  };
}

/** Status of every plot at a location, in content order. */
export function plotsAt(state: GameState, content: Content, location: string): PlotStatus[] {
  return content.plotOrder.filter((id) => content.plots[id]!.location === location).map((id) => plotStatus(state, content, id));
}

export interface SowOption {
  crop: string;
  plantItem: string;
  plantCount: number;
  /** Free planting items the player owns. */
  owned: number;
  affordable: boolean;
}

/** The crops that can be sown in a plot, with the planting items the player owns. */
export function sowOptions(state: GameState, content: Content, plotId: string): SowOption[] {
  const def = content.plots[plotId]!;
  return cropsForKind(content, def.kind).map((crop) => {
    const plant = content.crops[crop]!.plant;
    const owned = freeCount(state, plant.item);
    return { crop, plantItem: plant.item, plantCount: plant.count, owned, affordable: owned >= plant.count };
  });
}
