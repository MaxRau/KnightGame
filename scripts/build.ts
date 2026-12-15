/**
 * Builds the static site into dist/.
 *   bun scripts/build.ts          production build (no dev hooks)
 *   bun scripts/build.ts --test   test build (dev hooks enabled), used by E2E
 *   bun scripts/build.ts --dev --outdir .dev-dist   development build
 * DATA_DIR (path-delimiter separated) layers extra content directories over data/, e.g.
 *   DATA_DIR=tests/fixtures/data bun run build
 */
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

export interface BuildOptions {
  hooks: boolean;
  minify: boolean;
  outdir: string;
  /**
   * Extra content directory layered over data/. Built in a separate process, because Bun
   * caches the content macro's result for the lifetime of a process.
   */
  dataDir?: string;
}

export async function build(opts: BuildOptions) {
  if (opts.dataDir !== undefined) return buildInSubprocess(opts);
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

/** The line a CLI build prints once it has finished successfully. */
export const BUILT_LINE = "Built to ";

/**
 * Whether a child `bun scripts/build.ts` run succeeded.
 *
 * Bun 1.4.5 on Windows sometimes ends a process with exit code 9 during shutdown after a
 * Bun.build that ran a macro (the content macro), although the build itself finished and its
 * output is complete: roughly 1 in 20 builds, reproducible outside the test suite and not
 * avoided by an explicit process.exit(0). Exit code 9 is therefore accepted when the child
 * printed its success line and wrote index.html; a real failure throws before printing it.
 */
export function childBuildSucceeded(exitCode: number, stdout: string, outdir: string): boolean {
  if (exitCode === 0) return true;
  return exitCode === 9 && stdout.includes(BUILT_LINE) && existsSync(join(outdir, "index.html"));
}

async function buildInSubprocess(opts: BuildOptions) {
  const mode = !opts.hooks ? [] : opts.minify ? ["--test"] : ["--dev"];
  if (!opts.hooks && !opts.minify) throw new Error("unminified builds without hooks are not supported");
  const proc = Bun.spawn([process.execPath, import.meta.path, ...mode, "--outdir", opts.outdir], {
    env: { ...process.env, DATA_DIR: opts.dataDir },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  if (!childBuildSucceeded(exitCode, stdout, opts.outdir)) throw new Error(`Build failed (exit ${exitCode}):\n${stderr}${stdout}`);
  return null;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const dev = args.includes("--dev");
  const test = args.includes("--test");
  const outIdx = args.indexOf("--outdir");
  const outdir = outIdx >= 0 ? args[outIdx + 1]! : test ? "dist-test" : "dist";
  await build({ hooks: dev || test, minify: !dev, outdir });
  const data = process.env.DATA_DIR ? ` with content from data/ + ${process.env.DATA_DIR}` : "";
  console.log(`${BUILT_LINE}${outdir}${dev || test ? " (dev hooks enabled)" : ""}${data}`);
}
