/** NPCs: presence at locations, talk locks, met status and rapport (see specs/npcs). */
import type { Content } from "../content/loader.ts";
import { affinityTier, npcAffinity, RAPPORT_MAX, RAPPORT_MIN, type AffinityTier } from "./affinity.ts";
import { computeAttributes } from "./attributes.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { emit, type Ctx } from "./skills.ts";
import type { GameState, NpcState } from "./types.ts";

export function emptyNpc(): NpcState {
  return { met: false, rapport: 0, usedOptions: [] };
}

/** Whether a location lists the NPC and its presence condition holds there. */
export function npcPresentAt(state: GameState, content: Content, npc: string, location: string): boolean {
  const entry = content.locations[location]?.npcs.find((n) => n.npc === npc);
  return !!entry && evaluateCondition(entry.presence, state, content).met;
}

export interface TalkAvailability {
  locked: boolean;
  requirements: LeafResult[];
}

export function talkAvailability(state: GameState, content: Content, npc: string): TalkAvailability {
  const r = evaluateCondition(content.npcs[npc]?.talk, state, content);
  return { locked: !r.met, requirements: r.leaves };
}

export interface PresentNpc extends TalkAvailability {
  npc: string;
  met: boolean;
  affinity: number;
  tier: AffinityTier;
}

/** The NPCs present at the current location, in the location's listed order. */
export function presentNpcs(state: GameState, content: Content): PresentNpc[] {
  const attrs = computeAttributes(state, content);
  return (content.locations[state.location]?.npcs ?? [])
    .filter((n) => npcPresentAt(state, content, n.npc, state.location))
    .map(({ npc }) => {
      const affinity = npcAffinity(state, content, npc, attrs);
      return { npc, met: state.npcs[npc]?.met === true, affinity, tier: affinityTier(affinity), ...talkAvailability(state, content, npc) };
    });
}

/** Marks an NPC met, emitting the event only the first time. */
export function meet(ctx: Ctx, npc: string): void {
  const s = (ctx.state.npcs[npc] ??= emptyNpc());
  if (s.met) return;
  s.met = true;
  emit(ctx, { type: "npcMet", npc });
}

/** Changes rapport within its bounds; the event reports the change actually applied. */
export function changeRapport(ctx: Ctx, npc: string, amount: number): void {
  const s = (ctx.state.npcs[npc] ??= emptyNpc());
  const next = Math.max(RAPPORT_MIN, Math.min(RAPPORT_MAX, s.rapport + amount));
  const applied = next - s.rapport;
  if (applied === 0) return;
  s.rapport = next;
  emit(ctx, { type: "rapportChanged", npc, amount: applied });
}
