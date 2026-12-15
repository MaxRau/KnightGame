import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import pkg from "../../package.json";
import { Shell } from "../../src/ui/Shell.tsx";
import { mount, stateWith } from "./helpers.tsx";

afterEach(cleanup);

const region = (container: HTMLElement, name: string) => container.querySelector(`[data-region=${name}]`) as HTMLElement;

describe("shell", () => {
  test("all six regions are present", () => {
    const { container } = mount(<Shell broken={null} />);
    for (const name of ["top", "tabs", "main", "left", "right", "bottom"]) expect(region(container, name)).not.toBeNull();
    expect(region(container, "bottom").textContent).toBe("");
  });

  test("top bar shows name, disabled Save/Load with tooltips, and version", () => {
    const { container, getByRole } = mount(<Shell broken={null} />);
    const top = within(region(container, "top"));
    expect(top.getByText("Tester")).toBeTruthy();
    const save = top.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    const load = top.getByRole("button", { name: "Load" }) as HTMLButtonElement;
    expect(save.disabled && load.disabled).toBe(true);
    expect(save.parentElement!.querySelector("[role=tooltip]")!.textContent).toBe("Saving to file is not available yet.");
    expect(top.getByText(`v${pkg.version}`)).toBeTruthy();
    // Dev speed control is absent unless the build sets DEV_HOOKS.
    expect(container.querySelector("[data-testid=speed-control]")).toBeNull();
  });

  test("main tab bar switches between Location (default) and Map", () => {
    const { container } = mount(<Shell broken={null} />);
    const main = region(container, "main");
    expect(main.querySelector(".location-view")).not.toBeNull();
    fireEvent.click(within(region(container, "tabs")).getByRole("tab", { name: "Map" }));
    expect(main.querySelector(".map-view")).not.toBeNull();
    expect(within(main).getByText("Known places")).toBeTruthy();
  });

  test("left tabs switch the left panel without changing the main panel", () => {
    const { container } = mount(<Shell broken={null} />);
    const left = region(container, "left");
    const tabs = within(left).getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Inventory", "Equipment", "Stats", "Skills", "Improvements"]);
    const mainBefore = region(container, "main").innerHTML;
    fireEvent.click(within(left).getByRole("tab", { name: "Skills" }));
    expect(left.querySelector(".skill-view")).not.toBeNull();
    expect(region(container, "main").innerHTML).toBe(mainBefore);
  });

  test("the Improvements tab lists built upgrades with readable effects, or says none are built", () => {
    const empty = mount(<Shell broken={null} />);
    let left = region(empty.container, "left");
    fireEvent.click(within(left).getByRole("tab", { name: "Improvements" }));
    expect(within(left).getByText("You have built no improvements yet.")).toBeTruthy();
    cleanup();

    const { container } = mount(<Shell broken={null} />, stateWith((s) => { s.upgrades = { "fx.clear": true, "fx.scarecrow": true }; }));
    left = region(container, "left");
    fireEvent.click(within(left).getByRole("tab", { name: "Improvements" }));
    const items = [...left.querySelectorAll(".improvement")].map((e) => e.getAttribute("data-upgrade"));
    expect(items).toEqual(["fx.clear", "fx.scarecrow"]);
    expect(within(left).getByText("Keeps birds off.")).toBeTruthy();
    expect(within(left).getByText("+20% Field Yield")).toBeTruthy();
  });

  test("right tabs: Log enabled, Quests and Factions disabled", () => {
    const { container } = mount(<Shell broken={null} />);
    const right = within(region(container, "right"));
    expect((right.getByRole("tab", { name: "Log" }) as HTMLButtonElement).disabled).toBe(false);
    expect((right.getByRole("tab", { name: "Quests" }) as HTMLButtonElement).disabled).toBe(true);
    expect((right.getByRole("tab", { name: "Factions" }) as HTMLButtonElement).disabled).toBe(true);
    expect(right.getByText("Nothing has happened yet.")).toBeTruthy();
  });

  test("grid layout puts the tab bar over the main panel's columns", async () => {
    const css = await Bun.file("src/ui/styles.css").text();
    expect(css).toContain('"left tabs right"');
    expect(css).toContain('"left main right"');
    expect(css).toContain("grid-template-columns: 1fr 2fr 1fr");
  });
});

describe("dev speed control", () => {
  test("offers pause/1x/10x/100x and sets the driver speed; 100x runs 100,000 ticks per second", async () => {
    const { SpeedControl } = await import("../../src/ui/SpeedControl.tsx");
    const m = mount(<SpeedControl />);
    expect(m.getAllByRole("button").map((b) => b.textContent)).toEqual(["Pause", "1x", "10x", "100x"]);
    fireEvent.click(m.getByRole("button", { name: "100x" }));
    expect(m.driver.getSpeed()).toBe(100);
    expect(m.getByRole("button", { name: "100x" }).getAttribute("aria-pressed")).toBe("true");
    const { TICKS_PER_MS } = await import("../../src/persistence/save.ts");
    expect(1000 * TICKS_PER_MS * m.driver.getSpeed()).toBe(100_000);
    fireEvent.click(m.getByRole("button", { name: "Pause" }));
    expect(m.driver.getSpeed()).toBe(0);
  });
});
