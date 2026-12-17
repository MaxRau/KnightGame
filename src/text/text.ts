/**
 * The single text layer (see specs/game-text). All player-visible text is resolved here:
 *  - t(key, params): catalog templates from data/text/<lang>.json
 *  - name/describe/...: display-text fields of content entries
 * Nothing else may turn ids into strings.
 */
import type enCatalog from "../../data/text/en.json";
import type { Content } from "../content/loader.ts";

export type TextKey = keyof typeof enCatalog;
export type TextParams = Record<string, string | number>;

/** Content tables that carry display text, and their name field. */
export type ContentKind = "attribute" | "flag" | "category" | "skill" | "subskill" | "item" | "action" | "location" | "plotKind" | "plot" | "crop" | "upgrade" | "npc" | "quest" | "faction" | "rank";

export interface Text {
  /** The content set display text is read from. */
  readonly content: Content;
  t(key: TextKey, params?: TextParams): string;
  name(kind: ContentKind, id: string): string;
  describe(kind: ContentKind, id: string): string;
  latinName(kind: "skill", id: string): string | undefined;
  rewardLabel(subskill: string, level: number): string;
  buffLabel(item: string): string;
  /** What an NPC says at a dialogue node. */
  npcLine(npc: string, node: string): string;
  /** The player's text for a dialogue option. */
  optionText(npc: string, option: string): string;
}

export interface TextOptions {
  /** Called when text is missing; defaults to console.error. */
  onMissing?: (what: string) => void;
}

const PLACEHOLDER = /\{(\w+)\}/g;

function table(content: Content, kind: ContentKind): Record<string, Record<string, unknown>> {
  switch (kind) {
    case "attribute": return content.attributes;
    case "flag": return content.flags;
    case "category": return content.categories;
    case "skill": return content.skills;
    case "subskill": return content.subskills;
    case "item": return content.items;
    case "action": return content.actions;
    case "location": return content.locations;
    case "plotKind": return content.plotKinds;
    case "plot": return content.plots;
    case "crop": return content.crops;
    case "upgrade": return content.upgrades;
    case "npc": return content.npcs;
    case "quest": return content.quests;
    case "faction": return content.factions;
    case "rank": return content.ranks;
  }
}

export function createText(content: Content, options: TextOptions = {}): Text {
  const catalog = content.text;
  const missingText = catalog["text.missing"] ?? "…";
  const onMissing = options.onMissing ?? ((what: string) => console.error(`[text] missing ${what}`));
  const missing = (what: string) => {
    onMissing(what);
    return missingText;
  };

  const field = (kind: ContentKind, id: string, f: string): string => {
    const value = table(content, kind)[id]?.[f];
    return typeof value === "string" && value !== "" ? value : missing(`${kind} "${id}" field "${f}"`);
  };

  return {
    content,
    t(key, params = {}) {
      const template = catalog[key];
      if (template === undefined) return missing(`catalog key "${key}"`);
      return template.replace(PLACEHOLDER, (_, p: string) =>
        p in params ? String(params[p]) : missing(`param "${p}" for catalog key "${key}"`),
      );
    },
    name: (kind, id) => field(kind, id, kind === "flag" ? "label" : "name"),
    describe: (kind, id) => field(kind, id, "description"),
    latinName: (_kind, id) => content.skills[id]?.latinName,
    rewardLabel(subskill, level) {
      const reward = content.subskills[subskill]?.rewards.find((r) => r.level === level);
      return reward?.label ?? missing(`reward label for subskill "${subskill}" level ${level}`);
    },
    buffLabel(item) {
      const buff = content.items[item]?.effects?.find((e) => e.type === "buff");
      return buff && buff.type === "buff" ? buff.label : missing(`buff label for item "${item}"`);
    },
    npcLine(npc, node) {
      return content.npcNodes[npc]?.[node]?.text ?? missing(`dialogue node "${node}" of NPC "${npc}"`);
    },
    optionText(npc, option) {
      for (const node of content.npcs[npc]?.nodes ?? []) {
        const found = node.options.find((o) => o.id === option);
        if (found) return found.text;
      }
      return missing(`dialogue option "${option}" of NPC "${npc}"`);
    },
  };
}
