/**
 * Zod schemas for every JSON content type in data/. TypeScript types are inferred
 * from these schemas, so the schema is the single source of truth.
 */
import { z } from "zod";
import { validateCondition, type Condition } from "./condition.ts";

const id = z.string().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)*$/, "ids are lowercase dotted snake_case");
const text = z.string().trim().min(1, "display text must be a non-empty string");
const nonNeg = z.number().finite().nonnegative();
const prob = z.number().min(0).max(1);
const attrMods = z.record(id, z.number().finite());

export const conditionSchema = z.unknown().superRefine((value, ctx) => {
  for (const issue of validateCondition(value)) {
    ctx.addIssue({ code: "custom", message: issue.message, path: issue.path });
  }
}) as unknown as z.ZodType<Condition>;

// ---------- enums ----------

export const CORE_ATTRIBUTES = ["strength", "dexterity", "endurance", "perception", "intellect", "charisma", "luck"] as const;
export const ITEM_TYPES = ["equipment", "consumable", "material", "treasure"] as const;
export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export const GEAR_SLOTS = [
  "head", "arms", "chest", "legs", "feet",
  "primary", "offhand", "lumber_axe", "pickaxe", "sickle",
  "companion", "mount",
] as const;
export const DIRECTIONS = ["N", "E", "S", "W"] as const;

export type ItemType = (typeof ITEM_TYPES)[number];
export type Rarity = (typeof RARITIES)[number];
export type GearSlot = (typeof GEAR_SLOTS)[number];

// ---------- attributes, flags, xp, game ----------

export const attributeSchema = z.strictObject({
  id,
  kind: z.enum(["core", "special"]),
  name: text,
  description: text,
  base: z.number().finite(),
  visible: z.boolean().default(true),
});

export const flagSchema = z.strictObject({ id, label: text });

export const xpTableSchema = z.strictObject({
  thresholds: z.array(z.number().int().positive()).length(7),
}).refine((t) => t.thresholds.every((v, i, a) => i === 0 || v > a[i - 1]!), "XP thresholds must be strictly increasing");

const itemCount = z.strictObject({ item: id, count: z.number().int().positive() });

export const gameConfigSchema = z.strictObject({
  startLocation: id,
  characterName: text,
  failureXpFraction: prob,
  /** Items a new game starts with. */
  startingItems: z.array(itemCount).default([]),
  /** Fraction of each tithed harvest yield taken by the Count. */
  harvestTithe: prob.default(0),
});

// ---------- skills ----------

export const categorySchema = z.strictObject({
  id,
  name: text,
  description: text,
  direction: z.enum(DIRECTIONS),
});

export const rewardEffectSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("attribute"), attribute: id, add: z.number().finite() }),
  z.strictObject({ type: z.literal("flag"), flag: id }),
]);

export const subskillSchema = z.strictObject({
  id,
  name: text,
  description: text,
  unlock: conditionSchema.optional(),
  xpThresholds: z.array(z.number().int().positive()).length(7).optional(),
  rewards: z.array(z.strictObject({
    level: z.number().int().min(1).max(7),
    label: text,
    effects: z.array(rewardEffectSchema).min(1),
  })).default([]),
});

export const skillSchema = z.strictObject({
  id,
  category: id,
  name: text,
  latinName: text.optional(),
  description: text,
  subskills: z.array(subskillSchema).default([]),
});

// ---------- items ----------

export const itemEffectSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("coins"), amount: z.number().int().positive() }),
  z.strictObject({ type: z.literal("item"), item: id, count: z.number().int().positive() }),
  z.strictObject({ type: z.literal("flag"), flag: id }),
  z.strictObject({ type: z.literal("buff"), label: text, attributes: attrMods, durationTicks: z.number().int().positive() }),
]);

