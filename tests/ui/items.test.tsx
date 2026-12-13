import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, within } from "@testing-library/react";
import type { GameState } from "../../src/sim/types.ts";
import { EquipmentView } from "../../src/ui/left/EquipmentView.tsx";
import { InventoryView } from "../../src/ui/left/InventoryView.tsx";
import { ItemList } from "../../src/ui/left/ItemList.tsx";
import { useText } from "../../src/ui/store.ts";
import { mount, stateWith } from "./helpers.tsx";

afterEach(cleanup);

const owning = (inv: Record<string, number>, edit?: (s: GameState) => void) =>
  stateWith((s) => {
    s.inventory = { ...inv };
    edit?.(s);
  });

function Names() {
  const text = useText();
  return <ItemList>{(entries) => <ol>{entries.map((e) => <li key={e.item}>{text.name("item", e.item)}</li>)}</ol>}</ItemList>;
}

const listed = (root: HTMLElement) => [...root.querySelectorAll("ol li")].map((li) => li.textContent);
const select = (m: ReturnType<typeof mount>, label: string, value: string) =>
  fireEvent.change(m.getByLabelText(label, { selector: "select" }), { target: { value } });
const row = (root: HTMLElement, item: string) => root.querySelector(`[data-item="${item}"]`) as HTMLElement;

describe("ItemList", () => {
  const inv = { stick: 5, "herb.berry": 2, charm: 1, hat: 1, gem: 1, coin_pouch: 3 };

  test("lists by name by default", () => {
    const m = mount(<Names />, owning(inv));
    expect(listed(m.container)).toEqual(["Coin Pouch", "Berry", "Gem", "Hawk Charm", "Stick", "Straw Hat"].sort());
  });

  test("text search matches name, description or tags", () => {
    const m = mount(<Names />, owning(inv));
    fireEvent.change(m.getByLabelText("Search"), { target: { value: "hawk" } });
    expect(listed(m.container)).toEqual(["Hawk Charm"]);
    fireEvent.change(m.getByLabelText("Search"), { target: { value: "wood" } }); // tag of stick
    expect(listed(m.container)).toEqual(["Stick"]);
    fireEvent.change(m.getByLabelText("Search"), { target: { value: "sun" } }); // hat description
    expect(listed(m.container)).toEqual(["Straw Hat"]);
  });

  test("combined filter: type material with search text 'herb'", () => {
    const m = mount(<Names />, owning(inv));
    select(m, "Type", "material");
    expect(listed(m.container)).toEqual(["Stick"]);
    fireEvent.change(m.getByLabelText("Search"), { target: { value: "herb" } });
    expect(m.getByText("No matching items.")).toBeTruthy();
    select(m, "Type", "consumable");
    expect(listed(m.container)).toEqual(["Berry"]);
  });

  test("rarity and equipped filters", () => {
    const m = mount(<Names />, owning(inv, (s) => { s.loadouts[0]!.gear.companion = "charm"; }));
    select(m, "Rarity", "legendary");
    expect(listed(m.container)).toEqual(["Gem"]);
    select(m, "Rarity", "");
    select(m, "Equipped", "equipped");
    expect(listed(m.container)).toEqual(["Hawk Charm"]);
    select(m, "Equipped", "unequipped");
    expect(listed(m.container)).not.toContain("Hawk Charm");
  });

  test("sorts by quantity, rarity and value in either direction", () => {
    const m = mount(<Names />, owning({ stick: 5, gem: 1, charm: 2 }));
    select(m, "Sort by", "quantity");
    expect(listed(m.container)).toEqual(["Gem", "Hawk Charm", "Stick"]);
    select(m, "Order", "desc");
    expect(listed(m.container)).toEqual(["Stick", "Hawk Charm", "Gem"]);
    select(m, "Sort by", "rarity");
    expect(listed(m.container)).toEqual(["Gem", "Hawk Charm", "Stick"]);
    select(m, "Sort by", "value");
    select(m, "Order", "asc");
    expect(listed(m.container)).toEqual(["Stick", "Hawk Charm", "Gem"]);
  });
});

