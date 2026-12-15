/** Improvements section and Stats breakdown (specs/ui-improvements-view), against the fixture upgrades at "field". */
import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import { StatsView } from "../../src/ui/left/StatsView.tsx";
import { ImprovementsSection } from "../../src/ui/main/ImprovementsSection.tsx";
import { mount, stateWith, type Mounted } from "./helpers.tsx";

afterEach(cleanup);

const shown = (m: Mounted) => [...m.container.querySelectorAll("[data-upgrade]")].map((e) => e.getAttribute("data-upgrade"));
const buttonOf = (m: Mounted, upgrade: string) => m.container.querySelector(`[data-upgrade="${upgrade}"] .build-button`) as HTMLButtonElement;

describe("improvements section", () => {
  test("shows only the next unbuilt upgrade in each chain", () => {
    const m = mount(<ImprovementsSection />);
    expect(shown(m)).toEqual(["fx.clear", "fx.ditch", "fx.hand"]);
    m.load(stateWith((s) => { s.upgrades["fx.clear"] = true; }));
    expect(shown(m)).toEqual(["fx.scarecrow", "fx.ditch", "fx.hand"]);
  });

  test("a locked build lists its cost as unmet on hover and doesn't start", () => {
    const m = mount(<ImprovementsSection />, stateWith((s) => { s.upgrades["fx.clear"] = true; s.inventory.stick = 5; }));
    const btn = buttonOf(m, "fx.scarecrow");
    expect(btn.getAttribute("aria-disabled")).toBe("true");
    const tip = btn.closest(".has-tip")!.querySelector("[role=tooltip]") as HTMLElement;
    const cost = within(tip).getByText("✗ 20 × Stick");
    expect(cost.getAttribute("data-met")).toBe("false");
    fireEvent.click(btn);
    expect(m.driver.getState().activeAction).toBeNull();
  });

  test("building shows progress, and the built upgrade disappears from the section", () => {
    const m = mount(<ImprovementsSection />, stateWith((s) => { s.inventory.stick = 2; }));
    fireEvent.click(buttonOf(m, "fx.clear"));
    expect(buttonOf(m, "fx.clear").classList.contains("active")).toBe(true);
    expect(within(buttonOf(m, "fx.clear")).getByRole("progressbar")).toBeTruthy();
    m.run(() => m.driver.advanceTicks(5000));
    expect(m.driver.getState().upgrades["fx.clear"]).toBe(true);
    expect(shown(m)).not.toContain("fx.clear");
  });

  test("clicking an active build stops it", () => {
    const m = mount(<ImprovementsSection />);
    fireEvent.click(buttonOf(m, "fx.hand"));
    fireEvent.click(buttonOf(m, "fx.hand"));
    expect(m.driver.getState().activeAction).toBeNull();
  });

  test("details list the build time, the cost and the effects", () => {
    const m = mount(<ImprovementsSection />, stateWith((s) => { s.upgrades["fx.clear"] = true; }));
    const cell = m.container.querySelector('[data-upgrade="fx.scarecrow"]') as HTMLElement;
    fireEvent.click(within(cell).getByRole("button", { name: "Details" }));
    expect(within(cell).getByText("Cost:")).toBeTruthy();
    expect(within(cell).getByText("20 Stick")).toBeTruthy();
    expect(within(cell).getByText("+20% Field Yield")).toBeTruthy();
    expect(within(cell).getByText(/^Duration: /)).toBeTruthy();
    expect(m.missing).toEqual([]);
  });

  test("absent when every upgrade at the location is built", () => {
    const m = mount(<ImprovementsSection />, stateWith((s) => {
      for (const id of ["fx.clear", "fx.scarecrow", "fx.ditch", "fx.hand"]) s.upgrades[id] = true;
    }));
    expect(m.container.querySelector(".improvements-section")).toBeNull();
  });
});

describe("stats breakdown", () => {
  test("lists built upgrades as an Improvements source", () => {
    const m = mount(<StatsView />, stateWith((s) => { s.upgrades["fx.clear"] = true; s.upgrades["fx.scarecrow"] = true; }));
    const row = m.container.querySelector('[data-attribute="field_yield"]') as HTMLElement;
    expect(within(row).getByText("Scarecrow (improvement): +0.2")).toBeTruthy();
  });
});
