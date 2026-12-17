/** Presentation formatting: every string comes from the text layer (design D5, D7). */
import type { CatchUpSummary } from "../persistence/save.ts";
import { TICKS_PER_MS } from "../persistence/save.ts";
import { turnInNpc } from "../sim/quests.ts";
import type { GameEvent } from "../sim/types.ts";
import { objectiveLabel } from "../text/quests.ts";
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

/** "a", "a and b", "a, b and c". */
export function joinAnd(text: Text, parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return text.t("list.and", { rest: joinList(text, parts.slice(0, -1)), last: parts[parts.length - 1]! });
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
      const plot = event.plot !== undefined ? text.name("plot", event.plot) : undefined;
      if (event.reason === "done") {
        return plot !== undefined ? text.t("event.actionDonePlot", { action, plot }) : text.t("event.actionDone", { action });
      }
      const reason = text.t(`stopReason.${event.reason}`);
      return plot !== undefined ? text.t("event.actionStoppedPlot", { action, plot, reason }) : text.t("event.actionStopped", { action, reason });
    }
    case "cropSown":
      return text.t("event.cropSown", { crop: text.name("crop", event.crop), plot: text.name("plot", event.plot) });
    case "cropReady":
      return text.t("event.cropReady", { crop: text.name("crop", event.crop), plot: text.name("plot", event.plot) });
    case "tithePaid": {
      const amounts = (counts: Record<string, number>) =>
        joinAnd(text, Object.keys(counts).map((item) => text.t("event.titheAmount", { count: counts[item]!, item: text.name("item", item) })));
      return text.t("event.tithePaid", { taken: amounts(event.taken), kept: amounts(event.kept) });
    }
    case "plotCleared":
      return text.t("event.plotCleared", { crop: text.name("crop", event.crop), plot: text.name("plot", event.plot) });
    case "upgradeBuilt":
      return text.t("event.upgradeBuilt", { upgrade: text.name("upgrade", event.upgrade) });
    case "handIdle":
      return text.t("event.handIdle", { plot: text.name("plot", event.plot), crop: text.name("crop", event.crop) });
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
    case "npcMet":
      return text.t("event.npcMet", { npc: text.name("npc", event.npc) });
    case "rapportChanged":
      return text.t(event.amount > 0 ? "event.rapportUp" : "event.rapportDown", { npc: text.name("npc", event.npc) });
    case "itemTaken":
      return text.t("event.itemTaken", { count: event.count, item: text.name("item", event.item), npc: text.name("npc", event.npc) });
    case "coinsPaid":
      return text.t("event.coinsPaid", { amount: event.amount, npc: text.name("npc", event.npc) });
    case "questStarted":
      return text.t("event.questStarted", { quest: text.name("quest", event.quest) });
    case "questObjectiveMet":
      return text.t("event.questObjectiveMet", { quest: text.name("quest", event.quest), objective: objectiveLabel(text.content, text, event.quest, event.objective) });
    case "questReady":
      return text.t("event.questReady", { quest: text.name("quest", event.quest), npc: text.name("npc", turnInNpc(text.content, event.quest)) });
    case "questCompleted":
      return text.t("event.questCompleted", { quest: text.name("quest", event.quest) });
    case "questAbandoned":
      return text.t("event.questAbandoned", { quest: text.name("quest", event.quest) });
    case "reputationChanged":
      return text.t(event.amount > 0 ? "event.reputationUp" : "event.reputationDown", { amount: Math.abs(event.amount), faction: text.name("faction", event.faction) });
    case "factionJoined":
      return text.t("event.factionJoined", { faction: text.name("faction", event.faction), rank: text.name("rank", event.rank) });
    case "rankAdvanced":
      return text.t("event.rankAdvanced", { faction: text.name("faction", event.faction), rank: text.name("rank", event.rank) });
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

/** Ticks at 1x speed as a clock: "5:00", "0:07" or "1:00:00". */
export function formatClock(text: Text, ticks: number): string {
  const total = Math.ceil(ticks / TICKS_PER_MS / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? text.t("time.clockHours", { h, m: String(m).padStart(2, "0"), s }) : text.t("time.clock", { m, s });
}

/** Attributes whose upgrade effects are whole counts rather than fractions. */
const COUNT_ATTRIBUTES = new Set(["hired_hands"]);

/** An upgrade effect in readable form: "+20% Field Yield", "+1 Hired Hands". */
export function formatEffect(text: Text, attribute: string, amount: number): string {
  const name = text.name("attribute", attribute);
  const sign = amount > 0 ? "+" : "";
  return COUNT_ATTRIBUTES.has(attribute)
    ? text.t("improvement.effectCount", { amount: `${sign}${amount}`, attribute: name })
    : text.t("improvement.effectPercent", { amount: `${sign}${round(amount * 100)}`, attribute: name });
}
