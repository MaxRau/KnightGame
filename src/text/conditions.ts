/** Human-readable condition labels, built from catalog templates and display names only. */
import type { RequirementLeaf } from "../content/condition.ts";
import type { LeafResult } from "../sim/conditions.ts";
import type { Text } from "./text.ts";

export function leafLabel(leaf: RequirementLeaf, text: Text): string {
  if ("coins" in leaf) return text.t("condition.coins", { amount: leaf.coins });
  if ("met" in leaf) return text.t("condition.met", { npc: text.name("npc", leaf.met) });
  if ("faction" in leaf) return text.t("condition.faction", { rank: text.name("rank", leaf.minRank), faction: text.name("faction", leaf.faction) });
  if ("reputation" in leaf) return text.t("condition.reputation", { min: leaf.min, faction: text.name("faction", leaf.reputation) });
  if ("quest" in leaf) return text.t(`condition.quest.${leaf.status}`, { quest: text.name("quest", leaf.quest) });
  if ("affinity" in leaf) return text.t("condition.affinity", { npc: text.name("npc", leaf.affinity), min: leaf.min });
  if ("subskill" in leaf) {
    const subskill = text.name("subskill", leaf.subskill);
    return leaf.minLevel === 0
      ? text.t("condition.subskillUnlocked", { subskill })
      : text.t("condition.subskill", { subskill, level: leaf.minLevel });
  }
  if ("attribute" in leaf) return text.t("condition.attribute", { attribute: text.name("attribute", leaf.attribute), min: leaf.min });
  if ("item" in leaf) return text.t("condition.item", { item: text.name("item", leaf.item), count: leaf.count });
  if ("visited" in leaf) return text.t("condition.visited", { location: text.name("location", leaf.visited) });
  if ("upgrade" in leaf) return text.t("condition.upgrade", { upgrade: text.name("upgrade", leaf.upgrade) });
  return text.t("condition.flag", { flag: text.name("flag", leaf.flag) });
}

export interface LabelledRequirement {
  label: string;
  met: boolean;
}

export function requirementLabels(results: LeafResult[], text: Text): LabelledRequirement[] {
  return results.map(({ leaf, met }) => ({ label: leafLabel(leaf, text), met }));
}
