import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../../scripts/build.ts";

async function bundleText(hooks: boolean): Promise<string> {
  const outdir = mkdtempSync(join(tmpdir(), "kg-build-"));
  try {
    await build({ hooks, minify: true, outdir });
    let all = "";
    for await (const f of new Glob("*.js").scan({ cwd: outdir })) all += await Bun.file(join(outdir, f)).text();
    return all;
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
}

describe("build", () => {
  test("production bundle has no dev hook and inlines content", async () => {
    const js = await bundleText(false);
    expect(js).not.toContain("__game");
    expect(js).not.toContain("readdirSync");
    expect(js).toContain("A quiet camp at the edge of the known world");
  }, 60_000);

  test("test bundle includes the dev hook", async () => {
    expect(await bundleText(true)).toContain("__game");
  }, 60_000);
});
