import { describe, expect, test } from "bun:test";
import { loadContent } from "../../src/content/loader.ts";
import { actionDuration } from "../../src/sim/actions.ts";
import { attributeBreakdown, computeAttributes, derivedAttribute, effectiveAttributes } from "../../src/sim/attributes.ts";
import { advance, dispatch, newGame } from "../../src/sim/engine.ts";
import { addItem, freeCount, queryInventory, inventoryEntries } from "../../src/sim/inventory.ts";
import { gainXp, levelForXp, refreshUnlocks, skillProgress, type Ctx } from "../../src/sim/skills.ts";
import type { GameState } from "../../src/sim/types.ts";
import { editFile, fixtureContent, fixtureFiles } from "../helpers/content.ts";

const content = fixtureContent();
const ctxOf = (state: GameState): Ctx => ({ content, state, events: [] });

describe("attributes", () => {
  test("sources stack additively: base + reward + equipment + buff", () => {
    const s = newGame(content, 1);
    s.subskills["hunting.tracking"] = { xp: 100, level: 1, unlocked: true }; // reward +1 PER at level 1
    s.inventory.charm = 1;
    s.loadouts[0]!.gear.companion = "charm"; // +2 PER
    s.buffs.push({ source: "herb.berry", modifiers: { perception: 1 }, expiresAt: 99 });
    expect(computeAttributes(s, content).perception).toBe(9);
    const b = attributeBreakdown(s, content, "perception");
    expect(b).toMatchObject({ base: 5, total: 9 });
    expect(b.rewards).toEqual([{ subskill: "hunting.tracking", level: 1, amount: 1 }]);
    expect(b.equipment).toEqual([{ item: "charm", amount: 2 }]);
    expect(b.buffs).toEqual([{ source: "herb.berry", amount: 1, expiresAt: 99 }]);
  });

  test("unequipping removes the modifier immediately", () => {
    let s = newGame(content, 1);
    s.inventory.charm = 1;
    s = (dispatch(s, content, { type: "equip", slot: { gear: "companion" }, item: "charm" }) as any).state;
    expect(effectiveAttributes(s, content).perception).toBe(7);
    s = (dispatch(s, content, { type: "unequip", slot: { gear: "companion" } }) as any).state;
    expect(effectiveAttributes(s, content).perception).toBe(5);
  });

  test("special attributes start at their base", () => {
    expect(effectiveAttributes(newGame(content, 1), content)).toMatchObject({ consumable_slots: 1, loadout_slots: 1 });
  });

  test("gear in inactive loadouts does not count", () => {
    const s = newGame(content, 1);
    s.inventory.hat = 1;
    s.loadouts[1]!.gear.head = "hat";
    expect(computeAttributes(s, content).strength).toBe(5);
  });

  test("derived attribute registry is empty in stage 1", () => {
    expect(derivedAttribute(newGame(content, 1), content, "attack_rating")).toBeUndefined();
  });
});

