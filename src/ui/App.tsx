/**
 * Placeholder UI shell. The prototype UI arrives in the add-prototype-ui change; this only
 * proves the app boots and renders a few values through the text layer.
 */
import { useMemo, useSyncExternalStore } from "react";
import type { Driver } from "../driver/driver.ts";
import type { SessionStart } from "../persistence/save.ts";
import { createText } from "../text/text.ts";

export function App({ driver, session }: { driver: Driver; session: SessionStart }) {
  const state = useSyncExternalStore(driver.subscribe, driver.getState);
  const text = useMemo(() => createText(driver.content), [driver]);
  return (
    <main>
      <h1>{state.characterName}</h1>
      <p data-testid="location">{text.name("location", state.location)}</p>
      {session.status === "broken" && <p role="alert">{text.t(session.reason === "newer" ? "save.newer" : "save.corrupt")}</p>}
    </main>
  );
}
