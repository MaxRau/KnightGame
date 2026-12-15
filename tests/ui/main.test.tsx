import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import type { GameState } from "../../src/sim/types.ts";
import { ActionGrid } from "../../src/ui/main/ActionGrid.tsx";
import { LocationView } from "../../src/ui/main/LocationView.tsx";
import { MapView } from "../../src/ui/main/MapView.tsx";
import { Shell } from "../../src/ui/Shell.tsx";
import { mount, stateWith } from "./helpers.tsx";

afterEach(cleanup);

const gatheringLevel = (level: number) => (s: GameState) => {
  s.subskills["herbalism.gathering"] = { xp: 0, level, unlocked: true };
};

const cell = (root: HTMLElement, label: string) => within(root).getByText(label).closest(".action-cell") as HTMLElement;
const buttonOf = (root: HTMLElement, label: string) => within(cell(root, label)).getAllByRole("button")[0]!;

describe("location view", () => {
  test("shows the current location's name and description", () => {
    const m = mount(<LocationView />);
    expect(m.getByTestId("location").textContent).toBe("Field");
    expect(m.getByText("An open field.")).toBeTruthy();
  });

  test("changing location swaps the main panel's theme class", () => {
    const m = mount(<Shell broken={null} />);
    const main = m.container.querySelector("[data-region=main]")!;
    expect(main.classList.contains("theme-field")).toBe(true);
    m.load(stateWith((s) => { s.location = "grove"; s.visited = ["field", "grove"]; }));
    expect(main.classList.contains("theme-grove")).toBe(true);
    expect(main.classList.contains("theme-field")).toBe(false);
    m.load(stateWith((s) => { s.location = "glade"; s.visited = ["field", "glade"]; }));
    expect([...main.classList].some((c) => c.startsWith("theme-"))).toBe(false);
  });
});

describe("location sections", () => {
  test("Field layout: header, People, plot cards, action grid and improvements appear in that order", () => {
    const m = mount(<LocationView />);
    const view = m.container.querySelector(".location-view")!;
    const order = [...view.children].map((c) => c.className.split(" ")[0]);
    expect(order).toEqual(["location-header", "people-section", "plot-section", "action-grid", "improvements-section"]);
  });

  test("plot steps and builds are not in the action grid", () => {
    const m = mount(<LocationView />);
    const grid = m.container.querySelector(".action-grid")!;
    const labels = [...grid.querySelectorAll(".action-label")].map((e) => e.textContent);
    expect(labels).not.toContain("Prepare");
    expect(labels).not.toContain("Clear Ground");
    expect(m.container.querySelector(".plot-card .step-button .action-label")!.textContent).toBe("Prepare");
  });

  test("No people: a location without NPCs, plots or upgrades shows only the header and grid", () => {
    const m = mount(<LocationView />, stateWith((s) => { s.location = "glade"; s.visited = ["field", "glade"]; }));
    const order = [...m.container.querySelector(".location-view")!.children].map((c) => c.className.split(" ")[0]);
    expect(order).toEqual(["location-header", "action-grid"]);
  });
});

describe("people section", () => {
  test("People here: lists each present NPC with name and affinity tier", () => {
    const m = mount(<LocationView />);
    const people = m.getByRole("region", { name: "People" });
    const person = within(people).getByRole("button", { name: "Talk to The Elder" });
    expect(person.textContent).toBe("The ElderNeutral");
  });

  test("a locked NPC is greyed out, lists its requirements and does not open a conversation", () => {
    const m = mount(<LocationView />, stateWith((s) => { s.location = "grove"; s.visited = ["field", "grove"]; }));
    const hermit = m.getByRole("button", { name: "Talk to The Hermit" });
    expect(hermit.getAttribute("aria-disabled")).toBe("true");
    expect(hermit.classList.contains("locked")).toBe(true);
    expect(within(m.getByRole("tooltip")).getByText(/Gathering level 2/)).toBeTruthy();
    fireEvent.click(hermit);
    expect(m.container.querySelector(".dialogue-panel")).toBeNull();
    expect(m.driver.getState().npcs["fx.hermit"]!.met).toBe(false);
  });

  test("an NPC whose presence condition fails is not listed", () => {
    const m = mount(<LocationView />, stateWith((s) => { s.location = "glade"; s.visited = ["field", "glade"]; }));
    expect(m.queryByRole("region", { name: "People" })).toBeNull();
    const shown = mount(<LocationView />, stateWith((s) => { s.location = "glade"; s.visited = ["field", "glade"]; s.flags.met_hermit = true; }));
    expect(shown.getAllByRole("button", { name: "Talk to The Hermit" })).toHaveLength(1);
  });
});

