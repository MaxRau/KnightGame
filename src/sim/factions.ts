/**
 * Factions (see specs/factions): reputation, joining and promotion through dialogue, rank
 * rewards, and the faction query. Ranks are indices into the faction's rank list.
 */
import type { Content } from "../content/loader.ts";
import type { RewardEffect } from "../content/schema.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { emit, setFlag, type Ctx } from "./skills.ts";
import type { FactionState, GameState } from "./types.ts";

export function emptyFaction(): FactionState {
  return { reputation: 0, rank: null };
}

export function reputationOf(state: GameState, faction: string): number {
  return state.factions[faction]?.reputation ?? 0;
}

export function rankOf(state: GameState, faction: string): number | null {
  return state.factions[faction]?.rank ?? null;
}

/** Whether the player is a member at `minRank` or higher. */
export function holdsRank(state: GameState, content: Content, faction: string, minRank: string): boolean {
  const rank = rankOf(state, faction);
  const needed = content.ranks[minRank];
  return rank !== null && !!needed && needed.faction === faction && rank >= needed.index;
}

/** Reputation changes never take it below 0; the event reports the change applied. */
export function changeReputation(ctx: Ctx, faction: string, amount: number): void {
  const f = (ctx.state.factions[faction] ??= emptyFaction());
  const next = Math.max(0, f.reputation + amount);
  const applied = next - f.reputation;
  if (applied === 0) return;
  f.reputation = next;
  emit(ctx, { type: "reputationChanged", faction, amount: applied });
}

/** A rank's requirements: its reputation threshold (when above 0), then its condition's leaves. */
function rankRequirements(state: GameState, content: Content, faction: string, index: number): LeafResult[] {
  const rank = content.factions[faction]!.ranks[index]!;
  const out: LeafResult[] = [];
  if (rank.minReputation > 0) out.push({ leaf: { reputation: faction, min: rank.minReputation }, met: reputationOf(state, faction) >= rank.minReputation });
  out.push(...evaluateCondition(rank.condition, state, content).leaves);
  return out;
}

export interface Step {
  /** The rank joining or promotion would give. */
  rank: string;
  requirements: LeafResult[];
  allowed: boolean;
}

/** What joining needs: the join condition and the first rank's requirements. Null for members. */
export function joinStep(state: GameState, content: Content, faction: string): Step | null {
  const def = content.factions[faction];
  if (!def || rankOf(state, faction) !== null) return null;
  const join = evaluateCondition(def.join, state, content);
  const requirements = [...join.leaves, ...rankRequirements(state, content, faction, 0)];
  return { rank: def.ranks[0]!.id, requirements, allowed: join.met && requirements.every((r) => r.met) };
}

/** What the next promotion needs; null for non-members and at the top rank. */
export function promotionStep(state: GameState, content: Content, faction: string): Step | null {
  const def = content.factions[faction];
  const rank = rankOf(state, faction);
  if (!def || rank === null || rank + 1 >= def.ranks.length) return null;
  const rankDef = def.ranks[rank + 1]!;
  const reqs = rankRequirements(state, content, faction, rank + 1);
  const cond = evaluateCondition(rankDef.condition, state, content).met;
  return { rank: rankDef.id, requirements: reqs, allowed: cond && reqs.every((r) => r.met) };
}

function applyRankRewards(ctx: Ctx, rewards: readonly RewardEffect[]): void {
  // Attribute modifiers are derived from the rank held; flags are set once and stay set.
  for (const r of rewards) if (r.type === "flag") setFlag(ctx, r.flag);
}

/** Joins at the first rank (callers check joinStep first). */
export function joinFaction(ctx: Ctx, faction: string): void {
  const f = (ctx.state.factions[faction] ??= emptyFaction());
  f.rank = 0;
  const rank = ctx.content.factions[faction]!.ranks[0]!;
  emit(ctx, { type: "factionJoined", faction, rank: rank.id });
  applyRankRewards(ctx, rank.rewards);
}

/** Promotes one rank (callers check promotionStep first). */
export function advanceRank(ctx: Ctx, faction: string): void {
  const f = ctx.state.factions[faction]!;
  f.rank = f.rank! + 1;
  const rank = ctx.content.factions[faction]!.ranks[f.rank]!;
  emit(ctx, { type: "rankAdvanced", faction, rank: rank.id });
  applyRankRewards(ctx, rank.rewards);
}

/** Ranks whose rewards apply: the current rank and every rank below it. */
export function heldRanks(state: GameState, content: Content, faction: string): string[] {
  const rank = rankOf(state, faction);
  const def = content.factions[faction];
  if (rank === null || !def) return [];
  return def.ranks.slice(0, rank + 1).map((r) => r.id);
}

export interface FactionReport {
  faction: string;
  member: boolean;
  /** Current rank id; null while not a member. */
  rank: string | null;
  reputation: number;
  /** Ranks held, lowest first (their rewards apply). */
  held: string[];
  /** Joining (non-members) or the next promotion; null at the top rank. */
  next: Step | null;
}

/** Known factions: joined, with reputation above 0, or with a met member NPC; joined first. */
export function queryFactions(state: GameState, content: Content): FactionReport[] {
  const metMembers = new Set(Object.values(content.npcs).filter((n) => n.faction && state.npcs[n.id]?.met).map((n) => n.faction!));
  const reports: FactionReport[] = [];
  for (const faction of content.factionOrder) {
    const rank = rankOf(state, faction);
    const reputation = reputationOf(state, faction);
    if (rank === null && reputation <= 0 && !metMembers.has(faction)) continue;
    reports.push({
      faction,
      member: rank !== null,
      rank: rank === null ? null : content.factions[faction]!.ranks[rank]!.id,
      reputation,
      held: heldRanks(state, content, faction),
      next: rank === null ? joinStep(state, content, faction) : promotionStep(state, content, faction),
    });
  }
  return [...reports.filter((r) => r.member), ...reports.filter((r) => !r.member)];
}
