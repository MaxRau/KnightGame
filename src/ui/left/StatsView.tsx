/** Stats view (specs/ui-stats-view): effective attributes with a breakdown on hover/focus. */
import { attributeBreakdown } from "../../sim/attributes.ts";
import { TICKS_PER_MS } from "../../persistence/save.ts";
import { signed, WithTip } from "../common.tsx";
import { formatDuration } from "../format.ts";
import { useGame, useText } from "../store.ts";

export function StatsView() {
  const text = useText();
  const rows = useGame((s, c) =>
    c.attributeOrder
      .filter((id) => c.attributes[id]!.visible)
      .map((id) => {
        const b = attributeBreakdown(s, c, id);
        return {
          id,
          ...b,
          factions: b.factions.map((x) => ({ ...x, faction: c.ranks[x.rank]!.faction })),
          // Whole seconds, so the view re-renders once per second rather than every frame.
          buffs: b.buffs.map((x) => ({ ...x, secondsLeft: Math.ceil((x.expiresAt - s.tick) / TICKS_PER_MS / 1000) })),
        };
      }),
  );
  return (
    <section className="stats-view">
      <ul className="attribute-list">
        {rows.map((r) => (
          <li key={r.id} className="attribute" data-attribute={r.id}>
            <WithTip
              tip={
                <span className="breakdown">
                  <span>{text.t("stats.base", { value: r.base })}</span>
                  {r.rewards.map((x) => (
                    <span key={`${x.subskill}:${x.level}`}>
                      {text.t("stats.reward", { subskill: text.name("subskill", x.subskill), level: x.level, amount: signed(x.amount) })}
                    </span>
                  ))}
                  {r.equipment.map((x) => (
                    <span key={x.item}>{text.t("stats.equipment", { item: text.name("item", x.item), amount: signed(x.amount) })}</span>
                  ))}
                  {r.upgrades.map((x) => (
                    <span key={x.upgrade}>{text.t("stats.upgrade", { upgrade: text.name("upgrade", x.upgrade), amount: signed(x.amount) })}</span>
                  ))}
                  {r.factions.map((x) => (
                    <span key={x.rank}>{text.t("stats.faction", { rank: text.name("rank", x.rank), faction: text.name("faction", x.faction), amount: signed(x.amount) })}</span>
                  ))}
                  {r.buffs.map((x) => (
                    <span key={x.source}>
                      {text.t("stats.buff", { buff: text.buffLabel(x.source), amount: signed(x.amount), time: formatDuration(text, x.secondsLeft * 1000) })}
                    </span>
                  ))}
                </span>
              }
            >
              <span className="attribute-row" tabIndex={0}>
                <span className="attribute-name">{text.name("attribute", r.id)}</span>{" "}
                <span className="attribute-value" data-testid={`attr-${r.id}`}>{r.total}</span>
              </span>
            </WithTip>
          </li>
        ))}
      </ul>
    </section>
  );
}
