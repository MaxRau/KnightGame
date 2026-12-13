/** Skill view (specs/ui-skill-view): collapsible outline with rolled-up completion. */
import { evaluateCondition } from "../../sim/conditions.ts";
import { MAX_LEVEL, skillProgress, subskillXp } from "../../sim/skills.ts";
import { Bar, cx, Requirements, WithTip } from "../common.tsx";
import { useContent, useGame, useText } from "../store.ts";
import { useUiState } from "../uiState.tsx";

function Toggle({ id, label }: { id: string; label: string }) {
  const text = useText();
  const ui = useUiState();
  const expanded = ui.isExpanded(id);
  return (
    <button type="button" className="outline-toggle" aria-expanded={expanded} onClick={() => ui.toggle(id)}>
      <span aria-hidden="true">{text.t(expanded ? "outline.expanded" : "outline.collapsed")}</span>
      <span className="outline-label">{label}</span>
    </button>
  );
}

export function SkillView() {
  const text = useText();
  const content = useContent();
  const ui = useUiState();
  const progress = useGame((s, c) => skillProgress(s, c));
  return (
    <section className="skill-view">
      <div className="outline-row outline-overall" data-node="overall">
        <span className="outline-label">{text.t("skills.overall")}</span>
        <Bar fraction={progress.overall.fraction} />
      </div>
      <ul className="outline">
        {content.categoryOrder.map((catId) => {
          const cat = content.categories[catId]!;
          const key = `category:${catId}`;
          const skills = Object.keys(content.skills).sort().filter((id) => content.skills[id]!.category === catId);
          return (
            <li key={catId} className="outline-category" data-node={key}>
              <div className="outline-row">
                <Toggle id={key} label={text.t("skills.category", { name: text.name("category", catId), direction: text.t(`direction.${cat.direction}`) })} />
                <Bar fraction={progress.categories[catId]?.fraction ?? 0} />
              </div>
              {ui.isExpanded(key) && (
                <ul>
                  {skills.map((skillId) =>
                    progress.skills[skillId]?.discovered ? (
                      <SkillNode key={skillId} skillId={skillId} fraction={progress.skills[skillId]!.fraction} />
                    ) : (
                      <li key={skillId} className="outline-skill undiscovered">{text.t("skills.undiscovered")}</li>
                    ),
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SkillNode({ skillId, fraction }: { skillId: string; fraction: number }) {
  const text = useText();
  const content = useContent();
  const ui = useUiState();
  const key = `skill:${skillId}`;
  const latin = text.latinName("skill", skillId);
  const name = text.name("skill", skillId);
  return (
    <li className="outline-skill" data-node={key}>
      <div className="outline-row">
        <Toggle id={key} label={latin ? text.t("skills.latin", { name, latin }) : name} />
        <Bar fraction={fraction} />
      </div>
      {ui.isExpanded(key) && (
        <ul>
          {content.skills[skillId]!.subskills.map((sub) => <SubskillRow key={sub.id} subskill={sub.id} />)}
        </ul>
      )}
    </li>
  );
}

function SubskillRow({ subskill }: { subskill: string }) {
  const text = useText();
  const content = useContent();
  const def = content.subskills[subskill]!;
  const info = useGame((s, c) => {
    const st = s.subskills[subskill];
    if (!st?.unlocked) return { unlocked: false as const, requirements: evaluateCondition(def.unlock, s, c).leaves };
    return { unlocked: true as const, ...subskillXp(s, c, subskill) };
  });
  const name = text.name("subskill", subskill);

  if (!info.unlocked) {
    return (
      <li className="outline-subskill locked" data-node={`subskill:${subskill}`}>
        <span className="outline-label">{name}</span> <span className="hint">{text.t("skills.locked")}</span>
        <Requirements results={info.requirements} />
      </li>
    );
  }

  const rewards = [...def.rewards].sort((a, b) => a.level - b.level);
  const nextLevel = rewards.find((r) => r.level > info.level)?.level;
  return (
    <li className="outline-subskill" data-node={`subskill:${subskill}`}>
      <span className="outline-label">{name}</span>{" "}
      <span className="subskill-level">{text.t("skills.level", { level: info.level, max: MAX_LEVEL })}</span>
      <Bar fraction={info.fraction} label={info.next === null ? text.t("skills.max") : text.t("skills.xp", { xp: info.xp, next: info.next })} />
      <span className="reward-markers">
        {rewards.map((r) => {
          const state = r.level <= info.level ? "earned" : r.level === nextLevel ? "next" : "later";
          return (
            <WithTip key={r.level} tip={text.t("skills.reward", { level: r.level, label: text.rewardLabel(subskill, r.level) })}>
              <span className={cx("reward-marker", `reward-${state}`)} data-reward={state} tabIndex={0}>
                {text.t(state === "earned" ? "skills.markerEarned" : state === "next" ? "skills.markerNext" : "skills.markerLater")}
              </span>
            </WithTip>
          );
        })}
      </span>
    </li>
  );
}