describe("inventory view", () => {
  test("shows coins and groups items into sections with rarity colour and text", () => {
    const m = mount(<InventoryView />, owning({ stick: 2, charm: 1, "herb.berry": 1, gem: 1 }, (s) => { s.coins = 42; }));
    expect(m.getByTestId("coins").textContent).toBe("Coins: 42");
    const sections = [...m.container.querySelectorAll(".item-section")].map((s) => s.querySelector("h3")!.textContent);
    expect(sections).toEqual(["Equipment", "Consumables", "Materials", "Treasure"]);
    expect(within(m.getByRole("region", { name: "Materials" })).getByText("Stick")).toBeTruthy();
    expect(within(m.getByRole("region", { name: "Equipment" })).getByText("Hawk Charm")).toBeTruthy();
    const charm = row(m.container, "charm");
    expect(charm.classList.contains("rarity-rare")).toBe(true);
    expect(within(charm).getByText("Rare")).toBeTruthy();
    expect(within(charm).getByText("×1")).toBeTruthy();
  });

  test("equipped badge with count, and quick-slot badge", () => {
    const m = mount(<InventoryView />, owning({ sickle: 3, "herb.berry": 2 }, (s) => {
      s.loadouts[0]!.gear.sickle = "sickle";
      s.loadouts[0]!.quick[0] = "herb.berry";
    }));
    const sickle = row(m.container, "sickle");
    expect(within(sickle).getByText("×3 (1 equipped)")).toBeTruthy();
    expect(within(sickle).getByText("Equipped")).toBeTruthy();
    expect(within(row(m.container, "herb.berry")).getByText("Quick slot")).toBeTruthy();
  });

  test("delete is capped at the free count and asks for confirmation", () => {
    const m = mount(<InventoryView />, owning({ sickle: 3 }, (s) => { s.loadouts[0]!.gear.sickle = "sickle"; }));
    const r = row(m.container, "sickle");
    const count = within(r).getByLabelText("Amount to delete") as HTMLInputElement;
    expect(count.max).toBe("2");
    fireEvent.change(count, { target: { value: "3" } });
    expect(count.value).toBe("2");
    fireEvent.click(within(r).getByRole("button", { name: "Delete" }));
    expect(m.driver.getState().inventory.sickle).toBe(3); // not yet
    const confirm = m.getByRole("alertdialog");
    expect(confirm.textContent).toContain("Delete 2 Iron Sickle?");
    m.run(() => fireEvent.click(within(confirm).getByRole("button", { name: "Confirm" })));
    expect(m.driver.getState().inventory.sickle).toBe(1);
    expect(m.log.entries()[0]!.text).toBe("Discarded 2 Iron Sickle");
  });

  test("cancelling the confirmation keeps the items", () => {
    const m = mount(<InventoryView />, owning({ stick: 5 }));
    fireEvent.click(within(row(m.container, "stick")).getByRole("button", { name: "Delete" }));
    fireEvent.click(m.getByRole("button", { name: "Cancel" }));
    expect(m.driver.getState().inventory.stick).toBe(5);
    expect(m.queryByRole("alertdialog")).toBeNull();
  });

  test("an equipped item with no free count can't be deleted: 'Unequip first'", () => {
    const m = mount(<InventoryView />, owning({ charm: 1 }, (s) => { s.loadouts[0]!.gear.companion = "charm"; }));
    const r = row(m.container, "charm");
    expect((within(r).getByRole("button", { name: "Delete" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(r).getByText("Unequip first")).toBeTruthy();
  });

  test("Use consumes one unit and logs it", () => {
    const m = mount(<InventoryView />, owning({ "herb.berry": 2 }));
    m.run(() => fireEvent.click(within(row(m.container, "herb.berry")).getByRole("button", { name: "Use" })));
    expect(m.driver.getState().inventory["herb.berry"]).toBe(1);
    expect(m.log.entries().map((e) => e.text)).toContain("Used Berry");
    expect(within(row(m.container, "herb.berry")).getByText("×1")).toBeTruthy();
  });

  test("only consumables offer Use; materials and treasure offer no Equip", () => {
    const m = mount(<InventoryView />, owning({ stick: 1, gem: 1, charm: 1 }));
    for (const item of ["stick", "gem", "charm"]) expect(within(row(m.container, item)).queryByRole("button", { name: "Use" })).toBeNull();
    for (const item of ["stick", "gem"]) expect(within(row(m.container, item)).queryByRole("button", { name: "Equip" })).toBeNull();
  });

  test("Equip places equipment in the matching slot of the active loadout", () => {
    const m = mount(<InventoryView />, owning({ charm: 1 }));
    m.run(() => fireEvent.click(within(row(m.container, "charm")).getByRole("button", { name: "Equip" })));
    expect(m.driver.getState().loadouts[0]!.gear.companion).toBe("charm");
    expect(within(row(m.container, "charm")).getByText("Equipped")).toBeTruthy();
  });

  test("Equip on a consumable lets the player choose an unlocked quick slot", () => {
    const m = mount(<InventoryView />, owning({ "herb.berry": 1 }));
    fireEvent.click(within(row(m.container, "herb.berry")).getByRole("button", { name: "Equip" }));
    const chooser = m.getByRole("group", { name: "Put in which quick slot?" });
    // consumable_slots is 1 in a new game, so only slot 1 is offered.
    expect(within(chooser).getAllByRole("button").map((b) => b.textContent)).toEqual(["Consumable Slot 1"]);
    m.run(() => fireEvent.click(within(chooser).getByRole("button")));
    expect(m.driver.getState().loadouts[0]!.quick[0]).toBe("herb.berry");
    expect(within(row(m.container, "herb.berry")).getByText("Quick slot")).toBeTruthy();
  });
});

describe("equipment view", () => {
  const slot = (root: HTMLElement, name: string) => root.querySelector(`[data-slot=${name}]`) as HTMLElement;

  test("four labelled groups; every unlocked slot reads 'Empty' on a new game", () => {
    const m = mount(<EquipmentView />);
    const groups = [...m.container.querySelectorAll(".slot-group h3")].map((h) => h.textContent);
    expect(groups).toEqual(["Clothing/Armor", "Weapons/Tools", "Consumables", "Animals"]);
    const items = [...m.container.querySelectorAll(".slot:not(.locked) .slot-item")].map((b) => b.textContent);
    expect(items.length).toBe(13); // 12 gear slots + 1 unlocked quick slot
    expect(new Set(items)).toEqual(new Set(["Empty"]));
    expect(within(slot(m.container, "sickle")).getByText("Sickle")).toBeTruthy();
  });

  test("consumable slots beyond consumable_slots are locked with an explanation", () => {
    const m = mount(<EquipmentView />);
    for (const q of ["quick1", "quick2"]) {
      expect(slot(m.container, q).classList.contains("locked")).toBe(true);
      expect(slot(m.container, q).textContent).toContain("gain more Consumable Slots");
    }
  });

  test("quick slot at zero shows ×0 with a disabled Use button", () => {
    const m = mount(<EquipmentView />, stateWith((s) => { s.loadouts[0]!.quick[0] = "herb.berry"; }));
    const q = slot(m.container, "quick0");
    expect(within(q).getByText("Berry ×0")).toBeTruthy();
    expect((within(q).getByRole("button", { name: "Use" }) as HTMLButtonElement).disabled).toBe(true);
  });

  test("quick slot Use uses one from the slot", () => {
    const m = mount(<EquipmentView />, owning({ "herb.berry": 2 }, (s) => { s.loadouts[0]!.quick[0] = "herb.berry"; }));
    m.run(() => fireEvent.click(within(slot(m.container, "quick0")).getByRole("button", { name: "Use" })));
    expect(within(slot(m.container, "quick0")).getByText("Berry ×1")).toBeTruthy();
  });

  test("loadout tabs beyond loadout_slots are locked and do nothing", () => {
    const m = mount(<EquipmentView />);
    const tabs = m.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Loadout 1", "🔒 Loadout 2", "🔒 Loadout 3"]);
    m.run(() => fireEvent.click(tabs[1]!));
    expect(m.driver.getState().activeLoadout).toBe(0);
  });

  test("clicking an unlocked loadout tab switches loadout; missing items are marked", () => {
    const state = owning({ charm: 1 }, (s) => {
      s.subskills["hunting.tracking"] = { xp: 1500, level: 4, unlocked: true }; // +1 loadout
      s.loadouts[1]!.gear.head = "hat"; // not owned
      s.loadouts[1]!.gear.companion = "charm";
    });
    const m = mount(<EquipmentView />, state);
    m.run(() => fireEvent.click(m.getByRole("tab", { name: "Loadout 2" })));
    expect(m.driver.getState().activeLoadout).toBe(1);
    expect(within(slot(m.container, "head")).getByText("(missing)")).toBeTruthy();
    expect(within(slot(m.container, "head")).getByText("Straw Hat")).toBeTruthy();
    expect(within(slot(m.container, "companion")).queryByText("(missing)")).toBeNull();
  });

  test("the picker lists only owned items that fit the slot", () => {
    const m = mount(<EquipmentView />, owning({ sickle: 1, hat: 1, charm: 1, stick: 3 }));
    fireEvent.click(within(slot(m.container, "sickle")).getByRole("button"));
    const picker = m.getByRole("dialog", { name: "Choose for Sickle" });
    expect([...picker.querySelectorAll(".pick-list [data-item]")].map((b) => b.textContent)).toEqual(["Iron Sickle"]);
    expect(within(picker).getByRole("button", { name: "Unequip" })).toBeTruthy();
    expect(within(picker).getByLabelText("Search")).toBeTruthy();
  });

  test("selecting doesn't equip until confirmed; preview shows increases green and decreases red", () => {
    const m = mount(<EquipmentView />, owning({ hat: 1, helm: 1 }, (s) => { s.loadouts[0]!.gear.head = "hat"; }));
    fireEvent.click(within(slot(m.container, "head")).getByRole("button"));
    const picker = m.getByRole("dialog");
    expect(within(picker).getByText("Select an item to see how it changes your attributes.")).toBeTruthy();
    fireEvent.click(picker.querySelector("[data-item=helm]")!);
    expect(m.driver.getState().loadouts[0]!.gear.head).toBe("hat");
    const str = picker.querySelector("[data-attribute=strength]")!;
    const dex = picker.querySelector("[data-attribute=dexterity]")!;
    expect(str.textContent).toBe("STR +2");
    expect(str.className).toBe("delta-up");
    expect(dex.textContent).toBe("DEX -1");
    expect(dex.className).toBe("delta-down");
    m.run(() => fireEvent.click(within(picker).getByRole("button", { name: "Equip" })));
    expect(m.driver.getState().loadouts[0]!.gear.head).toBe("helm");
    expect(m.queryByRole("dialog")).toBeNull();
    expect(within(slot(m.container, "head")).getByText("Iron Helm")).toBeTruthy();
  });

  test("the picker can unequip", () => {
    const m = mount(<EquipmentView />, owning({ charm: 1 }, (s) => { s.loadouts[0]!.gear.companion = "charm"; }));
    fireEvent.click(within(slot(m.container, "companion")).getByRole("button"));
    const picker = m.getByRole("dialog");
    fireEvent.click(within(picker).getByRole("button", { name: "Unequip" }));
    expect(picker.querySelector("[data-attribute=perception]")!.textContent).toBe("PER -2");
    m.run(() => fireEvent.click(within(picker).getByRole("button", { name: "Confirm" })));
    expect(m.driver.getState().loadouts[0]!.gear.companion).toBeUndefined();
  });

  test("the quick-slot picker lists consumables", () => {
    const m = mount(<EquipmentView />, owning({ "herb.berry": 1, coin_pouch: 1, hat: 1 }));
    fireEvent.click(within(slot(m.container, "quick0")).getByRole("button"));
    const picker = m.getByRole("dialog", { name: "Choose for Consumable Slot 1" });
    expect([...picker.querySelectorAll(".pick-list [data-item]")].map((b) => b.textContent)).toEqual(["Berry", "Coin Pouch"]);
  });
});
