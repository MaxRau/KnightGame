import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";

/**
 * The simulation core must be deterministic and environment-free:
 * no ambient randomness, no wall-clock time, no DOM or storage access.
 */
const FORBIDDEN: { pattern: RegExp; why: string }[] = [
  { pattern: /\bMath\.random\b/, why: "use the seeded RNG in game state" },
  { pattern: /\bDate\.now\b|\bnew Date\b/, why: "game rules must not read wall-clock time" },
  { pattern: /\bperformance\.now\b/, why: "game rules must not read wall-clock time" },
  { pattern: /\b(window|document|localStorage|sessionStorage|navigator)\b/, why: "no DOM/browser globals in the sim core" },
];

export function findViolations(files: { path: string; source: string }[]) {
  const violations: string[] = [];
  for (const { path, source } of files) {
    source.split("\n").forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, "");
      for (const { pattern, why } of FORBIDDEN) {
        if (pattern.test(code)) violations.push(`${path}:${i + 1}: ${pattern.source} (${why})`);
      }
    });
  }
  return violations;
}

describe("sim purity", () => {
  test("src/sim uses no ambient randomness, time or DOM globals", async () => {
    const root = join(import.meta.dir, "../../src/sim");
    const files: { path: string; source: string }[] = [];
    for await (const rel of new Glob("**/*.{ts,tsx}").scan({ cwd: root })) {
      files.push({ path: `src/sim/${rel}`, source: await Bun.file(join(root, rel)).text() });
    }
    expect(findViolations(files)).toEqual([]);
  });

  test("the checker detects violations", () => {
    const bad = [{ path: "x.ts", source: "const r = Math.random();\nwindow.alert(1);\n// Math.random in a comment is fine" }];
    expect(findViolations(bad)).toHaveLength(2);
  });
});
