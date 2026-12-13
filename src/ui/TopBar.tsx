/** Top bar: character name, disabled Save/Load (stage 2), version, and the dev speed control. */
import pkg from "../../package.json";
import { WithTip } from "./common.tsx";
import { SpeedControl } from "./SpeedControl.tsx";
import { useGame, useText } from "./store.ts";

export function TopBar() {
  const text = useText();
  const name = useGame((s) => s.characterName);
  return (
    <div className="top-bar">
      <span className="character-name" data-testid="character-name">{name}</span>
      <span className="top-actions">
        <WithTip tip={text.t("app.saveSoon")}>
          <button type="button" disabled>{text.t("app.save")}</button>
        </WithTip>
        <WithTip tip={text.t("app.loadSoon")}>
          <button type="button" disabled>{text.t("app.load")}</button>
        </WithTip>
      </span>
      {process.env.DEV_HOOKS === "true" && <SpeedControl />}
      <span className="version">{text.t("app.version", { version: pkg.version })}</span>
    </div>
  );
}
