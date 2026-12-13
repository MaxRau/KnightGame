/** Content as bundled into the app at build time (see readDirs.bundledContentFiles). */
import { bundledContentFiles } from "./readDirs.ts" with { type: "macro" };
import { loadContent, type Content } from "./loader.ts";

let cached: Content | undefined;

export function bundledContent(): Content {
  cached ??= loadContent(bundledContentFiles());
  return cached;
}
