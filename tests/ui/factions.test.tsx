import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import { FactionsView } from "../../src/ui/right/FactionsView.tsx";
import { mount, stateWith, type Mounted } from "./helpers.tsx";

afterEach(cleanup);

const card = (m: Mounted) => m.container.querySelector("[data-faction='fx.guild']") as HTMLElement;
const reqs = (el: HTMLElement) => [...el.querySelectorAll(".req")].map((r) => [r.textContent, r.getAttribute("data-met")]);

describe("factions view", () => {
  test("Empty: no known faction shows a message", () => {
    const m = mount(<FactionsView />);
    expect(m.getByText("You know of no factions yet. The people you meet may belong to one.")).toBeTruthy();
    expect(m.missing).toEqual([]);
  });

  test("Known but not joined: Not a member, reputation and the join requirements", () => {
    const m = mount(<FactionsView />, stateWith((s) => { s.factions["fx.guild"]!.reputation = 5; }));
    const c = card(m);
    expect(within(c).getByRole("heading", { name: "Field Guild" })).toBeTruthy();
    expect(within(c).getByText("Not a member")).toBeTruthy();
    expect(within(c).getByText("Keepers of the open field.")).toBeTruthy();
    expect(within(c).getByText("5 reputation")).toBeTruthy();
    expect(within(c).getByText("To join as Hand:")).toBeTruthy();
    expect(reqs(c)).toEqual([["✗ Met The Elder", "false"]]);
    expect(within(c).queryByText("You may ask to join.")).toBeNull();
    expect(m.missing).toEqual([]);
  });

  test("Member entry: rank, reputation, held rewards and the next rank's requirements, marked", () => {
    const m = mount(<FactionsView />, stateWith((s) => { s.factions["fx.guild"] = { reputation: 12, rank: 0 }; }));
    const c = card(m);
    expect(within(c).getByText("Hand")).toBeTruthy();
    expect(within(c).getByText("12 reputation")).toBeTruthy();
    expect(within(c).getByText("Rank rewards: +1 Perception")).toBeTruthy();
    expect(within(c).getByText("Next rank, Reaper:")).toBeTruthy();
    expect(reqs(c)).toEqual([["✗ 15 reputation with the Field Guild", "false"], ["✗ Gathering level 1", "false"]]);
  });

  test("promotion available is called out", () => {
    const m = mount(<FactionsView />, stateWith((s) => {
      s.factions["fx.guild"] = { reputation: 20, rank: 0 };
      s.subskills["herbalism.gathering"] = { xp: 0, level: 1, unlocked: true };
    }));
    expect(within(card(m)).getByText("Promotion available: ask for it in person.")).toBeTruthy();
  });

  test("Top rank: says the highest rank is reached instead of requirements", () => {
    const m = mount(<FactionsView />, stateWith((s) => { s.factions["fx.guild"] = { reputation: 50, rank: 2 }; }));
    const c = card(m);
    expect(within(c).getByText("You hold the highest rank.")).toBeTruthy();
    expect(c.querySelector(".faction-next")).toBeNull();
    expect(within(c).getByText("Rank rewards: +1 Perception, +1 Perception, +2 Luck")).toBeTruthy();
  });

  test("Expand ranks: every rank in order with threshold and rewards, held ranks marked", () => {
    const m = mount(<FactionsView />, stateWith((s) => { s.factions["fx.guild"] = { reputation: 20, rank: 1 }; }));
    const details = card(m).querySelector("details") as HTMLDetailsElement;
    m.run(() => fireEvent.click(within(details).getByText("Ranks")));
    const rows = [...details.querySelectorAll(".faction-rank-row")];
    expect(rows.map((r) => r.textContent)).toEqual([
      "Hand (0 reputation) +1 Perception (held)",
      "Reaper (15 reputation) +1 Perception (held)",
      "Steward (40 reputation) +2 Luck",
    ]);
    expect(rows.map((r) => r.getAttribute("data-held"))).toEqual(["true", "true", "false"]);
  });

  test("updates live: joining moves the entry from Not a member to the first rank", () => {
    const m = mount(<FactionsView />, stateWith((s) => { s.npcs["fx.elder"]!.met = true; }));
    expect(within(card(m)).getByText("You may ask to join.")).toBeTruthy();
    m.run(() => void m.driver.dispatch({ type: "chooseOption", npc: "fx.elder", node: "work", option: "join_guild" }));
    expect(within(card(m)).getByText("Hand")).toBeTruthy();
  });
});
