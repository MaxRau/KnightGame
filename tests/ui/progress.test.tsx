import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import { SkillView } from "../../src/ui/left/SkillView.tsx";
import { StatsView } from "../../src/ui/left/StatsView.tsx";
import { Shell } from "../../src/ui/Shell.tsx";
import { mount, stateWith } from "./helpers.tsx";

afterEach(cleanup);

describe("stats view", () => {
  test("lists the seven core attributes, then visible special attributes", () => {
    const m = mount(<StatsView />);
    const names = [...m.container.querySelectorAll(".attribute-name")].map((e) => e.textContent);
    expect(names).toEqual(["Strength", "Dexterity", "Endurance", "Perception", "Intellect", "Charisma", "Luck", "Consumable Slots", "Field Growth", "Field Yield", "Garden Growth", "Garden Yield", "Hired Hands", "Hunting Power", "Loadouts", "Likeability", "Orchard Growth", "Orchard Yield", "Till Speed"]);
    expect(m.getByTestId("attr-perception").textContent).toBe("5");
  });

  test("values update live when equipment changes", () => {
    const m = mount(<StatsView />, stateWith((s) => { s.inventory.charm = 1; }));
    m.run(() => void m.driver.dispatch({ type: "equip", slot: { gear: "companion" }, item: "charm" }));
    expect(m.getByTestId("attr-perception").textContent).toBe("7");
  });

  test("the breakdown lists base, rewards, equipment and buffs with time left", () => {
    const state = stateWith((s) => {
      s.subskills["hunting.tracking"] = { xp: 100, level: 1, unlocked: true };
      s.inventory.charm = 1;
      s.loadouts[0]!.gear.companion = "charm";
      s.buffs = [{ source: "herb.berry", modifiers: { perception: 2 }, expiresAt: s.tick + 30_000 }];
    });
    const m = mount(<StatsView />, state);
    expect(m.getByTestId("attr-perception").textContent).toBe("10");
    const tip = within(m.container.querySelector("[data-attribute=perception]") as HTMLElement).getByRole("tooltip");
    expect([...tip.querySelectorAll(".breakdown > span")].map((e) => e.textContent)).toEqual([
      "Base: 5",
      "Tracking level 1: +1",
      "Hawk Charm: +2",
      "Berry Sharpness: +2 (30s left)",
    ]);
    m.run(() => m.driver.advanceTicks(10_000));
    expect(tip.textContent).toContain("(20s left)");
    m.run(() => m.driver.advanceTicks(20_000));
    expect(m.getByTestId("attr-perception").textContent).toBe("8");
  });
});

describe("stats view: faction ranks", () => {
  test("Rank modifier: each held rank is its own breakdown source", () => {
    const m = mount(<StatsView />, stateWith((s) => void (s.factions["fx.guild"] = { reputation: 20, rank: 1 })));
    expect(m.getByTestId("attr-perception").textContent).toBe("7");
    const tip = within(m.container.querySelector("[data-attribute=perception]") as HTMLElement).getByRole("tooltip");
    expect([...tip.querySelectorAll(".breakdown > span")].map((e) => e.textContent)).toEqual([
      "Base: 5",
      "Hand of the Field Guild: +1",
      "Reaper of the Field Guild: +1",
    ]);
  });
});

