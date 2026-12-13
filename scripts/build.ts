/**
 * Builds the static site into dist/.
 *   bun scripts/build.ts          production build (no dev hooks)
 *   bun scripts/build.ts --test   test build (dev hooks enabled), used by E2E
 *   bun scripts/build.ts --dev --outdir .dev-dist   development build
 */
import { rm } from "node:fs/promises";

export async function build(opts: { hooks: boolean; minify: boolean; outdir: string }) {
  await rm(opts.outdir, { recursive: true, force: true });
  const result = await Bun.build({
    entrypoints: ["./index.html"],
    outdir: opts.outdir,
    minify: opts.minify,
    sourcemap: opts.minify ? "none" : "linked",
    define: {
      "process.env.DEV_HOOKS": JSON.stringify(opts.hooks ? "true" : "false"),
      "process.env.NODE_ENV": JSON.stringify(opts.minify ? "production" : "development"),
    },
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("Build failed");
  }
  return result;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const dev = args.includes("--dev");
  const test = args.includes("--test");
  const outIdx = args.indexOf("--outdir");
  const outdir = outIdx >= 0 ? args[outIdx + 1]! : test ? "dist-test" : "dist";
  await build({ hooks: dev || test, minify: !dev, outdir });
  console.log(`Built to ${outdir}${dev || test ? " (dev hooks enabled)" : ""}`);
}
