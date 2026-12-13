/** Map view: known places with fast travel (the graphical map comes later). */
import { knownPlaces } from "../../sim/locations.ts";
import { cx } from "../common.tsx";
import { formatTicksAsSeconds } from "../format.ts";
import { useCommand, useGame, useText } from "../store.ts";

export function MapView() {
  const text = useText();
  const command = useCommand();
  const places = useGame((s, c) => knownPlaces(s, c));
  return (
    <section className="map-view">
      <h2>{text.t("map.heading")}</h2>
      <ul className="known-places">
        {places.map((p) => (
          <li key={p.location} className={cx("place", p.current && "place-current")} data-location={p.location}>
            <span className="place-name">{text.name("location", p.location)}</span>
            {p.current ? (
              <span className="place-here">{text.t("map.here")}</span>
            ) : (
              <button type="button" disabled={!p.reachable} onClick={() => command({ type: "fastTravel", to: p.location })}>
                {p.reachable && p.travelTicks !== null ? text.t("map.travel", { time: formatTicksAsSeconds(text, p.travelTicks) }) : text.t("map.noRoute")}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
