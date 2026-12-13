/** Presentation formatting: every string comes from the text layer (design D5, D7). */
import type { CatchUpSummary } from "../persistence/save.ts";
import { TICKS_PER_MS } from "../persistence/save.ts";
import type { GameEvent } from "../sim/types.ts";
import type { Text } from "../text/text.ts";

/** A rounded number without trailing zeros (at most `digits` decimals). */
export function round(value: number, digits = 1): number {
  return Number(value.toFixed(digits));
}

export function formatPercent(text: Text, fraction: number): string {
  return text.t("format.percent", { value: round(fraction * 100) });
}

/** Ticks as seconds at 1x speed, e.g. "2s" or "1.5s". */
export function formatTicksAsSeconds(text: Text, ticks: number): string {
  return text.t("time.seconds", { s: round(ticks / TICKS_PER_MS / 1000) });
}

/** Real milliseconds as "2h 0m", "5m 3s" or "12s". */
export function formatDuration(text: Text, ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return text.t("time.hm", { h, m });
  if (m > 0) return text.t("time.ms", { m, s });
  return text.t("time.seconds", { s });
}

export function joinList(text: Text, parts: string[]): string {
  return parts.join(text.t("list.separator"));
}

/** One log line per displayable event; XP, completion and flag events are not shown. */
export function formatEvent(event: GameEvent, text: Text): string | null {
  switch (event.type) {
    case "itemGained":
      return text.t("event.itemGained", { count: event.count, item: text.name("item", event.item) });
    case "coinsGained":
      return text.t("event.coinsGained", { amount: event.amount });
    case "levelUp":
      return text.t("event.levelUp", { subskill: text.name("subskill", event.subskill), level: event.level });
    case "subskillUnlocked":
      return text.t("event.subskillUnlocked", { subskill: text.name("subskill", event.subskill) });
    case "actionFailed":
      return text.t("event.actionFailed", { action: text.name("action", event.action) });
    case "actionStopped": {
      const action = event.action !== undefined
        ? text.name("action", event.action)
        : text.t("action.travelTo", { location: text.name("location", event.to ?? "") });
      return text.t("event.actionStopped", { action, reason: text.t(`stopReason.${event.reason}`) });
    }
    case "locationEntered":
      return text.t("event.locationEntered", { location: text.name("location", event.location) });
    case "buffApplied":
      return text.t("event.buffApplied", { buff: text.buffLabel(event.source) });
    case "buffExpired":
      return text.t("event.buffExpired", { buff: text.buffLabel(event.source) });
    case "itemUsed":
      return text.t("event.itemUsed", { item: text.name("item", event.item) });
    case "itemDeleted":
      return text.t("event.itemDeleted", { count: event.count, item: text.name("item", event.item) });
    case "loadoutSwitched": {
      const index = event.index + 1;
      if (event.missing.length === 0) return text.t("event.loadoutSwitched", { index });
      const slots = event.missing.map((s) => ("gear" in s ? text.t(`slot.${s.gear}`) : text.t("slot.quick", { index: s.quick + 1 })));
      return text.t("event.loadoutSwitchedMissing", { index, slots: joinList(text, slots) });
    }
    case "xpGained":
    case "actionCompleted":
    case "flagSet":
      return null;
  }
}

/** Gains of a summary as short phrases ("+2 Stick", "+5 coins", "Gathering reached level 2"). */
export function summaryParts(summary: CatchUpSummary, text: Text): string[] {
  const parts = Object.keys(summary.items).sort().map((item) =>
    text.t("event.itemGained", { count: summary.items[item]!, item: text.name("item", item) }));
  if (summary.coins > 0) parts.push(text.t("event.coinsGained", { amount: summary.coins }));
  for (const { subskill, level } of summary.levels) {
    parts.push(text.t("event.levelUp", { subskill: text.name("subskill", subskill), level }));
  }
  return parts;
}
