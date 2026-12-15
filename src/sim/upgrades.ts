/** Upgrades: permanent improvements built once through a dedicated action (see specs/upgrades). */
import type { ConditionLeaf } from "../content/condition.ts";
import type { Content } from "../content/loader.ts";
import { evaluateCondition, type LeafResult } from "./conditions.ts";
import { freeCount, removeItem } from "./inventory.ts";
import { emit, type Ctx } from "./skills.ts";
import type { GameState } from "./types.ts";

export interface BuildAvailability {
  /** At the upgrade's location and not yet built. */
  offered: boolean;
  locked: boolean;
  /** The requirement condition's leaves, then one item leaf per cost (met by free count), then the action's own unlock. */
  requirements: LeafResult[];
}

export function costLeaves(state: GameState, content: Content, upgradeId: string): LeafResult[] {
  return content.upgrades[upgradeId]!.cost.map((c) => ({ leaf: { item: c.item, count: c.count }, met: freeCount(state, c.item) >= c.count }));
}

export function buildAvailability(state: GameState, content: Content, upgradeId: string): BuildAvailability {
  const upgrade = content.upgrades[upgradeId]!;
  const req = evaluateCondition(upgrade.requires, state, content);
  const own = evaluateCondition(content.actions[upgrade.action]?.unlock, state, content);
  const requirements = [...req.leaves, ...costLeaves(state, content, upgradeId), ...own.leaves];
  return {
    offered: state.location === upgrade.location && !state.upgrades[upgradeId],
    locked: !requirements.every((r) => r.met) || !req.met || !own.met,
    requirements,
  };
}

/** Completes a successful build: consumes the cost and marks the upgrade built. */
export function applyBuild(ctx: Ctx, upgradeId: string): "done" | "locked" {
  const { state, content } = ctx;
  const upgrade = content.upgrades[upgradeId]!;
  if (state.upgrades[upgradeId]) return "locked";
  if (!upgrade.cost.every((c) => freeCount(state, c.item) >= c.count)) return "locked";
  for (const c of upgrade.cost) removeItem(state, c.item, c.count);
  state.upgrades[upgradeId] = true;
  emit(ctx, { type: "upgradeBuilt", upgrade: upgradeId });
  return "done";
}

/** Built upgrades in content order. */
export function builtUpgrades(state: GameState, content: Content): string[] {
  return content.upgradeOrder.filter((id) => state.upgrades[id]);
}

/** Upgrade ids an upgrade's requirement names: its chain predecessors. */
export function predecessors(content: Content, upgradeId: string): string[] {
  const out: string[] = [];
  const walk = (c: unknown) => {
    if (!c || typeof c !== "object") return;
    if ("all" in c) (c as { all: unknown[] }).all.forEach(walk);
    else if ("any" in c) (c as { any: unknown[] }).any.forEach(walk);
    else if ("upgrade" in (c as ConditionLeaf)) out.push((c as { upgrade: string }).upgrade);
  };
  walk(content.upgrades[upgradeId]!.requires);
  return out;
}

/** Unbuilt upgrades at a location whose chain predecessors are all built, in content order. */
export function visibleUpgradesAt(state: GameState, content: Content, location: string): string[] {
  return content.upgradeOrder.filter((id) => {
    const u = content.upgrades[id]!;
    return u.location === location && !state.upgrades[id] && predecessors(content, id).every((p) => state.upgrades[p]);
  });
}