describe("action grid", () => {
  test("lists actions, then one Travel button per exit", () => {
    const m = mount(<ActionGrid />);
    const labels = [...m.container.querySelectorAll(".action-label")].map((e) => e.textContent);
    expect(labels).toEqual(["Gather", "Dig", "Travel to Grove"]);
  });

  test("locked buttons are greyed, don't start, and list requirements met/unmet", () => {
    const m = mount(<ActionGrid />);
    const dig = buttonOf(m.container, "Dig");
    expect(dig.getAttribute("aria-disabled")).toBe("true");
    expect(dig.classList.contains("locked")).toBe(true);
    fireEvent.click(dig);
    expect(m.driver.getState().activeAction).toBeNull();

    const travel = cell(m.container, "Travel to Grove");
    const req = within(travel).getByRole("tooltip").querySelector(".req")!;
    expect(req.textContent).toBe("✗ Gathering level 1");
    expect(req.getAttribute("data-met")).toBe("false");
  });

  test("met requirements are marked as met", () => {
    const m = mount(<ActionGrid />, stateWith(gatheringLevel(1)));
    // Dig still locked (needs level 2): its requirement shows unmet, travel is now unlocked.
    expect(within(cell(m.container, "Travel to Grove")).queryByRole("tooltip")).toBeNull();
    expect(within(cell(m.container, "Dig")).getByRole("tooltip").textContent).toContain("✗ Gathering level 2");
  });

  test("clicking an unlocked action starts it and highlights it; clicking again stops it", () => {
    const m = mount(<ActionGrid />);
    const gather = () => buttonOf(m.container, "Gather");
    m.run(() => fireEvent.click(gather()));
    expect(m.driver.getState().activeAction).toMatchObject({ kind: "action", id: "field.gather" });
    expect(gather().getAttribute("aria-pressed")).toBe("true");
    expect(gather().classList.contains("active")).toBe(true);
    expect(within(gather()).getByRole("progressbar")).toBeTruthy();

    m.run(() => fireEvent.click(gather()));
    expect(m.driver.getState().activeAction).toBeNull();
    expect(gather().classList.contains("active")).toBe(false);
    expect(within(gather()).queryByRole("progressbar")).toBeNull();
  });

  test("clicking an unlocked move starts travel", () => {
    const m = mount(<ActionGrid />, stateWith(gatheringLevel(1)));
    m.run(() => fireEvent.click(buttonOf(m.container, "Travel to Grove")));
    expect(m.driver.getState().activeAction).toMatchObject({ kind: "move", to: "grove" });
    expect(buttonOf(m.container, "Travel to Grove").classList.contains("active")).toBe(true);
  });

  test("the progress bar fills with the current loop's progress", () => {
    const m = mount(<ActionGrid />);
    m.run(() => fireEvent.click(buttonOf(m.container, "Gather")));
    const fill = () => m.getByTestId("progress-fill") as HTMLElement;
    expect(fill().style.width).toBe("0%");
    m.run(() => m.driver.advanceTicks(1000));
    expect(fill().style.width).toBe("50%");
    m.run(() => m.driver.advanceTicks(1500)); // loop completes at 2000, next loop 500/2000
    expect(fill().style.width).toBe("25%");
  });

  test("loops shorter than a frame at high speed show a full, pulsing bar", () => {
    const m = mount(<ActionGrid />);
    m.run(() => fireEvent.click(buttonOf(m.container, "Gather")));
    m.run(() => {
      m.driver.setSpeed(1000); // 2000 ticks = 2 ms real time
      m.driver.advanceTicks(10);
    });
    expect(m.getByRole("progressbar").classList.contains("progress-pulse")).toBe(true);
    expect((m.getByTestId("progress-fill") as HTMLElement).style.width).toBe("100%");
  });
});

