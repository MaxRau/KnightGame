/**
 * Browser smoke tests against the real built app with the shipped data/ content (test build
 * with dev hooks). Run with `bun run e2e` (needs `bun x playwright install chromium` once).
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { GameState } from "../src/sim/types.ts";
import { startApp, type AppServer } from "./helpers.ts";

let app: AppServer;

beforeAll(async () => {
  app = await startApp("dist-test");
}, 120_000);

afterAll(async () => {
  await app?.close();
});

describe("browser smoke (real data)", () => {
  test("app loads without console errors", async () => {
    const { page, errors } = await app.open();
    await page.waitForSelector("[data-testid=location]");
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("test hook drives the game", async () => {
    const { page, errors } = await app.open();
    await page.evaluate(() => window.__game!.setSpeed(0));
    const before = await page.evaluate(() => window.__game!.getState().tick);
    await page.evaluate(() => window.__game!.advance(5000));
    const after = await page.evaluate(() => window.__game!.getState().tick);
    expect(after).toBe(before + 5000);

    const state: GameState = await page.evaluate(() => window.__game!.getState());
    await page.evaluate((s) => window.__game!.loadState({ ...s, tick: 123_456 }), state);
    expect(await page.evaluate(() => window.__game!.getState().tick)).toBe(123_456);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("farm loop: prepare Field 1, then sow wheat, then the growth bar shows", async () => {
    const { page, errors } = await app.open();
    await page.evaluate(() => window.__game!.setSpeed(0));
    await page.getByRole("button", { name: "Travel to Kleinacker Field" }).click();
    await page.evaluate(() => window.__game!.advance(1000));

    const field1 = page.locator('[data-plot="farm.field_1"]');
    await field1.locator(".step-button", { hasText: /^Prepare$/ }).waitFor({ timeout: 5000 });
    // 8 fields, 4 garden plots and 2 orchards.
    expect(await page.locator(".plot-card").count()).toBe(14);
    await field1.locator(".step-button").click();
    await page.evaluate(() => window.__game!.advance(60_000));

    await field1.locator(".step-button", { hasText: /^Sow$/ }).waitFor({ timeout: 5000 });
    await expect(field1.locator(".crop-select").inputValue()).resolves.toBe("crop.wheat");
    await field1.locator(".step-button").click();
    await page.evaluate(() => window.__game!.advance(30_000));

    await field1.getByRole("progressbar", { name: "Growth" }).waitFor({ timeout: 5000 });
    await field1.locator(".step-button", { hasText: /^Tend$/ }).waitFor({ timeout: 5000 });
    expect(await field1.locator(".growth-label").textContent()).toMatch(/^\d+:\d\d remaining$/);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("fast turn-in: a ready quest from the forest, Turn in, hand it over, Field 5 unlocks", async () => {
    const { page, errors } = await app.open();
    await page.evaluate(() => {
      const g = window.__game!;
      g.setSpeed(0);
      const s = g.getState();
      g.loadState({
        ...s,
        location: "forest.outskirts",
        visited: ["farm.croft", "farm.field", "forest.outskirts"],
        subskills: { ...s.subskills, "herbalism.farming": { xp: 700, level: 3, unlocked: true } },
        npcs: { ...s.npcs, "npc.ulrich": { met: true, rapport: 0, usedOptions: [] } },
        inventory: { ...s.inventory, "crop.wheat_grain": 40 },
        quests: { "farm.land_1": { status: "active", startedAt: 0, counts: [0], visited: [false] } },
      });
    });

    await page.getByRole("tab", { name: "Quests" }).click();
    const quest = page.locator('[data-quest="farm.land_1"]');
    expect(await quest.locator(".quest-objective").textContent()).toBe("Wheat Grain 40/40");
    await quest.getByRole("button", { name: "Turn in" }).click();
    await page.evaluate(() => window.__game!.advance(6000));

    const dialogue = page.getByRole("region", { name: "Conversation with Ulrich the Reeve" });
    await dialogue.waitFor({ timeout: 5000 });
    expect(await page.getByTestId("location").textContent()).toBe("Kleinacker Field");
    await dialogue.getByRole("button", { name: "Hand over the grain for Field 5." }).click();
    expect(await dialogue.getByTestId("dialogue-line").textContent()).toContain("Field 5 is yours");
    await dialogue.getByRole("button", { name: "Leave" }).click();

    await page.locator('[data-plot="farm.field_5"] .step-button', { hasText: /^Prepare$/ }).waitFor({ timeout: 5000 });
    expect(await page.locator('[data-plot="farm.field_5"]').evaluate((el) => el.classList.contains("locked"))).toBe(false);
    await page.getByRole("tab", { name: "Log" }).click();
    expect(await page.locator("[data-testid=event-log]").textContent()).toContain("Quest complete: Land for the Willing I.");
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("factions: join the Wardens through Wendel, and the Factions tab shows Beater", async () => {
    const { page, errors } = await app.open();
    await page.evaluate(() => {
      const g = window.__game!;
      g.setSpeed(0);
      const s = g.getState();
      g.loadState({
        ...s,
        location: "forest.trappers_hut",
        visited: ["farm.croft", "farm.field", "forest.outskirts", "forest.depths", "forest.trappers_hut"],
        npcs: { ...s.npcs, "npc.wendel": { met: true, rapport: 0, usedOptions: [] } },
        quests: { "forest.snares": { status: "completed", startedAt: 0, counts: [0, 0], visited: [false, false] } },
        factions: { ...s.factions, wardens: { reputation: 10, rank: null } },
      });
    });

    await page.getByRole("region", { name: "People" }).getByRole("button", { name: "Talk to Old Wendel" }).click();
    const dialogue = page.getByRole("region", { name: "Conversation with Old Wendel" });
    await dialogue.waitFor({ timeout: 5000 });
    await dialogue.getByRole("button", { name: "Me again." }).click();
    await dialogue.getByRole("button", { name: "Ask about the Wardens of the Dornwald." }).click();
    await dialogue.getByRole("button", { name: /Take me into the Wardens/ }).click();
    expect(await dialogue.getByTestId("dialogue-line").textContent()).toContain("Beater, then.");

    await page.getByRole("tab", { name: "Factions" }).click();
    const wardens = page.locator('[data-faction="wardens"]');
    expect(await wardens.locator(".faction-rank").textContent()).toBe("Beater");
    expect(await wardens.locator(".faction-reputation").textContent()).toBe("10 reputation");
    await page.getByRole("tab", { name: "Log" }).click();
    expect(await page.locator("[data-testid=event-log]").textContent()).toContain("You join the Wardens of the Dornwald as a Beater.");
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("conversation: talk to Ulrich, pick a topic, leave", async () => {
    const { page, errors } = await app.open();
    await page.evaluate(() => window.__game!.setSpeed(0));
    await page.getByRole("button", { name: "Travel to Kleinacker Field" }).click();
    await page.evaluate(() => window.__game!.advance(1000));

    await page.getByRole("region", { name: "People" }).getByRole("button", { name: "Talk to Ulrich the Reeve" }).click();
    const dialogue = page.getByRole("region", { name: "Conversation with Ulrich the Reeve" });
    await dialogue.waitFor({ timeout: 5000 });
    expect(await page.locator(".plot-card").count()).toBe(0);
    expect(await dialogue.getByTestId("dialogue-line").textContent()).toContain("I'm Ulrich, reeve to Lord Albrecht");

    await dialogue.getByRole("button", { name: "Well met, Ulrich." }).click();
    await dialogue.getByRole("button", { name: "Who is Lord Albrecht?" }).click();
    expect(await dialogue.getByTestId("dialogue-line").textContent()).toContain("Albrecht von Falkenried");

    await dialogue.getByRole("button", { name: "Leave" }).click();
    expect(await dialogue.count()).toBe(0);
    expect(await page.locator(".plot-card").count()).toBe(14);
    expect(await page.locator("[data-testid=event-log]").textContent()).toContain("You meet Ulrich the Reeve.");
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);
});
