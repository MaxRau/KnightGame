/** Every view renders through the text layer: no content ids, catalog keys or missing text. */
import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import { OfflineDialog } from "../../src/ui/OfflineDialog.tsx";
import { Shell } from "../../src/ui/Shell.tsx";
import { parseScenario, runScenario } from "../harness/scenario.ts";
import happyPath from "../test_data/fixture_happy_path.json";
import { content, mount } from "./helpers.tsx";

afterEach(cleanup);

/** Catalog keys and content ids that are clearly identifiers (dotted or snake_case). */
const forbidden = [
  ...Object.keys(content.text).filter((k) => k.includes(".")),
  ...[content.items, content.actions, content.locations, content.subskills, content.skills, content.attributes, content.flags, content.categories]
    .flatMap((table) => Object.keys(table))
    .filter((id) => id.includes(".") || id.includes("_")),
];

function expectClean(text: string, where: string) {
  const leaks = forbidden.filter((f) => text.includes(f));
  expect({ where, leaks }).toEqual({ where, leaks: [] });
  expect(text).not.toContain(content.text["text.missing"]!);
}

describe("UI text", () => {
  test("every view renders without ids, catalog keys or missing text", () => {
    const result = runScenario(parseScenario(happyPath));
    expect(result.ok).toBe(true);
    const m = mount(<Shell broken={null} />, result.state);
    const body = () => document.body.textContent ?? "";
    const left = within(m.container.querySelector("[data-region=left]") as HTMLElement);
    const main = within(m.container.querySelector("[data-region=main]") as HTMLElement);

    // Location view with details open, plus some log lines.
    for (const b of main.getAllByRole("button", { name: "Details" })) fireEvent.click(b);
    m.run(() => m.driver.advanceTicks(10_000));
    m.run(() => void m.driver.dispatch({ type: "switchLoadout", index: 0 }));
    expectClean(body(), "location");

    fireEvent.click(m.getByRole("tab", { name: "Map" }));
    expectClean(body(), "map");

    expectClean(body(), "inventory");
    fireEvent.click(left.getByRole("tab", { name: "Equipment" }));
    fireEvent.click(m.container.querySelector("[data-slot=companion] .slot-item")!);
    fireEvent.click(m.container.querySelector(".slot-picker [data-item=charm]")!);
    expectClean(body(), "equipment + picker");

    fireEvent.click(left.getByRole("tab", { name: "Stats" }));
    expectClean(body(), "stats");
    fireEvent.click(left.getByRole("tab", { name: "Skills" }));
    expectClean(body(), "skills");

    expect(m.missing).toEqual([]);
  });

  test("offline dialog renders through the text layer", () => {
    const m = mount(
      <OfflineDialog
        summary={{ elapsedMs: 7_200_000, ticks: 7_200_000, xp: { "herbalism.gathering": 400 }, levels: [{ subskill: "herbalism.gathering", level: 2 }], items: { "herb.berry": 3 }, coins: 12 }}
        onClose={() => {}}
      />,
    );
    expectClean(document.body.textContent ?? "", "offline dialog");
    expect(m.missing).toEqual([]);
  });
});