describe("action details", () => {
  test("shows duration, success chance, XP and the drop table with percentages", () => {
    const m = mount(<ActionGrid />);
    fireEvent.click(within(cell(m.container, "Gather")).getByRole("button", { name: "Details" }));
    const details = m.getByRole("region", { name: "Details" });
    const lines = [...details.querySelectorAll("p, li")].map((e) => e.textContent);
    expect(lines).toEqual([
      "Duration: 2s",
      "Success chance: 100%",
      "Experience:",
      "+20 Gathering",
      "Drops:",
      "Stick ×1 (100%)",
      "Berry ×1 (20%)",
      "Coins ×1-3 (50%)",
    ]);
  });

  test("reflects current attributes and levels", () => {
    const m = mount(<ActionGrid />, stateWith(gatheringLevel(2)));
    fireEvent.click(within(cell(m.container, "Dig")).getByRole("button", { name: "Details" }));
    const text = m.getByRole("region", { name: "Details" }).textContent!;
    // 3000 / (1 + 5 × 0.01 + 2 × 0.05) = 2609 ticks; 0.5 + 5 × 0.01 + 2 × 0.02 = 59%
    expect(text).toContain("Duration: 2.6s");
    expect(text).toContain("Success chance: 59%");
    expect(text).toContain("Gem ×1 (1%)");
  });
});

describe("map view", () => {
  test("lists visited places, marks the current one, and fast travels", () => {
    const state = stateWith((s) => {
      gatheringLevel(1)(s);
      s.location = "grove";
      s.visited = ["field", "grove"];
    });
    const m = mount(<><MapView /><ActionGrid /></>, state);
    const places = [...m.container.querySelectorAll(".place")];
    expect(places.map((p) => p.querySelector(".place-name")!.textContent)).toEqual(["Field", "Grove"]);
    const grove = places[1] as HTMLElement;
    expect(within(grove).getByText("You are here")).toBeTruthy();
    expect(within(grove).queryByRole("button")).toBeNull();

    const travel = within(places[0] as HTMLElement).getByRole("button");
    expect(travel.textContent).toBe("Travel (3s)");
    m.run(() => fireEvent.click(travel));
    expect(m.driver.getState().activeAction).toMatchObject({ kind: "move", to: "field" });
    expect(buttonOf(m.container, "Travel to Field").classList.contains("active")).toBe(true);
  });

  test("shows the total route time for multi-hop travel", () => {
    const state = stateWith((s) => {
      gatheringLevel(1)(s);
      s.location = "field";
      s.visited = ["field", "glade", "grove"];
    });
    const m = mount(<MapView />, state);
    const glade = m.container.querySelector("[data-location=glade]") as HTMLElement;
    expect(within(glade).getByRole("button").textContent).toBe("Travel (5s)");
  });

  test("Travel is disabled when no route is available", () => {
    const state = stateWith((s) => {
      s.visited = ["field", "glade", "grove"];
    });
    const m = mount(<MapView />, state);
    const grove = within(m.container.querySelector("[data-location=grove]") as HTMLElement).getByRole("button") as HTMLButtonElement;
    expect(grove.disabled).toBe(true);
    expect(grove.textContent).toBe("No route");
  });
});
