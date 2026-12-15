/** Quest objective labels (see specs/quests "Quest definition"): content overrides or catalog templates. */
import type { Content } from "../content/loader.ts";
import { evaluateCondition } from "../sim/conditions.ts";
import type { GameState } from "../sim/types.ts";
import { requirementLabels } from "./conditions.ts";
import type { Text } from "./text.ts";

export function objectiveLabel(content: Content, text: Text, quest: string, index: number, state?: GameState): string {
  const obj = content.quests[quest]?.objectives[index];
  if (!obj) return text.t("text.missing");
  if (obj.label) return obj.label;
  switch (obj.type) {
    case "item":
      return text.name("item", obj.item);
    case "action":
      return obj.location
        ? text.t("quest.objective.actionAt", { action: text.name("action", obj.action), location: text.name("location", obj.location) })
        : text.name("action", obj.action);
    case "visit":
      return text.t("quest.objective.visit", { location: text.name("location", obj.location) });
    case "condition": {
      const leaves = state ? evaluateCondition(obj.condition, state, content).leaves : [];
      return requirementLabels(leaves, text).map((l) => l.label).join(text.t("quest.objective.and"));
    }
  }
}
