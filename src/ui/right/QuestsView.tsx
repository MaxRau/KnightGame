/**
 * Quests tab (specs/ui-quests-view): active quests with objective progress (ready ones first),
 * fast turn-in, abandon with confirmation, and a collapsed list of completed quests.
 */
import { useState } from "react";
import { queryQuests, turnInRoute, type ObjectiveProgress, type QuestReport } from "../../sim/quests.ts";
import { objectiveLabel } from "../../text/quests.ts";
import { cx, WithTip } from "../common.tsx";
import { Modal } from "../Modal.tsx";
import { useCommand, useGame, useText } from "../store.ts";
import { useUiState } from "../uiState.tsx";

export function QuestsView() {
  const text = useText();
  const quests = useGame((s, c) => queryQuests(s, c));
  const open = quests.filter((q) => q.status === "ready" || q.status === "active").sort((a, b) => Number(b.status === "ready") - Number(a.status === "ready"));
  const done = quests.filter((q) => q.status === "completed");
  return (
    <section className="quests-view" aria-label={text.t("tab.quests")}>
      {open.length === 0 ? (
        <p className="empty-note">{text.t("quests.empty")}</p>
      ) : (
        <ul className="quest-list">
          {open.map((q) => <QuestCard key={q.quest} report={q} />)}
        </ul>
      )}
      {done.length > 0 && (
        <details className="quests-completed">
          <summary>{text.t("quests.completed", { count: done.length })}</summary>
          <ul>
            {done.map((q) => <li key={q.quest}>{text.name("quest", q.quest)}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

function QuestCard({ report }: { report: QuestReport }) {
  const text = useText();
  const { quest, status } = report;
  const giver = useGame((_, c) => c.quests[quest]!.giver);
  const [confirming, setConfirming] = useState(false);
  const command = useCommand();
  const name = text.name("quest", quest);
  return (
    <li className={cx("quest-card", status === "ready" && "quest-ready")} data-quest={quest}>
      <header className="quest-header">
        <h3>{name}</h3>
        <span className="quest-status">{text.t(`quests.status.${status}`)}</span>
      </header>
      <p className="quest-giver">{text.t("quests.giver", { npc: text.name("npc", giver) })}</p>
      <p className="quest-description">{text.describe("quest", quest)}</p>
      <ul className="quest-objectives">
        {report.objectives.map((o, i) => <Objective key={i} quest={quest} index={i} progress={o} />)}
      </ul>
      <div className="quest-actions">
        {status === "ready" && <TurnInButton quest={quest} />}
        <button type="button" className="quest-abandon" onClick={() => setConfirming(true)}>{text.t("quests.abandon")}</button>
      </div>
      {confirming && (
        <Modal title={text.t("quests.abandonTitle")} className="quest-dialog">
          <p>{text.t("quests.abandonConfirm", { quest: name })}</p>
          <div className="dialog-buttons">
            <button type="button" onClick={() => { command({ type: "abandonQuest", quest }); setConfirming(false); }}>{text.t("common.confirm")}</button>
            <button type="button" onClick={() => setConfirming(false)}>{text.t("common.cancel")}</button>
          </div>
        </Modal>
      )}
    </li>
  );
}

function Objective({ quest, index, progress }: { quest: string; index: number; progress: ObjectiveProgress }) {
  const text = useText();
  const label = useGame((s, c) => objectiveLabel(c, text, quest, index, s));
  const counted = progress.required > 1;
  return (
    <li className={cx("quest-objective", progress.met && "met")} data-met={progress.met}>
      {counted
        ? text.t("quests.objective", { label, current: progress.current, required: progress.required })
        : text.t(progress.met ? "requirement.met" : "requirement.unmet", { label })}
    </li>
  );
}

function TurnInButton({ quest }: { quest: string }) {
  const text = useText();
  const command = useCommand();
  const { setMainTab, setTalk, setTurnIn } = useUiState();
  const route = useGame((s, c) => turnInRoute(s, c, quest));
  const npc = useGame((_, c) => c.quests[quest]!.turnIn.npc ?? c.quests[quest]!.giver);

  const onClick = () => {
    if (!route.ok) return;
    setMainTab("location");
    if (route.travelTicks === 0) {
      setTurnIn(null);
      const r = command({ type: "openConversation", npc: route.npc });
      if (r.ok) setTalk({ npc: route.npc, node: route.node, location: route.location });
      return;
    }
    const r = command({ type: "fastTravel", to: route.location });
    if (r.ok) setTurnIn({ quest, npc: route.npc, node: route.node, location: route.location });
  };

  const button = (
    <button type="button" className={cx("quest-turn-in", !route.ok && "locked")} aria-disabled={!route.ok} onClick={onClick}>
      {text.t("quests.turnIn")}
    </button>
  );
  if (route.ok) return button;
  return <WithTip tip={text.t(route.reason === "npcLocked" ? "quests.npcLocked" : "quests.unreachable", { npc: text.name("npc", npc) })}>{button}</WithTip>;
}
