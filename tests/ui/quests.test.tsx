import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import type { GameState } from "../../src/sim/types.ts";
import { QuestsView } from "../../src/ui/right/QuestsView.tsx";
import { Shell } from "../../src/ui/Shell.tsx";
import { mount, stateWith, type Mounted } from "./helpers.tsx";

afterEach(cleanup);

const started = (s: GameState, quest: string, counts: number[] = [0, 0], visited: boolean[] = [false, false]) => {
  s.quests[quest] = { status: "active", startedAt: 0, counts, visited };
};
const completed = (s: GameState, quest: string) => {
  s.quests[quest] = { status: "completed", startedAt: 0, counts: [0, 0], visited: [false, false] };
};
const card = (m: Mounted, name: string) => m.getByRole("heading", { name }).closest(".quest-card") as HTMLElement;
const objectives = (el: HTMLElement) => [...el.querySelectorAll(".quest-objective")].map((o) => o.textContent);
const right = (m: Mounted) => m.container.querySelector("[data-region=right]") as HTMLElement;
const openQuestsTab = (m: Mounted) => m.run(() => fireEvent.click(within(right(m)).getByRole("tab", { name: "Quests" })));
const dialogue = (m: Mounted) => m.container.querySelector(".dialogue-panel") as HTMLElement | null;

