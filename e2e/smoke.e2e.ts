/**
 * Browser smoke tests against the real built app (test build with dev hooks).
 * Run with `bun run e2e` (needs `bun x playwright install chromium` once).
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { build } from "../scripts/build.ts";
import type { GameState } from "../src/sim/types.ts";

const OUT = join(import.meta.dir, "../dist-test");
let server: ReturnType<typeof Bun.serve>;
let browser: Browser;

beforeAll(async () => {
  await build({ hooks: true, minify: true, outdir: OUT });
  server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      const file = Bun.file(join(OUT, path === "/" ? "index.html" : path));
      return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
    },
  });
  browser = await chromium.launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  server?.stop(true);
});

/** Opens the app in a fresh context and collects console errors and uncaught page errors. */
async function openApp(): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  await page.goto(server.url.href);
  await page.waitForFunction(() => window.__game !== undefined);
  return { page, errors };
}

describe("browser smoke", () => {
  test("app loads without console errors", async () => {
    const { page, errors } = await openApp();
    await page.waitForSelector("[data-testid=location]");
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  test("test hook drives the game", async () => {
    const { page, errors } = await openApp();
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
});
