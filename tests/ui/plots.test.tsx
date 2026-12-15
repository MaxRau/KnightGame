/** Plot cards (specs/ui-plots-view), against the fixture plots at "field". */
import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import type { GameState } from "../../src/sim/types.ts";
import { PlotCards } from "../../src/ui/main/PlotCards.tsx";
import { applyAll, mount, stateWith, type Mounted } from "./helpers.tsx";

afterEach(cleanup);

const card = (m: Mounted, plot: string) => m.container.querySelector(`[data-plot="${plot}"]`) as HTMLElement;
const stepButton = (m: Mounted, plot: string) => card(m, plot).querySelector(".step-button") as HTMLButtonElement;
const label = (el: Element) => el.querySelector(".action-label")!.textContent;

/** Strip 1 prepared, with seeds and berries owned. */
function prepared(seeds = 8, berries = 0): GameState {
  const s = stateWith((st) => {
    st.inventory["fx.seed"] = seeds;
    if (berries) st.inventory["herb.berry"] = berries;
  });
  s.plots["fx.strip_1"] = { ...s.plots["fx.strip_1"]!, stage: "prepared" };
  return s;
}

/** Strip 1 growing fx.grain, sown at tick 0 and ready at 10,000. */
function growing(): GameState {
  const s = stateWith(() => {});
  s.plots["fx.strip_1"] = { ...s.plots["fx.strip_1"]!, stage: "growing", crop: "fx.grain", sownAt: 0, readyAt: 600_000 };
  return s;
}