export const itemSchema = z.strictObject({
  id,
  name: text,
  description: text,
  type: z.enum(ITEM_TYPES),
  subtype: id,
  rarity: z.enum(RARITIES),
  baseValue: nonNeg,
  tags: z.array(z.string().min(1)).default([]),
  attributes: attrMods.optional(),
  effects: z.array(itemEffectSchema).optional(),
}).superRefine((item, ctx) => {
  if (item.type === "equipment" && !(GEAR_SLOTS as readonly string[]).includes(item.subtype)) {
    ctx.addIssue({ code: "custom", path: ["subtype"], message: `equipment subtype must be one of: ${GEAR_SLOTS.join(", ")}` });
  }
  if (item.type === "consumable" && (!item.effects || item.effects.length === 0)) {
    ctx.addIssue({ code: "custom", path: ["effects"], message: "a consumable must define at least one effect" });
  }
  if (item.type !== "consumable" && item.effects) {
    ctx.addIssue({ code: "custom", path: ["effects"], message: "only consumables can have effects" });
  }
  if (item.type !== "equipment" && item.attributes) {
    ctx.addIssue({ code: "custom", path: ["attributes"], message: "only equipment can have attribute modifiers" });
  }
});

// ---------- actions ----------

const dropRange = { chance: prob, min: z.number().int().positive(), max: z.number().int().positive() };

export const dropSchema = z.union([
  z.strictObject({ item: id, ...dropRange }),
  z.strictObject({ coins: z.literal(true), ...dropRange }),
]).refine((d) => d.max >= d.min, { message: "drop max must be >= min", path: ["max"] });

export const PLOT_STEPS = ["prepare", "sow", "tend", "harvest", "clear"] as const;
export type PlotStep = (typeof PLOT_STEPS)[number];

export const actionSchema = z.strictObject({
  id,
  name: text,
  description: text,
  subskill: id,
  unlock: conditionSchema.optional(),
  /** Marks a plot step action: started against a plot (see specs/plots). */
  plotStep: z.enum(PLOT_STEPS).optional(),
  duration: z.strictObject({
    baseTicks: z.number().int().positive(),
    speedFrom: attrMods.default({}),
    perSubskillLevel: z.number().finite().default(0),
    /** Multiplicative speed terms: the duration is further divided by 1 + Σ weight × attribute. */
    multiplyFrom: attrMods.default({}),
  }),
  success: z.strictObject({
    base: prob,
    from: attrMods.default({}),
    perSubskillLevel: z.number().finite().default(0),
    min: prob,
    max: prob,
  }).refine((s) => s.max >= s.min, { message: "success max must be >= min", path: ["max"] }),
  xp: z.array(z.strictObject({ subskill: id, amount: z.number().int().positive() })).min(1),
  /** Items consumed at the start of each loop (see specs/actions "Action inputs"). */
  inputs: z.array(z.strictObject({ item: id, count: z.number().int().positive() })).default([]),
  drops: z.array(dropSchema).default([]),
});

// ---------- locations ----------

export const locationSchema = z.strictObject({
  id,
  name: text,
  description: text,
  theme: id.optional(),
  actions: z.array(z.strictObject({ action: id, unlock: conditionSchema.optional() })).default([]),
  exits: z.array(z.strictObject({ to: id, travelTicks: z.number().int().positive(), unlock: conditionSchema.optional() })).default([]),
  /** NPCs found here, each present only while its presence condition holds (see specs/npcs). */
  npcs: z.array(z.strictObject({ npc: id, presence: conditionSchema.optional() })).default([]),
});

// ---------- NPCs and dialogue ----------

const positiveInt = z.number().int().positive();

const setFlagEffect = z.strictObject({ type: z.literal("setFlag"), flag: id });
const giveItemEffect = z.strictObject({ type: z.literal("giveItem"), item: id, count: positiveInt });
const gainCoinsEffect = z.strictObject({ type: z.literal("gainCoins"), amount: positiveInt });
/** Changes rapport with `npc`, or with the speaker (for quests: the turn-in NPC) when omitted. */
const rapportEffect = z.strictObject({ type: z.literal("rapport"), npc: id.optional(), amount: z.number().int().refine((n) => n !== 0, "rapport change must not be 0") });
const xpEffect = z.strictObject({ type: z.literal("xp"), subskill: id, amount: positiveInt });
/** Changes reputation with a faction (never below 0). */
const reputationEffect = z.strictObject({ type: z.literal("reputation"), faction: id, amount: z.number().int().refine((n) => n !== 0, "reputation change must not be 0") });
/** Unlocks a subskill at level 0 even if its own unlock condition doesn't hold. */
const unlockSubskillEffect = z.strictObject({ type: z.literal("unlockSubskill"), subskill: id });

