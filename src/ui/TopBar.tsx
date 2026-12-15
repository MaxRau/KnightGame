/** Top bar: character name, Save (export) and Load (import), version, and the dev speed control. */
import { useState } from "react";
import pkg from "../../package.json";
import { ExportDialog, ImportDialog } from "./SaveDialogs.tsx";
import { SpeedControl } from "./SpeedControl.tsx";
import { useGame, useText } from "./store.ts";

export function TopBar() {
  const text = useText();
  const name = useGame((s) => s.characterName);
  const [dialog, setDialog] = useState<"export" | "import" | null>(null);
  const close = () => setDialog(null);
  return (
    <div className="top-bar">
      <span className="character-name" data-testid="character-name">{name}</span>
      <span className="top-actions">
        <button type="button" onClick={() => setDialog("export")}>{text.t("app.save")}</button>
        <button type="button" onClick={() => setDialog("import")}>{text.t("app.load")}</button>
      </span>
      {process.env.DEV_HOOKS === "true" && <SpeedControl />}
      <span className="version">{text.t("app.version", { version: pkg.version })}</span>
      {dialog === "export" && <ExportDialog onClose={close} />}
      {dialog === "import" && <ImportDialog onClose={close} />}
    </div>
  );
}
