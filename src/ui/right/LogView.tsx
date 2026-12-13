/** The Log tab: formatted simulation events, newest first (specs/ui-event-log). */
import { useSyncExternalStore } from "react";
import { useGameContext } from "../store.ts";

export function LogView() {
  const { log, text } = useGameContext();
  const entries = useSyncExternalStore(log.subscribe, log.entries);
  if (entries.length === 0) return <p className="empty">{text.t("log.empty")}</p>;
  return (
    <ol className="event-log" data-testid="event-log">
      {entries.map((e) => <li key={e.id}>{e.text}</li>)}
    </ol>
  );
}
