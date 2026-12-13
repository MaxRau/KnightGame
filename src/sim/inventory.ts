/** Item quantities, coins, free counts and inventory queries (see specs/inventory). */
import type { Content } from "../content/loader.ts";
import { GEAR_SLOTS, ITEM_TYPES, RARITIES, type ItemType, type Rarity } from "../content/schema.ts";
import { emit, type Ctx } from "./skills.ts";
import type { GameState } from "./types.ts";

export function owned(state: GameState, item: string): number {
  return state.inventory[item] ?? 0;
}

/** Gear slots of the active loadout that reference the item (quick slots don't count), capped at owned. */
export function equippedCount(state: GameState, item: string): number {
  const loadout = state.loadouts[state.activeLoadout];
  if (!loadout) return 0;
  let n = 0;
  for (const slot of GEAR_SLOTS) if (loadout.gear[slot] === item) n++;
  return Math.min(n, owned(state, item));
}

export function freeCount(state: GameState, item: string): number {
  return Math.max(0, owned(state, item) - equippedCount(state, item));
}

export function quickSlotted(state: GameState, item: string): boolean {
  return state.loadouts[state.activeLoadout]?.quick.includes(item) ?? false;
}

export function addItem(ctx: Ctx, item: string, count: number): void {
  if (count <= 0) return;
  ctx.state.inventory[item] = owned(ctx.state, item) + count;
  emit(ctx, { type: "itemGained", item, count });
}

export function removeItem(state: GameState, item: string, count: number): void {
  const left = owned(state, item) - count;
  if (left > 0) state.inventory[item] = left;
  else delete state.inventory[item];
}

export function addCoins(ctx: Ctx, amount: number): void {
  if (amount <= 0) return;
  ctx.state.coins += amount;
  emit(ctx, { type: "coinsGained", amount });
}

export interface InventoryEntry {
  item: string;
  owned: number;
  equipped: number;
  free: number;
  quickSlotted: boolean;
}

export function inventoryEntries(state: GameState): InventoryEntry[] {
  return Object.keys(state.inventory)
    .filter((item) => owned(state, item) > 0)
    .sort()
    .map((item) => ({
      item,
      owned: owned(state, item),
      equipped: equippedCount(state, item),
      free: freeCount(state, item),
      quickSlotted: quickSlotted(state, item),
    }));
}

export type InventorySortKey = "name" | "quantity" | "rarity" | "value";

export interface InventoryQuery {
  types?: ItemType[];
  subtypes?: string[];
  rarities?: Rarity[];
  /** true: only items with equipped count > 0; false: only items with none equipped. */
  equipped?: boolean;
  search?: string;
  sort?: { by: InventorySortKey; dir?: "asc" | "desc" };
}

/** Resolves an item's display text for search and name sorting (defaults to content text). */
export interface ItemTextResolver {
  name(item: string): string;
  description(item: string): string;
}

export function queryInventory(
  state: GameState,
  content: Content,
  query: InventoryQuery = {},
  resolver?: ItemTextResolver,
): InventoryEntry[] {
  const nameOf = (id: string) => resolver?.name(id) ?? content.items[id]?.name ?? "";
  const descOf = (id: string) => resolver?.description(id) ?? content.items[id]?.description ?? "";
  const needle = query.search?.trim().toLocaleLowerCase();
  const entries = inventoryEntries(state).filter((e) => {
    const def = content.items[e.item];
    if (!def) return false;
    if (query.types && !query.types.includes(def.type)) return false;
    if (query.subtypes && !query.subtypes.includes(def.subtype)) return false;
    if (query.rarities && !query.rarities.includes(def.rarity)) return false;
    if (query.equipped !== undefined && query.equipped !== e.equipped > 0) return false;
    if (needle) {
      const haystack = [nameOf(e.item), descOf(e.item), ...def.tags].join("\n").toLocaleLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
  const by = query.sort?.by ?? "name";
  const dir = query.sort?.dir === "desc" ? -1 : 1;
  const key = (e: InventoryEntry): number | string => {
    const def = content.items[e.item]!;
    switch (by) {
      case "quantity": return e.owned;
      case "rarity": return RARITIES.indexOf(def.rarity);
      case "value": return def.baseValue;
      case "name": return nameOf(e.item).toLocaleLowerCase();
    }
  };
  return entries.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    const cmp = typeof ka === "number" && typeof kb === "number" ? ka - kb : String(ka).localeCompare(String(kb));
    return cmp !== 0 ? cmp * dir : a.item.localeCompare(b.item);
  });
}

export { ITEM_TYPES, RARITIES };
