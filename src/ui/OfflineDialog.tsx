/** Dismissible summary of offline catch-up (specs/ui-shell). */
import type { CatchUpSummary } from "../persistence/save.ts";
import { formatDuration } from "./format.ts";
import { useText } from "./store.ts";

/** Below this much simulated time (e.g. a quick reload) no dialog is shown. */
export const MIN_OFFLINE_DIALOG_MS = 60_000;

export function showsOfflineDialog(summary: CatchUpSummary | null): summary is CatchUpSummary {
  return summary !== null && summary.elapsedMs >= MIN_OFFLINE_DIALOG_MS;
}

export function OfflineDialog({ summary, onClose }: { summary: CatchUpSummary | null; onClose: () => void }) {
  const text = useText();
  if (!showsOfflineDialog(summary)) return null;
  const xp = Object.keys(summary.xp).sort();
  const items = Object.keys(summary.items).sort();
  const nothing = xp.length === 0 && items.length === 0 && summary.levels.length === 0 && summary.coins === 0;
  return (
    <div className="dialog-backdrop">
      <div className="dialog" role="dialog" aria-modal="true" aria-label={text.t("offline.title")}>
        <h2>{text.t("offline.title")}</h2>
        <p data-testid="offline-time">{text.t("offline.simulated", { time: formatDuration(text, summary.elapsedMs) })}</p>
        {nothing && <p>{text.t("offline.nothing")}</p>}
        {xp.length > 0 && (
          <>
            <h3>{text.t("offline.xp")}</h3>
            <ul>
              {xp.map((id) => <li key={id}>{text.t("event.xpGained", { amount: summary.xp[id]!, subskill: text.name("subskill", id) })}</li>)}
            </ul>
          </>
        )}
        {summary.levels.length > 0 && (
          <>
            <h3>{text.t("offline.levels")}</h3>
            <ul>
              {summary.levels.map((l, i) => <li key={i}>{text.t("event.levelUp", { subskill: text.name("subskill", l.subskill), level: l.level })}</li>)}
            </ul>
          </>
        )}
        {items.length > 0 && (
          <>
            <h3>{text.t("offline.items")}</h3>
            <ul>
              {items.map((id) => <li key={id}>{text.t("event.itemGained", { count: summary.items[id]!, item: text.name("item", id) })}</li>)}
            </ul>
          </>
        )}
        {summary.coins > 0 && <p>{text.t("offline.coins", { amount: summary.coins })}</p>}
        <button type="button" onClick={onClose} autoFocus>{text.t("common.close")}</button>
      </div>
    </div>
  );
}
