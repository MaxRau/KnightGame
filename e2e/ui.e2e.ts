/**
 * UI end-to-end tests against a build with the fixture content set (design D6), so they stay
 * stable when starter content is tuned. Run with `bun run e2e`.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { parseScenario, runScenario } from "../tests/harness/scenario.ts";
import happyPath from "../tests/test_data/fixture_happy_path.json";
import { startApp, type AppServer } from "./helpers.ts";

let app: AppServer;

beforeAll(async () => {
  app = await startApp("dist-e2e-fixture", "tests/fixtures/data");
}, 120_000);

afterAll(async () => {
  await app?.close();
});

describe("UI (fixture content)", () => {
  test("six regions at 1280 px, with the tab bar spanning the main panel", async () => {
    const { page, errors } = await app.open({ width: 1280, height: 800 });
    const box = async (name: string) => (await page.locator(`[data-region=${name}]`).boundingBox())!;
    for (const name of ["top", "tabs", "main", "left", "right", "bottom"]) expect(await page.locator(`[data-region=${name}]`).isVisible()).toBe(true);
    const tabs = await box("tabs");
    const main = await box("main");
    expect(Math.round(tabs.x)).toBe(Math.round(main.x));
    expect(Math.round(tabs.width)).toBe(Math.round(main.width));
    expect(main.width / 1280).toBeGreaterThan(0.45);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("clicking an action at 100x advances its progress bar and logs an event", async () => {
    const { page, errors } = await app.open();
    // A repeating action from the grid (plot steps are one-shot and live on the plot cards).
    const action = page.locator(".location-view > .action-grid .action-button:not(.locked)").first();
    await action.click();
    await page.waitForSelector("[data-testid=progress-fill]");
    await page.evaluate(() => window.__game!.setSpeed(100));

    // Sample the bar until it has shown at least two different widths.
    const widths = new Set<string>();
    const deadline = Date.now() + 5000;
    while (widths.size < 2 && Date.now() < deadline) {
      widths.add(await page.locator("[data-testid=progress-fill]").evaluate((el) => (el as HTMLElement).style.width));
    }
    expect(widths.size).toBeGreaterThanOrEqual(2);

    await page.locator("[data-testid=event-log] li").first().waitFor({ timeout: 5000 });
    expect(await page.locator("[data-testid=event-log]").textContent()).toMatch(/\+\d+ \w+/);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("a state from a headless scenario shows in the Map and Inventory", async () => {
    const result = runScenario(parseScenario(happyPath));
    expect(result.ok).toBe(true);
    expect(result.state.visited).toContain("grove");
    expect(result.state.inventory.charm).toBeGreaterThan(0);

    const { page, errors } = await app.open();
    await page.evaluate((s) => {
      window.__game!.setSpeed(0);
      window.__game!.loadState(s);
    }, result.state);

    await page.getByRole("tab", { name: "Map" }).click();
    const places = page.locator(".known-places .place-name");
    await expect(places.allTextContents()).resolves.toContain("Grove");

    await page.getByRole("tab", { name: "Inventory" }).click();
    const equipment = page.getByRole("region", { name: "Equipment" });
    expect(await equipment.textContent()).toContain("Hawk Charm");
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);
});
