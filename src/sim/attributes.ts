/**
 * Effective attribute values (see specs/attributes). Subskill level rewards, gear in the
 * active loadout, buffs, built upgrades and faction ranks held are the only sources.
 */
import type { Content } from "../content/loader.ts";
import { GEAR_SLOTS } from "../content/schema.ts";
import type { GameState } from "./types.ts";

/** Item ids providing modifiers: gear in the active loadout that is actually owned. */
export function activeGearItems(state: GameState): string[] {
  const loadout = state.loadouts[state.activeLoadout];
  if (!loadout) return [];
  const out: string[] = [];
  for (const slot of GEAR_SLOTS) {
    const item = loadout.gear[slot];
    if (item && (state.inventory[item] ?? 0) >= 1) out.push(item);
  }
  return out;
}

export interface AttributeBreakdown {
  base: number;
  rewards: { subskill: string; level: number; amount: number }[];
  equipment: { item: string; amount: number }[];
  buffs: { source: string; amount: number; expiresAt: number }[];
  upgrades: { upgrade: string; amount: number }[];
  /** Rewards of faction ranks held (see specs/attributes "Faction ranks as a modifier source"). */
  factions: { rank: string; amount: number }[];
  total: number;
}

/** Ranks held in every faction, in content order, lowest rank first. */
function heldRankIds(state: GameState, content: Content): string[] {
  const out: string[] = [];
  for (const faction of content.factionOrder) {
    const rank = state.factions[faction]?.rank;
    if (rank === null || rank === undefined) continue;
    out.push(...content.factions[faction]!.ranks.slice(0, rank + 1).map((r) => r.id));
  }
  return out;
}

/** Built upgrades in content order (the order their modifiers are applied and listed). */
function builtUpgradeIds(state: GameState, content: Content): string[] {
  return content.upgradeOrder.filter((id) => state.upgrades[id]);
}

export function attributeBreakdown(state: GameState, content: Content, attribute: string): AttributeBreakdown {
  const base = content.attributes[attribute]?.base ?? 0;
  const rewards: AttributeBreakdown["rewards"] = [];
  for (const id of Object.keys(state.subskills).sort()) {
    const s = state.subskills[id]!;
    const def = content.subskills[id];
    if (!def || !s.unlocked) continue;
    for (const reward of def.rewards) {
      if (reward.level > s.level) continue;
      for (const eff of reward.effects) {
        if (eff.type === "attribute" && eff.attribute === attribute) rewards.push({ subskill: id, level: reward.level, amount: eff.add });
      }
    }
  }
  const equipment = activeGearItems(state)
    .map((item) => ({ item, amount: content.items[item]?.attributes?.[attribute] ?? 0 }))
    .filter((e) => e.amount !== 0);
  const buffs = state.buffs
    .map((b) => ({ source: b.source, amount: b.modifiers[attribute] ?? 0, expiresAt: b.expiresAt }))
    .filter((b) => b.amount !== 0);
  const upgrades = builtUpgradeIds(state, content)
    .map((upgrade) => ({ upgrade, amount: content.upgrades[upgrade]!.effects[attribute] ?? 0 }))
    .filter((u) => u.amount !== 0);
  const factions: AttributeBreakdown["factions"] = [];
  for (const rank of heldRankIds(state, content)) {
    const amount = content.ranks[rank]!.rewards.reduce((sum, r) => sum + (r.type === "attribute" && r.attribute === attribute ? r.add : 0), 0);
    if (amount !== 0) factions.push({ rank, amount });
  }
  const total = base + [...rewards, ...equipment, ...buffs, ...upgrades, ...factions].reduce((sum, x) => sum + x.amount, 0);
  return { base, rewards, equipment, buffs, upgrades, factions, total };
}

/** All effective core and special attribute values. Not memoised; see effectiveAttributes. */
export function computeAttributes(state: GameState, content: Content): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of content.attributeOrder) out[id] = content.attributes[id]!.base;
  const add = (id: string, amount: number) => {
    if (id in out) out[id] = out[id]! + amount;
  };
  for (const id of Object.keys(state.subskills).sort()) {
    const s = state.subskills[id]!;
    const def = content.subskills[id];
    if (!def || !s.unlocked) continue;
    for (const reward of def.rewards) {
      if (reward.level > s.level) continue;
      for (const eff of reward.effects) if (eff.type === "attribute") add(eff.attribute, eff.add);
    }
  }
  for (const item of activeGearItems(state)) {
    for (const [a, v] of Object.entries(content.items[item]?.attributes ?? {})) add(a, v);
  }
  for (const buff of state.buffs) {
    for (const [a, v] of Object.entries(buff.modifiers)) add(a, v);
  }
  for (const upgrade of builtUpgradeIds(state, content)) {
    for (const [a, v] of Object.entries(content.upgrades[upgrade]!.effects)) add(a, v);
  }
  for (const rank of heldRankIds(state, content)) {
    for (const r of content.ranks[rank]!.rewards) if (r.type === "attribute") add(r.attribute, r.add);
  }
  return out;
}

const cache = new WeakMap<GameState, Record<string, number>>();

/**
 * Memoised by state reference. Safe because dispatch/advance never mutate a state they
 * returned; use computeAttributes inside the engine where the working state mutates.
 */
export function effectiveAttributes(state: GameState, content: Content): Readonly<Record<string, number>> {
  let attrs = cache.get(state);
  if (!attrs) {
    attrs = computeAttributes(state, content);
    cache.set(state, attrs);
  }
  return attrs;
}

/**
 * Derived attributes: named formulas over effective attributes, defined in code, never
 * modified directly. Stage 1 defines none (combat and crafting come later).
 */
export const DERIVED_ATTRIBUTES: Record<string, (effective: Readonly<Record<string, number>>) => number> = {};

export function derivedAttribute(state: GameState, content: Content, id: string): number | undefined {
  const formula = DERIVED_ATTRIBUTES[id];
  return formula ? formula(effectiveAttributes(state, content)) : undefined;
}
