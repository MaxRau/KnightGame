/** Location view (specs/ui-main-view): header, plot cards, the action/move grid, then improvements. */
import { useGame, useText } from "../store.ts";
import { ActionGrid } from "./ActionGrid.tsx";
import { ImprovementsSection } from "./ImprovementsSection.tsx";
import { PlotCards } from "./PlotCards.tsx";

export function LocationView() {
  const text = useText();
  const location = useGame((s) => s.location);
  return (
    <section className="location-view">
      <header className="location-header">
        <h2 data-testid="location">{text.name("location", location)}</h2>
        <p className="location-description">{text.describe("location", location)}</p>
      </header>
      <PlotCards />
      <ActionGrid />
      <ImprovementsSection />
    </section>
  );
}
