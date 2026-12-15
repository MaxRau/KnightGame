/**
 * Quests (see specs/quests): derived status, objective progress, the counters that can't be
 * derived, and the events reported when progress changes. Starting and turning in happen
 * through dialogue effects (dialogue.ts); abandoning is a command.
 */
import type { QuestLeafStatus } from "../content/condition.ts";
import type { Content } from "../content/loader.ts";
import type { QuestObjective } from "../content/schema.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { freeCount } from "./inventory.ts";
import { findRoute } from "./locations.ts";
import { npcPresentAt, talkAvailability } from "./npcs.ts";
import { emit, type Ctx } from "./skills.ts";
import type { GameEvent, GameState, QuestState, Rejection } from "./types.ts";

export type QuestStatus = "locked" | "available" | "active" | "ready" | "completed";

export interface ObjectiveProgress {
  current: number;
  required: number;
  met: boolean;
  /** For condition objectives: the condition's leaves. */
  requirements?: LeafResult[];
}

/** Quests whose status is being derived, so a quest leaf that refers back to one reads as unmet. */
const deriving = new Set<string>();

export function objectiveProgress(state: GameState, content: Content, quest: string, index: number): ObjectiveProgress {
  const obj = content.quests[quest]!.objectives[index]!;
  const entry = state.quests[quest];
  switch (obj.type) {
    case "item": {
      const have = freeCount(state, obj.item);
      return { current: Math.min(have, obj.count), required: obj.count, met: have >= obj.count };
    }
    case "action": {
      const done = Math.min(entry?.counts[index] ?? 0, obj.count);
      return { current: done, required: obj.count, met: done >= obj.count };
    }
    case "visit": {
      const been = entry?.visited[index] === true;
      return { current: been ? 1 : 0, required: 1, met: been };
    }
    case "condition": {
      const r = evaluateCondition(obj.condition, state, content);
      return { current: r.met ? 1 : 0, required: 1, met: r.met, requirements: r.leaves };
    }
  }
}

function allObjectivesMet(state: GameState, content: Content, quest: string): boolean {
  return content.quests[quest]!.objectives.every((_, i) => objectiveProgress(state, content, quest, i).met);
}

export function questStatus(state: GameState, content: Content, quest: string): QuestStatus {
  const def = content.quests[quest];
  if (!def || deriving.has(quest)) return "locked";
  deriving.add(quest);
  try {
    const entry = state.quests[quest];
    if (entry?.status === "completed") return "completed";
    if (entry) return allObjectivesMet(state, content, quest) ? "ready" : "active";
    return evaluateCondition(def.offer, state, content).met ? "available" : "locked";
  } finally {
    deriving.delete(quest);
  }
}

/** Whether a `quest` condition leaf holds: `active` also holds while ready. */
export function questLeafHolds(state: GameState, content: Content, quest: string, status: QuestLeafStatus): boolean {
  const s = questStatus(state, content, quest);
  return s === status || (status === "active" && s === "ready");
}

export function turnInNpc(content: Content, quest: string): string {
  const def = content.quests[quest]!;
  return def.turnIn.npc ?? def.giver;
}

function freshQuest(state: GameState, content: Content, quest: string): QuestState {
  const n = content.quests[quest]!.objectives.length;
  return { status: "active", startedAt: state.tick, counts: Array<number>(n).fill(0), visited: Array<boolean>(n).fill(false) };
}

/** Starts an available quest (callers check availability first). */
export function startQuest(ctx: Ctx, quest: string): void {
  ctx.state.quests[quest] = freshQuest(ctx.state, ctx.content, quest);
  emit(ctx, { type: "questStarted", quest });
}

/** Abandons an active or ready quest: it returns to available with its progress reset. */
export function abandonQuest(ctx: Ctx, quest: string): Rejection | null {
  if (!ctx.content.quests[quest]) return { code: "unknown" };
  if (ctx.state.quests[quest]?.status !== "active") return { code: "questNotActive" };
  delete ctx.state.quests[quest];
  emit(ctx, { type: "questAbandoned", quest });
  return null;
}

function actionCounts(obj: QuestObjective & { type: "action" }, event: GameEvent, location: string): boolean {
  return event.type === "actionCompleted" && event.success && event.action === obj.action && (obj.location === undefined || obj.location === location);
}

