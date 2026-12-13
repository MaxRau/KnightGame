/** Using consumables, their effects and timed buffs (see specs/consumables). */
import { addCoins, addItem, owned, removeItem } from "./inventory.ts";
import { emit, setFlag, type Ctx } from "./skills.ts";
import type { Rejection } from "./types.ts";

export function useItem(ctx: Ctx, item: string): Rejection | null {
  const def = ctx.content.items[item];
  if (!def) return { code: "unknown" };
  if (def.type !== "consumable") return { code: "notConsumable" };
  if (owned(ctx.state, item) < 1) return { code: "notOwned" };
  removeItem(ctx.state, item, 1);
  emit(ctx, { type: "itemUsed", item });
  for (const eff of def.effects ?? []) {
    switch (eff.type) {
      case "coins": addCoins(ctx, eff.amount); break;
      case "item": addItem(ctx, eff.item, eff.count); break;
      case "flag": setFlag(ctx, eff.flag); break;
      case "buff": {
        const expiresAt = ctx.state.tick + eff.durationTicks;
        const existing = ctx.state.buffs.find((b) => b.source === item);
        if (existing) existing.expiresAt = expiresAt; // refresh, don't stack
        else ctx.state.buffs.push({ source: item, modifiers: { ...eff.attributes }, expiresAt });
        emit(ctx, { type: "buffApplied", source: item, expiresAt });
        break;
      }
    }
  }
  return null;
}

export function useQuickSlot(ctx: Ctx, index: number, unlocked: number): Rejection | null {
  if (!Number.isInteger(index) || index < 0) return { code: "unknown" };
  if (index >= unlocked) return { code: "slotLocked" };
  const item = ctx.state.loadouts[ctx.state.activeLoadout]?.quick[index];
  if (!item) return { code: "quickSlotEmpty" };
  return useItem(ctx, item);
}

/** Earliest pending buff expiry, if any. */
export function nextBuffExpiry(ctx: Ctx): number | undefined {
  let next: number | undefined;
  for (const b of ctx.state.buffs) if (next === undefined || b.expiresAt < next) next = b.expiresAt;
  return next;
}

/** Removes buffs that have expired at or before the current tick, in (expiry, source) order. */
export function expireBuffs(ctx: Ctx): void {
  const now = ctx.state.tick;
  const expired = ctx.state.buffs
    .filter((b) => b.expiresAt <= now)
    .sort((a, b) => a.expiresAt - b.expiresAt || a.source.localeCompare(b.source));
  if (expired.length === 0) return;
  ctx.state.buffs = ctx.state.buffs.filter((b) => b.expiresAt > now);
  for (const b of expired) emit(ctx, { type: "buffExpired", source: b.source });
}
