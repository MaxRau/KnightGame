/**
 * Turns raw JSON content files into validated, cross-referenced, frozen Content.
 * See specs/game-data.
 */
import type { z } from "zod";
import { forEachLeaf, leafKind, type Condition } from "./condition.ts";
import {
  CORE_ATTRIBUTES,
  PLOT_STEPS,
  actionSchema,
  attributeSchema,
  categorySchema,
  cropSchema,
  flagSchema,
  gameConfigSchema,
  itemSchema,
  locationSchema,
  plotKindSchema,
  plotSchema,
  plotsFileSchema,
  skillSchema,
  textCatalogSchema,
  upgradeSchema,
  xpTableSchema,
  type ActionDef,
  type AttributeDef,
  type CategoryDef,
  type CropDef,
  type FlagDef,
  type GameConfig,
  type ItemDef,
  type LocationDef,
  type PlotDef,
  type PlotKindDef,
  type SkillDef,
  type SubskillDef,
  type UpgradeDef,
  type XpTable,
} from "./schema.ts";

/** A content file as read from disk (or inlined at build time). `file` is relative to the data dir. */
export interface RawFile {
  file: string;
  data: unknown;
}

export type SubskillEntry = SubskillDef & { skill: string; category: string };

export interface Content {
  attributes: Record<string, AttributeDef>;
  /** Core attributes in canonical order, then special attributes sorted by id. */
  attributeOrder: string[];
  flags: Record<string, FlagDef>;
  xp: XpTable;
  game: GameConfig;
  categories: Record<string, CategoryDef>;
  categoryOrder: string[];
  skills: Record<string, SkillDef>;
  subskills: Record<string, SubskillEntry>;
  items: Record<string, ItemDef>;
  actions: Record<string, ActionDef>;
  locations: Record<string, LocationDef>;
  plotKinds: Record<string, PlotKindDef>;
  plots: Record<string, PlotDef>;
  /** Plot ids in content order. */
  plotOrder: string[];
  crops: Record<string, CropDef>;
  /** Crop ids in content order. */
  cropOrder: string[];
  upgrades: Record<string, UpgradeDef>;
  /** Upgrade ids in content order. */
  upgradeOrder: string[];
  /** Build action id -> the upgrade it builds. */
  upgradeByAction: Record<string, string>;
  text: Record<string, string>;
}