describe("skills", () => {
  test("level from cumulative thresholds", () => {
    const t = content.xp.thresholds;
    expect(levelForXp(t, 0)).toBe(0);
    expect(levelForXp(t, 99)).toBe(0);
    expect(levelForXp(t, 100)).toBe(1);
    expect(levelForXp(t, 300)).toBe(2);
    expect(levelForXp(t, 1_000_000)).toBe(7);
  });

  test("level up from XP emits a level-up event", () => {
    const ctx = ctxOf(newGame(content, 1));
    ctx.state.subskills["herbalism.gathering"]!.xp = 290;
    ctx.state.subskills["herbalism.gathering"]!.level = 1;
    gainXp(ctx, "herbalism.gathering", 20);
    expect(ctx.state.subskills["herbalism.gathering"]?.level).toBe(2);
    expect(ctx.events.filter((e) => e.type === "levelUp")).toEqual([{ tick: 0, type: "levelUp", subskill: "herbalism.gathering", level: 2 }]);
  });

  test("multiple levels at once apply each level's rewards", () => {
    const ctx = ctxOf(newGame(content, 1));
    gainXp(ctx, "herbalism.gathering", 700); // 0 -> 3
    expect(ctx.events.filter((e) => e.type === "levelUp").map((e) => (e as any).level)).toEqual([1, 2, 3]);
    const attrs = computeAttributes(ctx.state, content);
    expect(attrs.endurance).toBe(6); // L1 reward
    expect(attrs.dexterity).toBe(6); // L3 reward
  });

  test("level 7 is the maximum", () => {
    const ctx = ctxOf(newGame(content, 1));
    gainXp(ctx, "herbalism.gathering", 12700);
    gainXp(ctx, "herbalism.gathering", 50000);
    expect(ctx.state.subskills["herbalism.gathering"]?.level).toBe(7);
  });

  test("per-subskill XP table override", () => {
    const files = editFile(fixtureFiles(), "skills/herbalism.json", (d) => {
      d[0].subskills[0].xpThresholds = [10, 20, 30, 40, 50, 60, 70];
    });
    const c = loadContent(files);
    const ctx: Ctx = { content: c, state: newGame(c, 1), events: [] };
    gainXp(ctx, "herbalism.gathering", 35);
    expect(ctx.state.subskills["herbalism.gathering"]?.level).toBe(3);
  });

  test("flag rewards are set on reaching the level", () => {
    const ctx = ctxOf(newGame(content, 1));
    ctx.state.subskills["hunting.tracking"]!.unlocked = true;
    gainXp(ctx, "hunting.tracking", 1500); // level 4: flag met_hermit
    expect(ctx.state.flags.met_hermit).toBe(true);
  });

  test("locked subskill gains no XP", () => {
    const ctx = ctxOf(newGame(content, 1));
    gainXp(ctx, "hunting.tracking", 500);
    expect(ctx.state.subskills["hunting.tracking"]).toEqual({ xp: 0, level: 0, unlocked: false });
  });

  test("unlock on condition met emits an event", () => {
    const ctx = ctxOf(newGame(content, 1));
    ctx.state.subskills["hunting.tracking"] = { xp: 0, level: 0, unlocked: true };
    gainXp(ctx, "hunting.tracking", 700); // level 3 -> falconry requirement
    refreshUnlocks(ctx);
    expect(ctx.state.subskills["hunting.falconry"]).toEqual({ xp: 0, level: 0, unlocked: true });
    expect(ctx.events.some((e) => e.type === "subskillUnlocked" && e.subskill === "hunting.falconry")).toBe(true);
  });

  test("visiting a location unlocks subskills through a move", () => {
    let s = newGame(content, 1);
    s.subskills["herbalism.gathering"] = { xp: 100, level: 1, unlocked: true };
    const r = dispatch(s, content, { type: "move", to: "grove" });
    if (!r.ok) throw new Error(r.rejection.code);
    const { state, events } = advance(r.state, content, 3000);
    expect(state.subskills["hunting.tracking"]?.unlocked).toBe(true);
    expect(events.some((e) => e.type === "subskillUnlocked")).toBe(true);
  });

  test("discovery and completion progress over unlocked subskills only", () => {
    const s = newGame(content, 1);
    s.subskills["hunting.tracking"] = { xp: 0, level: 3, unlocked: true };
    s.subskills["hunting.falconry"] = { xp: 0, level: 1, unlocked: true };
    const p = skillProgress(s, content);
    expect(p.skills.hunting).toEqual({ earned: 4, max: 14, fraction: 4 / 14, discovered: true });
    expect(p.skills.swordplay?.discovered).toBe(false);
    expect(p.skills.herbalism).toMatchObject({ earned: 0, max: 7, discovered: true });
    expect(p.categories.knightly).toMatchObject({ earned: 4, max: 14 });
    expect(p.overall).toMatchObject({ earned: 4, max: 21 });
  });
});

