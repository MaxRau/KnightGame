/** Improvements section (specs/ui-improvements-view): build buttons for the next unbuilt upgrade in each chain. */
import { useState } from "react";
import { actionDuration } from "../../sim/actions.ts";
import { buildAvailability, visibleUpgradesAt } from "../../sim/upgrades.ts";
import { cx, Requirements, WithTip } from "../common.tsx";
import { formatEffect, formatTicksAsSeconds } from "../format.ts";
import { useCommand, useGame, useText } from "../store.ts";
import { ProgressBar } from "./ActionGrid.tsx";

export function ImprovementsSection() {
  const text = useText();
  const upgrades = useGame((s, c) => visibleUpgradesAt(s, c, s.location));
  if (upgrades.length === 0) return null;
  return (
    <section className="improvements-section" aria-label={text.t("improvements.heading")}>
      <h3>{text.t("improvements.heading")}</h3>
      <ul className="action-grid">
        {upgrades.map((id) => <ImprovementCell key={id} upgrade={id} />)}
      </ul>
    </section>
  );
}

function ImprovementCell({ upgrade }: { upgrade: string }) {
  const text = useText();
  const command = useCommand();
  const [open, setOpen] = useState(false);
  const action = useGame((_, c) => c.upgrades[upgrade]!.action);
  const avail = useGame((s, c) => buildAvailability(s, c, upgrade));
  const active = useGame((s) => s.activeAction?.kind === "action" && s.activeAction.id === action);

  const onClick = () => {
    if (active) command({ type: "stopAction" });
    else if (!avail.locked) command({ type: "startAction", action });
  };

  const button = (
    <button
      type="button"
      className={cx("action-button", "build-button", avail.locked && "locked", active && "active")}
      aria-disabled={avail.locked}
      aria-pressed={active}
      onClick={onClick}
    >
      <span className="action-label">{text.name("upgrade", upgrade)}</span>
      {active && <ProgressBar />}
    </button>
  );

  return (
    <li className="action-cell" data-upgrade={upgrade}>
      {avail.locked ? <WithTip tip={<Requirements results={avail.requirements} />}>{button}</WithTip> : button}
      <button type="button" className="details-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {text.t("action.details")}
      </button>
      {open && <ImprovementDetails upgrade={upgrade} />}
    </li>
  );
}

function ImprovementDetails({ upgrade }: { upgrade: string }) {
  const text = useText();
  const d = useGame((s, c) => {
    const u = c.upgrades[upgrade]!;
    return { duration: actionDuration(s, c, u.action), cost: u.cost, effects: Object.entries(u.effects) };
  });
  return (
    <div className="popover action-details" role="region" aria-label={text.t("action.details")}>
      <p>{text.describe("upgrade", upgrade)}</p>
      <p>{text.t("details.duration", { time: formatTicksAsSeconds(text, d.duration) })}</p>
      <p>{text.t("details.cost")}</p>
      <ul className="cost-list">
        {d.cost.length === 0 && <li>{text.t("details.noCost")}</li>}
        {d.cost.map((c) => <li key={c.item}>{text.t("details.costEntry", { count: c.count, item: text.name("item", c.item) })}</li>)}
      </ul>
      {d.effects.length > 0 && (
        <>
          <p>{text.t("details.effects")}</p>
          <ul className="effect-list">
            {d.effects.map(([attr, amount]) => <li key={attr}>{formatEffect(text, attr, amount)}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
