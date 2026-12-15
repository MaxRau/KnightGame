/**
 * Save export and import dialogs (specs/ui-shell "Export dialog", "Import dialog"; specs/persistence
 * "Save export", "Save import"). Import never touches the game until the player confirms.
 */
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { exportSave, importSave } from "../persistence/save.ts";
import type { GameState } from "../sim/types.ts";
import { useGameContext, useText } from "./store.ts";

/**
 * Rendered into document.body: the top bar that opens these dialogs is its own grid region,
 * and later regions (the main panel) would otherwise paint over the backdrop and take clicks.
 */
function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return createPortal(
    <div className="dialog-backdrop">
      <div className="dialog save-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** `knightgame-<name>-<yyyy-mm-dd>.txt`, with the name reduced to safe filename characters. */
export function saveFileName(characterName: string, date: Date): string {
  const name = characterName.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "save";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `knightgame-${name}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.txt`;
}

export function ExportDialog({ onClose, now = Date.now }: { onClose: () => void; now?: () => number }) {
  const text = useText();
  const { driver } = useGameContext();
  // Taken once, when the dialog opens.
  const [snapshot] = useState(() => {
    const at = now();
    const state = driver.getState();
    return { save: exportSave(state, at), name: state.characterName, at };
  });
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const box = useRef<HTMLTextAreaElement>(null);

  const onCopy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(snapshot.save);
      setCopy("copied");
    } catch {
      box.current?.select();
      setCopy("failed");
    }
  };

  const onDownload = () => {
    const url = URL.createObjectURL(new Blob([snapshot.save], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = saveFileName(snapshot.name, new Date(snapshot.at));
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog title={text.t("save.export.title")}>
      <p>{text.t("save.export.help")}</p>
      <textarea ref={box} className="save-text" readOnly value={snapshot.save} aria-label={text.t("save.export.title")} data-testid="export-text" rows={6} />
      {copy === "failed" && <p role="status">{text.t("save.export.copyFailed")}</p>}
      <div className="dialog-buttons">
        <button type="button" onClick={onCopy}>{text.t(copy === "copied" ? "save.export.copied" : "save.export.copy")}</button>
        <button type="button" onClick={onDownload}>{text.t("save.export.download")}</button>
        <button type="button" onClick={onClose}>{text.t("common.close")}</button>
      </div>
    </Dialog>
  );
}

type ImportPhase =
  | { phase: "input"; error: string | null }
  | { phase: "confirm"; state: GameState; savedAt: number; dropped: number };

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const text = useText();
  const { content, replaceGame } = useGameContext();
  const [value, setValue] = useState("");
  const [phase, setPhase] = useState<ImportPhase>({ phase: "input", error: null });

  const check = (raw: string) => {
    if (raw.trim() === "") return setPhase({ phase: "input", error: text.t("save.import.empty") });
    const r = importSave(raw, content);
    if (r.status === "loaded") setPhase({ phase: "confirm", state: r.state, savedAt: r.savedAt, dropped: r.warnings.length });
    else setPhase({ phase: "input", error: text.t(r.status === "newer" ? "save.import.newer" : "save.import.notSave") });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    setValue(raw);
    check(raw);
  };

  if (phase.phase === "confirm") {
    return (
      <Dialog title={text.t("save.import.confirmTitle")}>
        <p data-testid="import-summary">{text.t("save.import.confirm", { name: phase.state.characterName, time: new Date(phase.savedAt).toLocaleString() })}</p>
        {phase.dropped > 0 && <p>{text.t("save.import.dropped", { count: phase.dropped })}</p>}
        <div className="dialog-buttons">
          <button type="button" onClick={() => { replaceGame(phase.state); onClose(); }}>{text.t("common.confirm")}</button>
          <button type="button" onClick={onClose}>{text.t("common.cancel")}</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={text.t("save.import.title")}>
      <p>{text.t("save.import.help")}</p>
      <textarea className="save-text" value={value} onChange={(e) => setValue(e.target.value)} aria-label={text.t("save.import.paste")} data-testid="import-text" rows={6} />
      <label className="save-file">
        {text.t("save.import.file")}
        <input type="file" accept=".txt,text/plain" data-testid="import-file" onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>
      {phase.error && <p role="alert" className="alert">{phase.error}</p>}
      <div className="dialog-buttons">
        <button type="button" onClick={() => check(value)}>{text.t("save.import.load")}</button>
        <button type="button" onClick={onClose}>{text.t("common.cancel")}</button>
      </div>
    </Dialog>
  );
}
