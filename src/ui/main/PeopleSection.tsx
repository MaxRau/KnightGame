/** People section (specs/ui-dialogue-view): the NPCs present here, with affinity tier; click to talk. */
import { presentNpcs } from "../../sim/npcs.ts";
import { cx, Requirements, WithTip } from "../common.tsx";
import { useGame, useText } from "../store.ts";

export function PeopleSection({ onTalk }: { onTalk: (npc: string) => void }) {
  const text = useText();
  const people = useGame((s, c) => presentNpcs(s, c));
  if (people.length === 0) return null;
  return (
    <section className="people-section" aria-label={text.t("people.heading")}>
      <h3>{text.t("people.heading")}</h3>
      <ul className="people-list">
        {people.map((p) => {
          const button = (
            <button
              type="button"
              className={cx("person-button", p.locked && "locked")}
              aria-disabled={p.locked}
              aria-label={text.t("people.talk", { npc: text.name("npc", p.npc) })}
              onClick={() => !p.locked && onTalk(p.npc)}
            >
              <span className="person-name">{text.name("npc", p.npc)}</span>
              <span className="person-tier">{text.t(`tier.${p.tier}`)}</span>
            </button>
          );
          return (
            <li key={p.npc} className="person" data-npc={p.npc}>
              {p.locked ? <WithTip tip={<Requirements results={p.requirements} />}>{button}</WithTip> : button}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
