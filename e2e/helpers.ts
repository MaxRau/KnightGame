/** Shared E2E setup: build the app, serve it, and open pages that record console errors. */
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { build } from "../scripts/build.ts";

export interface AppServer {
  open(viewport?: { width: number; height: number }): Promise<{ page: Page; errors: string[] }>;
  close(): Promise<void>;
}

/** Builds a test bundle (dev hooks on) into `outdir`, optionally with a fixture content layer. */
export async function startApp(outdir: string, dataDir?: string): Promise<AppServer> {
  const OUT = join(import.meta.dir, "..", outdir);
  await build({ hooks: true, minify: true, outdir: OUT, dataDir });
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      const file = Bun.file(join(OUT, path === "/" ? "index.html" : path));
      return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
    },
  });
  const browser: Browser = await chromium.launch();
  return {
    /** Opens the app in a fresh context, collecting console errors and uncaught page errors. */
    async open(viewport) {
      const context = await browser.newContext(viewport ? { viewport } : {});
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
      });
      page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
      await page.goto(server.url.href);
      await page.waitForFunction(() => window.__game !== undefined);
      return { page, errors };
    },
    async close() {
      await browser.close();
      server.stop(true);
    },
  };
}