export class ContentError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid game content:\n  - ${issues.join("\n  - ")}`);
    this.name = "ContentError";
  }
}

type ListKind = "attributes" | "flags" | "categories" | "skills" | "items" | "actions" | "locations" | "plotKinds" | "plots" | "crops" | "upgrades";

const LIST_SCHEMAS: Record<ListKind, z.ZodType> = {
  attributes: attributeSchema,
  flags: flagSchema,
  categories: categorySchema,
  skills: skillSchema,
  items: itemSchema,
  actions: actionSchema,
  locations: locationSchema,
  plotKinds: plotKindSchema,
  plots: plotSchema,
  crops: cropSchema,
  upgrades: upgradeSchema,
};

function classify(file: string): ListKind | "xp" | "game" | "text" | "plotsFile" | null {
  const f = file.replace(/\\/g, "/");
  if (f === "attributes.json") return "attributes";
  if (f === "flags.json") return "flags";
  if (f === "categories.json") return "categories";
  if (f === "xp.json") return "xp";
  if (f === "game.json") return "game";
  if (f === "plots.json") return "plotsFile";
  if (f === "text/en.json") return "text";
  for (const dir of ["skills", "items", "actions", "locations", "crops", "upgrades"] as const) {
    if (f.startsWith(`${dir}/`) && f.endsWith(".json")) return dir;
  }
  return null;
}

function fmtPath(path: readonly PropertyKey[]): string {
  return path.map(String).join(".");
}

export function loadContent(files: RawFile[]): Content {
  const issues: string[] = [];
  const lists: Record<ListKind, { file: string; entry: { id: string } }[]> = {
    attributes: [], flags: [], categories: [], skills: [], items: [], actions: [], locations: [],
    plotKinds: [], plots: [], crops: [], upgrades: [],
  };
  let xp: XpTable | undefined;
  let game: GameConfig | undefined;
  let text: Record<string, string> | undefined;

  const addEntries = (file: string, kind: ListKind, data: unknown[]) =>
    data.forEach((raw, index) => {
      const rawId = typeof raw === "object" && raw && "id" in raw ? String((raw as { id: unknown }).id) : `#${index}`;
      const parsed = LIST_SCHEMAS[kind].safeParse(raw);
      if (!parsed.success) {
        for (const iss of parsed.error.issues) {
          issues.push(`${file}: entry "${rawId}" field "${fmtPath(iss.path)}": ${iss.message}`);
        }
        return;
      }
      lists[kind].push({ file, entry: parsed.data as { id: string } });
    });

  for (const { file, data } of [...files].sort((a, b) => a.file.localeCompare(b.file))) {
    const kind = classify(file);
    if (!kind) {
      issues.push(`${file}: unrecognised content file (expected attributes/flags/categories/xp/game/plots.json, text/en.json, or skills|items|actions|locations|crops|upgrades/*.json)`);
      continue;
    }
    if (kind === "plotsFile") {
      const parsed = plotsFileSchema.safeParse(data);
      if (!parsed.success) {
        for (const iss of parsed.error.issues) issues.push(`${file}: field "${fmtPath(iss.path)}": ${iss.message}`);
        continue;
      }
      addEntries(file, "plotKinds", parsed.data.kinds);
      addEntries(file, "plots", parsed.data.plots);
      continue;
    }
    if (kind === "xp" || kind === "game" || kind === "text") {
      const schema = kind === "xp" ? xpTableSchema : kind === "game" ? gameConfigSchema : textCatalogSchema;
      const parsed = schema.safeParse(data);
      if (!parsed.success) {
        for (const iss of parsed.error.issues) issues.push(`${file}: field "${fmtPath(iss.path)}": ${iss.message}`);
        continue;
      }
      if (kind === "xp") xp = parsed.data as XpTable;
      else if (kind === "game") game = parsed.data as GameConfig;
      else text = parsed.data as Record<string, string>;
      continue;
    }
    if (!Array.isArray(data)) {
      issues.push(`${file}: expected an array of ${kind} entries`);
      continue;
    }
    addEntries(file, kind, data);
  }

  if (!xp) issues.push("missing xp.json");
  if (!game) issues.push("missing game.json");
  if (!text) issues.push("missing text/en.json");

  // ---- index by id, detecting duplicates ----
  function index<T extends { id: string }>(kind: ListKind): Record<string, T> {
    const out: Record<string, T> = {};
    const seen: Record<string, string> = {};
    for (const { file, entry } of lists[kind]) {
      if (entry.id in seen) {
        issues.push(`duplicate ${kind} id "${entry.id}" in ${seen[entry.id]} and ${file}`);
        continue;
      }
      seen[entry.id] = file;
      out[entry.id] = entry as T;
    }
    return out;
  }
  const attributes = index<AttributeDef>("attributes");
  const flags = index<FlagDef>("flags");
  const categories = index<CategoryDef>("categories");
  const skills = index<SkillDef>("skills");
  const items = index<ItemDef>("items");
  const actions = index<ActionDef>("actions");
  const locations = index<LocationDef>("locations");
  const plotKinds = index<PlotKindDef>("plotKinds");
  const plots = index<PlotDef>("plots");
  const crops = index<CropDef>("crops");
  const upgrades = index<UpgradeDef>("upgrades");

  const subskills: Record<string, SubskillEntry> = {};
  for (const skill of Object.values(skills)) {
    for (const sub of skill.subskills) {
      if (!sub.id.startsWith(`${skill.id}.`)) {
        issues.push(`skill "${skill.id}": subskill id "${sub.id}" must start with "${skill.id}."`);
      }
      if (sub.id in subskills) issues.push(`duplicate subskill id "${sub.id}"`);
      subskills[sub.id] = { ...sub, skill: skill.id, category: skill.category };
    }
  }

  // ---- cross references ----
  const ref = (where: string, what: string, idv: string, table: Record<string, unknown>) => {
    if (!(idv in table)) issues.push(`${where}: unknown ${what} "${idv}"`);
  };
  const checkCondition = (where: string, cond: Condition | undefined) =>
    forEachLeaf(cond, (leaf) => {
      const kind = leafKind(leaf);
      if ("subskill" in leaf) ref(where, "subskill", leaf.subskill, subskills);
      else if ("attribute" in leaf) ref(where, "attribute", leaf.attribute, attributes);
      else if ("item" in leaf) ref(where, "item", leaf.item, items);
      else if ("visited" in leaf) ref(where, "location", leaf.visited, locations);
      else if ("flag" in leaf) ref(where, "flag", leaf.flag, flags);
      else if ("upgrade" in leaf) ref(where, "upgrade", leaf.upgrade, upgrades);
      else issues.push(`${where}: unsupported condition leaf "${kind}"`);
    });
  const checkMods = (where: string, mods: Record<string, number> | undefined) => {
    for (const a of Object.keys(mods ?? {})) ref(where, "attribute", a, attributes);
  };

  for (const core of CORE_ATTRIBUTES) {
    const def = attributes[core];
    if (!def) issues.push(`attributes.json: missing core attribute "${core}"`);
    else if (def.kind !== "core") issues.push(`attributes.json: "${core}" must be a core attribute`);
  }
  for (const def of Object.values(attributes)) {
    if (def.kind === "core" && !(CORE_ATTRIBUTES as readonly string[]).includes(def.id)) {
      issues.push(`attributes.json: "${def.id}" cannot be core; the core attributes are fixed to ${CORE_ATTRIBUTES.join(", ")}`);
    }
  }
  for (const special of ["consumable_slots", "loadout_slots"]) {
    if (attributes[special]?.kind !== "special") issues.push(`attributes.json: missing special attribute "${special}"`);
  }

  for (const skill of Object.values(skills)) ref(`skill "${skill.id}"`, "category", skill.category, categories);
  for (const sub of Object.values(subskills)) {
    const where = `subskill "${sub.id}"`;
    checkCondition(where, sub.unlock);
    for (const reward of sub.rewards) {
      for (const eff of reward.effects) {
        if (eff.type === "attribute") ref(where, "attribute", eff.attribute, attributes);
        else ref(where, "flag", eff.flag, flags);
      }
    }
  }
  for (const item of Object.values(items)) {
    const where = `item "${item.id}"`;
    checkMods(where, item.attributes);
    for (const eff of item.effects ?? []) {
      if (eff.type === "item") ref(where, "item", eff.item, items);
      else if (eff.type === "flag") ref(where, "flag", eff.flag, flags);
      else if (eff.type === "buff") checkMods(where, eff.attributes);
    }
  }
  for (const action of Object.values(actions)) {
    const where = `action "${action.id}"`;
    ref(where, "subskill", action.subskill, subskills);
    checkCondition(where, action.unlock);
    checkMods(where, action.duration.speedFrom);
    checkMods(where, action.duration.multiplyFrom);
    checkMods(where, action.success.from);
    for (const x of action.xp) ref(where, "subskill", x.subskill, subskills);
    for (const d of action.drops) if ("item" in d) ref(where, "item", d.item, items);
  }
  for (const loc of Object.values(locations)) {
    const where = `location "${loc.id}"`;
    for (const a of loc.actions) {
      ref(where, "action", a.action, actions);
      checkCondition(`${where} action "${a.action}"`, a.unlock);
    }
    for (const exit of loc.exits) {
      ref(`${where} exit`, "location", exit.to, locations);
      checkCondition(`${where} exit to "${exit.to}"`, exit.unlock);
    }
  }
  if (game) {
    ref("game.json startLocation", "location", game.startLocation, locations);
    for (const s of game.startingItems) ref("game.json startingItems", "item", s.item, items);
  }

  // ---- farming: plot kinds, plots, crops, upgrades ----
  const stepActions = new Set<string>();
  for (const kind of Object.values(plotKinds)) {
    const where = `plot kind "${kind.id}"`;
    ref(where, "subskill", kind.subskill, subskills);
    ref(where, "attribute", kind.growthAttribute, attributes);
    ref(where, "attribute", kind.yieldAttribute, attributes);
    for (const step of PLOT_STEPS) {
      const actionId = kind.steps[step];
      if (actionId === undefined) continue;
      stepActions.add(actionId);
      const action = actions[actionId];
      if (!action) issues.push(`${where} step "${step}": unknown action "${actionId}"`);
      else if (action.plotStep !== step) issues.push(`${where} step "${step}": action "${actionId}" must have plotStep "${step}"`);
    }
  }
  for (const action of Object.values(actions)) {
    if (action.plotStep && !stepActions.has(action.id)) issues.push(`action "${action.id}": plot step action is used by no plot kind`);
  }
  for (const plot of Object.values(plots)) {
    const where = `plot "${plot.id}"`;
    ref(where, "plot kind", plot.kind, plotKinds);
    ref(where, "location", plot.location, locations);
    checkCondition(where, plot.unlock);
  }
  for (const crop of Object.values(crops)) {
    const where = `crop "${crop.id}"`;
    ref(where, "plot kind", crop.kind, plotKinds);
    ref(where, "item", crop.plant.item, items);
    for (const y of crop.yields) ref(where, "item", y.item, items);
  }
  const upgradeByAction: Record<string, string> = {};
  for (const upgrade of Object.values(upgrades)) {
    const where = `upgrade "${upgrade.id}"`;
    ref(where, "location", upgrade.location, locations);
    const action = actions[upgrade.action];
    if (!action) issues.push(`${where}: unknown action "${upgrade.action}"`);
    else if (action.plotStep) issues.push(`${where}: build action "${upgrade.action}" cannot be a plot step`);
    const other = upgradeByAction[upgrade.action];
    if (other) issues.push(`${where}: build action "${upgrade.action}" is already used by upgrade "${other}"`);
    else upgradeByAction[upgrade.action] = upgrade.id;
    checkCondition(where, upgrade.requires);
    for (const c of upgrade.cost) ref(where, "item", c.item, items);
    checkMods(where, upgrade.effects);
  }
  for (const loc of Object.values(locations)) {
    for (const a of loc.actions) {
      if (stepActions.has(a.action) || a.action in upgradeByAction) {
        issues.push(`location "${loc.id}": action "${a.action}" is a plot step or build action and cannot be listed by a location`);
      }
    }
  }

  if (issues.length > 0) throw new ContentError(issues);

  const special = Object.values(attributes).filter((a) => a.kind === "special").map((a) => a.id).sort();
  const categoryOrder = lists.categories.map(({ entry }) => entry.id);

  return deepFreeze({
    attributes,
    attributeOrder: [...CORE_ATTRIBUTES, ...special],
    flags,
    xp: xp!,
    game: game!,
    categories,
    categoryOrder,
    skills,
    subskills,
    items,
    actions,
    locations,
    plotKinds,
    plots,
    plotOrder: Object.keys(plots),
    crops,
    cropOrder: Object.keys(crops),
    upgrades,
    upgradeOrder: Object.keys(upgrades),
    upgradeByAction,
    text: text!,
  });
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** Sorted ids of a content table, for deterministic iteration. */
export function sortedIds(table: Record<string, unknown>): string[] {
  return Object.keys(table).sort();
}
