/**
 * Reads JSON content files from one or more data directories (Bun/Node only; never bundled
 * into the browser). Later directories override earlier ones file-by-file, which lets a
 * fixture set layer on top of data/.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { RawFile } from "./loader.ts";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : name.endsWith(".json") ? [full] : [];
  });
}

export function readContentDirs(dirs: string[]): RawFile[] {
  const byFile = new Map<string, RawFile>();
  for (const dir of dirs) {
    for (const full of walk(dir)) {
      const file = relative(dir, full).replace(/\\/g, "/");
      let data: unknown;
      try {
        data = JSON.parse(readFileSync(full, "utf8"));
      } catch (err) {
        throw new Error(`${join(dir, file)}: invalid JSON (${(err as Error).message})`);
      }
      byFile.set(file, { file, data });
    }
  }
  return [...byFile.values()].sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * Build-time macro: inlines content into the bundle. Reads data/ plus any extra layers in
 * DATA_DIR (path-delimiter separated), e.g. DATA_DIR=tests/fixtures/data.
 */
export function bundledContentFiles(): RawFile[] {
  const extra = process.env.DATA_DIR ? process.env.DATA_DIR.split(process.platform === "win32" ? ";" : ":") : [];
  return readContentDirs(["data", ...extra]);
}
