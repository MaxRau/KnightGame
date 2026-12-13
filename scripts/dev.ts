/** Development server: builds with dev hooks into .dev-dist, serves it, rebuilds on change. */
import { watch } from "node:fs";
import { join } from "node:path";
import { build } from "./build.ts";

const outdir = ".dev-dist";
const port = Number(process.env.PORT ?? 3000);

async function rebuild() {
  try {
    await build({ hooks: true, minify: false, outdir });
    console.log(`[dev] rebuilt ${new Date().toLocaleTimeString()}`);
  } catch (err) {
    console.error("[dev] build failed", err);
  }
}

await rebuild();
let pending: ReturnType<typeof setTimeout> | undefined;
for (const dir of ["src", "data"]) {
  watch(dir, { recursive: true }, () => {
    clearTimeout(pending);
    pending = setTimeout(rebuild, 100);
  });
}

Bun.serve({
  port,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const file = Bun.file(join(outdir, path === "/" ? "index.html" : path));
    return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
  },
});
console.log(`[dev] http://localhost:${port}`);