/**
 * Updates action and visit counters of active quests from resolved events. Hired hands don't
 * emit actionCompleted, so their work never counts.
 */
export function trackQuestEvents(ctx: Ctx, events: readonly GameEvent[]): void {
  const { state, content } = ctx;
  for (const event of events) {
    if (event.type !== "actionCompleted" && event.type !== "locationEntered") continue;
    for (const [quest, entry] of Object.entries(state.quests)) {
      if (entry.status !== "active") continue;
      content.quests[quest]?.objectives.forEach((obj, i) => {
        if (obj.type === "action" && actionCounts(obj, event, state.location)) entry.counts[i] = Math.min(obj.count, (entry.counts[i] ?? 0) + 1);
        else if (obj.type === "visit" && event.type === "locationEntered" && event.location === obj.location) entry.visited[i] = true;
      });
    }
  }
}

/** Which objectives of each started, uncompleted quest are met; compared to report changes. */
export type QuestSnapshot = Record<string, boolean[]>;

export function questSnapshot(state: GameState, content: Content): QuestSnapshot {
  const out: QuestSnapshot = {};
  for (const [quest, entry] of Object.entries(state.quests)) {
    const def = content.quests[quest];
    if (entry.status !== "active" || !def) continue;
    out[quest] = def.objectives.map((_, i) => objectiveProgress(state, content, quest, i).met);
  }
  return out;
}

/**
 * Emits questObjectiveMet / questReady for what changed since `before`. A quest that becomes
 * ready reports only that; one that falls back and recovers reports ready again.
 */
export function emitQuestTransitions(ctx: Ctx, before: QuestSnapshot): void {
  const after = questSnapshot(ctx.state, ctx.content);
  for (const [quest, met] of Object.entries(after)) {
    const prev = before[quest];
    const ready = met.every(Boolean);
    if (ready) {
      if (!prev || !prev.every(Boolean)) emit(ctx, { type: "questReady", quest });
      continue;
    }
    if (!prev) continue;
    met.forEach((m, i) => {
      if (m && !prev[i]) emit(ctx, { type: "questObjectiveMet", quest, objective: i });
    });
  }
}

export interface QuestReport {
  quest: string;
  status: QuestStatus;
  /** Empty for locked and available quests. */
  objectives: ObjectiveProgress[];
}

/** Every quest's status, with objective progress for started ones, in content order. */
export function queryQuests(state: GameState, content: Content): QuestReport[] {
  return content.questOrder.map((quest) => {
    const status = questStatus(state, content, quest);
    const started = status === "active" || status === "ready" || status === "completed";
    const objectives = started && status !== "completed"
      ? content.quests[quest]!.objectives.map((_, i) => objectiveProgress(state, content, quest, i))
      : started
        ? content.quests[quest]!.objectives.map((o) => {
            const required = o.type === "item" || o.type === "action" ? o.count : 1;
            return { current: required, required, met: true };
          })
        : [];
    return { quest, status, objectives };
  });
}

export type TurnInRoute =
  | { ok: true; location: string; npc: string; node: string; travelTicks: number }
  | { ok: false; reason: "notReady" | "npcLocked" | "unreachable" };

/**
 * Where to turn a quest in: among visited locations where the turn-in NPC is present, the one
 * with the cheapest fast-travel route (the current location first).
 */
export function turnInRoute(state: GameState, content: Content, quest: string): TurnInRoute {
  if (questStatus(state, content, quest) !== "ready") return { ok: false, reason: "notReady" };
  const npc = turnInNpc(content, quest);
  const node = content.quests[quest]!.turnIn.node;
  if (talkAvailability(state, content, npc).locked) return { ok: false, reason: "npcLocked" };
  if (npcPresentAt(state, content, npc, state.location)) return { ok: true, location: state.location, npc, node, travelTicks: 0 };
  let best: { location: string; ticks: number } | null = null;
  for (const location of Object.keys(content.locations).sort()) {
    if (location === state.location || !npcPresentAt(state, content, npc, location)) continue;
    const route = findRoute(state, content, location);
    if (route && (!best || route.totalTicks < best.ticks)) best = { location, ticks: route.totalTicks };
  }
  return best ? { ok: true, location: best.location, npc, node, travelTicks: best.ticks } : { ok: false, reason: "unreachable" };
}
