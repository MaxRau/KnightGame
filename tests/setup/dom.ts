/**
 * Test preload (bunfig.toml): installs a happy-dom window for component tests. Skipped for the
 * Playwright E2E run (E2E=1), which drives a real browser and needs the plain Bun globals.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (process.env.E2E !== "1") GlobalRegistrator.register({ url: "http://localhost/" });