/** What choosing a dialogue option does (see specs/dialogue "Dialogue effects"). */
export const dialogueEffectSchema = z.discriminatedUnion("type", [
  setFlagEffect,
  giveItemEffect,
  z.strictObject({ type: z.literal("takeItem"), item: id, count: positiveInt }),
  gainCoinsEffect,
  z.strictObject({ type: z.literal("payCoins"), amount: positiveInt }),
  rapportEffect,
  xpEffect,
  unlockSubskillEffect,
  /** Starts an available quest; the option is locked unless the quest is available. */
  z.strictObject({ type: z.literal("startQuest"), quest: id }),
  /** Turns in a ready quest; the option is locked unless the quest is ready. */
  z.strictObject({ type: z.literal("turnInQuest"), quest: id }),
  reputationEffect,
  /** Joins a faction at its first rank; the option is locked unless the player can join. */
  z.strictObject({ type: z.literal("joinFaction"), faction: id }),
  /** Promotes one rank; the option is locked unless the next rank's requirements hold. */
  z.strictObject({ type: z.literal("advanceRank"), faction: id }),
]);

/** What turning in a quest gives, applied in order (see specs/quests "Rewards"). */
export const questRewardSchema = z.discriminatedUnion("type", [
  giveItemEffect,
  gainCoinsEffect,
  xpEffect,
  rapportEffect,
  setFlagEffect,
  unlockSubskillEffect,
  reputationEffect,
]);

export const dialogueOptionSchema = z.strictObject({
  id,
  text,
  condition: conditionSchema.optional(),
  /** Omit the option (rather than show it locked) while its condition doesn't hold. */
  hidden: z.boolean().default(false),
  /** Can be chosen only once per game. */
  once: z.boolean().default(false),
  effects: z.array(dialogueEffectSchema).default([]),
  /** The node to continue at; omitted, the conversation ends. */
  next: id.optional(),
});

export const dialogueNodeSchema = z.strictObject({
  id,
  text,
  options: z.array(dialogueOptionSchema).min(1),
});

export const npcSchema = z.strictObject({
  id,
  name: text,
  description: text,
  baseAffinity: z.number().int().min(0).max(100),
  /** The faction the NPC belongs to; fellow members like the player better. */
  faction: id.optional(),
  /** Gates opening a conversation; a present NPC whose condition fails is shown locked. */
  talk: conditionSchema.optional(),
  /** Tried in order when a conversation opens; the last has no condition. */
  greetings: z.array(z.strictObject({ node: id, condition: conditionSchema.optional() })).min(1),
  nodes: z.array(dialogueNodeSchema).min(1),
});

// ---------- quests ----------

/** One thing a quest asks for (see specs/quests). `label` overrides the generated label. */
export const questObjectiveSchema = z.discriminatedUnion("type", [
  /** Own `count` free items; with `deliver`, they are handed over at turn-in. */
  z.strictObject({ type: z.literal("item"), item: id, count: positiveInt, deliver: z.boolean().default(false), label: text.optional() }),
  /** Complete an action successfully `count` times (at `location`, if given) after accepting. */
  z.strictObject({ type: z.literal("action"), action: id, count: positiveInt, location: id.optional(), label: text.optional() }),
  /** Enter a location after accepting. */
  z.strictObject({ type: z.literal("visit"), location: id, label: text.optional() }),
  /** Meet a condition at turn-in time. */
  z.strictObject({ type: z.literal("condition"), condition: conditionSchema, label: text.optional() }),
]);

export const questSchema = z.strictObject({
  id,
  name: text,
  description: text,
  /** The NPC who offers it. */
  giver: id,
  /** Where it is turned in: the node of `npc` (default: the giver) holding its turnInQuest option. */
  turnIn: z.strictObject({ npc: id.optional(), node: id }),
  /** While this doesn't hold (and the quest isn't started), the quest is locked. */
  offer: conditionSchema.optional(),
  objectives: z.array(questObjectiveSchema).min(1),
  rewards: z.array(questRewardSchema).default([]),
});

// ---------- factions ----------

