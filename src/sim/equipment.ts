/** Equipment slots, loadouts, slot gating and equip previews (see specs/equipment). */
import type { Content } from "../content/loader.ts";
import { GEAR_SLOTS, type GearSlot } from "../content/schema.ts";
import { computeAttributes } from "./attributes.ts";
import { owned } from "./inventory.ts";
import { emit, type Ctx } from "./skills.ts";
import { LOADOUT_COUNT, QUICK_SLOT_COUNT, type GameState, type Rejection, type SlotRef } from "./types.ts";

export const SLOT_GROUPS: { group: "clothing" | "tools" | "consumables" | "animals"; slots: GearSlot[] }[] = [
  { group: "clothing", slots: ["head", "arms", "chest", "legs", "feet"] },
  { group: "tools", slots: ["primary", "offhand", "lumber_axe", "pickaxe", "sickle"] },
  { group: "consumables", slots: [] },
  { group: "animals", slots: ["companion", "mount"] },
];

function clampSlots(value: number | undefined, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(value ?? min)));
}

export function unlockedQuickSlots(state: GameState, content: Content): number {
  return clampSlots(computeAttributes(state, content).consumable_slots, 0, QUICK_SLOT_COUNT);
}

export function unlockedLoadouts(state: GameState, content: Content): number {
  return clampSlots(computeAttributes(state, content).loadout_slots, 1, LOADOUT_COUNT);
}

export function slotItem(state: GameState, slot: SlotRef, loadoutIndex = state.activeLoadout): string | null {
  const loadout = state.loadouts[loadoutIndex];
  if (!loadout) return null;
  return "gear" in slot ? (loadout.gear[slot.gear] ?? null) : (loadout.quick[slot.quick] ?? null);
}

function validSlot(slot: SlotRef): boolean {
  return "gear" in slot ? GEAR_SLOTS.includes(slot.gear) : Number.isInteger(slot.quick) && slot.quick >= 0 && slot.quick < QUICK_SLOT_COUNT;
}

/** Validates equipping without changing state. */
export function checkEquip(state: GameState, content: Content, slot: SlotRef, item: string): Rejection | null {
  const def = content.items[item];
  if (!def || !validSlot(slot)) return { code: "unknown" };
  if ("gear" in slot) {
    if (def.type !== "equipment" || def.subtype !== slot.gear) return { code: "wrongSlot" };
  } else {
    if (def.type !== "consumable") return { code: "wrongSlot" };
    if (slot.quick >= unlockedQuickSlots(state, content)) return { code: "slotLocked" };
  }
  if (owned(state, item) < 1) return { code: "notOwned" };
  return null;
}

function setSlot(state: GameState, slot: SlotRef, item: string | null): void {
  const loadout = state.loadouts[state.activeLoadout]!;
  if ("gear" in slot) {
    if (item) loadout.gear[slot.gear] = item;
    else delete loadout.gear[slot.gear];
  } else {
    loadout.quick[slot.quick] = item;
  }
}

export function equip(ctx: Ctx, slot: SlotRef, item: string): Rejection | null {
  const rejection = checkEquip(ctx.state, ctx.content, slot, item);
  if (rejection) return rejection;
  setSlot(ctx.state, slot, item);
  return null;
}

export function unequip(ctx: Ctx, slot: SlotRef): Rejection | null {
  if (!validSlot(slot)) return { code: "unknown" };
  setSlot(ctx.state, slot, null);
  return null;
}

/** Gear slots of a loadout whose referenced item is no longer owned. */
export function missingSlots(state: GameState, loadoutIndex: number): SlotRef[] {
  const loadout = state.loadouts[loadoutIndex];
  if (!loadout) return [];
  return GEAR_SLOTS.filter((s) => {
    const item = loadout.gear[s];
    return item !== undefined && owned(state, item) < 1;
  }).map((gear) => ({ gear }));
}

export function switchLoadout(ctx: Ctx, index: number): Rejection | null {
  if (!Number.isInteger(index) || index < 0 || index >= LOADOUT_COUNT) return { code: "unknown" };
  if (index >= unlockedLoadouts(ctx.state, ctx.content)) return { code: "loadoutLocked" };
  ctx.state.activeLoadout = index;
  emit(ctx, { type: "loadoutSwitched", index, missing: missingSlots(ctx.state, index) });
  return null;
}

/** Change in each effective attribute if the item were equipped into the slot (non-zero only). */
export function equipPreview(state: GameState, content: Content, slot: SlotRef, item: string | null): Record<string, number> {
  const before = computeAttributes(state, content);
  const trial = structuredClone(state);
  setSlot(trial, slot, item);
  const after = computeAttributes(trial, content);
  const delta: Record<string, number> = {};
  for (const id of content.attributeOrder) {
    const d = (after[id] ?? 0) - (before[id] ?? 0);
    if (d !== 0) delta[id] = d;
  }
  return delta;
}

export interface LoadoutView {
  index: number;
  active: boolean;
  locked: boolean;
  gear: { slot: GearSlot; item: string | null; missing: boolean }[];
  quick: { index: number; item: string | null; quantity: number; locked: boolean }[];
}

export function loadoutView(state: GameState, content: Content, index: number): LoadoutView {
  const loadout = state.loadouts[index]!;
  const quickUnlocked = unlockedQuickSlots(state, content);
  return {
    index,
    active: index === state.activeLoadout,
    locked: index >= unlockedLoadouts(state, content),
    gear: GEAR_SLOTS.map((slot) => {
      const item = loadout.gear[slot] ?? null;
      return { slot, item, missing: item !== null && owned(state, item) < 1 };
    }),
    quick: loadout.quick.map((item, i) => ({ index: i, item, quantity: item ? owned(state, item) : 0, locked: i >= quickUnlocked })),
  };
}
