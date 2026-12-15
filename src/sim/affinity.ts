/**
 * NPC affinity toward the player (see specs/npcs "Affinity"): computed on read, never stored.
 * Kept apart from npcs.ts so condition evaluation can use it without an import cycle.
 */
import type { Content } from "../content/loader.ts";
import { computeAttributes } from "./attributes.ts";
import type { GameState } from "./types.ts";

export const RAPPORT_MIN = -50;
export const RAPPORT_MAX = 50;
/** Each point of effective Charisma above (or below) this baseline is worth 2 affinity. */
export const CHARISMA_BASELINE = 5;
export const CHARISMA_WEIGHT = 2;

export type AffinityTier = "wary" | "cool" | "neutral" | "friendly" | "devoted";

/** Tier lower bounds, highest first. */
const TIERS: [number, AffinityTier][] = [[80, "devoted"], [60, "friendly"], [40, "neutral"], [20, "cool"], [0, "wary"]];

export function affinityTier(affinity: number): AffinityTier {
  return TIERS.find(([min]) => affinity >= min)?.[1] ?? "wary";
}

export function rapportOf(state: GameState, npc: string): number {
  return state.npcs[npc]?.rapport ?? 0;
}

/**
 * base + rapport + 2 × (Charisma − 5) + npc_affinity, clamped to 0–100. Pass `attrs` when
 * already computed; inside the engine always let it compute from the working state.
 */
export function npcAffinity(state: GameState, content: Content, npc: string, attrs?: Readonly<Record<string, number>>): number {
  const def = content.npcs[npc];
  if (!def) return 0;
  const a = attrs ?? computeAttributes(state, content);
  const raw = def.baseAffinity
    + rapportOf(state, npc)
    + CHARISMA_WEIGHT * ((a.charisma ?? CHARISMA_BASELINE) - CHARISMA_BASELINE)
    + (a.npc_affinity ?? 0);
  return Math.max(0, Math.min(100, Math.round(raw)));
}
