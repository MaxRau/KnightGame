/** XP, levels, level rewards, unlocking and completion progress (see specs/skills). */
import type { Content } from "../content/loader.ts";
import { evaluateCondition } from "./conditions.ts";
import type { DialogueReply, GameEvent, GameEventBody, GameState } from "./types.ts";

export const MAX_LEVEL = 7;

/** Mutable working context used inside dispatch/advance. */
export interface Ctx {
  content: Content;
  state: GameState;
  events: GameEvent[];
  /** Set by dialogue commands: where the conversation continues. */
  reply?: DialogueReply;
}

export function emit(ctx: Ctx, event: GameEventBody): void {
  ctx.events.push({ tick: ctx.state.tick, ...event });
}

export function thresholdsFor(content: Content, subskill: string): number[] {
  return content.subskills[subskill]?.xpThresholds ?? content.xp.thresholds;
}

/** Highest level whose cumulative threshold the XP meets (0..7). */
export function levelForXp(thresholds: number[], xp: number): number {
  let level = 0;
  for (const t of thresholds) if (xp >= t) level++;
  return Math.min(level, MAX_LEVEL);
}

export function setFlag(ctx: Ctx, flag: string): void {
  if (ctx.state.flags[flag]) return;
  ctx.state.flags[flag] = true;
  emit(ctx, { type: "flagSet", flag });
}

/** Adds XP to an unlocked subskill, emitting XP/level-up events and applying flag rewards. */
export function gainXp(ctx: Ctx, subskill: string, amount: number): void {
  const s = ctx.state.subskills[subskill];
  if (!s || !s.unlocked || amount <= 0) return;
  s.xp += amount;
  emit(ctx, { type: "xpGained", subskill, amount });
  const newLevel = levelForXp(thresholdsFor(ctx.content, subskill), s.xp);
  for (let level = s.level + 1; level <= newLevel; level++) {
    s.level = level;
    emit(ctx, { type: "levelUp", subskill, level });
    const reward = ctx.content.subskills[subskill]?.rewards.find((r) => r.level === level);
    for (const eff of reward?.effects ?? []) if (eff.type === "flag") setFlag(ctx, eff.flag);
  }
}

/** Unlocks a subskill at level 0 regardless of its own condition (a quest reward). */
export function unlockSubskill(ctx: Ctx, subskill: string): void {
  const s = ctx.state.subskills[subskill];
  if (!s || s.unlocked) return;
  s.unlocked = true;
  emit(ctx, { type: "subskillUnlocked", subskill });
}

/** Unlocks every locked subskill whose condition now holds, until nothing changes. */
export function refreshUnlocks(ctx: Ctx, silent = false): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of Object.keys(ctx.content.subskills).sort()) {
      const s = ctx.state.subskills[id];
      if (!s || s.unlocked) continue;
      if (evaluateCondition(ctx.content.subskills[id]!.unlock, ctx.state, ctx.content).met) {
        s.unlocked = true;
        changed = true;
        if (!silent) emit(ctx, { type: "subskillUnlocked", subskill: id });
      }
    }
  }
}

export interface SubskillXp {
  level: number;
  xp: number;
  /** Cumulative XP of the current level's threshold (0 at level 0). */
  floor: number;
  /** Cumulative XP needed for the next level; null at MAX_LEVEL. */
  next: number | null;
  /** Progress from floor to next (1 at MAX_LEVEL). */
  fraction: number;
}

export function subskillXp(state: GameState, content: Content, subskill: string): SubskillXp {
  const s = state.subskills[subskill] ?? { xp: 0, level: 0, unlocked: false };
  const thresholds = thresholdsFor(content, subskill);
  const floor = s.level > 0 ? (thresholds[s.level - 1] ?? 0) : 0;
  const next = s.level >= MAX_LEVEL ? null : (thresholds[s.level] ?? null);
  const fraction = next === null ? 1 : Math.max(0, Math.min(1, (s.xp - floor) / (next - floor)));
  return { level: s.level, xp: s.xp, floor, next, fraction };
}

export interface Progress {
  earned: number;
  max: number;
  fraction: number;
}

export interface SkillProgress {
  overall: Progress;
  categories: Record<string, Progress>;
  skills: Record<string, Progress & { discovered: boolean }>;
}

function progress(earned: number, max: number): Progress {
  return { earned, max, fraction: max === 0 ? 0 : earned / max };
}

/** Completion = sum of levels / sum of max levels, over unlocked subskills only. */
export function skillProgress(state: GameState, content: Content): SkillProgress {
  const skills: SkillProgress["skills"] = {};
  const cat: Record<string, { earned: number; max: number }> = {};
  let earned = 0;
  let max = 0;
  for (const id of content.categoryOrder) cat[id] = { earned: 0, max: 0 };
  for (const skillId of Object.keys(content.skills).sort()) {
    const skill = content.skills[skillId]!;
    let e = 0;
    let m = 0;
    for (const sub of skill.subskills) {
      const s = state.subskills[sub.id];
      if (!s?.unlocked) continue;
      e += s.level;
      m += MAX_LEVEL;
    }
    skills[skillId] = { ...progress(e, m), discovered: m > 0 };
    const c = (cat[skill.category] ??= { earned: 0, max: 0 });
    c.earned += e;
    c.max += m;
    earned += e;
    max += m;
  }
  const categories: Record<string, Progress> = {};
  for (const [id, c] of Object.entries(cat)) categories[id] = progress(c.earned, c.max);
  return { overall: progress(earned, max), categories, skills };
}
