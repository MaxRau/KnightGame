import { describe, expect, test } from "bun:test";
import { computeAttributes } from "../../src/sim/attributes.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { equipPreview, loadoutView } from "../../src/sim/equipment.ts";
import { GEAR_SLOTS } from "../../src/content/schema.ts";
import type { Command, GameState } from "../../src/sim/types.ts";
import { fixtureContent } from "../helpers/content.ts";

const content = fixtureContent();

function ok(state: GameState, cmd: Command): GameState {
  const r = dispatch(state, content, cmd);
  if (!r.ok) throw new Error(`rejected: ${r.rejection.code}`);
  return r.state;
}
function rejectCode(state: GameState, cmd: Command) {
  const r = dispatch(state, content, cmd);
  return r.ok ? null : r.rejection.code;
}
const withItems = (inv: Record<string, number>): GameState => ({ ...newGame(content, 1), inventory: inv });

describe("equipment", () => {
  test("every slot exists and is empty on a new game", () => {
    const view = loadoutView(newGame(content, 1), content, 0);
    expect(view.gear.map((g) => g.slot)).toEqual([...GEAR_SLOTS]);
    expect(view.gear.every((g) => g.item === null)).toBe(true);
    expect(view.quick.map((q) => q.item)).toEqual([null, null, null]);
  });

  test("equipping keeps the inventory count", () => {
    const s = ok(withItems({ charm: 1 }), { type: "equip", slot: { gear: "companion" }, item: "charm" });
    expect(s.inventory.charm).toBe(1);
    expect(loadoutView(s, content, 0).gear.find((g) => g.slot === "companion")?.item).toBe("charm");
  });

  test("wrong slot, not owned and unknown are rejected", () => {
    expect(rejectCode(withItems({ sickle: 1 }), { type: "equip", slot: { gear: "head" }, item: "sickle" })).toBe("wrongSlot");
    expect(rejectCode(withItems({ stick: 1 }), { type: "equip", slot: { gear: "chest" }, item: "stick" })).toBe("wrongSlot");
    expect(rejectCode(withItems({}), { type: "equip", slot: { gear: "head" }, item: "hat" })).toBe("notOwned");
    expect(rejectCode(withItems({ "herb.berry": 1 }), { type: "equip", slot: { gear: "head" }, item: "herb.berry" })).toBe("wrongSlot");
  });

  test("equipping into an occupied slot replaces it", () => {
    let s = ok(withItems({ hat: 1, helm: 1 }), { type: "equip", slot: { gear: "head" }, item: "hat" });
    s = ok(s, { type: "equip", slot: { gear: "head" }, item: "helm" });
    expect(computeAttributes(s, content).strength).toBe(8);
  });

  test("quick slots don't lock items: deleting all leaves the slot at 0", () => {
    let s = ok(withItems({ "herb.berry": 2 }), { type: "equip", slot: { quick: 0 }, item: "herb.berry" });
    s = ok(s, { type: "deleteItem", item: "herb.berry", count: 2 });
    expect(loadoutView(s, content, 0).quick[0]).toEqual({ index: 0, item: "herb.berry", quantity: 0, locked: false });
  });

  test("consumable slot gating", () => {
    expect(rejectCode(withItems({ "herb.berry": 1 }), { type: "equip", slot: { quick: 1 }, item: "herb.berry" })).toBe("slotLocked");
    const s = withItems({ "herb.berry": 1 });
    s.subskills["herbalism.gathering"] = { xp: 12700, level: 7, unlocked: true }; // +1 consumable slot
    expect(rejectCode(s, { type: "equip", slot: { quick: 1 }, item: "herb.berry" })).toBeNull();
    expect(loadoutView(s, content, 0).quick.map((q) => q.locked)).toEqual([false, false, true]);
  });

  test("loadouts are gated by loadout_slots and switch modifiers", () => {
    let s = ok(withItems({ hat: 1, helm: 1 }), { type: "equip", slot: { gear: "head" }, item: "hat" });
    expect(rejectCode(s, { type: "switchLoadout", index: 1 })).toBe("loadoutLocked");
    s.subskills["hunting.tracking"] = { xp: 1500, level: 4, unlocked: true }; // +1 loadout
    s = ok(s, { type: "switchLoadout", index: 1 });
    expect(computeAttributes(s, content).strength).toBe(5);
    s = ok(s, { type: "equip", slot: { gear: "head" }, item: "helm" });
    expect(computeAttributes(s, content).strength).toBe(8);
    s = ok(s, { type: "switchLoadout", index: 0 });
    expect(computeAttributes(s, content).strength).toBe(6);
  });

  test("switching to a loadout with a missing item reports it and gives no modifiers", () => {
    let s = withItems({ hat: 1 });
    s.subskills["hunting.tracking"] = { xp: 1500, level: 4, unlocked: true };
    s = ok(s, { type: "switchLoadout", index: 1 });
    s = ok(s, { type: "equip", slot: { gear: "head" }, item: "hat" });
    s = ok(s, { type: "switchLoadout", index: 0 });
    s = ok(s, { type: "deleteItem", item: "hat", count: 1 });
    const r = dispatch(s, content, { type: "switchLoadout", index: 1 });
    expect(r.ok).toBe(true);
    expect(r.events.find((e) => e.type === "loadoutSwitched")).toMatchObject({ index: 1, missing: [{ gear: "head" }] });
    expect(computeAttributes(r.state, content).strength).toBe(5);
    expect(loadoutView(r.state, content, 1).gear.find((g) => g.slot === "head")).toEqual({ slot: "head", item: "hat", missing: true });
  });

  test("equip preview reports attribute deltas", () => {
    const s = ok(withItems({ hat: 1, helm: 1 }), { type: "equip", slot: { gear: "head" }, item: "hat" });
    expect(equipPreview(s, content, { gear: "head" }, "helm")).toEqual({ strength: 2, dexterity: -1 });
    expect(equipPreview(s, content, { gear: "head" }, null)).toEqual({ strength: -1, dexterity: -1 });
  });
});

