import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import type { GameState } from "../../src/sim/types.ts";
import { LocationView } from "../../src/ui/main/LocationView.tsx";
import { Shell } from "../../src/ui/Shell.tsx";
import { mount, stateWith, type Mounted } from "./helpers.tsx";

afterEach(cleanup);

const talkTo = (m: Mounted, name: string) => m.run(() => fireEvent.click(m.getByRole("button", { name: `Talk to ${name}` })));
const panel = (m: Mounted) => m.container.querySelector(".dialogue-panel") as HTMLElement | null;
const option = (m: Mounted, label: string) => within(panel(m)!).getByRole("button", { name: label });
const sections = (m: Mounted) => [...m.container.querySelector(".location-view")!.children].map((c) => c.className.split(" ")[0]);

describe("dialogue panel", () => {
  test("Conversation replaces sections: the header stays, everything below becomes the dialogue panel", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    expect(sections(m)).toEqual(["location-header", "dialogue-panel"]);
    expect(m.getByTestId("location").textContent).toBe("Field");
  });

  test("shows name, description, affinity tier, the node's text and its visible options", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    const p = panel(m)!;
    expect(within(p).getByRole("heading").textContent).toBe("The Elder");
    expect(within(p).getByText("An old woman who knows the field.")).toBeTruthy();
    expect(within(p).getByText("Affinity: Neutral (40)")).toBeTruthy();
    expect(m.getByTestId("dialogue-line").textContent).toBe("Well met, stranger.");
    const options = [...p.querySelectorAll(".option-button")].map((b) => b.textContent);
    expect(options).toContain("Tell me about the field.");
    expect(options).not.toContain("I've been to the grove."); // hidden until visited
    expect(m.driver.getState().npcs["fx.elder"]!.met).toBe(true);
  });

  test("Choose an option: the panel shows the next node", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    m.run(() => fireEvent.click(option(m, "Tell me about the field.")));
    expect(m.getByTestId("dialogue-line").textContent).toBe("The field was a forest once.");
    expect([...panel(m)!.querySelectorAll(".option-button")].map((b) => b.textContent)).toEqual(["Back."]);
  });

  test("Locked option: greyed out with its unmet requirement, and clicking does nothing", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    const secret = option(m, "What do you really grow here?");
    expect(secret.getAttribute("aria-disabled")).toBe("true");
    expect(secret.classList.contains("locked")).toBe(true);
    const item = secret.closest(".dialogue-option") as HTMLElement;
    expect(within(item).getByText(/Affinity 60 with The Elder/).getAttribute("data-met")).toBe("false");
    m.run(() => fireEvent.click(secret));
    expect(m.getByTestId("dialogue-line").textContent).toBe("Well met, stranger.");
  });

  test("a once-only option is gone after choosing it", () => {
    const m = mount(<LocationView />, stateWith((s) => void (s.inventory.stick = 3)));
    talkTo(m, "The Elder");
    m.run(() => fireEvent.click(option(m, "Take these sticks for your fire.")));
    expect(within(panel(m)!).queryByRole("button", { name: "Take these sticks for your fire." })).toBeNull();
    expect(within(panel(m)!).getByText("Affinity: Neutral (50)")).toBeTruthy();
  });

  test("Leave closes the panel and the Location view returns", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    m.run(() => fireEvent.click(within(panel(m)!).getByRole("button", { name: "Leave" })));
    expect(panel(m)).toBeNull();
    expect(sections(m)).toEqual(["location-header", "people-section", "plot-section", "action-grid", "improvements-section"]);
  });

  test("an option without a next node ends the conversation", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    m.run(() => fireEvent.click(option(m, "Farewell.")));
    expect(panel(m)).toBeNull();
  });

  test("switching main tabs closes the conversation", () => {
    const m = mount(<Shell broken={null} />);
    talkTo(m, "The Elder");
    expect(panel(m)).not.toBeNull();
    const tabs = m.container.querySelector("[data-region=tabs]") as HTMLElement;
    m.run(() => fireEvent.click(within(tabs).getByRole("tab", { name: "Map" })));
    m.run(() => fireEvent.click(within(tabs).getByRole("tab", { name: "Location" })));
    expect(panel(m)).toBeNull();
  });

  test("Travel ends conversation: arriving elsewhere during a conversation closes it", () => {
    const traveller = (s: GameState) => {
      s.subskills["herbalism.gathering"] = { xp: 0, level: 1, unlocked: true };
    };
    const m = mount(<LocationView />, stateWith(traveller));
    m.run(() => void m.driver.dispatch({ type: "move", to: "grove" }));
    talkTo(m, "The Elder");
    expect(panel(m)).not.toBeNull();
    m.run(() => m.driver.advanceTicks(3000));
    expect(m.getByTestId("location").textContent).toBe("Grove");
    expect(panel(m)).toBeNull();
    // Coming back does not reopen the old conversation.
    m.run(() => void m.driver.dispatch({ type: "move", to: "field" }));
    m.run(() => m.driver.advanceTicks(3000));
    expect(panel(m)).toBeNull();
  });

  test("Working while talking: the panel shows the active action's progress and can stop it", () => {
    const m = mount(<LocationView />);
    m.run(() => fireEvent.click(within(m.container.querySelector(".action-grid") as HTMLElement).getByText("Gather")));
    talkTo(m, "The Elder");
    const activity = panel(m)!.querySelector(".dialogue-activity") as HTMLElement;
    expect(within(activity).getByText("Meanwhile: Gather")).toBeTruthy();
    const fill = () => within(panel(m)!).getByTestId("progress-fill") as HTMLElement;
    expect(fill().style.width).toBe("0%");
    m.run(() => m.driver.advanceTicks(1000));
    expect(fill().style.width).toBe("50%");
    m.run(() => fireEvent.click(within(activity).getByRole("button", { name: "Stop" })));
    expect(m.driver.getState().activeAction).toBeNull();
    expect(panel(m)!.querySelector(".dialogue-activity")).toBeNull();
  });

  test("renders without text-layer misses", () => {
    const m = mount(<LocationView />);
    talkTo(m, "The Elder");
    m.run(() => fireEvent.click(option(m, "Tell me about the field.")));
    expect(m.missing).toEqual([]);
  });
});
