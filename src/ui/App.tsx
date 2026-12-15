/** Root of the prototype UI: builds the store, text and log, then renders the shell. */
import { useEffect, useState } from "react";
import type { Driver } from "../driver/driver.ts";
import type { SessionStart } from "../persistence/save.ts";
import { createText, type TextOptions } from "../text/text.ts";
import { formatDuration, joinList, summaryParts } from "./format.ts";
import { createLogStore } from "./log.ts";
import { OfflineDialog, showsOfflineDialog } from "./OfflineDialog.tsx";
import { Shell } from "./Shell.tsx";
import { createGameStore, GameContext, type GameContextValue, type Schedule } from "./store.ts";
import { UiStateProvider } from "./uiState.tsx";

export interface AppProps {
  driver: Driver;
  session: SessionStart;
  /** How store notifications are batched; defaults to once per animation frame. */
  schedule?: Schedule;
  textOptions?: TextOptions;
}

export function createGameContext(driver: Driver, schedule?: Schedule, textOptions?: TextOptions): GameContextValue {
  const text = createText(driver.content, textOptions);
  const log = createLogStore(text);
  driver.onEvents((events) => log.pushEvents(events));
  const replaced = new Set<() => void>();
  return {
    driver,
    store: createGameStore(driver, schedule),
    content: driver.content,
    text,
    log,
    replaceGame(state) {
      driver.replaceState(state);
      log.clear();
      for (const l of replaced) l();
    },
    onReplaced(listener) {
      replaced.add(listener);
      return () => replaced.delete(listener);
    },
  };
}

export function App({ driver, session, schedule, textOptions }: AppProps) {
  const [ctx] = useState(() => {
    const value = createGameContext(driver, schedule, textOptions);
    const summary = session.status === "loaded" ? session.catchUp : null;
    if (summary && showsOfflineDialog(summary)) {
      const parts = summaryParts(summary, value.text);
      if (parts.length > 0) {
        value.log.push(value.text.t("log.catchUp", { time: formatDuration(value.text, summary.elapsedMs), details: joinList(value.text, parts) }));
      }
    }
    return value;
  });
  const [dialogOpen, setDialogOpen] = useState(true);
  const [broken, setBroken] = useState(session.status === "broken" ? session.reason : null);
  // An imported game supersedes the start-up notices.
  useEffect(() => ctx.onReplaced(() => {
    setBroken(null);
    setDialogOpen(false);
  }), [ctx]);
  const summary = session.status === "loaded" ? session.catchUp : null;
  return (
    <GameContext.Provider value={ctx}>
      <UiStateProvider>
        <Shell broken={broken} />
        {dialogOpen && <OfflineDialog summary={summary} onClose={() => setDialogOpen(false)} />}
      </UiStateProvider>
    </GameContext.Provider>
  );
}