describe("inventory", () => {
  test("gaining stacks quantities; coins are separate", () => {
    const ctx = ctxOf(newGame(content, 1));
    addItem(ctx, "stick", 3);
    addItem(ctx, "stick", 2);
    expect(ctx.state.inventory.stick).toBe(5);
    expect(inventoryEntries(ctx.state)).toHaveLength(1);
  });

  test("delete capped at free count", () => {
    let s = newGame(content, 1);
    s.inventory.sickle = 3;
    s.loadouts[0]!.gear.sickle = "sickle";
    expect(freeCount(s, "sickle")).toBe(2);
    const r = dispatch(s, content, { type: "deleteItem", item: "sickle", count: 3 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection).toEqual({ code: "exceedsFree", free: 2 });
    const ok = dispatch(s, content, { type: "deleteItem", item: "sickle", count: 2 });
    expect(ok.ok).toBe(true);
    expect(ok.state.inventory.sickle).toBe(1);
  });

  test("delete removes owned items and drops empty entries", () => {
    const s = newGame(content, 1);
    s.inventory.stick = 5;
    const r = dispatch(s, content, { type: "deleteItem", item: "stick", count: 2 });
    expect(r.state.inventory.stick).toBe(3);
    const all = dispatch(r.state, content, { type: "deleteItem", item: "stick", count: 3 });
    expect("stick" in all.state.inventory).toBe(false);
  });

  test("entries report owned, equipped and quick-slot status", () => {
    const s = newGame(content, 1);
    s.inventory = { sickle: 3, "herb.berry": 2 };
    s.loadouts[0]!.gear.sickle = "sickle";
    s.loadouts[0]!.quick[0] = "herb.berry";
    expect(inventoryEntries(s)).toEqual([
      { item: "herb.berry", owned: 2, equipped: 0, free: 2, quickSlotted: true },
      { item: "sickle", owned: 3, equipped: 1, free: 2, quickSlotted: false },
    ]);
  });

  test("query: filter by type with text search over name/description/tags", () => {
    const s = newGame(content, 1);
    s.inventory = { stick: 1, "herb.berry": 1, gem: 1, charm: 1 };
    expect(queryInventory(s, content, { types: ["material", "consumable"], search: "HERB" }).map((e) => e.item)).toEqual(["herb.berry"]);
    expect(queryInventory(s, content, { search: "hawk" }).map((e) => e.item)).toEqual(["charm"]);
    expect(queryInventory(s, content, { search: "wood" }).map((e) => e.item)).toEqual(["stick"]);
  });

  test("query: sort by rarity descending, name, quantity and value; equipped filter", () => {
    const s = newGame(content, 1);
    s.inventory = { stick: 9, "herb.berry": 1, gem: 2, charm: 1 };
    s.loadouts[0]!.gear.companion = "charm";
    expect(queryInventory(s, content, { sort: { by: "rarity", dir: "desc" } }).map((e) => e.item)).toEqual(["gem", "charm", "herb.berry", "stick"]);
    expect(queryInventory(s, content, { sort: { by: "name" } }).map((e) => e.item)).toEqual(["herb.berry", "gem", "charm", "stick"]);
    expect(queryInventory(s, content, { sort: { by: "quantity", dir: "desc" } })[0]?.item).toBe("stick");
    expect(queryInventory(s, content, { sort: { by: "value", dir: "desc" } })[0]?.item).toBe("gem");
    expect(queryInventory(s, content, { equipped: true }).map((e) => e.item)).toEqual(["charm"]);
    expect(queryInventory(s, content, { rarities: ["common"] }).map((e) => e.item)).toEqual(["stick"]);
  });
});

describe("actions: duration multiplier", () => {
  test("multiplyFrom divides the additive duration (3000 -> 2500 -> 1250)", () => {
    const files = editFile(fixtureFiles(), "actions/fixture.json", (d) => void (d[1].duration.multiplyFrom = { till_speed: 1 }));
    const c = loadContent(files);
    const s = newGame(c, 1);
    s.subskills["herbalism.gathering"] = { xp: 300, level: 2, unlocked: true };
    s.buffs.push({ source: "herb.berry", modifiers: { strength: 5 }, expiresAt: 1e9 });
    expect(actionDuration(s, c, "field.dig")).toBe(2500); // till_speed 0: no multiplier
    s.buffs.push({ source: "gem", modifiers: { till_speed: 1 }, expiresAt: 1e9 });
    expect(actionDuration(s, c, "field.dig")).toBe(1250);
  });
});
