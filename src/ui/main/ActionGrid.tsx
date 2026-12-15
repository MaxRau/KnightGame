/** The grid of action and move buttons at the current location, with lock and progress state. */
import { useState } from "react";
import { actionDetails, activeProgress } from "../../sim/actions.ts";
import { offeredHere, type OfferedEntry } from "../../sim/locations.ts";
import { cx, Requirements, WithTip } from "../common.tsx";
import { formatPercent, formatTicksAsSeconds } from "../format.ts";
import { useCommand, useGame, useGameContext, useText } from "../store.ts";

/** Real milliseconds under which a loop is too short to animate (one frame). */
export const FRAME_MS = 1000 / 60;

const entryKey = (e: OfferedEntry) => (e.kind === "action" ? `action:${e.action}` : `move:${e.to}`);

export function ActionGrid() {
  // Plot steps and upgrade builds have their own cards and sections.
  const entries = useGame((s, c) => offeredHere(s, c).filter((e) => e.kind === "move" || (!c.actions[e.action]?.plotStep && !c.upgradeByAction[e.action])));
  const active = useGame((s) => (s.activeAction ? (s.activeAction.kind === "action" ? `action:${s.activeAction.id}` : `move:${s.activeAction.to}`) : null));
  return (
    <ul className="action-grid">
      {entries.map((e) => (
        <ActionCell key={entryKey(e)} entry={e} active={active === entryKey(e)} />
      ))}
    </ul>
  );
}

function ActionCell({ entry, active }: { entry: OfferedEntry; active: boolean }) {
  const text = useText();
  const command = useCommand();
  const [open, setOpen] = useState(false);
  const label = entry.kind === "action" ? text.name("action", entry.action) : text.t("action.travelTo", { location: text.name("location", entry.to) });

  const onClick = () => {
    if (entry.locked) return;
    if (active) command({ type: "stopAction" });
    else if (entry.kind === "action") command({ type: "startAction", action: entry.action });
    else command({ type: "move", to: entry.to });
  };

  const button = (
    <button
      type="button"
      className={cx("action-button", entry.kind === "move" && "action-move", entry.locked && "locked", active && "active")}
      aria-disabled={entry.locked}
      aria-pressed={active}
      onClick={onClick}
    >
      <span className="action-label">{label}</span>
      {active && <ProgressBar />}
    </button>
  );

  return (
    <li className="action-cell">
      {entry.locked ? <WithTip tip={<Requirements results={entry.requirements} />}>{button}</WithTip> : button}
      {entry.kind === "action" && (
        <>
          <button type="button" className="details-toggle" aria-expanded={open} aria-label={text.t("action.details")} title={text.t("action.details")} onClick={() => setOpen(!open)}>
            {text.t("action.details")}
          </button>
          {open && <ActionDetailsPanel action={entry.action} />}
        </>
      )}
    </li>
  );
}

/** Fills left to right with the current loop's progress; pulses full when loops are sub-frame. */
export function ProgressBar() {
  const { driver, text } = useGameContext();
  const p = useGame((s) => {
    const a = activeProgress(s);
    if (!a) return null;
    const speed = driver.getSpeed();
    const pulse = speed > 0 && a.duration / speed < FRAME_MS;
    return { fraction: pulse ? 1 : Math.round(Math.min(1, a.elapsed / a.duration) * 1000) / 1000, pulse };
  });
  if (!p) return null;
  return (
    <span className={cx("progress", p.pulse && "progress-pulse")} role="progressbar" aria-label={text.t("action.progress")} aria-valuenow={Math.round(p.fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span className="progress-fill" data-testid="progress-fill" style={{ width: `${p.fraction * 100}%` }} />
    </span>
  );
}

export function ActionDetailsPanel({ action }: { action: string }) {
  const text = useText();
  const d = useGame((s, c) => actionDetails(s, c, action));
  return (
    <div className="popover action-details" role="region" aria-label={text.t("action.details")}>
      <p>{text.t("details.duration", { time: formatTicksAsSeconds(text, d.durationTicks) })}</p>
      <p>{text.t("details.success", { chance: formatPercent(text, d.successChance) })}</p>
      <p>{text.t("details.xp")}</p>
      <ul>
        {d.xp.map((x) => (
          <li key={x.subskill}>{text.t("details.xpEntry", { amount: x.amount, subskill: text.name("subskill", x.subskill) })}</li>
        ))}
      </ul>
      <p>{text.t("details.drops")}</p>
      <ul className="drop-table">
        {d.drops.length === 0 && <li>{text.t("details.noDrops")}</li>}
        {d.drops.map((drop, i) => (
          <li key={i}>
            {text.t("details.drop", {
              item: drop.item ? text.name("item", drop.item) : text.t("details.coins"),
              range: drop.min === drop.max ? drop.min : text.t("details.range", { min: drop.min, max: drop.max }),
              chance: formatPercent(text, drop.chance),
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
