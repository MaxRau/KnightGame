/**
 * Factions tab (specs/ui-factions-view): known factions, joined first, with rank, reputation,
 * held rank rewards, what joining or the next rank needs, and an expandable rank ladder.
 */
import type { RewardEffect } from "../../content/schema.ts";
import { queryFactions, type FactionReport } from "../../sim/factions.ts";
import { cx, Requirements, signed } from "../common.tsx";
import { useGame, useText } from "../store.ts";

export function FactionsView() {
  const text = useText();
  const factions = useGame((s, c) => queryFactions(s, c));
  return (
    <section className="factions-view" aria-label={text.t("tab.factions")}>
      {factions.length === 0 ? (
        <p className="empty-note">{text.t("factions.empty")}</p>
      ) : (
        <ul className="faction-list">
          {factions.map((f) => <FactionCard key={f.faction} report={f} />)}
        </ul>
      )}
    </section>
  );
}

/** Display labels of rank rewards; flags are not shown. */
function useRewardLabels(rewards: readonly RewardEffect[]): string[] {
  const text = useText();
  return rewards.flatMap((r) => (r.type === "attribute" ? [text.t("factions.reward", { amount: signed(r.add), attribute: text.name("attribute", r.attribute) })] : []));
}

function FactionCard({ report }: { report: FactionReport }) {
  const text = useText();
  const { faction, member, rank, reputation, held, next } = report;
  const ranks = useGame((_, c) => c.factions[faction]!.ranks);
  const heldRewards = useRewardLabels(ranks.filter((r) => held.includes(r.id)).flatMap((r) => r.rewards));
  return (
    <li className={cx("faction-card", member && "faction-member")} data-faction={faction}>
      <header className="faction-header">
        <h3>{text.name("faction", faction)}</h3>
        <span className="faction-rank">{rank ? text.name("rank", rank) : text.t("factions.notMember")}</span>
      </header>
      <p className="faction-description">{text.describe("faction", faction)}</p>
      <p className="faction-reputation">{text.t("factions.reputation", { amount: reputation })}</p>
      {heldRewards.length > 0 && <p className="faction-held">{text.t("factions.held", { rewards: heldRewards.join(", ") })}</p>}
      {next === null ? (
        <p className="faction-top">{text.t("factions.topRank")}</p>
      ) : (
        <div className="faction-next">
          <p>{text.t(member ? "factions.next" : "factions.join", { rank: text.name("rank", next.rank) })}</p>
          {next.requirements.length > 0 && <Requirements results={next.requirements} />}
          {next.allowed && <p className="faction-ready">{text.t(member ? "factions.promotionReady" : "factions.joinReady")}</p>}
        </div>
      )}
      <details className="faction-ranks">
        <summary>{text.t("factions.ranks")}</summary>
        <ol>
          {ranks.map((r) => <RankRow key={r.id} id={r.id} held={held.includes(r.id)} minReputation={r.minReputation} rewards={r.rewards} />)}
        </ol>
      </details>
    </li>
  );
}

function RankRow({ id, held, minReputation, rewards }: { id: string; held: boolean; minReputation: number; rewards: readonly RewardEffect[] }) {
  const text = useText();
  const labels = useRewardLabels(rewards);
  return (
    <li className={cx("faction-rank-row", held && "held")} data-rank={id} data-held={held}>
      {text.t("factions.rankLine", { rank: text.name("rank", id), min: minReputation })}
      {labels.length > 0 && <span className="faction-rank-rewards"> {labels.join(", ")}</span>}
      {held && <span className="faction-rank-held"> {text.t("factions.rankHeld")}</span>}
    </li>
  );
}