describe("consumables", () => {
  test("use from inventory removes one and applies instant effects", () => {
    const r = dispatch(withItems({ coin_pouch: 2 }), content, { type: "useItem", item: "coin_pouch" });
    expect(r.ok).toBe(true);
    expect(r.state.inventory.coin_pouch).toBe(1);
    expect(r.state.coins).toBe(5);
    expect(r.state.inventory.stick).toBe(1);
    expect(r.state.flags.met_hermit).toBe(true);
  });

  test("use with none owned / non-consumable is rejected", () => {
    expect(rejectCode(withItems({}), { type: "useItem", item: "herb.berry" })).toBe("notOwned");
    expect(rejectCode(withItems({ stick: 1 }), { type: "useItem", item: "stick" })).toBe("notConsumable");
  });

  test("quick slot empties and refills", () => {
    let s = ok(withItems({ "herb.berry": 1 }), { type: "equip", slot: { quick: 0 }, item: "herb.berry" });
    s = ok(s, { type: "useQuickSlot", index: 0 });
    expect(loadoutView(s, content, 0).quick[0]?.quantity).toBe(0);
    expect(rejectCode(s, { type: "useQuickSlot", index: 0 })).toBe("notOwned");
    s = { ...s, inventory: { ...s.inventory, "herb.berry": 3 } };
    expect(loadoutView(s, content, 0).quick[0]?.quantity).toBe(3);
    expect(rejectCode(s, { type: "useQuickSlot", index: 0 })).toBeNull();
    expect(rejectCode(s, { type: "useQuickSlot", index: 1 })).toBe("slotLocked");
  });

  test("timed buff applies, expires with an event", () => {
    let s = advance(withItems({ "herb.berry": 2 }), content, 1000).state;
    s = ok(s, { type: "useItem", item: "herb.berry" });
    expect(computeAttributes(s, content).perception).toBe(7);
    const mid = advance(s, content, 59_999);
    expect(computeAttributes(mid.state, content).perception).toBe(7);
    const end = advance(s, content, 60_000);
    expect(computeAttributes(end.state, content).perception).toBe(5);
    expect(end.events).toEqual([{ tick: 61_000, type: "buffExpired", source: "herb.berry" }]);
  });

  test("re-applying refreshes rather than stacks", () => {
    let s = advance(withItems({ "herb.berry": 2 }), content, 1000).state;
    s = ok(s, { type: "useItem", item: "herb.berry" });
    s = advance(s, content, 30_000).state;
    s = ok(s, { type: "useItem", item: "herb.berry" });
    expect(computeAttributes(s, content).perception).toBe(7);
    expect(s.buffs).toEqual([{ source: "herb.berry", modifiers: { perception: 2 }, expiresAt: 91_000 }]);
  });
});