describe("quests view", () => {
  test("Empty: no active quest shows a message", () => {
    const m = mount(<QuestsView />);
    expect(m.getByText("No active quests. People you meet may have work for you.")).toBeTruthy();
  });

  test("Active quest shown: name, giver, description and objective progress", () => {
    const m = mount(<QuestsView />, stateWith((s) => { started(s, "fx.sticks", [0], [false]); s.inventory.stick = 3; }));
    const c = card(m, "Kindling");
    expect(within(c).getByText("From The Elder")).toBeTruthy();
    expect(within(c).getByText("The Elder needs sticks for her fire.")).toBeTruthy();
    expect(objectives(c)).toEqual(["Stick 3/5"]);
    expect(within(c).queryByRole("button", { name: "Turn in" })).toBeNull();
  });

  test("action, visit and condition objectives have readable labels", () => {
    const m = mount(<QuestsView />, stateWith((s) => {
      started(s, "fx.rounds", [2, 0]);
      completed(s, "fx.sticks");
      started(s, "fx.errand", [0], [false]);
    }));
    expect(objectives(card(m, "Rounds"))).toEqual(["Gather at Field 2/3", "✗ Visit Grove"]);
    expect(objectives(card(m, "The Hermit's Errand"))).toEqual(["✗ Gathering level 2"]);
  });

  test("ready quests come first; completed quests are in a collapsed section", () => {
    const m = mount(<QuestsView />, stateWith((s) => {
      started(s, "fx.rounds", [0, 0]);
      started(s, "fx.sticks", [0], [false]);
      s.inventory.stick = 5;
      completed(s, "fx.errand");
    }));
    expect([...m.container.querySelectorAll(".quest-card h3")].map((h) => h.textContent)).toEqual(["Kindling", "Rounds"]);
    expect(within(card(m, "Kindling")).getByText("Ready to turn in")).toBeTruthy();
    const done = m.container.querySelector(".quests-completed") as HTMLDetailsElement;
    expect(done.open).toBe(false);
    expect(done.querySelector("summary")!.textContent).toBe("Completed (1)");
    expect(within(done).getByText("The Hermit's Errand")).toBeTruthy();
  });

  test("Abandon: asks for confirmation, then the quest leaves the list and its progress is reset", () => {
    const m = mount(<QuestsView />, stateWith((s) => started(s, "fx.rounds", [2, 0])));
    m.run(() => fireEvent.click(within(card(m, "Rounds")).getByRole("button", { name: "Abandon" })));
    const dialog = m.getByRole("dialog", { name: "Abandon quest" });
    m.run(() => fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" })));
    expect(m.driver.getState().quests["fx.rounds"]).toBeDefined();
    m.run(() => fireEvent.click(within(card(m, "Rounds")).getByRole("button", { name: "Abandon" })));
    m.run(() => fireEvent.click(within(m.getByRole("dialog")).getByRole("button", { name: "Confirm" })));
    expect(m.queryByRole("heading", { name: "Rounds" })).toBeNull();
    expect(m.driver.getState().quests["fx.rounds"]).toBeUndefined();
    expect(m.getByText("No active quests. People you meet may have work for you.")).toBeTruthy();
  });

  test("renders without text-layer misses", () => {
    const m = mount(<QuestsView />, stateWith((s) => { started(s, "fx.rounds", [1, 0]); completed(s, "fx.sticks"); }));
    expect(m.missing).toEqual([]);
  });
});

describe("fast turn-in", () => {
  const readySticksAt = (location: string) => stateWith((s) => {
    s.subskills["herbalism.gathering"] = { xp: 20, level: 1, unlocked: true };
    s.npcs["fx.elder"]!.met = true;
    s.visited = ["field", "grove"];
    s.location = location;
    started(s, "fx.sticks", [0], [false]);
    s.inventory.stick = 5;
  });

  test("already there: Turn in opens the conversation at the turn-in node at once", () => {
    const m = mount(<Shell broken={null} />, readySticksAt("field"));
    openQuestsTab(m);
    m.run(() => fireEvent.click(within(card(m, "Kindling")).getByRole("button", { name: "Turn in" })));
    expect(m.getByTestId("dialogue-line").textContent).toBe("There's always work.");
    expect(within(dialogue(m)!).getByRole("button", { name: "Here are your sticks." }).getAttribute("aria-disabled")).toBe("false");
  });

  test("Turn in from afar: fast travel starts, and on arrival the dialogue opens at the turn-in node", () => {
    const m = mount(<Shell broken={null} />, readySticksAt("grove"));
    openQuestsTab(m);
    m.run(() => fireEvent.click(within(card(m, "Kindling")).getByRole("button", { name: "Turn in" })));
    expect(m.driver.getState().activeAction).toMatchObject({ kind: "move", to: "field" });
    expect(dialogue(m)).toBeNull();
    m.run(() => m.driver.advanceTicks(3000));
    expect(m.getByTestId("location").textContent).toBe("Field");
    expect(m.getByTestId("dialogue-line").textContent).toBe("There's always work.");
    m.run(() => fireEvent.click(within(dialogue(m)!).getByRole("button", { name: "Here are your sticks." })));
    expect(m.driver.getState().quests["fx.sticks"]!.status).toBe("completed");
  });

  test("Turn in from the Map tab switches the main panel to Location", () => {
    const m = mount(<Shell broken={null} />, readySticksAt("field"));
    const tabs = m.container.querySelector("[data-region=tabs]") as HTMLElement;
    m.run(() => fireEvent.click(within(tabs).getByRole("tab", { name: "Map" })));
    openQuestsTab(m);
    m.run(() => fireEvent.click(within(card(m, "Kindling")).getByRole("button", { name: "Turn in" })));
    expect(dialogue(m)).not.toBeNull();
  });

  test("Travel interrupted: stopping the fast travel before arriving opens no conversation", () => {
    const m = mount(<Shell broken={null} />, readySticksAt("grove"));
    openQuestsTab(m);
    m.run(() => fireEvent.click(within(card(m, "Kindling")).getByRole("button", { name: "Turn in" })));
    m.run(() => m.driver.advanceTicks(1000));
    m.run(() => void m.driver.dispatch({ type: "stopAction" }));
    m.run(() => m.driver.advanceTicks(5000));
    expect(dialogue(m)).toBeNull();
    // Walking there later doesn't bring the cancelled turn-in back.
    m.run(() => void m.driver.dispatch({ type: "fastTravel", to: "field" }));
    m.run(() => m.driver.advanceTicks(3000));
    expect(m.getByTestId("location").textContent).toBe("Field");
    expect(dialogue(m)).toBeNull();
  });

  test("starting other work during the travel cancels the turn-in", () => {
    const m = mount(<Shell broken={null} />, readySticksAt("grove"));
    openQuestsTab(m);
    m.run(() => fireEvent.click(within(card(m, "Kindling")).getByRole("button", { name: "Turn in" })));
    m.run(() => void m.driver.dispatch({ type: "startAction", action: "grove.track" }));
    m.run(() => void m.driver.dispatch({ type: "stopAction" }));
    m.run(() => void m.driver.dispatch({ type: "fastTravel", to: "field" }));
    m.run(() => m.driver.advanceTicks(3000));
    expect(dialogue(m)).toBeNull();
  });

  test("no reachable location: Turn in is disabled with a tooltip saying why", () => {
    const m = mount(<QuestsView />, stateWith((s) => {
      completed(s, "fx.sticks");
      started(s, "fx.errand", [0], [false]);
      s.subskills["herbalism.gathering"] = { xp: 100, level: 2, unlocked: true };
    }));
    const button = within(card(m, "The Hermit's Errand")).getByRole("button", { name: "Turn in" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(within(card(m, "The Hermit's Errand")).getByRole("tooltip").textContent).toBe("You know of no way to reach The Hermit from here.");
    m.run(() => fireEvent.click(button));
    expect(m.driver.getState().activeAction).toBeNull();
  });
});
