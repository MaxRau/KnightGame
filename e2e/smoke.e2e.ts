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
});
