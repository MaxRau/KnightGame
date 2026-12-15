import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, BUILT_LINE, childBuildSucceeded, type BuildOptions } from "../../scripts/build.ts";

async function bundleText(opts: Omit<BuildOptions, "outdir" | "minify">): Promise<string> {
  const outdir = mkdtempSync(join(tmpdir(), "kg-build-"));
  try {
    await build({ ...opts, minify: true, outdir });
    let all = "";
    for await (const f of new Glob("*.js").scan({ cwd: outdir })) all += await Bun.file(join(outdir, f)).text();
    return all;
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
}

describe("build", () => {
  test("production bundle has no dev hook or speed control and inlines content", async () => {
    const js = await bundleText({ hooks: false });
    expect(js).not.toContain("__game");
    expect(js).not.toContain("speed-control");
    expect(js).not.toContain("readdirSync");
    expect(js).toContain("A low, timber-framed house");
    expect(js).not.toContain("A sturdy stick.");
  }, 60_000);

  test("test bundle includes the dev hook and speed control", async () => {
    const js = await bundleText({ hooks: true });
    expect(js).toContain("__game");
    expect(js).toContain("speed-control");
  }, 60_000);

  test("DATA_DIR layers the fixture content set into the bundle", async () => {
    const js = await bundleText({ hooks: true, dataDir: "tests/fixtures/data" });
    expect(js).toContain("A sturdy stick.");
    expect(process.env.DATA_DIR).toBeUndefined();
  }, 60_000);

  test("DATA_DIR=tests/fixtures/data bun run build bundles the fixture content", async () => {
    const outdir = mkdtempSync(join(tmpdir(), "kg-cli-"));
    try {
      const proc = Bun.spawnSync([process.execPath, "scripts/build.ts", "--outdir", outdir], {
        env: { ...process.env, DATA_DIR: "tests/fixtures/data" },
      });
      // Exit code 9 after a finished build is a Bun-on-Windows shutdown quirk (see childBuildSucceeded).
      expect(childBuildSucceeded(proc.exitCode!, proc.stdout.toString(), outdir)).toBe(true);
      expect(proc.stdout.toString()).toContain("with content from data/ + tests/fixtures/data");
      let all = "";
      for await (const f of new Glob("*.js").scan({ cwd: outdir })) all += await Bun.file(join(outdir, f)).text();
      expect(all).toContain("A sturdy stick.");
    } finally {
      rmSync(outdir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("child build success", () => {
  test("exit 0 succeeds; exit 9 only counts when the build printed its success line and wrote index.html", () => {
    const outdir = mkdtempSync(join(tmpdir(), "kg-child-"));
    try {
      expect(childBuildSucceeded(0, "", outdir)).toBe(true);
      expect(childBuildSucceeded(9, `${BUILT_LINE}${outdir}`, outdir)).toBe(false);
      writeFileSync(join(outdir, "index.html"), "<!doctype html>");
      expect(childBuildSucceeded(9, `${BUILT_LINE}${outdir}`, outdir)).toBe(true);
      expect(childBuildSucceeded(9, "error: something broke", outdir)).toBe(false);
      expect(childBuildSucceeded(1, `${BUILT_LINE}${outdir}`, outdir)).toBe(false);
    } finally {
      rmSync(outdir, { recursive: true, force: true });
    }
  });
});
