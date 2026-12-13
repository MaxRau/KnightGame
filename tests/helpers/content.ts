/** Test helpers for building content sets in memory. */
import { join } from "node:path";
import { loadContent, type RawFile } from "../../src/content/loader.ts";
import { readContentDirs } from "../../src/content/readDirs.ts";

export const ROOT = join(import.meta.dir, "../..");
export const DATA_DIR = join(ROOT, "data");
export const FIXTURE_DIR = join(ROOT, "tests/fixtures/data");

/** The shipped data/ files. */
export function dataFiles(): RawFile[] {
  return readContentDirs([DATA_DIR]);
}

/** data/ layered with the test fixture content set. */
export function fixtureFiles(): RawFile[] {
  return readContentDirs([DATA_DIR, FIXTURE_DIR]);
}

export function fixtureContent() {
  return loadContent(fixtureFiles());
}

/** Deep-clone files and apply an edit to the data of one file. */
export function editFile(files: RawFile[], file: string, edit: (data: any) => any): RawFile[] {
  const out = structuredClone(files);
  const target = out.find((f) => f.file === file);
  if (!target) {
    out.push({ file, data: edit(undefined) });
  } else {
    const result = edit(target.data);
    if (result !== undefined) target.data = result;
  }
  return out;
}
