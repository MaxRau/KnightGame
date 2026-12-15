/**
 * Dialogue panel (specs/ui-dialogue-view): replaces the Location view's sections while a
 * conversation is open. Which node is shown is UI state; every choice is a command.
 */
import { affinityTier, npcAffinity } from "../../sim/affinity.ts";
import { nodeView } from "../../sim/dialogue.ts";
import { cx, Requirements } from "../common.tsx";
import { useCommand, useGame, useText } from "../store.ts";
import { ProgressBar } from "./ActionGrid.tsx";

export interface Conversation {
  npc: string;
  node: string;
  /** Where it was opened; leaving the location closes it. */
  location: string;
}

export function DialoguePanel({ talk, onNode, onClose }: { talk: Conversation; onNode: (node: string) => void; onClose: () => void }) {
  const text = useText();
  const command = useCommand();
  const { npc, node } = talk;
  const view = useGame((s, c) => nodeView(s, c, npc, node));
  const affinity = useGame((s, c) => npcAffinity(s, c, npc));
  const name = text.name("npc", npc);
  if (!view) return null;

  const choose = (option: string) => {
    const r = command({ type: "chooseOption", npc, node, option });
    if (!r.ok) return;
    if (r.reply?.node) onNode(r.reply.node);
    else onClose();
  };

  return (
    <section className="dialogue-panel" aria-label={text.t("dialogue.label", { npc: name })}>
      <header className="dialogue-header">
        <h3>{name}</h3>
        <p className="dialogue-description">{text.describe("npc", npc)}</p>
        <p className="dialogue-affinity">{text.t("dialogue.affinity", { tier: text.t(`tier.${affinityTier(affinity)}`), value: affinity })}</p>
      </header>
      <p className="dialogue-line" data-testid="dialogue-line">{text.npcLine(npc, node)}</p>
      <ul className="dialogue-options">
        {view.options.map((o) => (
          <li key={o.id} className="dialogue-option" data-option={o.id}>
            <button type="button" className={cx("option-button", o.locked && "locked")} aria-disabled={o.locked} onClick={() => !o.locked && choose(o.id)}>
              {text.optionText(npc, o.id)}
            </button>
            {o.locked && <Requirements results={o.requirements} />}
          </li>
        ))}
      </ul>
      <ActiveActivity />
      <button type="button" className="dialogue-leave" onClick={onClose}>{text.t("dialogue.leave")}</button>
    </section>
  );
}

/** The action or move in progress, so work stays visible while talking. */
function ActiveActivity() {
  const text = useText();
  const command = useCommand();
  const activity = useGame((s) => {
    const a = s.activeAction;
    if (!a) return null;
    return a.kind === "action" ? text.name("action", a.id) : text.t("action.travelTo", { location: text.name("location", a.to) });
  });
  if (!activity) return null;
  return (
    <div className="dialogue-activity">
      <span>{text.t("dialogue.working", { activity })}</span>
      <ProgressBar />
      <button type="button" className="dialogue-stop" onClick={() => command({ type: "stopAction" })}>{text.t("dialogue.stop")}</button>
    </div>
  );
}
