/**
 * The shared unlock/requirement condition format (see specs/conditions).
 * A condition is a tree of `all` / `any` nodes and leaves.
 */
export type ConditionLeaf =
  | { subskill: string; minLevel: number }
  | { attribute: string; min: number }
  | { item: string; count: number }
  | { visited: string }
  | { flag: string }
  | { upgrade: string }
  | { met: string }
  | { affinity: string; min: number }
  | { quest: string; status: QuestLeafStatus }
  | { faction: string; minRank: string }
  | { reputation: string; min: number };

/** Quest states a `quest` leaf can require; `active` also holds while the quest is ready. */
export const QUEST_LEAF_STATUSES = ["available", "active", "ready", "completed"] as const;
export type QuestLeafStatus = (typeof QUEST_LEAF_STATUSES)[number];

export type Condition = { all: Condition[] } | { any: Condition[] } | ConditionLeaf;

/**
 * A requirement the game itself attaches (never written in content), e.g. a dialogue
 * option's coin cost. Reported alongside content leaves so locked things can show it.
 */
export type CostLeaf = { coins: number };

/** Anything a requirement report can contain. */
export type RequirementLeaf = ConditionLeaf | CostLeaf;

export type LeafKind = "subskill" | "attribute" | "item" | "visited" | "flag" | "upgrade" | "met" | "affinity" | "quest" | "faction" | "reputation";

/** Leaf type -> its required fields (beyond the discriminating key itself). */
const LEAF_SHAPES: Record<LeafKind, Record<string, "string" | "number" | readonly string[]>> = {
  subskill: { subskill: "string", minLevel: "number" },
  attribute: { attribute: "string", min: "number" },
  item: { item: "string", count: "number" },
  visited: { visited: "string" },
  flag: { flag: "string" },
  upgrade: { upgrade: "string" },
  met: { met: "string" },
  affinity: { affinity: "string", min: "number" },
  quest: { quest: "string", status: QUEST_LEAF_STATUSES },
  faction: { faction: "string", minRank: "string" },
  reputation: { reputation: "string", min: "number" },
};

export const LEAF_KINDS = Object.keys(LEAF_SHAPES) as LeafKind[];

export function leafKind(leaf: ConditionLeaf): LeafKind {
  for (const kind of LEAF_KINDS) if (kind in leaf) return kind;
  throw new Error(`Not a condition leaf: ${JSON.stringify(leaf)}`);
}

export function isLeaf(c: Condition): c is ConditionLeaf {
  return !("all" in c) && !("any" in c);
}

export interface ConditionIssue {
  path: (string | number)[];
  message: string;
}

/** Structural validation with precise messages (unsupported leaf types are named). */
export function validateCondition(value: unknown, path: (string | number)[] = []): ConditionIssue[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [{ path, message: "Condition must be an object" }];
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj);
  for (const group of ["all", "any"] as const) {
    if (group in obj) {
      if (keys.length !== 1) return [{ path, message: `"${group}" node must have no other fields` }];
      const children = obj[group];
      if (!Array.isArray(children) || children.length === 0) {
        return [{ path: [...path, group], message: `"${group}" must be a non-empty array` }];
      }
      return children.flatMap((child, i) => validateCondition(child, [...path, group, i]));
    }
  }
  const kind = LEAF_KINDS.find((k) => k in obj);
  if (!kind) {
    return [{ path, message: `Unsupported condition leaf type: ${keys.join(", ") || "(empty object)"}` }];
  }
  const shape = LEAF_SHAPES[kind];
  const issues: ConditionIssue[] = [];
  for (const [field, type] of Object.entries(shape)) {
    const v = obj[field];
    if (Array.isArray(type)) {
      if (!type.includes(v as string)) issues.push({ path: [...path, field], message: `"${kind}" leaf needs "${field}" to be one of ${type.join(", ")}` });
    } else if (type === "string" ? typeof v !== "string" || v === "" : typeof v !== "number" || !Number.isFinite(v) || v < 0) {
      issues.push({ path: [...path, field], message: `"${kind}" leaf needs ${type === "string" ? "a non-empty string" : "a non-negative number"} "${field}"` });
    }
  }
  for (const key of keys) {
    if (!(key in shape)) issues.push({ path: [...path, key], message: `Unexpected field "${key}" in "${kind}" leaf` });
  }
  return issues;
}

/** Visit every leaf in a condition tree. */
export function forEachLeaf(c: Condition | undefined, fn: (leaf: ConditionLeaf) => void): void {
  if (!c) return;
  if ("all" in c) c.all.forEach((child) => forEachLeaf(child, fn));
  else if ("any" in c) c.any.forEach((child) => forEachLeaf(child, fn));
  else fn(c);
}
