/** Location view (specs/ui-main-view): header plus the action/move grid. */
import { useGame, useText } from "../store.ts";
import { ActionGrid } from "./ActionGrid.tsx";

export function LocationView() {
  const text = useText();
  const location = useGame((s) => s.location);
  return (
    <section className="location-view">
      <header className="location-header">
        <h2 data-testid="location">{text.name("location", location)}</h2>
        <p className="location-description">{text.describe("location", location)}</p>
      </header>
      <ActionGrid />
    </section>
  );
}