describe("plot cards", () => {
  test("one card per plot at the location, in content order, with name and stage", () => {
    const m = mount(<PlotCards />);
    const cards = [...m.container.querySelectorAll(".plot-card")].map((c) => c.getAttribute("data-plot"));
    expect(cards).toEqual(["fx.strip_1", "fx.strip_2", "fx.bed_1", "fx.tree_1"]);
    expect(card(m, "fx.strip_1").querySelector(".plot-name")!.textContent).toBe("Strip 1");
    expect(card(m, "fx.strip_1").querySelector(".plot-stage")!.textContent).toBe("Unprepared");
    expect(m.missing).toEqual([]);
  });

  test("a locked plot is greyed, lists its requirements as unmet and offers no step button", () => {
    const m = mount(<PlotCards />);
    const locked = card(m, "fx.strip_2");
    expect(locked.classList.contains("locked")).toBe(true);
    expect(locked.querySelector(".step-button")).toBeNull();
    const req = locked.querySelector(".req")!;
    expect(req.textContent).toBe("✗ Built Clear Ground");
    expect(req.getAttribute("data-met")).toBe("false");
  });

  test("the step button follows the stage: Prepare, then Sow once preparing completes", () => {
    const m = mount(<PlotCards />);
    expect(label(stepButton(m, "fx.strip_1"))).toBe("Prepare");
    fireEvent.click(stepButton(m, "fx.strip_1"));
    expect(m.driver.getState().activeAction).toMatchObject({ id: "fx.prepare", target: { plot: "fx.strip_1" } });
    expect(stepButton(m, "fx.strip_1").classList.contains("active")).toBe(true);
    m.run(() => m.driver.advanceTicks(1000));
    expect(label(stepButton(m, "fx.strip_1"))).toBe("Sow");
  });

  test("clicking the active step stops it", () => {
    const m = mount(<PlotCards />);
    fireEvent.click(stepButton(m, "fx.strip_1"));
    fireEvent.click(stepButton(m, "fx.strip_1"));
    expect(m.driver.getState().activeAction).toBeNull();
  });

  test("the crop selector lists the kind's crops with owned counts; unaffordable crops are disabled", () => {
    const m = mount(<PlotCards />, prepared(8));
    const select = within(card(m, "fx.strip_1")).getByRole("combobox", { name: "Crop to sow" }) as HTMLSelectElement;
    const options = [...select.options].map((o) => [o.textContent, o.disabled]);
    expect(options).toEqual([["Grain (8)", false]]);
    fireEvent.click(stepButton(m, "fx.strip_1"));
    m.run(() => m.driver.advanceTicks(500));
    expect(m.driver.getState().plots["fx.strip_1"]).toMatchObject({ stage: "growing", crop: "fx.grain" });
  });

  test("Sow is disabled when no crop is affordable", () => {
    const m = mount(<PlotCards />, prepared(0));
    const sow = stepButton(m, "fx.strip_1");
    expect(sow.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(sow);
    expect(m.driver.getState().activeAction).toBeNull();
  });

  test("choosing a crop sows that crop", () => {
    const s = prepared(0, 2);
    s.plots["fx.bed_1"] = { ...s.plots["fx.bed_1"]!, stage: "prepared" };
    const m = mount(<PlotCards />, s);
    const select = within(card(m, "fx.bed_1")).getByRole("combobox") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "fx.berry" } });
    fireEvent.click(stepButton(m, "fx.bed_1"));
    m.run(() => m.driver.advanceTicks(500));
    expect(m.driver.getState().plots["fx.bed_1"]).toMatchObject({ stage: "growing", crop: "fx.berry" });
  });

  test("a half-grown crop shows a half-filled growth bar and 5:00 remaining", () => {
    const s = growing();
    s.tick = 300_000;
    const m = mount(<PlotCards />, s);
    const bar = within(card(m, "fx.strip_1")).getByRole("progressbar", { name: "Growth" });
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
    expect(within(card(m, "fx.strip_1")).getByText("5:00 remaining")).toBeTruthy();
    expect(label(stepButton(m, "fx.strip_1"))).toBe("Tend");
  });

  test("an active Tend shows its loop progress on the card", () => {
    const m = mount(<PlotCards />, growing());
    fireEvent.click(stepButton(m, "fx.strip_1"));
    expect(within(stepButton(m, "fx.strip_1")).getByRole("progressbar", { name: "Progress" })).toBeTruthy();
  });

  test("a ready crop's Harvest button has the ready colour class", () => {
    const s = growing();
    const m = mount(<PlotCards />, s);
    expect(stepButton(m, "fx.strip_1").classList.contains("step-ready")).toBe(false);
    m.run(() => m.driver.advanceTicks(600_000));
    const harvest = stepButton(m, "fx.strip_1");
    expect(label(harvest)).toBe("Harvest");
    expect(harvest.classList.contains("step-ready")).toBe(true);
  });

  test("Sow details include the growth time; Harvest details list yields with the tithe note", () => {
    const m = mount(<PlotCards />, prepared(8));
    fireEvent.click(within(card(m, "fx.strip_1")).getByRole("button", { name: "Details" }));
    expect(within(card(m, "fx.strip_1")).getByText("Growth time: 0:10")).toBeTruthy();
    cleanup();

    const ready = growing();
    ready.tick = 600_000;
    ready.plots["fx.strip_1"]!.stage = "ready";
    const r = mount(<PlotCards />, ready);
    fireEvent.click(within(card(r, "fx.strip_1")).getByRole("button", { name: "Details" }));
    const details = card(r, "fx.strip_1").querySelector(".step-details")!;
    expect(within(details as HTMLElement).getByText("Grain ×30 (100%)")).toBeTruthy();
    expect(within(details as HTMLElement).getByText("Seed ×1 (100%), not tithed")).toBeTruthy();
    expect(details.querySelector(".tithe-note")!.textContent).toBe("The Count takes his tithe: you keep 10% of tithed items.");
  });
});

