/** Evaluation of the shared condition tree against game state (see specs/conditions). */
import type { Condition, ConditionLeaf, RequirementLeaf } from "../content/condition.ts";
import type { Content } from "../content/loader.ts";
import { npcAffinity } from "./affinity.ts";
import { computeAttributes } from "./attributes.ts";
import { holdsRank, reputationOf } from "./factions.ts";
import { questLeafHolds } from "./quests.ts";
import type { GameState } from "./types.ts";

export interface LeafResult {
  leaf: RequirementLeaf;
  met: boolean;
}

export interface ConditionResult {
  met: boolean;
  /** Every leaf in tree order, with whether it individually holds. */
  leaves: LeafResult[];
}

export function evaluateCondition(cond: Condition | undefined, state: GameState, content: Content): ConditionResult {
  if (!cond) return { met: true, leaves: [] };
  let attrs: Record<string, number> | undefined;
  const leaves: LeafResult[] = [];

  const leafMet = (leaf: ConditionLeaf): boolean => {
    if ("subskill" in leaf) {
      const s = state.subskills[leaf.subskill];
      return !!s && s.unlocked && s.level >= leaf.minLevel;
    }
    if ("attribute" in leaf) {
      attrs ??= computeAttributes(state, content);
      return (attrs[leaf.attribute] ?? 0) >= leaf.min;
    }
    if ("item" in leaf) return (state.inventory[leaf.item] ?? 0) >= leaf.count;
    if ("visited" in leaf) return state.visited.includes(leaf.visited);
    if ("upgrade" in leaf) return state.upgrades[leaf.upgrade] === true;
    if ("met" in leaf) return state.npcs[leaf.met]?.met === true;
    if ("affinity" in leaf) {
      attrs ??= computeAttributes(state, content);
      return npcAffinity(state, content, leaf.affinity, attrs) >= leaf.min;
    }
    if ("quest" in leaf) return questLeafHolds(state, content, leaf.quest, leaf.status);
    if ("faction" in leaf) return holdsRank(state, content, leaf.faction, leaf.minRank);
    if ("reputation" in leaf) return reputationOf(state, leaf.reputation) >= leaf.min;
    return state.flags[leaf.flag] === true;
  };

  const walk = (c: Condition): boolean => {
    if ("all" in c) return c.all.map(walk).every(Boolean);
    if ("any" in c) return c.any.map(walk).some(Boolean);
    const met = leafMet(c);
    leaves.push({ leaf: c, met });
    return met;
  };

  return { met: walk(cond), leaves };
}

export function conditionHolds(cond: Condition | undefined, state: GameState, content: Content): boolean {
  return evaluateCondition(cond, state, content).met;
}