export const rankSchema = z.strictObject({
  /** Prefixed with the faction id, e.g. "wardens.huntsman". */
  id,
  name: text,
  minReputation: z.number().int().nonnegative(),
  condition: conditionSchema.optional(),
  /** Held while the rank (or a higher one) is held, like subskill level rewards. */
  rewards: z.array(rewardEffectSchema).default([]),
});

export const factionSchema = z.strictObject({
  id,
  name: text,
  description: text,
  /** Joining needs this and the first rank's requirements. */
  join: conditionSchema.optional(),
  ranks: z.array(rankSchema).min(1),
});

// ---------- plots, crops, upgrades ----------

export const plotKindSchema = z.strictObject({
  id,
  name: text,
  subskill: id,
  /** `clear` is optional: it removes a planted crop (growing or ready) and returns the plot to unprepared. */
  steps: z.strictObject({ prepare: id, sow: id, tend: id, harvest: id, clear: id.optional() }),
  growthAttribute: id,
  yieldAttribute: id,
  growthPerLevel: nonNeg.default(0),
  /** Ticks of growth removed by each successful tend. */
  tendTicks: z.number().int().nonnegative(),
  tithed: z.boolean(),
  perennial: z.boolean().default(false),
  /** Whether hired hands can work plots of this kind. */
  hiredHands: z.boolean().default(false),
});

export const plotSchema = z.strictObject({
  id,
  name: text,
  kind: id,
  location: id,
  unlock: conditionSchema.optional(),
});

export const plotsFileSchema = z.strictObject({
  kinds: z.array(z.unknown()).default([]),
  plots: z.array(z.unknown()).default([]),
});

export const cropSchema = z.strictObject({
  id,
  name: text,
  description: text,
  kind: id,
  plant: itemCount,
  growTicks: z.number().int().positive(),
  yields: z.array(z.strictObject({ item: id, ...dropRange, tithed: z.boolean().default(true) })
    .refine((d) => d.max >= d.min, { message: "yield max must be >= min", path: ["max"] })).min(1),
});

export const upgradeSchema = z.strictObject({
  id,
  name: text,
  description: text,
  location: id,
  /** The action that builds this upgrade; used by no other upgrade. */
  action: id,
  requires: conditionSchema.optional(),
  cost: z.array(itemCount).default([]),
  effects: attrMods.default({}),
});

// ---------- text ----------

export const textCatalogSchema = z.record(z.string().min(1), z.string());

// ---------- inferred types ----------

export type AttributeDef = z.infer<typeof attributeSchema>;
export type FlagDef = z.infer<typeof flagSchema>;
export type XpTable = z.infer<typeof xpTableSchema>;
export type GameConfig = z.infer<typeof gameConfigSchema>;
export type CategoryDef = z.infer<typeof categorySchema>;
export type SkillDef = z.infer<typeof skillSchema>;
export type SubskillDef = z.infer<typeof subskillSchema>;
export type RewardEffect = z.infer<typeof rewardEffectSchema>;
export type ItemDef = z.infer<typeof itemSchema>;
export type ItemEffect = z.infer<typeof itemEffectSchema>;
export type ActionDef = z.infer<typeof actionSchema>;
export type DropDef = z.infer<typeof dropSchema>;
export type LocationDef = z.infer<typeof locationSchema>;
export type ExitDef = LocationDef["exits"][number];
export type PlotKindDef = z.infer<typeof plotKindSchema>;
export type PlotDef = z.infer<typeof plotSchema>;
export type CropDef = z.infer<typeof cropSchema>;
export type UpgradeDef = z.infer<typeof upgradeSchema>;
export type DialogueEffect = z.infer<typeof dialogueEffectSchema>;
export type DialogueOptionDef = z.infer<typeof dialogueOptionSchema>;
export type DialogueNodeDef = z.infer<typeof dialogueNodeSchema>;
export type NpcDef = z.infer<typeof npcSchema>;
export type QuestDef = z.infer<typeof questSchema>;
export type FactionDef = z.infer<typeof factionSchema>;
export type RankDef = z.infer<typeof rankSchema>;
export type QuestObjective = z.infer<typeof questObjectiveSchema>;
export type QuestReward = z.infer<typeof questRewardSchema>;