describe("hired hand controls", () => {
  const withHand = (edit: (s: GameState) => void = () => {}) => stateWith((s) => {
    s.upgrades["fx.hand"] = true;
    s.upgrades["fx.clear"] = true;
    s.inventory["fx.seed"] = 4;
    edit(s);
  });

  test("with a free hand, unlocked field cards offer Assign Hand; other kinds don't", () => {
    const m = mount(<PlotCards />, withHand());
    expect(within(card(m, "fx.strip_2")).getByRole("button", { name: "Assign Hand" })).toBeTruthy();
    expect(within(card(m, "fx.bed_1")).queryByRole("button", { name: "Assign Hand" })).toBeNull();
  });

  test("no Assign Hand without a free hand", () => {
    const m = mount(<PlotCards />);
    expect(m.container.querySelector(".hand-assign")).toBeNull();
  });

  test("assigning from the card shows the plot worked by a hired hand growing that crop, with Release", () => {
    const m = mount(<PlotCards />, withHand());
    const c = card(m, "fx.strip_2");
    fireEvent.change(within(c).getByRole("combobox", { name: "Crop for the hired hand" }), { target: { value: "fx.grain" } });
    fireEvent.click(within(c).getByRole("button", { name: "Assign Hand" }));
    expect(m.driver.getState().plots["fx.strip_2"]!.hand?.crop).toBe("fx.grain");
    const after = card(m, "fx.strip_2");
    expect(within(after).getByText("Worked by a hired hand")).toBeTruthy();
    expect(within(after).getByText("Growing Grain")).toBeTruthy();
    expect(within(after).getByText("Preparing")).toBeTruthy();
    expect(after.querySelector(".step-button")).toBeNull();
    // The hand was the only one, so no other card offers Assign Hand.
    expect(within(card(m, "fx.strip_1")).queryByRole("button", { name: "Assign Hand" })).toBeNull();

    fireEvent.click(within(after).getByRole("button", { name: "Release" }));
    expect(m.driver.getState().plots["fx.strip_2"]!.hand).toBeNull();
    expect(stepButton(m, "fx.strip_2")).not.toBeNull();
  });

  test("an assigned hand's state survives a reload", () => {
    const s = applyAll(withHand(), { type: "assignHand", plot: "fx.strip_1", crop: "fx.grain" });
    const m = mount(<PlotCards />, s);
    expect(within(card(m, "fx.strip_1")).getByText("Worked by a hired hand")).toBeTruthy();
  });
});

describe("plot groups and felling", () => {
  test("cards are grouped under one heading per kind, in content order", () => {
    const m = mount(<PlotCards />);
    const groups = [...m.container.querySelectorAll(".plot-group")].map((g) => ({
      heading: g.querySelector(".plot-group-heading")!.textContent,
      plots: [...g.querySelectorAll(".plot-card")].map((c) => c.getAttribute("data-plot")),
    }));
    expect(groups).toEqual([
      { heading: "Strips", plots: ["fx.strip_1", "fx.strip_2"] },
      { heading: "Beds", plots: ["fx.bed_1"] },
      { heading: "Grove", plots: ["fx.tree_1"] },
    ]);
  });

  test("a planted grove offers Fell next to its step button; felling empties the plot", () => {
    const s = stateWith(() => {});
    s.plots["fx.tree_1"] = { ...s.plots["fx.tree_1"]!, stage: "growing", crop: "fx.apple", sownAt: 0, readyAt: 20_000 };
    const m = mount(<PlotCards />, s);
    expect(card(m, "fx.strip_1").querySelector(".clear-button")).toBeNull();
    const fell = card(m, "fx.tree_1").querySelector(".clear-button") as HTMLButtonElement;
    expect(label(fell)).toBe("Fell");
    fireEvent.click(fell);
    expect(m.driver.getState().activeAction).toMatchObject({ id: "fx.fell", target: { plot: "fx.tree_1" } });
    m.run(() => m.driver.advanceTicks(2000));
    expect(m.driver.getState().plots["fx.tree_1"]!.stage).toBe("unprepared");
    expect(card(m, "fx.tree_1").querySelector(".clear-button")).toBeNull();
    expect(label(stepButton(m, "fx.tree_1"))).toBe("Prepare");
  });
});

describe("hired hands available", () => {
  test("hidden until a hand is hired, then shows free/total above the plots and updates on assignment", () => {
    const none = mount(<PlotCards />);
    expect(none.queryByTestId("hands-available")).toBeNull();
    cleanup();

    const m = mount(<PlotCards />, stateWith((s) => { s.upgrades["fx.hand"] = true; s.inventory["fx.seed"] = 2; }));
    const line = m.getByTestId("hands-available");
    expect(line.textContent).toBe("1/1 hired hands available");
    // It sits at the top of the plot section, above the first group.
    expect(m.container.querySelector(".plot-section")!.firstElementChild).toBe(line);
    m.run(() => void m.driver.dispatch({ type: "assignHand", plot: "fx.strip_1", crop: "fx.grain" }));
    expect(m.getByTestId("hands-available").textContent).toBe("0/1 hired hands available");
  });
});
