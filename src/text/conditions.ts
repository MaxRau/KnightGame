/** Human-readable condition labels, built from catalog templates and display names only. */
import type { ConditionLeaf } from "../content/condition.ts";
import type { LeafResult } from "../sim/conditions.ts";
import type { Text } from "./text.ts";

export function leafLabel(leaf: ConditionLeaf, text: Text): string {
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