describe("skill view", () => {
  const node = (root: HTMLElement, key: string) => root.querySelector(`[data-node="${key}"]`) as HTMLElement;

  test("outline: overall, four categories with compass labels, then skills", () => {
    const m = mount(<SkillView />);
    expect(within(node(m.container, "overall")).getByText("Overall")).toBeTruthy();
    const cats = [...m.container.querySelectorAll(".outline-category > .outline-row .outline-label")].map((e) => e.textContent);
    expect(cats).toEqual(["Knightly (North)", "Mechanical (East)", "Scholarly (South)", "Sundry (West)"]);
    expect(within(node(m.container, "skill:herbalism")).getByText("Herbalism (Agricultura)")).toBeTruthy();
  });

  test("undiscovered skills appear only as '???'", () => {
    const m = mount(<SkillView />);
    const knightly = node(m.container, "category:knightly");
    expect(within(knightly).getAllByText("???").length).toBeGreaterThan(0);
    expect(knightly.textContent).not.toContain("Swordplay");
    expect(knightly.textContent).not.toContain("Hunting");
    expect(knightly.textContent).not.toContain("Tracking");
  });

  test("collapsing a category hides its skills but keeps its completion bar", () => {
    const m = mount(<SkillView />, stateWith((s) => { s.subskills["herbalism.gathering"] = { xp: 300, level: 2, unlocked: true }; }));
    const mech = node(m.container, "category:mechanical");
    fireEvent.click(within(mech).getByRole("button", { name: /Mechanical/ }));
    expect(node(m.container, "skill:herbalism")).toBeNull();
    expect(within(mech).getByRole("progressbar")).toBeTruthy();
  });

  test("overall and per-category completion are visible with every category collapsed", () => {
    // Herbalism is the only discovered skill: 2 of 7 levels.
    const m = mount(<SkillView />, stateWith((s) => { s.subskills["herbalism.gathering"] = { xp: 300, level: 2, unlocked: true }; }));
    for (const b of m.container.querySelectorAll(".outline-category > .outline-row .outline-toggle")) fireEvent.click(b);
    expect(m.container.querySelectorAll(".outline-skill").length).toBe(0);
    expect(within(node(m.container, "overall")).getByText("28.6%")).toBeTruthy();
    expect(within(node(m.container, "category:mechanical")).getByText("28.6%")).toBeTruthy();
    expect(within(node(m.container, "category:knightly")).getByText("0%")).toBeTruthy();
  });

  test("subskill rows show level, XP progress to the next level, and MAX at 7", () => {
    const m = mount(<SkillView />, stateWith((s) => { s.subskills["herbalism.gathering"] = { xp: 200, level: 1, unlocked: true }; }));
    const row = node(m.container, "subskill:herbalism.gathering");
    expect(within(row).getByText("Lv 1/7")).toBeTruthy();
    expect(within(row).getByText("200/300 XP")).toBeTruthy();
    expect(within(row).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50"); // (200-100)/(300-100)
    m.load(stateWith((s) => { s.subskills["herbalism.gathering"] = { xp: 20_000, level: 7, unlocked: true }; }));
    const maxed = node(m.container, "subskill:herbalism.gathering");
    expect(within(maxed).getByText("MAX")).toBeTruthy();
    expect(within(maxed).getByText("Lv 7/7")).toBeTruthy();
  });

  test("reward markers show earned and next, with the reward in a tooltip", () => {
    const m = mount(<SkillView />, stateWith((s) => { s.subskills["herbalism.gathering"] = { xp: 150, level: 1, unlocked: true }; }));
    const markers = [...node(m.container, "subskill:herbalism.gathering").querySelectorAll(".reward-marker")];
    expect(markers.map((e) => e.getAttribute("data-reward"))).toEqual(["earned", "next", "later"]);
    const next = markers[1]!.closest(".has-tip")!;
    expect(next.querySelector("[role=tooltip]")!.textContent).toBe("Lv 3: +1 Dexterity");
  });

  test("locked subskills of a discovered skill are greyed with their requirements", () => {
    const m = mount(<SkillView />, stateWith((s) => {
      s.visited = ["field", "grove"];
      s.subskills["hunting.tracking"] = { xp: 0, level: 0, unlocked: true };
    }));
    expect(within(node(m.container, "skill:hunting")).getByText("Hunting")).toBeTruthy();
    const falconry = node(m.container, "subskill:hunting.falconry");
    expect(falconry.classList.contains("locked")).toBe(true);
    expect(within(falconry).getByText("Falconry")).toBeTruthy();
    expect(within(falconry).getByText("✗ Tracking level 3")).toBeTruthy();
  });

  test("expanded state persists while switching tabs", () => {
    const m = mount(<Shell broken={null} />);
    const left = within(m.container.querySelector("[data-region=left]") as HTMLElement);
    fireEvent.click(left.getByRole("tab", { name: "Skills" }));
    fireEvent.click(within(node(m.container, "category:mechanical")).getByRole("button", { name: /Mechanical/ }));
    expect(node(m.container, "skill:herbalism")).toBeNull();
    fireEvent.click(left.getByRole("tab", { name: "Stats" }));
    fireEvent.click(left.getByRole("tab", { name: "Skills" }));
    expect(within(node(m.container, "category:mechanical")).getByRole("button", { name: /Mechanical/ }).getAttribute("aria-expanded")).toBe("false");
    expect(node(m.container, "skill:herbalism")).toBeNull();
  });
});
