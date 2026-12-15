/** Improvements tab (specs/ui-improvements-view): every built upgrade with its description and effects. */
import { builtUpgrades } from "../../sim/upgrades.ts";
import { formatEffect } from "../format.ts";
import { useGame, useText } from "../store.ts";

export function ImprovementsView() {
  const text = useText();
  const built = useGame((s, c) => builtUpgrades(s, c).map((id) => ({ id, effects: Object.entries(c.upgrades[id]!.effects) })));
  if (built.length === 0) return <p className="empty">{text.t("improvements.empty")}</p>;
  return (
    <ul className="improvements-list">
      {built.map((u) => (
        <li key={u.id} className="improvement" data-upgrade={u.id}>
          <span className="improvement-name">{text.name("upgrade", u.id)}</span>
          <p className="improvement-description">{text.describe("upgrade", u.id)}</p>
          {u.effects.length > 0 && (
            <ul className="effect-list">
              {u.effects.map(([attr, amount]) => <li key={attr}>{formatEffect(text, attr, amount)}</li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
